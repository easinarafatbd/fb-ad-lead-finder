// "Continue with Google" — white pill with the Google "G", used on the welcome and log-in screens.
import { useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Text } from './T';
import { tap } from './ui';
import { useAuth } from '../lib/auth';
import { signInWithGoogle } from '../lib/google';
import { C, F, R, shadow } from '../lib/theme';

export function GoogleLogo({ size = 20 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

/** onError(message) shows a problem; on success the app goes to the map. */
export default function GoogleButton({ onError, style }) {
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    tap();
    onError?.('');
    setBusy(true);
    try {
      if (await signInWithGoogle()) {
        await refresh();
        router.replace('/map');
      }
    } catch (e) {
      onError?.(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      disabled={busy}
      onPress={go}
      style={({ pressed }) => [
        { height: 52, borderRadius: R.pill, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E6EF', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 },
        shadow(0.5),
        busy && { opacity: 0.6 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={C.ink} size="small" /> : <GoogleLogo />}
      <Text style={{ color: C.ink, fontFamily: F.bold, fontSize: 15 }}>Continue with Google</Text>
    </Pressable>
  );
}
