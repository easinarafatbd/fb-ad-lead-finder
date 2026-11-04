# FB Lead Finder — story, SEO plan and redesign direction

Market: **global, English only**. Name: **FB Lead Finder** (kept for now).

---

## 1. The story

### One line
**Your next clients are already spending money on ads. We show you who they are — and how to reach them.**

### The idea behind it
Every business that runs a Facebook or Instagram ad is telling the world three things:
it is **open for business**, it **has a budget**, and it **wants more customers right now**.
For an agency, a freelancer or a sales team, that is the best signal there is.

The Meta Ad Library shows every one of these ads, publicly. But turning it into a call list is slow:
search a keyword, open each advertiser, open their Facebook Page, look for a phone number, copy it,
paste it in a sheet… a whole afternoon for fifty leads.

FB Lead Finder does that afternoon in minutes. You type what your clients sell and pick a country.
We collect every business advertising for it, read each one's public Facebook Page, and hand you a
clean list — phone, WhatsApp, email, website, how long they have been advertising and what they are
promoting. Ready to call, ready to export.

### The story in five scenes (the homepage tells it top to bottom, as you scroll)
| # | Scene | What the visitor feels | What the page shows (animated) |
|---|-------|------------------------|--------------------------------|
| 1 | **The signal** | "Businesses with ads = businesses with money." | Ad cards from many brands floating in, each with a small "Active · 46 days" tag |
| 2 | **The old way** | "Yes, I know that pain." | A clock spinning while tabs open and copy-paste repeats — then it fades out |
| 3 | **Type a keyword** | "That's all I have to do?" | A search box typing *"skin care · United States"* |
| 4 | **The engine works** | "It's doing the work for me." | Ads stream into a funnel; pages are "read" one by one, contact chips light up |
| 5 | **Your list** | "I can call them today." | A table filling with rows, phone / WhatsApp / email chips, then an Excel / Google Sheets button |

After the story: features (bento grid) → use cases → pricing → FAQ → final call to action.

### Voice
Short sentences. Talk about the visitor's result, not our technology. No hype words ("revolutionary",
"AI-powered" unless true). **Only real numbers and no invented testimonials, logos or ratings** — fake
social proof hurts trust and can get the site penalised.

### Taglines to use across the site
- Your next clients are already advertising.
- From a keyword to a call list in minutes.
- Leads with budget, not just leads.
- Every advertiser. Every contact. One click.

---

## 2. SEO plan

### Why the site doesn't rank today
1. **One public page.** Google can only rank pages that exist — one page can win a handful of searches at most.
2. **Built in the browser (JavaScript).** Google indexes plain HTML far more reliably and quickly.
   → Every public page will be **pre-rendered to plain HTML at build time**, with its own title, description,
   canonical link, Open Graph image and structured data.
3. **No content that answers questions** people search before they buy (guides, comparisons, use cases).

### Who searches, and for what (search intent)
| Intent | Typical searches | Page that answers it |
|--------|------------------|----------------------|
| Wants a tool now | facebook ad library scraper · meta ad library scraper · facebook ads library export · facebook advertisers list | Home, Feature pages |
| Wants contacts | facebook page email extractor · facebook page phone number extractor · whatsapp number extractor from facebook pages | Feature: Page contact extractor |
| Wants clients (agency/freelancer) | how to find clients for my marketing agency · find businesses running facebook ads · leads for web design agency | Use-case pages + guides |
| Comparing tools | adspy alternative · bigspy alternative · poweradspy alternative · apollo alternative for small business | Compare pages |
| Location | businesses advertising on facebook in usa / uk / india / uae / australia / bangladesh | Country pages |
| Learning | how to use meta ad library · meta ad library api alternative · cold email to businesses running ads | Guides (blog) |

### Main keywords (one main keyword per page — never two pages chasing the same one)
- **Home:** facebook ad lead finder · find businesses running facebook ads
- **meta ad library scraper** · facebook ad library scraper · ad library export to excel
- **facebook page contact extractor** · facebook page email extractor · phone number extractor
- **facebook ads leads** · b2b leads from facebook ads · active advertisers database
- Long tail (guides): *how to find clients who run facebook ads*, *how to use the meta ad library to find leads*,
  *cold outreach script for businesses running ads*, *how to sell web design to businesses advertising on facebook*

Search volumes need a tool (Google Search Console after launch, or Ahrefs / Semrush / Google Keyword Planner);
the list above is chosen by intent and should be re-ranked once Search Console shows real impressions.

