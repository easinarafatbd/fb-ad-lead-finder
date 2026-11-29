// bdadmap://google?code=… — back from "Continue with Google" when Android opens the app by the link itself.
// Finishes the login (once, see lib/google.js) and goes to the map; a problem goes back to the log-in screen.
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from '../components/T';
import { Btn, Sky } from '../components/ui';
import { useAuth } from '../lib/auth';
import { finishGoogle } from '../lib/google';
import { C, F } from '../lib/theme';

export default function GoogleReturn() {
  const { code, error } = useLocalSearchParams();
  const { refresh } = useAuth();
  const [err, setErr] = useState('');
  useEffect(() => {
    finishGoogle({ code, error })
      .then(refresh)
      .then(() => router.replace('/map'))
      .catch((e) => setErr(e.message));
  }, [code, error, refresh]);
  return (
    <Sky>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
        {err ? (
          <>
            <Text accessibilityRole="alert" style={{ padding: 12, borderRadius: 14, backgroundColor: '#FEE2E2', color: '#B91C1C', fontFamily: F.medium, textAlign: 'center' }}>{err}</Text>
            <Btn title="Back to log in" kind="dark" onPress={() => router.replace('/login')} style={{ alignSelf: 'stretch' }} />
          </>
        ) : (
          <>
            <ActivityIndicator color={C.brand} size="large" />
            <Text style={{ fontFamily: F.medium, color: C.muted }}>Signing you in…</Text>
          </>
        )}
      </View>
    </Sky>
  );
}
