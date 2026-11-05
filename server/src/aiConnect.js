// AI Connect: an MCP server so a customer's own AI (Claude, ChatGPT, Cursor …) can read and analyse their leads.
//
//   POST /mcp                         the MCP endpoint (Streamable HTTP, stateless JSON — any web process answers)
//   /.well-known/oauth-*              OAuth discovery, so "Add connector" in Claude / ChatGPT finds the login
//   /oauth/register|authorize|token   OAuth 2.1 with PKCE (dynamic client registration — every AI app registers itself)
//   /api/ai/*                         the dashboard's AI Connect page (keys, connected apps, usage) — logged-in users
//
// Who may: only plans with the aiConnect perk (billing.js) — never the free trial. Every account only ever sees its
// own workspace. Reading leads costs no credits (each page was paid for when it was read); a plan has a daily
// limit of tool calls (aiCallsPerDay, 0 = none). No cookies, proxies or other accounts' data ever go out here.
import crypto from 'node:crypto';
import express from 'express';
import { col, connect, log } from './db.js';
import { accountOf, listPlans, perksOf, requirePerk } from './billing.js';
import { CONTACT_KINDS, STATUSES, buildFilter, priceRange, runningDays } from './leads.js';
import { leadsInsights, projectInsights } from './insights.js';
import { END_REASONS } from './adlibCollector.js';
import { oid, projectStats } from './projects.js';
import { escapeRe } from './util.js';

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const rand = (n = 32) => crypto.randomBytes(n).toString('base64url');
const ACCESS_TTL_S = 3600;
const REFRESH_TTL_MS = 60 * 86400e3;
const CODE_TTL_MS = 10 * 60e3;
const MAX_KEYS = 10;
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const baseUrl = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
const dayKey = () => new Date().toISOString().slice(0, 10);

