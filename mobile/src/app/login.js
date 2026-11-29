import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LogIn } from 'lucide-react-native';
import { Text, TextInput } from '../components/T';
import { Btn, H1, P, PasswordInput, Sky, StepHeader } from '../components/ui';
import GoogleButton from '../components/GoogleButton';
import { useAuth } from '../lib/auth';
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
        <StepHeader step="Log in" onBack={() => router.back()} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, padding: 20 }}>
          <Animated.View entering={FadeInDown.springify()}>
            <Text style={{ fontSize: 44, textAlign: 'center' }}>👋</Text>
            <H1 style={{ textAlign: 'center', marginTop: 8 }}>Welcome back</H1>
            <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 22 }}>Log in with your BD Ad Map or FB Lead Finder account.</P>
            <GoogleButton onError={setErr} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 18 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: '#E2E6EF' }} />
              <Text style={{ fontFamily: F.medium, fontSize: 12, color: C.faint }}>or with email</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: '#E2E6EF' }} />
            </View>
            <TextInput style={input} placeholder="Email" placeholderTextColor={C.faint} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            <PasswordInput placeholder="Password" value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" onSubmitEditing={go} style={{ marginBottom: 6 }} />
            <Pressable onPress={() => router.push({ pathname: '/forgot', params: { email } })} hitSlop={8} style={{ alignSelf: 'flex-end', paddingVertical: 8, marginBottom: 8 }}>
              <Text style={{ fontFamily: F.semi, fontSize: 13.5, color: C.brand }}>Forgot password?</Text>
            </Pressable>
            {!!err && <Text accessibilityRole="alert" style={{ padding: 12, borderRadius: 14, backgroundColor: '#FEE2E2', color: '#B91C1C', fontFamily: F.medium, textAlign: 'center', marginBottom: 12 }}>{err}</Text>}
            <Btn title="Log in" kind="dark" icon={LogIn} loading={busy} disabled={!email || !password} onPress={go} />
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Sky>
  );
}
