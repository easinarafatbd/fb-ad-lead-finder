// Three screens: the landing page (anyone), a business's own page /b/<slug> (anyone — the shareable card), and the
// full map (signed in, email confirmed).
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import Landing from './pages/Landing';
import BusinessPage from './pages/BusinessPage';
import DistrictPage from './pages/DistrictPage';
import AppPage from './pages/AppPage';
import AuthModal from './components/AuthModal';
import { api } from './lib/util';

const MapApp = lazy(() => import('./pages/MapApp'));

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = still checking
  const [auth, setAuth] = useState(null); // 'signup' | 'login' | 'verify' | null
  const [prefill, setPrefill] = useState('');
  // back from "Continue with Google" (server: geo/googleLogin.js): ?google=1 logged in, ?google=0&error=… show the reason
  const [googleErr, setGoogleErr] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.has('google')) return '';
    window.history.replaceState(null, '', window.location.pathname);
    return q.get('google') === '0' ? q.get('error') || 'Google sign-in did not work — please try again.' : '';
  });
  useEffect(() => {
    if (googleErr) setAuth('login');
  }, [googleErr]);
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    api('/auth/me')
      .then(setMe)
      .catch(() => setMe(null));
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = (to) => {
    window.history.pushState({}, '', to);
    setPath(to);
    window.scrollTo(0, 0);
  };
  const ready = me && me.user?.emailVerified;
  // where "Open the map" leads: /map, or /map?signal=… from a signal card — kept through the sign-up
  const target = useRef('/map');
  // "Open the map": straight in when signed in, else sign up first (with the email typed on the page, if any)
  const openMap = (email, to = '/map') => {
    target.current = /^\/map(\?[a-zA-Z0-9=&]*)?$/.test(to) ? to : '/map';
    if (ready) return go(target.current);
    if (typeof email === 'string') setPrefill(email);
    setAuth(me && !me.user?.emailVerified ? 'verify' : 'signup');
  };
  const onAuthed = (m) => {
    setMe(m);
    if (m.user?.emailVerified) {
      setAuth(null);
      go(target.current);
    } else setAuth('verify');
  };
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setMe(null);
    go('/');
  };

  const biz = path.match(/^\/b\/([a-z0-9-]{3,80})$/);
  const dist = path.match(/^\/d\/([a-z0-9-]{2,40})$/);
  let screen;
  if (path.startsWith('/map') && ready) {
    screen = (
      <Suspense fallback={<div className="grid h-screen place-items-center bg-ink-50 text-brand-700">Loading the map…</div>}>
        <MapApp me={me} onHome={() => go('/')} onLogout={logout} go={go} />
      </Suspense>
    );
  } else if (path === '/app') {
    screen = <AppPage go={go} />;
  } else if (dist) {
    screen = <DistrictPage slug={dist[1]} me={me} go={go} onOpenMap={openMap} onLogin={() => setAuth('login')} />;
  } else if (biz) {
    screen = <BusinessPage slug={biz[1]} me={me} go={go} onOpenMap={openMap} onLogin={() => setAuth('login')} />;
  } else {
    screen = <Landing me={me} go={go} onOpenMap={openMap} onLogin={() => setAuth('login')} onLogout={logout} />;
  }

  return (
    <>
      {screen}
      {auth && (
        <AuthModal
          mode={auth} setMode={setAuth} me={me} prefill={prefill} initialErr={googleErr} onAuthed={onAuthed} onClose={() => {
            setAuth(null);
            setGoogleErr('');
          }}
        />
      )}
    </>
  );
}
