// Welcome: floating businesses and emojis over the sky, the live count, "Get started" (as in the references).
import { useEffect, useState } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/T';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, Easing } from 'react-native-reanimated';
import { ArrowRight } from 'lucide-react-native';
import { Btn, P, Sky } from '../components/ui';
import GoogleButton from '../components/GoogleButton';
import { api, num } from '../lib/api';
import { C, F, shadow } from '../lib/theme';

// around the count card: two above, one each side, two below (x, y = 0…1 of the free space)
const FLOAT = [
  { e: '👗', label: 'Fashion', x: 0.02, y: 0.0, c: '#F472B6' },
  { e: '🍔', label: 'Food', x: 0.78, y: 0.02, c: '#F59E0B' },
  { e: '📱', label: 'Gadgets', x: 0.42, y: 0.16, c: '#3170FF' },
  { e: '💄', label: 'Beauty', x: 0.0, y: 0.48, c: '#A855F7' },
  { e: '🛋️', label: 'Furniture', x: 0.14, y: 0.86, c: '#10B981' },
  { e: '🎓', label: 'Education', x: 0.64, y: 0.9, c: '#0EA5E9' },
];

function Bubble({ item, i, w, h }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(i * 300, withRepeat(withSequence(withTiming(-10, { duration: 1800 + i * 200, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1800 + i * 200, easing: Easing.inOut(Easing.sin) })), -1));
  }, [y, i]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View entering={FadeInUp.delay(150 + i * 90).springify()} style={{ position: 'absolute', left: item.x * w, top: item.y * h }}>
      <Animated.View style={[{ alignItems: 'center' }, st]}>
        <View style={[{ width: 64, height: 64, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: i % 2 ? '6deg' : '-6deg' }] }, shadow(2)]}>
          <Text style={{ fontSize: 30 }}>{item.e}</Text>
        </View>
        <View style={{ marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: item.c }}>
          <Text style={{ color: '#fff', fontFamily: F.semi, fontSize: 11 }}>{item.label}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

export default function Welcome() {
  const { width } = useWindowDimensions();
  const [t, setT] = useState(null);
  const [gErr, setGErr] = useState('');
  useEffect(() => {
    api('/map/teaser').then(setT).catch(() => {});
  }, []);
  const stageW = width - 40;
  const [stageH, setStageH] = useState(0);
  return (
    <Sky>
      <SafeAreaView style={{ flex: 1, paddingHorizontal: 20 }}>
        <Animated.View entering={FadeInDown.duration(500)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <Image source={require('../../assets/icon.png')} style={{ width: 34, height: 34, borderRadius: 10 }} />
          <Text style={{ fontFamily: F.display, fontSize: 17, color: C.ink }}>BD Ad Map</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#DCFCE7', marginLeft: 'auto' }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.green }} />
            <Text style={{ fontFamily: F.semi, fontSize: 11, color: '#047857' }}>LIVE</Text>
          </View>
        </Animated.View>

        {/* the stage takes all the free height; bubbles sit around the count card */}
        <View style={{ flex: 1, marginVertical: 18 }} onLayout={(e) => setStageH(e.nativeEvent.layout.height)}>
          {stageH > 0 && FLOAT.map((f, i) => <Bubble key={f.e} item={f} i={i} w={stageW - 70} h={stageH - 96} />)}
          {stageH > 0 && (
            <Animated.View entering={FadeInUp.delay(700).springify()} style={[{ position: 'absolute', left: stageW / 2 - 100, top: stageH / 2 - 48, width: 200, padding: 16, borderRadius: 26, backgroundColor: C.ink, alignItems: 'center' }, shadow(3)]}>
              <Text style={{ fontFamily: F.display, fontSize: 30, color: '#fff' }}>{t ? num(t.totals.businesses) : '50,000+'}</Text>
              <Text style={{ fontFamily: F.medium, fontSize: 12.5, color: 'rgba(255,255,255,0.7)' }}>businesses advertising now</Text>
            </Animated.View>
          )}
        </View>

        <Animated.View entering={FadeInDown.delay(300).duration(600)} style={{ alignItems: 'center', paddingBottom: 14 }}>
          <Text style={{ fontFamily: F.display, fontSize: 32, lineHeight: 38, color: C.ink, textAlign: 'center', letterSpacing: -0.8 }}>
            See who's advertising{'\n'}on Facebook near you
          </Text>
          <P style={{ textAlign: 'center', marginTop: 10, paddingHorizontal: 10 }}>
            Every business running Facebook ads in Bangladesh, on a live map — by district, area and category.
          </P>
          <Btn title="Get started" kind="lime" icon={ArrowRight} onPress={() => router.push('/signup')} style={{ marginTop: 24, alignSelf: 'stretch' }} />
          <GoogleButton onError={setGErr} style={{ marginTop: 12, alignSelf: 'stretch' }} />
          {!!gErr && <Text accessibilityRole="alert" style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: '#FEE2E2', color: '#B91C1C', fontFamily: F.medium, textAlign: 'center', alignSelf: 'stretch' }}>{gErr}</Text>}
          <Pressable onPress={() => router.push('/login')} style={{ padding: 14 }}>
            <Text style={{ fontFamily: F.medium, color: C.muted }}>
              Already have an account? <Text style={{ fontFamily: F.bold, color: C.brand }}>Log in</Text>
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </Sky>
  );
}
