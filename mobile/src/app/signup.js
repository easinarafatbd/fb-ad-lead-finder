// Sign-up in three steps ("1 of 3"): what you do (choice cards) → where you heard about us → your details.
// The same account works on the website and specter.monster.
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../components/T';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { H1, NextButton, P, PasswordInput, Sky, StepHeader, tap } from '../components/ui';
import { useAuth } from '../lib/auth';
import { C, F, R, shadow } from '../lib/theme';

const WORK = [
  ['freelancer', '🧑‍💻', 'Freelancer'],
  ['agency', '🏢', 'Agency owner'],
  ['marketer', '📣', 'Digital marketer'],
  ['business', '🛍️', 'Business owner'],
  ['student', '🎓', 'Student'],
  ['job', '💼', 'Job holder'],
  ['other', '✨', 'Other'],
];
const HEARD = [
  ['facebook', '📘', 'Facebook'],
  ['youtube', '▶️', 'YouTube'],
  ['tiktok', '🎵', 'TikTok'],
  ['instagram', '📸', 'Instagram'],
  ['google', '🔎', 'Google'],
  ['friend', '🤝', 'A friend'],
  ['whatsapp', '💬', 'WhatsApp group'],
  ['linkedin', '💼', 'LinkedIn'],
  ['other', '🌍', 'Somewhere else'],
];

function Choice({ item, on, onPress, i }) {
  const [, e, label] = item;
  return (
    <Animated.View entering={FadeInRight.delay(i * 50).springify()} style={{ width: '48%' }}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => {
          tap();
          onPress();
        }}
        style={({ pressed }) => [
          { height: 104, borderRadius: R.l, padding: 14, backgroundColor: on ? C.ink : '#fff', justifyContent: 'space-between', borderWidth: on ? 0 : 1, borderColor: '#EEF2F8' },
          shadow(on ? 2 : 1),
          pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: on ? 'rgba(255,255,255,0.14)' : C.sky1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 22 }}>{e}</Text>
        </View>
        <Text style={{ fontFamily: F.bold, fontSize: 14.5, color: on ? '#fff' : C.ink }}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

function Field({ label, ...p }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ fontFamily: F.semi, fontSize: 12.5, color: C.muted, marginBottom: 6, marginLeft: 4 }}>{label}</Text>
      <TextInput placeholderTextColor={C.faint} style={[{ height: 54, borderRadius: R.m, backgroundColor: '#fff', paddingHorizontal: 16, fontFamily: F.medium, fontSize: 16, color: C.ink, borderWidth: 1, borderColor: '#E7ECF5' }, shadow(0.5)]} {...p} />
    </View>
  );
}

export default function Signup() {
  const { signup } = useAuth();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ work: '', heardFrom: '', heardOther: '', firstName: '', lastName: '', phone: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const scroll = useRef(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const back = () => (step > 1 ? setStep(step - 1) : router.back());
  const next = async () => {
    setErr('');
    if (step < 3) return setStep(step + 1);
    if (!f.firstName.trim() || !f.lastName.trim()) return setErr('Enter your first and last name');
    if (f.phone.replace(/\D/g, '').length < 10) return setErr('Enter your mobile number');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return setErr('Enter a valid email');
    if (f.password.length < 8) return setErr('The password needs 8 or more characters');
    setBusy(true);
    try {
      await signup(f);
      router.replace('/verify');
    } catch (e) {
      setErr(e.message);
      scroll.current?.scrollToEnd({ animated: true });
    } finally {
      setBusy(false);
    }
  };
  const can = step === 1 ? !!f.work : step === 2 ? !!f.heardFrom : true;

  return (
    <Sky>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step={step} of={3} onBack={back} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {step === 1 && (
              <Animated.View key="s1" entering={FadeIn} exiting={FadeOutLeft}>
                <H1 style={{ textAlign: 'center' }}>What do you do?</H1>
                <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 22 }}>We'll show you the businesses that fit your work.</P>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
                  {WORK.map((w, i) => <Choice key={w[0]} item={w} i={i} on={f.work === w[0]} onPress={() => set('work')(w[0])} />)}
                </View>
              </Animated.View>
            )}
            {step === 2 && (
              <Animated.View key="s2" entering={FadeIn} exiting={FadeOutLeft}>
                <H1 style={{ textAlign: 'center' }}>Where did you{'\n'}hear about us?</H1>
                <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 22 }}>It helps us reach more people like you.</P>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
                  {HEARD.map((w, i) => <Choice key={w[0]} item={w} i={i} on={f.heardFrom === w[0]} onPress={() => set('heardFrom')(w[0])} />)}
                </View>
                {['friend', 'whatsapp', 'facebook', 'other'].includes(f.heardFrom) && (
                  <View style={{ marginTop: 16 }}>
                    <Field label={f.heardFrom === 'friend' ? "Friend's name (optional)" : 'Which group, page or place? (optional)'} value={f.heardOther} onChangeText={set('heardOther')} maxLength={80} />
                  </View>
                )}
              </Animated.View>
            )}
            {step === 3 && (
              <Animated.View key="s3" entering={FadeIn}>
                <H1 style={{ textAlign: 'center' }}>Create your account</H1>
                <P style={{ textAlign: 'center', marginTop: 6, marginBottom: 22 }}>Free. The same login works on the website.</P>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}><Field label="First name" value={f.firstName} onChangeText={set('firstName')} autoComplete="given-name" textContentType="givenName" /></View>
                  <View style={{ flex: 1 }}><Field label="Last name" value={f.lastName} onChangeText={set('lastName')} autoComplete="family-name" textContentType="familyName" /></View>
                </View>
                <Field label="Mobile number" value={f.phone} onChangeText={set('phone')} placeholder="01712 345678" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
                <Field label="Email" value={f.email} onChangeText={set('email')} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
                <View style={{ marginBottom: 12 }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 12.5, color: C.muted, marginBottom: 6, marginLeft: 4 }}>Password (8+ characters)</Text>
                  <PasswordInput value={f.password} onChangeText={set('password')} autoComplete="new-password" textContentType="newPassword" />
                </View>
              </Animated.View>
            )}
            {!!err && (
              <Text accessibilityRole="alert" style={{ marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: '#FEE2E2', color: '#B91C1C', fontFamily: F.medium, textAlign: 'center' }}>
                {err}
              </Text>
            )}
          </ScrollView>
          <View style={{ alignItems: 'center', paddingBottom: 18 }}>
            <NextButton progress={step / 3} disabled={!can} loading={busy} onPress={next} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Sky>
  );
}
