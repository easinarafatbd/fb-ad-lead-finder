// Shared pieces: the sky background, buttons, the round "next" button with its progress ring, chips, headers.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, Easing } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { ArrowRight, ChevronLeft, Eye, EyeOff } from 'lucide-react-native';
import { Text, TextInput } from './T';
import { C, F, R, TYPE, shadow } from '../lib/theme';

export const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

/** The soft sky behind the onboarding screens, with two slow drifting clouds. */
export function Sky({ children, style, clouds = true }) {
  return (
    <View style={[{ flex: 1 }, style]}>
      <LinearGradient colors={[C.sky0, C.sky1, C.sky2]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      {clouds && <Cloud top={70} size={150} from={-60} />}
      {clouds && <Cloud top={360} size={110} from={260} slow />}
      {children}
    </View>
  );
}
/** Plain light screens (Credits, Explore, Profile, Search). */
export function Plain({ children }) {
  return <View style={{ flex: 1, backgroundColor: C.bg }}>{children}</View>;
}
function Cloud({ top, size, from, slow }) {
  const x = useSharedValue(0);
  useEffect(() => {
    const d = slow ? 9000 : 7000;
    x.value = withRepeat(withSequence(withTiming(30, { duration: d, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: d, easing: Easing.inOut(Easing.sin) })), -1);
  }, [x, slow]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left: from, width: size, height: size * 0.5, opacity: 0.75 }, st]}>
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: size * 0.3, borderRadius: size, backgroundColor: '#fff' }} />
      <View style={{ position: 'absolute', bottom: size * 0.12, left: size * 0.18, width: size * 0.42, height: size * 0.42, borderRadius: size, backgroundColor: '#fff' }} />
      <View style={{ position: 'absolute', bottom: size * 0.1, left: size * 0.45, width: size * 0.34, height: size * 0.34, borderRadius: size, backgroundColor: '#fff' }} />
    </Animated.View>
  );
}

/** A button. `icon` is a Lucide icon component. */
export function Btn({ title, onPress, kind = 'primary', loading, disabled, icon: Icon, style, small }) {
  const bg = { primary: C.brand, dark: C.ink, lime: C.lime, ghost: '#fff', soft: C.brandSoft }[kind];
  const fg = { primary: '#fff', dark: '#fff', lime: C.ink, ghost: C.ink, soft: C.brand }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        { height: small ? 42 : 52, paddingHorizontal: small ? 16 : 20, borderRadius: R.pill, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
        kind === 'ghost' && { borderWidth: 1, borderColor: C.line },
        (kind === 'primary' || kind === 'dark') && shadow(1),
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : Icon ? <Icon size={small ? 16 : 18} color={fg} strokeWidth={2.2} /> : null}
      <Text style={{ color: fg, fontFamily: F.bold, fontSize: small ? 13.5 : 15 }}>{title}</Text>
    </Pressable>
  );
}

/** The round "next" button with a ring that fills step by step (onboarding). */
export function NextButton({ onPress, progress = 0.33, disabled, loading }) {
  const r = 36;
  const len = 2 * Math.PI * r;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Next"
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ width: 86, height: 86, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }, pressed && { transform: [{ scale: 0.95 }] }]}
    >
      <Svg width={86} height={86} style={StyleSheet.absoluteFill}>
        <Circle cx={43} cy={43} r={r} stroke="#E2E8F0" strokeWidth={3.5} fill="none" />
        <Circle cx={43} cy={43} r={r} stroke={C.amber} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeDasharray={`${len * progress} ${len}`} transform="rotate(-90 43 43)" />
      </Svg>
      <View style={[{ width: 62, height: 62, borderRadius: 31, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }, shadow(1.5)]}>
        {loading ? <ActivityIndicator color="#fff" /> : <ArrowRight size={24} color="#fff" strokeWidth={2.4} />}
      </View>
    </Pressable>
  );
}

/** A filter chip. `icon` is a Lucide icon component. */
export function Chip({ label, icon: Icon, on, onPress, style }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, height: 34, borderRadius: R.pill, backgroundColor: on ? C.ink : C.field },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {Icon ? <Icon size={14} color={on ? '#fff' : C.ink2} strokeWidth={2.2} /> : null}
      <Text style={{ fontFamily: F.semi, fontSize: 13, color: on ? '#fff' : C.ink2 }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

export const H1 = ({ children, style }) => <Text style={[TYPE.h1, style]}>{children}</Text>;
export const P = ({ children, style }) => <Text style={[TYPE.body, style]}>{children}</Text>;

export function Card({ children, style }) {
  return <View style={[{ backgroundColor: C.card, borderRadius: R.l, padding: 16, borderWidth: 1, borderColor: C.line }, style]}>{children}</View>;
}

/** Top bar: back, and "2 of 3" (onboarding) or a title. */
export function StepHeader({ step, of, onBack }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56 }}>
      <Pressable accessibilityLabel="Back" onPress={onBack} hitSlop={8} style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, shadow(0.6)]}>
        <ChevronLeft size={22} color={C.ink} strokeWidth={2.2} />
      </Pressable>
      {of ? <Text style={TYPE.small}>{step} of {of}</Text> : <Text style={[TYPE.h2, { fontSize: 17 }]}>{step}</Text>}
      <View style={{ width: 40 }} />
    </View>
  );
}

/** A password box with an eye button to show / hide what was typed. */
export function PasswordInput({ style, ...p }) {
  const [show, setShow] = useState(false);
  return (
    <View style={[{ justifyContent: 'center' }, style]}>
      <TextInput
        {...p}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={C.faint}
        style={[{ height: 54, borderRadius: R.m, backgroundColor: '#fff', paddingLeft: 16, paddingRight: 52, fontFamily: F.medium, fontSize: 16, color: C.ink, borderWidth: 1, borderColor: '#E7ECF5' }, shadow(0.5)]}
      />
      <Pressable
        onPress={() => setShow((s) => !s)}
        accessibilityRole="button"
        accessibilityLabel={show ? 'Hide password' : 'Show password'}
        hitSlop={8}
        style={{ position: 'absolute', right: 6, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        {show ? <EyeOff size={20} color={C.muted} /> : <Eye size={20} color={C.muted} />}
      </Pressable>
    </View>
  );
}

/** A small section label ("OPPORTUNITIES"). */
export const Label = ({ children, style }) => <Text style={[TYPE.label, { marginBottom: 8 }, style]}>{children}</Text>;
