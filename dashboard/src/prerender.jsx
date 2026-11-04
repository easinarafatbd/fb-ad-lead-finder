// Build-time only (scripts/prerender.mjs): draws one public page to plain HTML, exactly as the browser
// would before the login check — so search engines and first visits get the whole page at once.
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { Root } from './App';

export { PAGES, SITE, canonicalOf } from './marketing/seo';

export function render(url) {
  return renderToString(<Root router={StaticRouter} routerProps={{ location: url }} />);
}
