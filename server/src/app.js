// The Express app: dashboard (static) + API.
//   /api/worker/*  the Chrome extension — WORKER_KEY
//   /api/auth/*    login / logout / me
//   /api/admin/*   admins only
//   /api/*         logged-in users, limited to their own workspace
import { allDistricts, districtInfo, profileBySlug, publicMapRoutes, userMapRoutes } from './geo/publicMap.js';
import { connectCallbackRoutes, connectRoutes } from './geo/mapConnect.js';
import { googleRoutes } from './geo/googleLogin.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { col, connect, log } from './db.js';
import { authRoutes, loadUser, requireAdmin, requireUser, requireVerified, requireWorker, sameOrigin } from './auth.js';
import routes from './routes.js';
import projectRoutes from './projectRoutes.js';
import adCheckRoutes from './adCheckRoutes.js';
import commentRoutes from './commentRoutes.js';
import pluginRoutes from './plugins.js';
import googleAdsRoutes from './googleAds.js';
import adminRoutes from './admin.js';
import workerRoutes from './worker.js';
import { touchPc } from './pcs.js';
import { cachedLlms } from './llms.js';
import { publicRoutes, userRoutes as billingUserRoutes } from './billingRoutes.js';
import { aiPublicRoutes, aiUserRoutes } from './aiConnect.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Which extension versions are doing the work (several PCs can run one) — each version's last contact,
// written at most every 20 s per version.
const lastWorkerWrite = new Map();
function rememberWorker(req, _res, next) {
  const version = String(req.get('x-ext-version') || 'old').slice(0, 20).replace(/[^0-9A-Za-z.-]/g, '') || 'old';
  req.pcId = touchPc(req, version); // which computer (pcs.js)
  if (Date.now() - (lastWorkerWrite.get(version) || 0) > 20000) {
    lastWorkerWrite.set(version, Date.now());
    const at = new Date();
    const key = version.replace(/\./g, '_');
    // where it runs: this server's own PC (localhost) or another PC over the internet (through the tunnel)
    const via = req.get('cf-connecting-ip') ? `internet (${req.get('host') || 'domain'})` : 'this PC (localhost)';
    // which computer: its internet address and browser — to find the PC that runs a search nobody sees
    const ip = String(req.get('cf-connecting-ip') || req.ip || '').slice(0, 60);
    const ua = String(req.get('user-agent') || '').slice(0, 200);
    col('settings')
      .updateOne({ _id: 'worker' }, { $set: { version, at, [`seen.${key}`]: at, [`via.${key}`]: via, [`ip.${key}`]: ip, [`ua.${key}`]: ua } }, { upsert: true })
      .catch(() => {});
  }
  next();
}

const dbReady = (_req, res, next) =>
  connect().then(
    () => next(),
    (e) => {
      log('error', `Database: ${e.message}`);
      res.status(503).json({ error: 'The database is not reachable right now. Try again in a minute.' });
    },
  );

// the public map site (map.specter.monster; map.localhost for a local preview) — mapsite/
const isMapHost = (req) => /^map\./i.test(req.hostname || '');

function securityHeaders(req, res, next) {
  const map = isMapHost(req);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // HTTPS only from now on (the sites are reached through Cloudflare, always over https)
  if (req.secure || req.get('x-forwarded-proto') === 'https' || req.get('cf-visitor')?.includes('https')) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  // the map site's "near me" asks for the visitor's location (only after they press it)
  res.setHeader('Permissions-Policy', `camera=(), microphone=(), geolocation=${map ? '(self)' : '()'}`);
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      // the map site draws OpenFreeMap tiles (free, no key) and runs the map in a web worker
      map ? "connect-src 'self' https://tiles.openfreemap.org" : "connect-src 'self'",
      ...(map ? ["worker-src 'self' blob:", "child-src blob:"] : []),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  );
  next();
}

