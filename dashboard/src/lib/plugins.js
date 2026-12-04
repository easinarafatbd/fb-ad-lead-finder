// The plugins the dashboard knows (server: server/src/plugins.js). An account's plugins that are on come with
// /auth/me (me.plugins); each one gets its own menu item and page.
import { lazy } from 'react';
import { Globe } from 'lucide-react';

export const PLUGINS = {
  googleAds: { label: 'Google Ads Leads', path: '/google-ads', icon: Globe, page: lazy(() => import('../pages/GoogleAds')) },
};

/** The plugins this account has on, in a fixed order. */
export const activePlugins = (me) => Object.keys(PLUGINS).filter((id) => (me?.plugins || []).includes(id)).map((id) => ({ id, ...PLUGINS[id] }));