let indexed = false;
async function ensureIndexes() {
  if (indexed) return;
  indexed = true;
  await Promise.all([
    col('aitokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col('aitokens').createIndex({ userId: 1 }),
    col('aitokens').createIndex({ grantId: 1 }),
    col('aicodes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col('aigrants').createIndex({ userId: 1 }),
    col('aiusage').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col('aiclients').createIndex({ createdAt: 1 }),
  ]).catch((e) => {
    indexed = false;
    log('warn', `AI Connect indexes: ${e.message}`).catch(() => {});
  });
}

// ---------------- tokens ----------------
/** The user behind a Bearer token: a personal key (fblf_…) or an OAuth access token (fbat_…). */
async function tokenUser(raw) {
  if (!/^(fblf|fbat)_[A-Za-z0-9_-]{20,}$/.test(raw)) return null;
  const t = await col('aitokens').findOne({ _id: sha(raw), kind: { $in: ['key', 'access'] } });
  if (!t || (t.expiresAt && new Date(t.expiresAt) < new Date())) return null;
  const user = await col('users').findOne({ _id: t.userId, disabled: { $ne: true } });
  if (!user) return null;
  if (!t.lastUsed || Date.now() - new Date(t.lastUsed).getTime() > 60e3) {
    const now = new Date();
    col('aitokens').updateOne({ _id: t._id }, { $set: { lastUsed: now } }).catch(() => {});
    if (t.grantId) col('aigrants').updateOne({ _id: t.grantId }, { $set: { lastUsed: now } }).catch(() => {});
  }
  return { user, ws: user.workspaceId, token: t };
}

async function issueTokens(grant) {
  const access = `fbat_${rand()}`;
  const refresh = `fbrt_${rand()}`;
  const base = { userId: grant.userId, grantId: grant._id, clientId: grant.clientId, createdAt: new Date() };
  await col('aitokens').insertMany([
    { _id: sha(access), kind: 'access', ...base, expiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000) },
    { _id: sha(refresh), kind: 'refresh', ...base, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: 'mcp' };
}

/** "Not in your plan" text, with the plans that have it. */
async function notInPlanText(acc, base) {
  const on = (await listPlans()).filter((p) => p.public && p.price > 0 && perksOf(p).aiConnect).map((p) => p.name);
  return `AI Connect is not in this account's plan (${acc.planName}${acc.planStatus === 'expired' ? ', expired' : ''}). It comes with ${on.join(', ') || 'the paid plans'}. Upgrade at ${base}/billing`;
}

// ---------------- the lead filters every tool shares ----------------
const FILTER_PROPS = {
  query: { type: 'string', description: 'Free text: matches page name, category, phone, email, website, address, notes or keyword' },
  keyword: { type: 'string', description: 'Only leads found by this exact search keyword (see list_keywords)' },
  country: { type: 'string', description: 'Two-letter country code of the search, e.g. BD, US, IN' },
  category: { type: 'string', description: "Page category contains this text, e.g. 'Clothing', 'Restaurant'" },
  status: { type: 'string', enum: STATUSES, description: "The account's own sales status of the lead" },
  must_have: {
    type: 'array',
    items: { type: 'string', enum: ['phone', 'whatsapp', 'email', 'website', 'no_website'] },
    description: 'Only leads that have ALL of these (no_website = pages without their own website)',
  },
  min_active_ads: { type: 'integer', minimum: 1, description: 'Only pages running at least this many ads (bigger advertisers)' },
  min_running_days: { type: 'integer', minimum: 1, description: 'Only pages advertising for at least this many days (steady budgets)' },
  min_followers: { type: 'integer', minimum: 1 },
  max_followers: { type: 'integer', minimum: 1 },
  orders_via: {
    type: 'array',
    items: { type: 'string', enum: ['WhatsApp', 'Messenger', 'Website', 'Call', 'Marketplace', 'App'] },
    description: 'How their ads take orders (any of these)',
  },
  website_platform: { type: 'array', items: { type: 'string' }, description: 'e.g. Shopify, WooCommerce, WordPress, Wix (any of these)' },
  added_last_days: { type: 'integer', minimum: 1, description: 'Only leads added in the last N days' },
  project_id: { type: 'string', description: 'Only leads of this project (see list_projects)' },
};

const list = (v) => (Array.isArray(v) ? v : v ? String(v).split(',') : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
const int = (v, min, max, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : dflt;
};

/** Tool arguments → the dashboard's own lead filter (leads.js buildFilter), plus the project. */
function leadFilter(ws, a = {}) {
  const q = {
    q: a.query, kw: a.keyword, country: a.country ? String(a.country).toUpperCase() : '', cat: a.category, status: a.status,
    need: list(a.must_have).map((x) => (x === 'no_website' ? 'nowebsite' : x)).join(','),
    minAds: a.min_active_ads, minRunDays: a.min_running_days, minFollowers: a.min_followers, maxFollowers: a.max_followers,
    via: list(a.orders_via).join(','), platform: list(a.website_platform).join(','), days: a.added_last_days,
    sort: a.sort, dir: a.direction,
  };
  const filter = buildFilter(ws, q);
  if (a.project_id) {
    const pid = oid(String(a.project_id));
    if (!pid) throw toolError(`No project with id ${a.project_id} — see list_projects`);
    filter.$and.push({ projectIds: pid });
  }
  return { filter, q };
}

const toolError = (msg) => Object.assign(new Error(msg), { tool: true });
const short = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const pageLink = (l) => l.pageUrl || `https://www.facebook.com/${l.pageId}`;
const adLibLink = (pageId) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&view_all_page_id=${pageId}`;

function leadSummary(l) {
  const out = {
    page_id: l.pageId,
    name: l.pageName || '',
    category: l.category || '',
    country: l.country || '',
    followers: l.followersNum ?? (l.followers || null),
    phones: l.phones || [],
    whatsapp: l.whatsapp || [],
    emails: l.emails || [],
    website: l.website || '',
    instagram: l.instagram || '',
    address: short(l.address, 160),
    active_ads: l.adCount || 0,
    advertising_since: l.firstAdDate || '',
    running_days: l.firstAdDate ? runningDays(l.firstAdDate) : null,
    orders_via: l.orderVia || [],
    ad_formats: l.adFormats || [],
    website_type: l.siteType || '',
    website_platform: l.sitePlatform || '',
    best_hook: short(l.ins?.bestHook, 200),
    offers: l.ins?.offers || [],
    price_range: priceRange(l.ins),
    status: l.status || 'New',
    notes: short(l.notes, 300),
    keywords: (l.keywords || []).slice(0, 5),
    page_read: l.scrapeStatus === 'done' ? 'yes' : l.scrapeStatus || '',
    facebook_page: pageLink(l),
    ad_library: adLibLink(l.pageId),
  };
  // empty fields only cost the AI's attention
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
}

// ---------------- tools ----------------
const TOOLS = [
  {
    name: 'account_overview',
    title: 'Account overview',
    description:
      "Start here. The account's plan, credits, how many leads it has (and how many with phone / WhatsApp / email / website), lead statuses, searches waiting or running, projects, and today's AI call usage.",
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    run: async ({ ws, acc, used }) => {
      const L = col('leads');
      const base = { workspaceId: ws };
      const anyContact = { $or: [{ 'emails.0': { $exists: true } }, { 'phones.0': { $exists: true } }, { 'whatsapp.0': { $exists: true } }] };
      const [total, phone, whatsapp, email, website, contact, last7, statuses, waiting, running, projects, keywords] = await Promise.all([
        L.countDocuments(base),
        L.countDocuments({ ...base, ...CONTACT_KINDS.phone }),
        L.countDocuments({ ...base, ...CONTACT_KINDS.whatsapp }),
        L.countDocuments({ ...base, ...CONTACT_KINDS.email }),
        L.countDocuments({ ...base, ...CONTACT_KINDS.website }),
        L.countDocuments({ ...base, ...anyContact }),
        L.countDocuments({ ...base, createdAt: { $gte: new Date(Date.now() - 7 * 86400e3) } }),
        L.aggregate([{ $match: base }, { $group: { _id: { $ifNull: ['$status', 'New'] }, n: { $sum: 1 } } }]).toArray(),
        col('jobs').countDocuments({ workspaceId: ws, phase: 'queued' }),
        col('jobs').countDocuments({ workspaceId: ws, phase: 'collecting' }),
        col('projects').countDocuments({ workspaceId: ws }),
        L.distinct('keywords', base),
      ]);
      return {
        plan: acc.planName,
        plan_status: acc.planStatus,
        plan_ends: acc.periodEnd || undefined,
        credits: acc.unlimited ? 'unlimited' : acc.credits,
        credits_note: '1 credit = 1 Facebook page read for its contacts. Reading leads here through AI is free.',
        leads: { total, with_any_contact: contact, with_phone: phone, with_whatsapp: whatsapp, with_email: email, with_website: website, added_last_7_days: last7 },
        lead_statuses: Object.fromEntries(statuses.map((s) => [s._id, s.n])),
        searches: { waiting, running },
        projects,
        keywords_searched: keywords.filter(Boolean).length,
        ai_calls_today: used,
        ai_calls_per_day: acc.aiCallsPerDay || 'no limit',
      };
    },
  },
  {
    name: 'search_leads',
    title: 'Search leads',
    description:
      "Find leads (Facebook pages that run ads) in the account, with their contacts and ad facts. Combine filters. Sort by 'running' (advertising longest — steady budgets), 'adCount' (most active ads), 'followers', 'contacts' (most phone/WhatsApp/email), or 'createdAt' (newest). Returns at most 50 per call; use page for more.",
    inputSchema: {
      type: 'object',
      properties: {
        ...FILTER_PROPS,
        sort: { type: 'string', enum: ['running', 'adCount', 'followers', 'contacts', 'createdAt', 'updatedAt'], default: 'updatedAt' },
        direction: { type: 'string', enum: ['desc', 'asc'], default: 'desc' },
        page: { type: 'integer', minimum: 1, default: 1 },
        per_page: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
      },
    },
    annotations: { readOnlyHint: true },
    run: async ({ ws }, a) => {
      const { filter } = leadFilter(ws, a);
      const per = int(a.per_page, 1, 50, 20);
      const page = int(a.page, 1, 100000, 1);
      const skip = (page - 1) * per;
      const size = (f) => ({ $size: { $ifNull: [`$${f}`, []] } });
      const rows =
        a.sort === 'contacts'
          ? col('leads').aggregate(
              [
                { $match: filter },
                { $addFields: { _contacts: { $add: [size('phones'), size('whatsapp'), size('emails')] } } },
                { $sort: { _contacts: a.direction === 'asc' ? 1 : -1, _id: 1 } },
                { $skip: skip },
                { $limit: per },
              ],
              { allowDiskUse: true, maxTimeMS: 30000 },
            )
          : col('leads').find(filter).sort(sortOf(a)).skip(skip).limit(per);
      const [items, total] = await Promise.all([rows.toArray(), col('leads').countDocuments(filter)]);
      return { total, page, per_page: per, pages: Math.ceil(total / per), leads: items.map(leadSummary) };
    },
  },
  {
    name: 'get_lead',
    title: 'Get one lead',
    description: "Everything about one lead (by page_id): contacts, page info (bio, hours, services, rating), ad facts, and its latest ads' text — to judge the lead or write a personal message.",
    inputSchema: {
      type: 'object',
      properties: { page_id: { type: 'string' }, ads: { type: 'integer', minimum: 0, maximum: 30, default: 10, description: 'How many of its latest ads to include' } },
      required: ['page_id'],
    },
    annotations: { readOnlyHint: true },
    run: async ({ ws }, a) => {
      const lead = await col('leads').findOne({ workspaceId: ws, pageId: String(a.page_id || '') });
      if (!lead) throw toolError(`No lead with page_id ${a.page_id} in this account`);
      const n = int(a.ads, 0, 30, 10);
      const ads = n ? await col('ads').find({ pageId: lead.pageId }).sort({ startDate: -1 }).limit(n).toArray() : [];
      const ab = lead.about || {};
      return {
        ...leadSummary(lead),
        other_links: lead.socials || [],
        about: Object.fromEntries(Object.entries({ bio: short(ab.bio, 600), hours: ab.hours, price_range: ab.priceRange, service_area: ab.serviceArea, services: short(ab.services, 400), rating: ab.rating, page_info: short(ab.pageInfo, 300) }).filter(([, v]) => v)),
        likes: lead.likes || undefined,
        ad_landing_links: (lead.adLinks || []).slice(0, 5),
        added: lead.createdAt,
        ads: ads.map((x) => ({
          ad_id: x.adId,
          started: x.startDate || '',
          running_days: x.startDate ? runningDays(x.startDate) : null,
          format: x.format || '',
          headline: short(x.title, 200),
          text: short(x.body, 700),
          link: x.linkUrl || '',
          button: x.cta || '',
          offers: x.ins?.offers || undefined,
          prices: x.ins?.prices?.length ? x.ins.prices : undefined,
        })),
      };
    },
  },
  {
    name: 'count_leads',
    title: 'Count and group leads',
    description:
      'Analysis: how many leads, grouped by category, country, status, keyword, orders_via, ad_format, website_type, website_platform, contact (which contacts they have) or month_added. Takes the same filters as search_leads.',
    inputSchema: {
      type: 'object',
      properties: {
        ...FILTER_PROPS,
        group_by: { type: 'string', enum: ['category', 'country', 'status', 'keyword', 'orders_via', 'ad_format', 'website_type', 'website_platform', 'contact', 'month_added'] },
        top: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      required: ['group_by'],
    },
    annotations: { readOnlyHint: true },
    run: async ({ ws }, a) => {
      const { filter } = leadFilter(ws, a);
      const total = await col('leads').countDocuments(filter);
      const pct = (n) => (total ? Math.round((n * 1000) / total) / 10 : 0);
      if (a.group_by === 'contact') {
        const kinds = Object.keys(CONTACT_KINDS);
        const counts = await Promise.all(kinds.map((k) => col('leads').countDocuments({ $and: [...filter.$and, CONTACT_KINDS[k]] })));
        return { total, groups: kinds.map((k, i) => ({ value: k === 'none' ? 'no phone, WhatsApp or email' : k, leads: counts[i], pct: pct(counts[i]) })) };
      }
      const field = {
        category: { $trim: { input: { $arrayElemAt: [{ $split: [{ $ifNull: ['$category', ''] }, ','] }, 0] } } },
        country: '$country', status: { $ifNull: ['$status', 'New'] }, keyword: '$keywords', orders_via: '$orderVia', ad_format: '$adFormats',
        website_type: '$siteType', website_platform: '$sitePlatform', month_added: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
      }[a.group_by];
      if (!field) throw toolError('group_by must be one of: category, country, status, keyword, orders_via, ad_format, website_type, website_platform, contact, month_added');
      const arrays = { keyword: '$keywords', orders_via: '$orderVia', ad_format: '$adFormats' };
      const top = int(a.top, 1, 100, 25);
      const rows = await col('leads')
        .aggregate(
          [
            { $match: filter },
            ...(arrays[a.group_by] ? [{ $unwind: arrays[a.group_by] }] : []),
            { $group: { _id: field, n: { $sum: 1 } } },
            { $sort: a.group_by === 'month_added' ? { _id: -1 } : { n: -1 } },
            { $limit: top },
          ],
          { allowDiskUse: true, maxTimeMS: 30000 },
        )
        .toArray();
      return {
        total,
        note: arrays[a.group_by] ? 'A lead can be in more than one group here (it can have several values).' : undefined,
        groups: rows.map((r) => ({ value: r._id || '(none)', leads: r.n, pct: pct(r.n) })),
      };
    },
  },
  {
    name: 'ad_insights',
    title: 'Ad insights',
    description:
      'What the ads of these leads say: the hooks (opening lines) of the longest-running ads, offers (discount, free delivery …), price levels, ad formats, how they take orders, languages, top advertisers and categories. For a project (project_id) or for the leads matching the filters (none = all leads). Good for market and competitor analysis.',
    inputSchema: { type: 'object', properties: { ...FILTER_PROPS, top: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Rows per list' } } },
    annotations: { readOnlyHint: true },
    run: async ({ ws }, a) => {
      const top = int(a.top, 1, 50, 15);
      const onlyProject = a.project_id && !Object.keys(FILTER_PROPS).some((k) => k !== 'project_id' && a[k] != null && a[k] !== '' && !(Array.isArray(a[k]) && !a[k].length));
      let d;
      if (onlyProject) {
        const p = await col('projects').findOne({ _id: oid(String(a.project_id)), workspaceId: ws });
        if (!p) throw toolError(`No project with id ${a.project_id} — see list_projects`);
        d = await projectInsights(p._id);
      } else d = await leadsInsights(ws, leadFilter(ws, a).filter);
      return {
        ads: d.ads,
        ads_read: d.analysed,
        ads_running_30_days_or_more: d.longRunning,
        leads: d.leads,
        leads_with_ads: d.leadsWithAds,
        hooks_of_longest_running_ads: d.hooks.slice(0, top).map((h) => ({ hook: h.hook, running_days: h.days, ads: h.ads, advertisers: h.pages, example_advertiser: h.pageName })),
        offers: d.offers.filter((o) => o.ads).slice(0, top).map((o) => ({ offer: o.offer, ads: o.ads, pct_of_ads: o.pct })),
        prices: d.prices ? { ...d.prices, note: 'Prices named in the ad texts (local currency)' } : null,
        ad_formats: d.formats.slice(0, top),
        orders_via: d.orderVia.slice(0, top),
        languages: d.languages.slice(0, top),
        top_advertisers: d.advertisers.slice(0, top).map((x) => ({ page_id: x.pageId, name: x.pageName, ads: x.ads, running_days: x.days })),
        categories: d.categories ? d.categories.slice(0, top) : undefined,
      };
    },
  },
  {
    name: 'list_projects',
    title: 'List projects',
    description: 'The projects in the account (one per keyword + country searched, or pasted links), newest first, with lead counts.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Name contains' }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 } } },
    annotations: { readOnlyHint: true },
    run: async ({ ws }, a) => {
      const f = { workspaceId: ws, ...(a.query ? { name: new RegExp(escapeRe(String(a.query).slice(0, 100)), 'i') } : {}) };
      const [total, ps] = await Promise.all([col('projects').countDocuments(f), col('projects').find(f).sort({ createdAt: -1 }).limit(int(a.limit, 1, 100, 30)).toArray()]);
      const rows = await Promise.all(
        ps.map(async (p) => {
          const s = await projectStats(p);
          return { project_id: String(p._id), name: p.name, keyword: p.keyword || undefined, country: p.country || undefined, source: p.source || 'search', created: p.createdAt, leads: s.leads, with_contact: s.withContact, ads: s.ads, state: s.phase };
        }),
      );
      return { total, projects: rows };
    },
  },
  {
    name: 'list_searches',
    title: 'List searches',
    description: 'The Ad Library searches of the account: keyword, state (waiting, running, done, stopped), ads collected, how many Facebook counts, pages found.',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', enum: ['all', 'waiting', 'running', 'done', 'stopped'], default: 'all' },
        keyword: { type: 'string', description: 'Keyword contains' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
      },
    },
    annotations: { readOnlyHint: true },
    run: async ({ ws }, a) => {
      const phase = { waiting: 'queued', running: 'collecting', done: 'collected', stopped: 'stopped' }[a.state];
      const f = { workspaceId: ws, ...(phase ? { phase } : {}), ...(a.keyword ? { keyword: new RegExp(escapeRe(String(a.keyword).slice(0, 100)), 'i') } : {}) };
      const name = { queued: 'waiting', collecting: 'running', collected: 'done', stopped: 'stopped', failed: 'failed' };
      const [total, rows] = await Promise.all([
        col('jobs').countDocuments(f),
        col('jobs')
          .aggregate([
            { $match: f },
            { $sort: { createdAt: -1 } },
            { $limit: int(a.limit, 1, 100, 30) },
            { $project: { keyword: 1, country: 1, phase: 1, adsSeen: 1, totalResults: 1, createdAt: 1, collectedAt: 1, endReason: 1, projectId: 1, pages: { $size: { $ifNull: ['$pageIds', []] } } } },
          ])
          .toArray(),
      ]);
      return {
        total,
        searches: rows.map((j) => ({
          keyword: j.keyword, country: j.country, state: name[j.phase] || j.phase, ads_collected: j.adsSeen || 0,
          facebook_count: j.totalResults ?? undefined, pages_found: j.pages, added: j.createdAt, finished: j.collectedAt || undefined,
          ended_because: END_REASONS[j.endReason] || undefined, project_id: j.projectId ? String(j.projectId) : undefined,
        })),
      };
    },
  },
  {
    name: 'list_keywords',
    title: 'List keywords and countries',
    description: 'Every keyword and country the account has leads for — the exact values the keyword and country filters take.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    run: async ({ ws }) => {
      const rows = await col('leads').aggregate([{ $match: { workspaceId: ws } }, { $unwind: '$keywords' }, { $group: { _id: '$keywords', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 1000 }], { allowDiskUse: true }).toArray();
      return {
        keywords: rows.filter((r) => r._id).map((r) => ({ keyword: r._id, leads: r.n })),
        countries: (await col('leads').distinct('country', { workspaceId: ws })).filter(Boolean).sort(),
        statuses: STATUSES,
      };
    },
  },
];
const TOOL = new Map(TOOLS.map((t) => [t.name, t]));
const SORT_FIELDS = { running: 'firstAdDate', updatedAt: 'updatedAt', createdAt: 'createdAt', adCount: 'adCount', followers: 'followersNum' };
const sortOf = (a) => ({ [SORT_FIELDS[a.sort] || 'updatedAt']: (a.direction === 'asc') !== (a.sort === 'running') ? 1 : -1, _id: 1 });

// ---------------- prompts (ready-made tasks in the AI app) ----------------
const PROMPTS = [
  {
    name: 'find_best_leads',
    title: 'Find my best leads',
    description: 'The 20 leads most worth contacting for what you sell, with the reason for each.',
    arguments: [
      { name: 'what_i_sell', description: 'Your product or service, e.g. "Facebook ads management", "Shopify websites"', required: true },
      { name: 'country', description: 'Two-letter code, e.g. BD (optional)', required: false },
    ],
    text: (a) =>
      `I sell: ${a.what_i_sell}.${a.country ? ` Country: ${a.country}.` : ''}
Use the FB Lead Finder tools. Start with account_overview, then search_leads (and count_leads if useful) to find the 20 leads most worth contacting for what I sell. Prefer pages that advertise for a long time (sort by running) or run many ads (they have budgets), that I can reach (must_have phone, whatsapp or email) and whose ads show they need what I sell (for example no_website for website services). Give a table: name, why they fit (one line), best contact, running days, active ads, Facebook page link.`,
  },
  {
    name: 'write_outreach',
    title: 'Write a message to a lead',
    description: "A short personal first message to one lead, based on their own ads.",
    arguments: [
      { name: 'page_id', description: 'The lead (page_id from search_leads)', required: true },
      { name: 'my_offer', description: 'What you offer them', required: true },
      { name: 'language', description: 'e.g. Bangla, English (optional)', required: false },
      { name: 'channel', description: 'WhatsApp, email or Messenger (optional)', required: false },
    ],
    text: (a) =>
      `Use get_lead with page_id ${a.page_id}. Read their ads and page info. Write a short, friendly first ${a.channel || 'WhatsApp'} message${a.language ? ` in ${a.language}` : ''} offering: ${a.my_offer}. Mention something specific from their ads (an offer, a product, how long they have advertised) so it is clearly not a mass message. No more than 70 words, one clear question at the end. Then give a second, shorter follow-up for 3 days later.`,
  },
  {
    name: 'market_report',
    title: 'Market report',
    description: 'Who advertises, what they offer, at what prices — for a keyword, a project, or all leads.',
    arguments: [
      { name: 'keyword', description: 'A searched keyword (optional)', required: false },
      { name: 'project_id', description: 'Or a project (optional)', required: false },
    ],
    text: (a) =>
      `Make a market report from my FB Lead Finder data${a.keyword ? ` for the keyword "${a.keyword}"` : a.project_id ? ` for project ${a.project_id}` : ''}. Use ad_insights${a.keyword ? ` with keyword "${a.keyword}"` : a.project_id ? ` with project_id ${a.project_id}` : ''} and count_leads (group by category, orders_via, website_type, contact). Cover: how many advertisers and how big, the hooks that run longest (they work), common offers and price levels, how they take orders, what share have a website, and 5 opportunities for someone selling services to these businesses. Use short sections and tables.`,
  },
  {
    name: 'competitor_ads',
    title: 'Competitor ad analysis',
    description: 'What works in the ads of a niche: hooks, offers, prices — ideas for your own ads.',
    arguments: [{ name: 'keyword', description: 'The niche keyword you searched', required: true }],
    text: (a) =>
      `Use ad_insights with keyword "${a.keyword}" (top 25), then get_lead for the 3 advertisers running longest. Explain what their longest-running ads have in common (hook style, offer, price, format, call to action), and write 5 new ad hooks and 3 offer ideas I could test. Keep it practical.`,
  },
];

const INSTRUCTIONS = `FB Lead Finder finds businesses that run Facebook ads (from the Meta Ad Library) and reads their pages for contacts.
Data: leads = Facebook pages found by the account's searches (keyword + country), with phones, WhatsApp, emails, website, page info and ad facts (active ads, advertising since / running days, how they take orders, ad formats, website type, offers, prices). Projects group leads by search. Searches are the Ad Library keyword searches.
Begin with account_overview. Use filters and count_leads / ad_insights for analysis instead of paging through many leads. Long-running advertisers (min_running_days, sort running) and many active ads (min_active_ads) usually have real budgets. Reading data is free; it never changes anything.`;

// ---------------- the MCP endpoint ----------------
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });

async function countCall(ws, name) {
  const day = dayKey();
  const u = await col('aiusage').findOneAndUpdate(
    { _id: `${ws}|${day}` },
    { $inc: { n: 1, [`tools.${name}`]: 1 }, $setOnInsert: { workspaceId: ws, day, expiresAt: new Date(Date.now() + 40 * 86400e3) } },
    { upsert: true, returnDocument: 'after' },
  );
  return u?.n || 1;
}
const usedToday = async (ws) => (await col('aiusage').findOne({ _id: `${ws}|${dayKey()}` }))?.n || 0;

async function callTool(ctx, params, base) {
  const tool = TOOL.get(String(params?.name || ''));
  const text = (t, isError = false) => ({ content: [{ type: 'text', text: t }], isError });
  if (!tool) return text(`Unknown tool ${params?.name}`, true);
  const acc = await accountOf(ctx.ws);
  if (!acc.perks.aiConnect) return text(await notInPlanText(acc, base), true);
  const used = await countCall(ctx.ws, tool.name);
  if (acc.aiCallsPerDay > 0 && used > acc.aiCallsPerDay) {
    return text(`This account has used its ${acc.aiCallsPerDay} AI calls for today. It starts again tomorrow (UTC). A bigger plan has more: ${base}/billing`, true);
  }
  try {
    const out = await tool.run({ ...ctx, acc, used }, params?.arguments || {});
    return { content: [{ type: 'text', text: JSON.stringify(out, null, 1) }], structuredContent: out, isError: false };
  } catch (e) {
    if (e.tool) return text(e.message, true);
    await log('warn', `AI Connect tool ${tool.name} failed: ${e.message}`);
    return text('The server could not answer this right now. Try again in a minute, or with fewer filters.', true);
  }
}

async function handleRpc(msg, ctx, base) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(msg?.id ?? null, -32600, 'Invalid request');
  const { id, method, params } = msg;
  const notification = id === undefined;
  let out;
  switch (method) {
    case 'initialize': {
      const want = params?.protocolVersion;
      out = rpcResult(id, {
        protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: 'fb-lead-finder', title: 'FB Lead Finder', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      });
      break;
    }
    case 'ping':
      out = rpcResult(id, {});
      break;
    case 'tools/list':
      out = rpcResult(id, { tools: TOOLS.map(({ run, ...t }) => t) });
      break;
    case 'tools/call':
      out = rpcResult(id, await callTool(ctx, params, base));
      break;
    case 'prompts/list':
      out = rpcResult(id, { prompts: PROMPTS.map(({ text, ...p }) => p) });
      break;
    case 'prompts/get': {
      const p = PROMPTS.find((x) => x.name === params?.name);
      if (!p) {
        out = rpcError(id, -32602, `Unknown prompt ${params?.name}`);
        break;
      }
      const args = params?.arguments || {};
      const missing = p.arguments.filter((x) => x.required && !String(args[x.name] || '').trim()).map((x) => x.name);
      out = missing.length
        ? rpcError(id, -32602, `Missing: ${missing.join(', ')}`)
        : rpcResult(id, { description: p.description, messages: [{ role: 'user', content: { type: 'text', text: p.text(args) } }] });
      break;
    }
    case 'resources/list':
      out = rpcResult(id, { resources: [] });
      break;
    case 'resources/templates/list':
      out = rpcResult(id, { resourceTemplates: [] });
      break;
    default:
      if (method.startsWith('notifications/')) return null;
      out = rpcError(id, -32601, `Method not found: ${method}`);
  }
  return notification ? null : out;
}

// Bearer tokens only (never cookies), so any site may call these — the AI apps call from their own servers or browsers
function cors(req, res, next) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID');
  res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.set('Access-Control-Expose-Headers', 'WWW-Authenticate, Mcp-Session-Id');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
}
const ready = (_req, res, next) =>
  connect().then(
    () => ensureIndexes().then(() => next()),
    () => res.status(503).json({ error: 'The database is not reachable right now. Try again in a minute.' }),
  );

export const aiPublicRoutes = express.Router();
const pub = aiPublicRoutes;
pub.use(['/mcp', '/oauth/token', '/oauth/register', '/oauth/revoke', '/.well-known'], cors);

pub.post('/mcp', ready, async (req, res) => {
  const base = baseUrl(req);
  const m = String(req.get('authorization') || '').match(/^Bearer\s+(\S+)$/i);
  const who = m && (await tokenUser(m[1]));
  if (!who) {
    res.set('WWW-Authenticate', `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`);
    return res.status(401).json({ error: 'invalid_token', error_description: `Connect FB Lead Finder with OAuth, or send an API key from ${base}/ai-connect` });
  }
  const ctx = { user: who.user, ws: who.ws };
  const body = req.body;
  try {
    if (Array.isArray(body)) {
      const outs = (await Promise.all(body.slice(0, 20).map((x) => handleRpc(x, ctx, base)))).filter(Boolean);
      return outs.length ? res.json(outs) : res.status(202).end();
    }
    const out = await handleRpc(body, ctx, base);
    return out ? res.json(out) : res.status(202).end();
  } catch (e) {
    await log('warn', `AI Connect: ${e.message}`);
    return res.status(500).json(rpcError(body?.id ?? null, -32603, 'Server error'));
  }
});
// no server-to-client stream and no sessions: every request stands alone
pub.get('/mcp', (_req, res) => res.set('Allow', 'POST').status(405).json({ error: 'Use POST' }));
pub.delete('/mcp', (_req, res) => res.set('Allow', 'POST').status(405).json({ error: 'No sessions here' }));

// ---------------- OAuth discovery ----------------
const resourceMeta = (req) => ({
  resource: `${baseUrl(req)}/mcp`,
  authorization_servers: [baseUrl(req)],
  bearer_methods_supported: ['header'],
  scopes_supported: ['mcp'],
  resource_name: 'FB Lead Finder',
  resource_documentation: `${baseUrl(req)}/ai-connect`,
});
const authMeta = (req) => {
  const b = baseUrl(req);
  return {
    issuer: b,
    authorization_endpoint: `${b}/oauth/authorize`,
    token_endpoint: `${b}/oauth/token`,
    registration_endpoint: `${b}/oauth/register`,
    revocation_endpoint: `${b}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['mcp'],
    service_documentation: `${b}/ai-connect`,
  };
};
pub.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'], (req, res) => res.json(resourceMeta(req)));
pub.get(['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp', '/.well-known/openid-configuration'], (req, res) => res.json(authMeta(req)));

// ---------------- OAuth: clients register themselves ----------------
/** A place an AI app may send the code back to: https, an app's own scheme, or http only on this computer. */
function okRedirect(u) {
  try {
    const x = new URL(String(u));
    if (x.hash) return false;
    if (x.protocol === 'https:') return true;
    if (x.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
    return /^[a-z][a-z0-9+.-]*:$/.test(x.protocol) && !['javascript:', 'data:', 'file:', 'vbscript:', 'blob:'].includes(x.protocol);
  } catch {
    return false;
  }
}

const regByIp = new Map();
pub.post('/oauth/register', ready, express.json({ limit: '20kb' }), async (req, res) => {
  const b = req.body || {};
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String).slice(0, 10) : [];
  if (!uris.length || !uris.every(okRedirect)) return res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'redirect_uris: https, an app scheme, or http on localhost' });
  const ip = String(req.get('cf-connecting-ip') || req.ip || '');
  const hour = Math.floor(Date.now() / 3600e3);
  const k = `${ip}|${hour}`;
  regByIp.set(k, (regByIp.get(k) || 0) + 1);
  if (regByIp.size > 5000) regByIp.clear();
  if (regByIp.get(k) > 30) return res.status(429).json({ error: 'too_many_requests' });
  const client = {
    _id: `fblf-${rand(16)}`,
    name: String(b.client_name || 'AI app').replace(/[<>]/g, '').slice(0, 80),
    uri: typeof b.client_uri === 'string' && /^https:\/\//.test(b.client_uri) ? b.client_uri.slice(0, 200) : '',
    redirectUris: uris,
    createdAt: new Date(),
    ip,
  };
  await col('aiclients').insertOne(client);
  res.status(201).json({
    client_id: client._id,
    client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
    client_name: client.name,
    redirect_uris: uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  });
});

