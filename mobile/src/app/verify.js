// Confirm the email with the 6-digit code the server sent.
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../components/T';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Btn, H1, P, Sky } from '../components/ui';
import { useAuth } from '../lib/auth';
import { C, F, shadow } from '../lib/theme';

export default function Verify() {
  const { me, verify, resend, logout } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ t: '', ok: false });
  const input = useRef(null);
  const go = async (c = code) => {
    setBusy(true);
    setMsg({ t: '', ok: false });
    try {
      await verify(c);
      router.replace('/map');
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sky>
      <SafeAreaView style={{ flex: 1, padding: 20 }}>
        <Animated.View entering={FadeInDown.springify()} style={{ marginTop: 40 }}>
          <Text style={{ fontSize: 48, textAlign: 'center' }}>📬</Text>
          <H1 style={{ textAlign: 'center', marginTop: 8 }}>Check your email</H1>
          <P style={{ textAlign: 'center', marginTop: 6 }}>
            We sent a 6-digit code to <Text style={{ fontFamily: F.bold, color: C.ink }}>{me?.user?.email || 'your email'}</Text>
          </P>
          {/* six boxes over one hidden input */}
          <Pressable onPress={() => input.current?.focus()} style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 28 }}>
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <View key={k} style={[{ width: 46, height: 58, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: k === code.length ? C.brand : '#E7ECF5' }, shadow(0.6)]}>
                <Text style={{ fontFamily: F.display, fontSize: 24, color: C.ink }}>{code[k] || ''}</Text>
              </View>
            ))}
          </Pressable>
          <TextInput
            ref={input}
            autoFocus
            value={code}
            onChangeText={(v) => {
              const c = v.replace(/\D/g, '').slice(0, 6);
              setCode(c);
              if (c.length === 6) go(c);
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            accessibilityLabel="6-digit code"
            style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
          />
          {!!msg.t && <Text style={{ marginTop: 16, textAlign: 'center', fontFamily: F.medium, color: msg.ok ? '#047857' : '#B91C1C' }}>{msg.t}</Text>}
          <Btn title="Open the map" kind="dark" loading={busy} disabled={code.length < 6} onPress={() => go()} style={{ marginTop: 26 }} />
          <Pressable
            onPress={() => resend().then(() => setMsg({ t: 'A new code is on its way.', ok: true })).catch((e) => setMsg({ t: e.message, ok: false }))}
            style={{ padding: 14, alignItems: 'center' }}
          >
            <Text style={{ fontFamily: F.semi, color: C.brand }}>Send a new code</Text>
          </Pressable>
          <Pressable onPress={() => logout().then(() => router.replace('/welcome'))} style={{ padding: 8, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.medium, color: C.muted }}>Use another account</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </Sky>
  );
}