// A saved workbook can be hundreds of MB once unpacked. Only a logged-in user may send one, and only a few are
// unpacked at the same time (the others wait their turn) — so a burst of big saves can't run the server out of memory.
// per web process (3 of them): one big workbook unpacked at a time each — at most ~3 × 400 MB in the 6 GB container
const SHEET_SAVES_AT_ONCE = 1;
const SHEET_SAVES_WAITING = 50;
function sheetSaveGate() {
  let running = 0;
  const waiting = [];
  const done = () => {
    running--;
    const next = waiting.shift();
    if (next) next();
  };
  return (req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method)) return next();
    const go = () => {
      // the browser gave up while waiting: no turn taken, the next one goes
      if (res.destroyed || req.socket?.destroyed) {
        const after = waiting.shift();
        if (after) after();
        return;
      }
      running++;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        done();
      };
      res.on('finish', release);
      res.on('close', release);
      next();
    };
    if (running < SHEET_SAVES_AT_ONCE) return go();
    if (waiting.length >= SHEET_SAVES_WAITING) return res.status(503).json({ error: 'The server is busy saving sheets. Try again in a minute.' });
    waiting.push(go);
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // requests arrive through Cloudflare Tunnel (a container on the private Docker network) or the local port
  app.set('trust proxy', 'loopback, uniquelocal');
  app.use(securityHeaders);
  // big bodies only where they are needed: a saved workbook and the ads the extension sends
  // a workbook has no size limit: the browser sends it gzipped, this is the size once unpacked
  // the login is checked BEFORE the big body is read (a stranger can't make the server unpack 400 MB)
  app.use('/api/sheets', dbReady, loadUser, sameOrigin, requireUser, requireVerified, sheetSaveGate(), express.json({ limit: '400mb' }));
  // an uploaded file of Page links (Paste links → Upload file, linkDrip.js): up to 100,000 links
  app.use('/api/links/drip', dbReady, loadUser, sameOrigin, requireUser, requireVerified, express.json({ limit: '25mb' }));
  app.use(['/api/worker', '/api/dev'], express.json({ limit: '25mb' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get(['/apps-script.gs', '/api/apps-script.gs'], (_req, res) =>
    res.type('text/plain').sendFile(path.join(here, '..', '..', 'apps-script', 'Code.gs')),
  );

  // website analytics (Umami, its own container — docker-compose.yml): the map site loads the script and sends page
  // views through here, so the browser only ever talks to our own address (the CSP stays 'self', no ad-blocker lists)
  const UMAMI = process.env.UMAMI_URL || 'http://fb-leads-umami:3000';
  app.get('/stats/script.js', async (req, res) => {
    if (!isMapHost(req) || !process.env.UMAMI_WEBSITE_ID) return res.status(404).end();
    try {
      const r = await fetch(`${UMAMI}/script.js`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return res.status(502).end();
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.type('application/javascript').send(Buffer.from(await r.arrayBuffer()));
    } catch {
      res.status(502).end();
    }
  });
  app.post('/stats/api/send', async (req, res) => {
    if (!isMapHost(req) || !process.env.UMAMI_WEBSITE_ID) return res.status(404).end();
    // only our own site's events
    if (req.body?.payload?.website !== process.env.UMAMI_WEBSITE_ID) return res.status(400).end();
    try {
      const r = await fetch(`${UMAMI}/api/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': String(req.get('user-agent') || ''), 'x-client-ip': req.get('cf-connecting-ip') || req.ip || '' },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(5000),
      });
      res.status(r.status).type('text/plain').send(await r.text());
    } catch {
      res.status(502).end();
    }
  });

  // the Android app (BD Ad Map): the newest APK from ./releases (outside git, mounted read-only — docker-compose.yml),
  // on both sites; /api/app-info says whether there is one, its size and version
  const releases = path.join(here, '..', '..', 'releases');
  const apkFile = path.join(releases, 'bd-ad-map.apk');
  app.get(['/download/bd-ad-map.apk', '/download/android'], (req, res, next) => {
    fs.stat(apkFile, (e, st) => {
      if (e) return res.status(404).type('text/plain').send('The app is not available yet.');
      log('info', `App download (${req.get('cf-connecting-ip') || req.ip})`).catch(() => {});
      res.removeHeader('Content-Security-Policy');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="BD-Ad-Map.apk"');
      res.setHeader('Content-Length', st.size);
      fs.createReadStream(apkFile).on('error', next).pipe(res);
    });
  });
  app.get('/api/app-info', (_req, res) => {
    fs.stat(apkFile, (e, st) => {
      let version = '';
      try {
        version = JSON.parse(fs.readFileSync(path.join(releases, 'app.json'), 'utf8')).version || '';
      } catch {
        /* no version file */
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(e ? { available: false } : { available: true, size: st.size, updatedAt: st.mtime, version, url: '/download/bd-ad-map.apk' });
    });
  });

  // the map site's own robots.txt and sitemap (its home and the 64 district pages; business pages stay out)
  app.get(['/robots.txt', '/sitemap.xml'], (req, res, next) => {
    if (!isMapHost(req)) return next();
    const base = `https://${req.get('host')}`;
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (req.path === '/robots.txt') return res.type('text/plain; charset=utf-8').send(`User-agent: *\nAllow: /\nDisallow: /map\nDisallow: /b/\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`);
    dbReady(req, res, async () => {
      try {
        const day = new Date().toISOString().slice(0, 10);
        const urls = [`${base}/`, ...(await allDistricts()).filter((d) => d.pages > 0).map((d) => `${base}/d/${d.slug}`)];
        res.type('application/xml; charset=utf-8').send(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>`).join('\n')}\n</urlset>\n`,
        );
      } catch (e) {
        next(e);
      }
    });
  });

  // SEO files: handle both with and without trailing slash so Google Search Console never hits the SPA fallback
  const distDir = path.join(here, '..', '..', 'dashboard', 'dist');
  app.get(['/sitemap.xml', '/sitemap.xml/', '/sitemap_index.xml', '/sitemap-index.xml'], (req, res) => {
    log('info', `Sitemap XML requested by ${req.get('user-agent') || 'unknown'} (${req.get('cf-connecting-ip') || req.ip})`).catch(() => {});
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('X-Frame-Options');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.sendFile(path.join(distDir, 'sitemap.xml'));
  });
  app.get(['/sitemap.txt', '/sitemap.txt/'], (req, res) => {
    log('info', `Sitemap TXT requested by ${req.get('user-agent') || 'unknown'} (${req.get('cf-connecting-ip') || req.ip})`).catch(() => {});
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('X-Frame-Options');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.sendFile(path.join(distDir, 'sitemap.txt'));
  });
  app.get(['/robots.txt', '/robots.txt/'], (_req, res) => {
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('X-Frame-Options');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.sendFile(path.join(distDir, 'robots.txt'));
  });

  // the site explained for AI assistants and AI search (llms.js) — live plans and prices
  app.get(['/llms.txt', '/llms-full.txt'], dbReady, async (req, res, next) => {
    try {
      const text = await cachedLlms(req.path === '/llms-full.txt');
      res.removeHeader('Content-Security-Policy');
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.type('text/markdown; charset=utf-8').send(text);
    } catch (e) {
      next(e);
    }
  });

  // the Chrome extension
  app.use('/api/worker', requireWorker, dbReady, rememberWorker, workerRoutes);

  // anybody: the plans for the pricing page, payment webhooks
  app.use('/api/public', dbReady, publicRoutes);
  // AI Connect (aiConnect.js): the MCP endpoint and its OAuth — Bearer tokens, not the login cookie
  app.use(aiPublicRoutes);
  // the public map: a teaser for anyone, and "remove my business" requests (geo/publicMap.js)
  app.use('/api', dbReady, publicMapRoutes);
  app.use('/api', dbReady, connectCallbackRoutes); // Facebook / LinkedIn send the visitor back here (geo/mapConnect.js)
  app.use('/api', dbReady, googleRoutes); // Continue with Google: log in / sign up (geo/googleLogin.js)

  // people
  app.use('/api', dbReady, loadUser, sameOrigin);
  app.use('/api', authRoutes);
  app.use('/api', requireUser);
  app.use('/api', requireVerified); // a new account: only the code page until the email is confirmed
  app.use('/api', userMapRoutes); // the public map's data: signed-in visitors, contacts masked until opened
  app.use('/api', connectRoutes); // the public map: connect Facebook / LinkedIn for free credits
  app.use('/api/admin', requireAdmin, adminRoutes);
  app.use('/api', billingUserRoutes);
  app.use('/api', aiUserRoutes);
  // reads comments with the team's own Facebook account — the team only
  app.use('/api/comments', requireAdmin, commentRoutes);
  app.use('/api', adCheckRoutes); // is a page running ads now (adCheck.js)
  app.use('/api', pluginRoutes); // the Plugins page and the admin's plugin switches (plugins.js)
  app.use('/api', googleAdsRoutes); // Google Ads Leads plugin (googleAds.js)
  app.use('/api', routes);
  app.use('/api', projectRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.type === 'entity.too.large' ? 413 : err.type === 'entity.parse.failed' ? 400 : 500);
    if (status >= 500) log('error', err.stack || err.message);
    if (res.headersSent) return res.destroy(); // a download that broke halfway — end it, don't leave it hanging
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server. It has been logged.' : err.message });
  });

  // the public map site on its own address: its own build, its own pages
  const mapDist = path.join(here, '..', '..', 'mapsite', 'dist');
  const mapStatic = express.static(mapDist, {
    index: false,
    maxAge: '1h',
    setHeaders: (res, p) => {
      if (/[\\/]assets[\\/]/.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });
  // a business's own page: the page's HTML gets that business's link preview (Facebook / WhatsApp read these tags)
  const htmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // the map site's index.html with one page's own title, description, link preview and (for crawlers) its text
  // the map site's index.html, with the analytics script when Umami is set up (.env UMAMI_WEBSITE_ID)
  const mapIndex = () => {
    const html = fs.readFileSync(path.join(mapDist, 'index.html'), 'utf8');
    const id = String(process.env.UMAMI_WEBSITE_ID || '').replace(/[^a-f0-9-]/gi, '');
    return id ? html.replace('</head>', `<script defer src="/stats/script.js" data-website-id="${id}" data-host-url="/stats" data-do-not-track="true"></script></head>`) : html;
  };
  const mapPage = ({ title, desc, image, w, h, url, noindex, body }) => {
    const html = mapIndex();
    const tags = [
      ['og:title', title], ['og:description', desc], ['og:image', image], ['og:image:width', w], ['og:image:height', h], ['og:url', url], ['og:type', 'website'],
    ].map(([k, v]) => `<meta property="${k}" content="${htmlEsc(v)}" />`).join('');
    return html
      .replace(/<title>[^<]*<\/title>/, `<title>${htmlEsc(title)}</title>`)
      .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${htmlEsc(desc)}" />`)
      .replace(/<meta property="og:[^>]*>/g, '')
      .replace('</head>', `${tags}<meta name="twitter:image" content="${htmlEsc(image)}" /><link rel="canonical" href="${htmlEsc(url)}" />${noindex ? '<meta name="robots" content="noindex, follow" />' : ''}</head>`)
      .replace('<div id="root"></div>', `<div id="root">${body || ''}</div>`);
  };
  app.get(/^\/b\/([a-z0-9-]{3,80})$/, (req, res, next) => {
    if (!isMapHost(req)) return next();
    dbReady(req, res, async () => {
      try {
        const p = await profileBySlug(req.params[0]);
        if (!p) return res.status(404).type('html').send(mapIndex());
        const base = `https://${req.get('host')}`;
        const out = mapPage({
          title: `${p.name} is on BD Live Ad Map`,
          desc: `${p.category} in ${p.place} · ${p.ads} ads · #${p.rankDistrict} advertiser in ${p.district}. See every business advertising on Facebook in Bangladesh.`,
          image: `${base}/api/map/card/${p.slug}.png?size=og`, w: '1200', h: '630', url: `${base}/b/${p.slug}`,
          noindex: true, // a business's page is for sharing, not for search results
        });
        res.setHeader('Cache-Control', 'no-cache');
        res.type('html').send(out);
      } catch (e) {
        next(e);
      }
    });
  });
  // a district's page: full text in the HTML for search engines, the district poster as its link preview
  app.get(/^\/d\/([a-z0-9-]{2,40})$/, (req, res, next) => {
    if (!isMapHost(req)) return next();
    dbReady(req, res, async () => {
      try {
        const d = await districtInfo(req.params[0]);
        if (!d) return res.status(404).type('html').send(mapIndex());
        const base = `https://${req.get('host')}`;
        const n = d.pages.toLocaleString('en-US');
        const noSite = Math.round(((d.sig.noWebsite || 0) / Math.max(1, d.pages)) * 100);
        const cats = d.top.slice(0, 3).map(([c]) => c);
        const title = `${n} businesses in ${d.en} advertising on Facebook — BD Live Ad Map`;
        const desc = `${n} businesses in ${d.en} (${d.division}) are running Facebook ads${cats.length ? `, most in ${cats.join(', ')}` : ''}. ${noSite}% have no website. Live data for agencies, freelancers and marketers.`;
        const li = (a) => a.map((x) => `<li>${x}</li>`).join('');
        const body = `<main style="max-width:760px;margin:40px auto;padding:0 16px;font-family:Inter,sans-serif;color:#0F172A">
<h1>${htmlEsc(n)} businesses in ${htmlEsc(d.en)} are advertising on Facebook</h1>
<p>${htmlEsc(desc)}</p>
<h2>What ${htmlEsc(d.en)} advertises</h2><ul>${li(d.top.slice(0, 8).map(([c, k]) => `${htmlEsc(c)}: ${k.toLocaleString('en-US')}`))}</ul>
<h2>Busiest areas in ${htmlEsc(d.en)}</h2><ul>${li(d.areas.map(([a, k]) => `${htmlEsc(a)}: ${k.toLocaleString('en-US')}`))}</ul>
<h2>More districts in ${htmlEsc(d.division)} division</h2><ul>${li(d.near.map((x) => `<a href="/d/${x.slug}">${htmlEsc(x.en)}</a>`))}</ul>
<p><a href="/">See the live map of Bangladesh</a></p></main>`;
        const out = mapPage({ title, desc, image: `${base}/api/map/poster.png?district=${d.slug}`, w: '1080', h: '1080', url: `${base}/d/${d.slug}`, body });
        res.setHeader('Cache-Control', 'no-cache');
        res.type('html').send(out);
      } catch (e) {
        next(e);
      }
    });
  });
  app.use((req, res, next) => {
    if (!isMapHost(req) || req.path.startsWith('/api')) return next();
    mapStatic(req, res, () => {
      if (req.method !== 'GET') return next();
      res.setHeader('Cache-Control', 'no-cache');
      try {
        res.type('html').send(mapIndex());
      } catch {
        next();
      }
    });
  });

  // the built dashboard
  const dist = path.join(here, '..', '..', 'dashboard', 'dist');
  app.use(
    express.static(dist, {
      index: false,
      maxAge: '1h',
      setHeaders: (res, p) => {
        if (/[\\/]assets[\\/]/.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else if (/[\\/]sw\.js$/.test(p)) res.setHeader('Cache-Control', 'no-cache'); // the push service worker updates at once
        else if (/[\\/]downloads[\\/]/.test(p)) res.setHeader('Cache-Control', 'no-cache'); // always the latest extension
        else if (/[\\/]sitemap\.xml$/i.test(p)) res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        else if (/[\\/]robots\.txt$/i.test(p)) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        else if (/[\\/]site\.webmanifest$/i.test(p)) res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      },
    }),
  );
  // public pages were pre-rendered at build time (dashboard/scripts/prerender.mjs → dist/_pre/<page>.html):
  // they go out as full HTML for search engines and first visits; the app's own pages get the empty shell
  const preFile = (p) => {
    const clean = p.replace(/\/+$/, '') || '/';
    if (!/^\/[a-z0-9\-/]*$/.test(clean) || clean.includes('..')) return null;
    const file = path.join(dist, '_pre', clean === '/' ? 'index.html' : `${clean.slice(1)}.html`);
    return fs.existsSync(file) ? file : null;
  };
  app.get(/^(?!\/api).*/, (req, res) => {
    const pre = preFile(req.path);
    // "/pricing/" → "/pricing": one address per page for search engines
    if (pre && req.path.length > 1 && req.path.endsWith('/')) return res.redirect(301, req.path.replace(/\/+$/, '') + (req.url.slice(req.path.length) || ''));
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(pre || path.join(dist, 'index.html'));
  });
  return app;
}
