import { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, View } from 'react-native';
import { Text, TextInput } from '../components/T';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Btn, H1, P, Sky, StepHeader } from '../components/ui';
import { useAuth } from '../lib/auth';
import { url } from '../lib/api';
import { C, F, R, shadow } from '../lib/theme';

const input = [{ height: 54, borderRadius: R.m, backgroundColor: '#fff', paddingHorizontal: 16, fontFamily: F.medium, fontSize: 16, color: C.ink, borderWidth: 1, borderColor: '#E7ECF5', marginBottom: 12 }, shadow(0.5)];

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setErr('');
    setBusy(true);
    try {
      const m = await login(email, password);
      router.replace(m?.user?.emailVerified === false ? '/verify' : '/map');
    } catch (e) {
      if (e.verify) router.replace('/verify');
      else setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sky>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step={1} of={1} onBack={() => router.back()} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, padding: 20 }}>
          <Animated.View entering={FadeInDown.springify()}>
            <Text style={{ fontSize: 44, textAlign: 'center' }}>👋</Text>
            <H1 style={{ textAlign: 'center', marginTop: 8 }}>Welcome back</H1>
            <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 26 }}>Log in with your BD Ad Map or FB Lead Finder account.</P>
            <TextInput style={input} placeholder="Email" placeholderTextColor={C.faint} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            <TextInput style={input} placeholder="Password" placeholderTextColor={C.faint} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={go} />
            {!!err && <Text accessibilityRole="alert" style={{ padding: 12, borderRadius: 14, backgroundColor: '#FEE2E2', color: '#B91C1C', fontFamily: F.medium, textAlign: 'center', marginBottom: 12 }}>{err}</Text>}
            <Btn title="Log in" kind="dark" loading={busy} disabled={!email || !password} onPress={go} />
            <Pressable onPress={() => Linking.openURL(url('/').replace('map.', '') + 'forgot')} style={{ padding: 16, alignItems: 'center' }}>
              <Text style={{ fontFamily: F.medium, color: C.brand }}>Forgot your password?</Text>
            </Pressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Sky>
  );
}
