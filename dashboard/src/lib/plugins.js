// The plugins the dashboard knows (server: server/src/plugins.js). An account's plugins that are on come with
// /auth/me (me.plugins); each one gets its own menu item (a dropdown when it has several pages) and pages.
import { lazy } from 'react';
import { FolderOpen, Globe, LayoutDashboard, Search, Users } from 'lucide-react';

const gaDashboard = lazy(() => import('../pages/googleAds/GaDashboard'));
const gaSearch = lazy(() => import('../pages/googleAds/GaSearch'));
const gaLeads = lazy(() => import('../pages/googleAds/GaLeads'));
const gaSheet = lazy(() => import('../pages/googleAds/GaSheet'));
const gaProjects = lazy(() => import('../pages/googleAds/GaProjects'));

export const PLUGINS = {
  googleAds: {
    label: 'Google Ads',
    path: '/google-ads',
    icon: Globe,
    // the menu's sub-items
    children: [
      { to: '/google-ads', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/google-ads/search', label: 'Search', icon: Search },
      { to: '/google-ads/leads', label: 'Leads', icon: Users },
      { to: '/google-ads/projects', label: 'Projects', icon: FolderOpen },
    ],
    // the pages (paths without the leading /)
    routes: [
      ['google-ads', gaDashboard],
      ['google-ads/search', gaSearch],
      ['google-ads/search/:id', gaSearch],
      ['google-ads/leads', gaLeads],
      ['google-ads/sheet', gaSheet],
      ['google-ads/projects', gaProjects],
      ['google-ads/projects/:id', gaProjects],
      ['google-ads/projects/:id/f/:folder', gaProjects],
    ],
  },
};

/** The plugins this account has on, in a fixed order. */
export const activePlugins = (me) => Object.keys(PLUGINS).filter((id) => (me?.plugins || []).includes(id)).map((id) => ({ id, ...PLUGINS[id] }));