/** The checks every authorize request gets (the browser page and the Allow button). */
async function checkAuthorize(q) {
  const client = await col('aiclients').findOne({ _id: String(q.client_id || '') });
  if (!client) return { error: 'This AI app is not registered. Remove the connector in your AI app and add it again.' };
  if (!client.redirectUris.includes(String(q.redirect_uri || ''))) return { error: 'The return address of this AI app does not match. Remove the connector and add it again.' };
  if (q.response_type !== 'code') return { error: 'Unsupported response_type', client };
  if (!q.code_challenge || q.code_challenge_method !== 'S256') return { error: 'PKCE (S256) is required', client };
  return { client };
}

// the browser comes here first: checked, then on to the page in the app (it asks to log in when needed)
pub.get('/oauth/authorize', ready, async (req, res) => {
  const c = await checkAuthorize(req.query);
  if (c.error) return res.status(400).type('text/plain').send(`FB Lead Finder: ${c.error}`);
  const qs = new URLSearchParams();
  for (const k of ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource']) if (req.query[k]) qs.set(k, String(req.query[k]));
  res.redirect(302, `/ai/authorize?${qs}`);
});

const tokenError = (res, error, description, status = 400) => res.status(status).set('Cache-Control', 'no-store').json({ error, error_description: description });

pub.post('/oauth/token', ready, express.urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const b = req.body || {};
  if (b.grant_type === 'authorization_code') {
    const code = await col('aicodes').findOneAndDelete({ _id: sha(String(b.code || '')) });
    if (!code || new Date(code.expiresAt) < new Date()) return tokenError(res, 'invalid_grant', 'The code is wrong or expired');
    if (b.client_id && String(b.client_id) !== code.clientId) return tokenError(res, 'invalid_grant', 'Code was issued to another client');
    if (String(b.redirect_uri || '') !== code.redirectUri) return tokenError(res, 'invalid_grant', 'redirect_uri does not match');
    const verifier = String(b.code_verifier || '');
    if (!verifier || crypto.createHash('sha256').update(verifier).digest('base64url') !== code.challenge) return tokenError(res, 'invalid_grant', 'PKCE check failed');
    const grant = await col('aigrants').findOne({ _id: code.grantId });
    if (!grant) return tokenError(res, 'invalid_grant', 'This connection was removed');
    return res.json(await issueTokens(grant));
  }
  if (b.grant_type === 'refresh_token') {
    const old = await col('aitokens').findOneAndDelete({ _id: sha(String(b.refresh_token || '')), kind: 'refresh' });
    if (!old || new Date(old.expiresAt) < new Date()) return tokenError(res, 'invalid_grant', 'The refresh token is wrong or expired — connect again');
    if (b.client_id && String(b.client_id) !== old.clientId) return tokenError(res, 'invalid_grant', 'Token was issued to another client');
    const grant = await col('aigrants').findOne({ _id: old.grantId });
    const user = grant && (await col('users').findOne({ _id: grant.userId, disabled: { $ne: true } }));
    if (!user) return tokenError(res, 'invalid_grant', 'This connection was removed');
    return res.json(await issueTokens(grant));
  }
  return tokenError(res, 'unsupported_grant_type', 'Use authorization_code or refresh_token');
});

