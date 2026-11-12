// Where to start: the map when signed in, the code screen when the email isn't confirmed yet, else Welcome.
import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';

export default function Start() {
  const { me } = useAuth();
  if (me?.user && me.user.emailVerified === false) return <Redirect href="/verify" />;
  return <Redirect href={me?.user ? '/map' : '/welcome'} />;
}