### The pages to build (all pre-rendered, all linked from the footer and from each other)
| Section | Pages |
|---------|-------|
| Core | `/` · `/pricing` · `/how-it-works` · `/login` · `/signup` |
| Features | `/features/meta-ad-library-scraper` · `/features/facebook-page-contact-extractor` · `/features/export-to-excel-google-sheets` · `/features/ad-insights` |
| Use cases | `/for/marketing-agencies` · `/for/web-designers` · `/for/freelancers` · `/for/sales-teams` · `/for/saas-companies` |
| Countries | `/countries/united-states` · `united-kingdom` · `india` · `bangladesh` · `united-arab-emirates` · `australia` · `canada` · `pakistan` (template page, each with its own example keywords) |
| Compare | `/compare/adspy-alternative` · `/compare/bigspy-alternative` · `/compare/poweradspy-alternative` · `/compare/apollo-alternative` (honest tables: what they do, what we do) |
| Guides | `/guides/how-to-use-meta-ad-library-to-find-clients` · `/guides/cold-outreach-to-businesses-running-ads` · `/guides/find-clients-for-web-design-agency` · `/guides/whatsapp-outreach-best-practices` · more over time (1–2 a week is a good rhythm) |
| Free tool | `/tools/ad-library-search-link-builder` — builds a Meta Ad Library search link with filters; free tools attract links from other sites |
| Trust | `/privacy` · `/terms` · `/about` (the story above) · `/contact` |

### On-page checklist (every page)
- One `<h1>` with the page's main keyword; `<title>` ≤ 60 characters, description ≤ 155.
- Canonical link, Open Graph + Twitter image (one generated image per page).
- Structured data: `SoftwareApplication` (home/pricing), `FAQPage` (pages with an FAQ), `Article` (guides), `BreadcrumbList` (all inner pages).
- Internal links: every page links to 3+ related pages and to sign-up.
- Images as WebP with width/height and `alt`; fonts preloaded; fast first paint (Core Web Vitals).
- Sitemap generated from the page list on every build; robots.txt keeps the app pages out of Google.

### Off-site (brings the first visitors and links — the part that is done by hand)
1. Google Search Console + Bing Webmaster Tools: verify, submit the sitemap, watch which searches appear.
2. Listings: Product Hunt launch, SaaSHub, AlternativeTo, G2, Capterra, Chrome Web Store page for the extension.
3. A 60–90 second demo video on YouTube (title = main keyword), embedded on the homepage.
4. Helpful posts (not spam) in agency / freelancer communities on Reddit, Facebook groups, Indie Hackers, LinkedIn — each pointing to a guide, not the pricing page.
5. Guest posts on marketing / agency blogs.

### Careful with
- Keep wording to "public business information"; never claim official ties to Meta, never use the Facebook logo.
- No fake reviews in structured data — Google penalises it.

---

## 3. Redesign direction (premium SaaS look)

### Look
- References: Linear, Stripe, Vercel, Raycast — calm, high-contrast, lots of space.
- **Hero:** deep navy/ink background with a soft indigo→cyan glow and a faint grid; big headline
  *"Your next clients are already advertising."*; one primary button; a **live product animation built in code**
  (not a screenshot): keyword typing → ads streaming → contacts appearing.
- Type: Plus Jakarta Sans (headlines) + Inter (text) — already loaded. Large, tight headlines; short paragraphs.
- Colour: keep indigo as the brand colour, cyan as accent, emerald for "contact found", one light and one dark theme.

### Motion (Framer Motion — already in the project)
- Scroll-driven story (the five scenes above): each scene fades/slides in as it enters the screen; numbers count up.
- Small, purposeful motion only: 200–600 ms, eased; everything respects "reduce motion" (no motion for those users).
- Hover lift on cards, shimmer on the main button, a gentle glow following the pointer in the hero.

### Pages in the redesign
1. **Home** — hero, story scenes, bento features, use cases, real counters (leads found, pages read — from the live database), pricing, FAQ, final call.
2. **Login / Sign-up / Forgot password** — split screen: form on the right, an animated product preview and one line of the story on the left; Google-style clean inputs.
3. **Pricing** — own page, plan cards, comparison table, FAQ.
4. **All SEO pages** (features, use cases, countries, compare, guides) — one shared, polished template.
5. **Inside the app** (dashboard, projects, leads, searches, settings) — the same visual language: a consistent page header, cards, empty states with illustrations, loading skeletons and subtle transitions.

### Build phases (each one deployed and checked before the next)
| Phase | What | Result |
|-------|------|--------|
| 1 | Pre-rendering + page template + SEO basics (meta per page, sitemap, structured data) | Every public page is plain HTML Google can read |
| 2 | New homepage with the animated story + new login / sign-up pages | The first impression looks premium |
| 3 | Pricing, How it works, About, Terms, Contact | Trust pages |
| 4 | Feature, use-case, country and compare pages | The pages that bring searches in |
| 5 | First 4 guides + the free Ad Library link builder | Content that answers questions and earns links |
| 6 | Polish inside the app (same design language) | The app matches the website |