pub.post('/oauth/revoke', ready, express.urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
  const t = String(req.body?.token || '');
  if (t) await col('aitokens').deleteOne({ _id: sha(t), kind: { $in: ['access', 'refresh'] } });
  res.status(200).json({});
});

// ---------------- the dashboard (logged in): the AI Connect page and the Allow button ----------------
export const aiUserRoutes = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);

aiUserRoutes.get('/ai', ah(async (req) => {
  await ensureIndexes();
  const acc = await accountOf(req.ws);
  const base = baseUrl(req);
  const [keys, grants, usage] = await Promise.all([
    col('aitokens').find({ userId: req.user._id, kind: 'key' }).sort({ createdAt: -1 }).toArray(),
    col('aigrants').find({ userId: req.user._id }).sort({ createdAt: -1 }).toArray(),
    col('aiusage').findOne({ _id: `${req.ws}|${dayKey()}` }),
  ]);
  const on = (await listPlans()).filter((p) => p.public && p.price > 0 && perksOf(p).aiConnect).map((p) => p.name);
  return {
    allowed: !!acc.perks.aiConnect,
    plan: acc.planName,
    plansWith: on,
    mcpUrl: `${base}/mcp`,
    keys: keys.map((k) => ({ id: k.kid, label: k.label, hint: k.hint, createdAt: k.createdAt, lastUsed: k.lastUsed || null })),
    connections: grants.map((g) => ({ id: g._id, name: g.clientName, createdAt: g.createdAt, lastUsed: g.lastUsed || null })),
    usage: { today: usage?.n || 0, limit: acc.aiCallsPerDay || 0, tools: usage?.tools || {} },
    tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description })),
    prompts: PROMPTS.map((p) => ({ name: p.name, title: p.title, description: p.description })),
  };
}));

