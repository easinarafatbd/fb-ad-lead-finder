// After `vite build`: writes every public page (src/marketing/seo.js) as plain HTML into dist/_pre/,
// each with its own title, description, canonical link, share tags and structured data, and writes the
// sitemap from the same list. The server sends dist/_pre/<page>.html for those addresses (server/src/app.js);
// dist/index.html stays the empty shell for the app's own pages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const ssr = await import(pathToFileURL(path.join(root, 'dist-ssr', 'prerender.js')).href);
const { PAGES, SITE, canonicalOf, render } = ssr;

const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Swap one tag in <head> (matched by a regex), or fail loudly — a silent miss would ship wrong SEO. */
function swap(html, re, tag, what) {
  if (!re.test(html)) throw new Error(`prerender: no ${what} in index.html`);
  return html.replace(re, tag);
}

fs.mkdirSync(path.join(dist, '_pre'), { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const sitemap = [];
for (const [route, page] of Object.entries(PAGES)) {
  const url = canonicalOf(route);
  let html = shell;
  html = swap(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`, 'title');
  html = swap(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(page.description)}" />`, 'description');
  html = swap(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" id="canonical-link" href="${url}" />`, 'canonical');
  html = swap(html, /<meta name="robots"[^>]*>/, `<meta name="robots" content="${page.index === false ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'}" />`, 'robots');
  html = swap(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(page.title)}" />`, 'og:title');
  html = swap(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(page.description)}" />`, 'og:description');
  html = swap(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`, 'og:url');
  html = swap(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(page.title)}" />`, 'twitter:title');
  html = swap(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(page.description)}" />`, 'twitter:description');
  // this page's structured data instead of the shell's
  const ld = page.jsonLd?.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': page.jsonLd }).replace(/</g, '\\u003c')}</script>` : '';
  html = swap(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/, ld, 'JSON-LD');
  // the page itself; the shell's no-JavaScript text (the <noscript><main> in <body>) is not needed any more —
  // the <noscript><style> in <head> stays
  html = html.replace(/<noscript>\s*<main[\s\S]*?<\/noscript>/, '');
  html = swap(html, /<div id="root"><\/div>/, `<div id="root">${render(route)}</div>`, 'root div');

  const file = route === '/' ? 'index.html' : `${route.slice(1)}.html`;
  fs.mkdirSync(path.dirname(path.join(dist, '_pre', file)), { recursive: true });
  fs.writeFileSync(path.join(dist, '_pre', file), html);
  if (page.index !== false) sitemap.push({ url, priority: page.priority || '0.5', changefreq: page.changefreq || 'monthly' });
  console.log(`prerendered ${route.padEnd(12)} → _pre/${file} (${Math.round(html.length / 1024)} KB)`);
}

fs.writeFileSync(
  path.join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
    .map((s) => `  <url>\n    <loc>${s.url}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${s.changefreq}</changefreq>\n    <priority>${s.priority}</priority>\n  </url>`)
    .join('\n')}\n  <url>\n    <loc>${SITE}/privacy.html</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>yearly</changefreq>\n    <priority>0.3</priority>\n  </url>\n</urlset>\n`,
);
fs.writeFileSync(path.join(dist, 'sitemap.txt'), [...sitemap.map((s) => s.url), `${SITE}/privacy.html`].join('\n') + '\n');
fs.rmSync(path.join(root, 'dist-ssr'), { recursive: true, force: true });
console.log(`sitemap: ${sitemap.length + 1} pages`);
