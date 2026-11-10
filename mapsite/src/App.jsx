// Two screens: the landing page (anyone) and the full map (signed in, email confirmed).
import { lazy, Suspense, useEffect, useState } from 'react';
import Landing from './pages/Landing';
import AuthModal from './components/AuthModal';
import { api } from './lib/util';

const MapApp = lazy(() => import('./pages/MapApp'));

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = still checking
  const [auth, setAuth] = useState(null); // 'signup' | 'login' | 'verify' | null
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
  // "Open the map": straight in when signed in, else sign up first
  const openMap = () => (ready ? go('/map') : setAuth(me && !me.user?.emailVerified ? 'verify' : 'signup'));

  const onAuthed = (m) => {
    setMe(m);
    if (m.user?.emailVerified) {
      setAuth(null);
      go('/map');
    } else setAuth('verify');
  };

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setMe(null);
    go('/');
  };

  return (
    <>
      {path.startsWith('/map') && ready ? (
        <Suspense fallback={<div className="grid h-screen place-items-center bg-night-900 text-brand-200">ম্যাপ লোড হচ্ছে…</div>}>
          <MapApp me={me} onHome={() => go('/')} onLogout={logout} />
        </Suspense>
      ) : (
        <Landing me={me} onOpenMap={openMap} onLogin={() => setAuth('login')} onLogout={logout} />
      )}
      {auth && <AuthModal mode={auth} setMode={setAuth} me={me} onAuthed={onAuthed} onClose={() => setAuth(null)} />}
    </>
  );
}