aiUserRoutes.post('/ai/keys', ah(async (req) => {
  await requirePerk(req.ws, 'aiConnect');
  await ensureIndexes();
  if ((await col('aitokens').countDocuments({ userId: req.user._id, kind: 'key' })) >= MAX_KEYS) throw Object.assign(new Error(`At most ${MAX_KEYS} keys — remove one first`), { status: 400 });
  const key = `fblf_${rand()}`;
  const kid = rand(8);
  await col('aitokens').insertOne({ _id: sha(key), kind: 'key', kid, userId: req.user._id, label: String(req.body?.label || 'API key').trim().slice(0, 60) || 'API key', hint: key.slice(-4), createdAt: new Date(), lastUsed: null });
  await log('info', `AI Connect: ${req.user.email} made an API key`);
  return { key, id: kid };
}));

aiUserRoutes.delete('/ai/keys/:id', ah(async (req) => {
  const r = await col('aitokens').deleteOne({ userId: req.user._id, kind: 'key', kid: String(req.params.id) });
  return { ok: r.deletedCount > 0 };
}));

aiUserRoutes.delete('/ai/connections/:id', ah(async (req) => {
  const g = await col('aigrants').findOneAndDelete({ _id: String(req.params.id), userId: req.user._id });
  if (g) await col('aitokens').deleteMany({ grantId: g._id });
  return { ok: !!g };
}));

