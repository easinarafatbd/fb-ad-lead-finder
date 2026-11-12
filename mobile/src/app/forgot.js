// Forgot password: your email → a 6-digit code by email → the code + a new password → logged in.
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { KeyRound, MailCheck, Send } from 'lucide-react-native';
import { Text, TextInput } from '../components/T';
import { Btn, H1, P, PasswordInput, Sky, StepHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { C, F, R, shadow } from '../lib/theme';

const input = [{ height: 54, borderRadius: R.m, backgroundColor: '#fff', paddingHorizontal: 16, fontFamily: F.medium, fontSize: 16, color: C.ink, borderWidth: 1, borderColor: '#E7ECF5', marginBottom: 12 }, shadow(0.5)];

export default function Forgot() {
  const params = useLocalSearchParams();
  const { refresh } = useAuth();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(String(params.email || ''));
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ t: '', ok: false });
  const codeRef = useRef(null);

  const send = async () => {
    setMsg({ t: '', ok: false });
    setBusy(true);
    try {
      await api('/auth/forgot-code', { method: 'POST', body: { email: email.trim() } });
      setStep(2);
      setMsg({ t: 'If this email has an account, a code is on its way. Check spam too.', ok: true });
      setTimeout(() => codeRef.current?.focus(), 300);
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setMsg({ t: '', ok: false });
    if (code.length < 6) return setMsg({ t: 'Enter the 6-digit code from the email', ok: false });
    if (pw.length < 8) return setMsg({ t: 'The new password needs 8 or more characters', ok: false });
    if (pw !== pw2) return setMsg({ t: 'The two passwords are not the same', ok: false });
    setBusy(true);
    try {
      await api('/auth/reset-code', { method: 'POST', body: { email: email.trim(), code, password: pw } });
      await refresh();
      router.replace('/map');
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sky>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step={step} of={2} onBack={() => (step > 1 ? setStep(1) : router.back())} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
            {step === 1 ? (
              <Animated.View key="a" entering={FadeInDown.springify()}>
                <View style={{ alignSelf: 'center', width: 64, height: 64, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow(1) }}>
                  <KeyRound size={28} color={C.brand} />
                </View>
                <H1 style={{ textAlign: 'center', marginTop: 14 }}>Forgot your password?</H1>
                <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 24 }}>Enter your email. We'll send you a 6-digit code to set a new password.</P>
                <TextInput style={input} placeholder="Email" placeholderTextColor={C.faint} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={send} />
                <Btn title="Send me a code" kind="dark" icon={Send} loading={busy} disabled={!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())} onPress={send} />
              </Animated.View>
            ) : (
              <Animated.View key="b" entering={FadeIn}>
                <View style={{ alignSelf: 'center', width: 64, height: 64, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow(1) }}>
                  <MailCheck size={28} color={C.brand} />
                </View>
                <H1 style={{ textAlign: 'center', marginTop: 14 }}>Set a new password</H1>
                <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 24 }}>
                  Enter the code we sent to <Text style={{ fontFamily: F.bold, color: C.ink }}>{email.trim()}</Text> and choose a new password.
                </P>
                <TextInput
                  ref={codeRef}
                  style={[input, { textAlign: 'center', fontFamily: F.display, fontSize: 24, letterSpacing: 10 }]}
                  placeholder="••••••"
                  placeholderTextColor={C.faint}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  accessibilityLabel="6-digit code"
                />
                <PasswordInput placeholder="New password (8+ characters)" value={pw} onChangeText={setPw} autoComplete="new-password" textContentType="newPassword" style={{ marginBottom: 12 }} />
                <PasswordInput placeholder="Type it again" value={pw2} onChangeText={setPw2} autoComplete="new-password" textContentType="newPassword" style={{ marginBottom: 16 }} onSubmitEditing={reset} />
                <Btn title="Save and log in" kind="dark" icon={KeyRound} loading={busy} onPress={reset} />
                <Pressable onPress={send} disabled={busy} style={{ padding: 14, alignItems: 'center' }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 13.5, color: C.brand }}>Send a new code</Text>
                </Pressable>
              </Animated.View>
            )}
            {!!msg.t && (
              <Text accessibilityRole={msg.ok ? undefined : 'alert'} style={{ marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: msg.ok ? '#E7F8F0' : '#FEE2E2', color: msg.ok ? '#047857' : '#B91C1C', fontFamily: F.medium, fontSize: 13.5, textAlign: 'center' }}>
                {msg.t}
              </Text>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Sky>
  );
}
