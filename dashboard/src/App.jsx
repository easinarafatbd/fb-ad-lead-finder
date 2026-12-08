// The app: every route, the login check and the error guard. main.jsx starts it in the browser.
import { Component, StrictMode, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { Toaster } from 'sonner';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import Explorer from './pages/Explorer';
import Insights from './pages/Insights';
import Searches from './pages/Searches';
import PasteLinks from './pages/PasteLinks';
import PostComments from './pages/PostComments';
import Leads from './pages/Leads';
import Settings from './pages/Settings';
import Billing from './pages/Billing';
import ConnectExtension from './pages/ConnectExtension';
import AiConnect from './pages/AiConnect';
import AiAuthorize from './pages/AiAuthorize';
import VerifyEmail from './pages/VerifyEmail';
import Logs from './pages/Logs';
import Users from './pages/Users';
import AdminOverview from './pages/admin/AdminOverview';
import AdminAccount from './pages/admin/AdminAccount';
import AdminLive from './pages/admin/AdminLive';
import AdminOrders from './pages/admin/AdminOrders';
import AdminPlans from './pages/admin/AdminPlans';
import AdminNotices from './pages/admin/AdminNotices';
import AdminPlugins from './pages/admin/AdminPlugins';
import Plugins from './pages/Plugins';
import AdTracker from './pages/AdTracker';
import { PLUGINS } from './lib/plugins';
// the 3D map library is big: only admins who open the Market Map download it
const MarketMap = lazy(() => import('./pages/admin/MarketMap'));
import AdminMapUsers from './pages/admin/AdminMapUsers';
import { AuthError, api } from './lib/api';
import { AuthCtx } from './lib/auth';
import { Skeleton } from './components/ui';
import PricingPage from './marketing/Pricing';
import { ContactPage, RefundPage, TermsPage } from './marketing/Legal';
import { SITE, canonicalOf, pageFor } from './marketing/seo';

// the spreadsheet editor is heavy — load it only when a sheet is opened
const SheetView = lazy(() => import('./pages/SheetView'));

// the browser tab's name per app page ("Leads · FB Lead Finder"), so open tabs can be told apart
const APP_TITLES = [
  ['/admin/live', 'Live activity · Admin'], ['/admin/map-users', 'Site visitors · Admin'], ['/admin/map', 'Market map · Admin'], ['/admin/accounts', 'Account · Admin'],
  ['/admin/users', 'Customers · Admin'], ['/admin/orders', 'Orders · Admin'], ['/admin/plans', 'Plans & prices · Admin'], ['/admin/logs', 'Server logs · Admin'],
  ['/admin/notices', 'Notices · Admin'], ['/admin', 'Overview · Admin'], ['/dashboard', 'Home'], ['/projects', 'Projects'], ['/search', 'Searches'],
  ['/links', 'Paste links'], ['/comments', 'Post comments'], ['/leads/insights', 'Ad insights'], ['/leads', 'Leads'], ['/settings', 'Settings'],
  ['/billing', 'Billing'], ['/connect-extension', 'Extension'], ['/ai-connect', 'AI Connect'],
  ['/admin/plugins', 'Plugins · Admin'], ['/plugins', 'Plugins'], ['/ad-tracker', 'Ad Tracker'], ['/google-ads', 'Google Ads Leads'],
];
const appTitle = (path) => `${APP_TITLES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] || 'Dashboard'} · FB Lead Finder`;

/** A new page opens at the top (Back / Forward keep where you were). */
function ScrollToTop() {
  const { pathname } = useLocation();
  const nav = useNavigationType();
  useEffect(() => {
    if (nav !== 'POP') window.scrollTo(0, 0);
  }, [pathname, nav]);
  return null;
}

function SeoTracker() {
  const { pathname } = useLocation();
  useEffect(() => {
    const pub = pageFor(pathname);
    document.title = pub ? pub.title : appTitle(pathname);
    const set = (sel, attr, v) => document.querySelector(sel)?.setAttribute(attr, v);
    set('#canonical-link', 'href', pub ? canonicalOf(pathname) : SITE + pathname);
    if (pub) {
      set('meta[name="description"]', 'content', pub.description);
      set('meta[property="og:title"]', 'content', pub.title);
      set('meta[property="og:description"]', 'content', pub.description);
      set('meta[property="og:url"]', 'content', canonicalOf(pathname));
    }
    set('meta[name="robots"]', 'content', pub && pub.index !== false ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' : 'noindex, nofollow');
  }, [pathname]);
  return null;
}

/** Pages behind the login: a visitor goes to /login and comes back afterwards. */
function NeedLogin() {
  const loc = useLocation();
  return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
}

// the last logged-in user, remembered in this browser: after a refresh the app is drawn at once from it, and
// /auth/me checks the login in the background (the server still checks every request — this only draws the page)
const ME_KEY = 'fblf_me';
const cachedMe = () => {
  try {
    return JSON.parse(localStorage.getItem(ME_KEY) || 'null') || undefined;
  } catch {
    return undefined;
  }
};
const rememberMe = (me) => {
  try {
    if (me) localStorage.setItem(ME_KEY, JSON.stringify(me));
    else localStorage.removeItem(ME_KEY);
  } catch {
    /* private window: nothing remembered */
  }
};

function App() {
  const [me, setMeState] = useState(cachedMe); // undefined = checking, null = logged out
  const setMe = useCallback((value) => {
    setMeState(value);
    rememberMe(value);
  }, []);
  const { pathname } = useLocation();

  useEffect(() => {
    api('/auth/me').then(setMe, (e) => (e instanceof AuthError || /log in/i.test(e?.message || '') ? setMe(null) : setMeState((m) => (m === undefined ? null : m))));
    const out = () => setMe(null);
    window.addEventListener('fblf:logout', out);
    return () => window.removeEventListener('fblf:logout', out);
  }, [setMe]);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setMe(null);
  }, [setMe]);
  const refreshMe = useCallback(() => api('/auth/me').then(setMe, () => {}), [setMe]);

  // a public page (home, pricing, login …) does not wait for the login check: it was pre-rendered as plain
  // HTML and is shown at once; it only changes a button when the check says the visitor is logged in
  if (me === undefined && !pageFor(pathname)) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-8">
        <Skeleton className="h-40 w-full max-w-md" />
      </div>
    );
  }
  const admin = me?.user.role === 'admin';
  // no way into the app before the email is confirmed with the code
  const app = !me ? <NeedLogin /> : me.user.emailVerified === false ? <Navigate to="/verify-email" replace /> : <Layout />;
  return (
    <AuthCtx.Provider value={{ me, setMe, logout, refreshMe }}>
      <Routes>
        {/* public: the home page with prices, and the account pages */}
        <Route path="/" element={<Landing />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/refund" element={<RefundPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<Auth mode="login" onLogin={setMe} />} />
        <Route path="/signup" element={<Auth mode="signup" onLogin={setMe} />} />
        <Route path="/forgot" element={<Auth mode="forgot" onLogin={setMe} />} />
        <Route path="/reset-password" element={<Auth mode="reset" onLogin={setMe} />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        {/* an AI app asks to connect (OAuth): its own page, without the sidebar */}
        <Route path="/ai/authorize" element={!me ? <NeedLogin /> : me.user.emailVerified === false ? <Navigate to="/verify-email" replace /> : <AiAuthorize />} />

        {/* the app */}
        <Route element={app}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="projects" element={<Explorer />} />
          <Route path="projects/:pid" element={<Explorer />} />
          <Route path="projects/:pid/insights" element={<Insights />} />
          <Route path="projects/:pid/f/:fid" element={<Explorer />} />
          <Route
            path="projects/:pid/s/:sid"
            element={
              <Suspense fallback={<div className="p-8"><Skeleton className="h-[70vh]" /></div>}>
                <SheetView />
              </Suspense>
            }
          />
          <Route path="search" element={<Searches />} />
          <Route path="links" element={<PasteLinks />} />
          {admin && <Route path="comments" element={<PostComments />} />}
          <Route path="leads" element={<Leads />} />
          <Route path="leads/insights" element={<Insights scope="leads" />} />
          <Route path="settings" element={<Settings />} />
          <Route path="billing" element={<Billing />} />
          <Route path="connect-extension" element={<ConnectExtension />} />
          <Route path="ai-connect" element={<AiConnect />} />
          {admin && <Route path="ad-tracker" element={<AdTracker />} />}
          <Route path="plugins" element={<Plugins />} />
          {/* each plugin that is on: its own page (lib/plugins.js); one that is off sends you to Plugins */}
          {Object.entries(PLUGINS).flatMap(([id, p]) =>
            p.routes.map(([path, Page]) => (
              <Route
                key={path}
                path={path}
                element={
                  // an older saved login has no plugin list yet: wait for /auth/me instead of sending you away
                  !me?.plugins ? <Skeleton className="h-[60vh]" /> : me.plugins.includes(id) ? <Suspense fallback={<div className="p-8"><Skeleton className="h-[60vh]" /></div>}><Page /></Suspense> : <Navigate to="/plugins" replace />
                }
              />
            )),
          )}

          {/* the admin panel — the team only */}
          {admin && <Route path="admin" element={<AdminOverview />} />}
          {admin && <Route path="admin/live" element={<AdminLive />} />}
          {admin && <Route path="admin/map" element={<Suspense fallback={null}><MarketMap /></Suspense>} />}
          {admin && <Route path="admin/map-users" element={<AdminMapUsers />} />}
          {admin && <Route path="admin/accounts/:ws" element={<AdminAccount />} />}
          {admin && <Route path="admin/users" element={<Users />} />}
          {admin && <Route path="admin/orders" element={<AdminOrders />} />}
          {admin && <Route path="admin/plans" element={<AdminPlans />} />}
          {admin && <Route path="admin/logs" element={<Logs />} />}
          {admin && <Route path="admin/notices" element={<AdminNotices />} />}
          {admin && <Route path="admin/plugins" element={<AdminPlugins />} />}
          {/* old addresses */}
          <Route path="users" element={<Navigate to="/admin/users" replace />} />
          <Route path="logs" element={<Navigate to="/admin/logs" replace />} />
        </Route>
        <Route path="*" element={<Navigate to={me ? '/dashboard' : '/'} replace />} />
      </Routes>
    </AuthCtx.Provider>
  );
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { retries: 0, error: null };
  }
  componentDidCatch(error) {
    if (this.state.retries < 2) {
      this.setState((s) => ({ retries: s.retries + 1, error: null }));
      return;
    }
    try {
      const key = 'fblf_err_reload';
      const now = Date.now();
      const last = Number(sessionStorage.getItem(key) || 0);
      if (now - last > 15000) {
        sessionStorage.setItem(key, String(now));
        window.location.reload();
        return;
      }
    } catch {
      /* ignore storage errors */
    }
    this.setState({ error });
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">Something interrupted this page</h1>
          <p className="max-w-md text-sm text-slate-500">{this.state.error?.message || 'A browser extension or translator modified the page.'}</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => this.setState({ retries: 0, error: null })}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try again
            </button>
            <a href="/projects" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Back to Projects
            </a>
          </div>
        </div>
      );
    }
    return <div key={this.state.retries}>{this.props.children}</div>;
  }
}

/** The whole app inside a router — the browser (main.jsx) and the build-time pre-render (prerender.jsx) both draw this. */
export function Root({ router: Router, routerProps }) {
  return (
    <StrictMode>
      <ErrorBoundary>
        <Router {...routerProps}>
          <SeoTracker />
          <ScrollToTop />
          <App />
          <Toaster position="bottom-right" richColors closeButton />
        </Router>
      </ErrorBoundary>
    </StrictMode>
  );
}