// the Allow page: who is asking (shown before the user says yes)
aiUserRoutes.get('/ai/oauth/client', ah(async (req) => {
  await ensureIndexes();
  const c = await checkAuthorize(req.query);
  const acc = await accountOf(req.ws);
  let host = '';
  try {
    host = new URL(String(req.query.redirect_uri)).host;
  } catch {
    /* checked above */
  }
  return { ok: !c.error, error: c.error || null, name: c.client?.name || '', host, allowed: !!acc.perks.aiConnect, plan: acc.planName, email: req.user.email };
}));

aiUserRoutes.post('/ai/oauth/approve', ah(async (req) => {
  const q = req.body || {};
  const c = await checkAuthorize(q);
  if (c.error) throw Object.assign(new Error(c.error), { status: 400 });
  const back = new URL(String(q.redirect_uri));
  if (q.state) back.searchParams.set('state', String(q.state));
  back.searchParams.set('iss', baseUrl(req));
  if (q.deny) {
    back.searchParams.set('error', 'access_denied');
    return { redirect: back.toString() };
  }
  await requirePerk(req.ws, 'aiConnect');
  // one connection per user and app: connecting again replaces it
  const old = await col('aigrants').findOneAndDelete({ userId: req.user._id, clientId: c.client._id });
  if (old) await col('aitokens').deleteMany({ grantId: old._id });
  const grant = { _id: rand(12), userId: req.user._id, clientId: c.client._id, clientName: c.client.name, createdAt: new Date(), lastUsed: null };
  await col('aigrants').insertOne(grant);
  const code = rand();
  await col('aicodes').insertOne({
    _id: sha(code), grantId: grant._id, clientId: c.client._id, redirectUri: String(q.redirect_uri), challenge: String(q.code_challenge),
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });
  await log('info', `AI Connect: ${req.user.email} connected "${c.client.name}"`);
  back.searchParams.set('code', code);
  return { redirect: back.toString() };
}));
