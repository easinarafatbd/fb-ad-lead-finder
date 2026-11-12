// Explore: Bangladesh in numbers — the busiest districts (tap one: the map flies there), what sells, and the
// opportunities for agencies and freelancers.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Calendar, ChevronRight, Clapperboard, Globe, MessageCircle, Phone, Sparkles } from 'lucide-react-native';
import { Text } from '../components/T';
import { Card, Label, Plain, StepHeader, tap } from '../components/ui';
import { api, compact, num } from '../lib/api';
import { flyTo } from '../lib/bus';
import { catIcon } from '../lib/icons';
import { categoryColors } from '../lib/cats';
import { C, F, R, TYPE } from '../lib/theme';

const SIG = [['noWebsite', Globe, 'No website'], ['messenger', MessageCircle, 'Messenger orders'], ['whatsappOrders', Phone, 'WhatsApp orders'], ['imageOnly', Clapperboard, 'Image ads only'], ['longRunning', Calendar, '6+ months of ads'], ['newThisWeek', Sparkles, 'New this week']];

export default function Explore() {
  const [t, setT] = useState(null);
  useEffect(() => {
    api('/map/teaser').then(setT).catch(() => {});
  }, []);
  if (!t) return <Plain><ActivityIndicator color={C.brand} style={{ marginTop: 200 }} /></Plain>;
  const T = t.totals;
  const top = [...t.districts].sort((a, b) => b.pages - a.pages).slice(0, 10);
  const max = top[0]?.pages || 1;
  const cats = (t.categories || []).filter((c) => c.name !== 'Other').slice(0, 6);
  const colors = categoryColors(12);
  const S = t.signals || {};
  const go = (d) => {
    tap();
    flyTo({ lng: d.lng, lat: d.lat, zoom: 11, name: d.en });
    router.back();
  };
  return (
    <Plain>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step="Explore" onBack={() => router.back()} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <Animated.View entering={FadeInDown.duration(350)}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Stat n={num(T.businesses)} l="businesses" dot={C.brand} />
              <Stat n={compact(T.ads)} l="ads collected" dot={C.amber} />
              <Stat n={num(T.active)} l="running now" dot={C.green} />
              <Stat n={`+${num(T.newThisWeek)}`} l="new this week" dot="#8B5CF6" />
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(80).duration(350)} style={{ marginTop: 22 }}>
            <Label>BUSIEST DISTRICTS</Label>
            <Card style={{ padding: 4 }}>
              {top.map((d, k) => (
                <Pressable key={d.en} onPress={() => go(d)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: R.m }, pressed && { backgroundColor: C.bg }]}>
                  <Text style={{ width: 18, fontFamily: F.bold, fontSize: 13, color: k < 3 ? C.brand : C.faint }}>{k + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={TYPE.title}>{d.en}</Text>
                      <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink2 }}>{num(d.pages)}</Text>
                    </View>
                    <View style={{ height: 4, borderRadius: 2, backgroundColor: C.field, marginTop: 6 }}>
                      <View style={{ height: 4, borderRadius: 2, backgroundColor: k < 3 ? C.brand : '#9DB8FF', width: `${Math.max(4, (Math.log1p(d.pages) / Math.log1p(max)) * 100)}%` }} />
                    </View>
                  </View>
                  <ChevronRight size={16} color={C.faint} />
                </Pressable>
              ))}
            </Card>
          </Animated.View>

          {cats.length > 0 && (
            <Animated.View entering={FadeInDown.delay(160).duration(350)} style={{ marginTop: 22 }}>
              <Label>WHAT SELLS</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {cats.map((c, k) => {
                  const Icon = catIcon(c.name);
                  return (
                    <View key={c.name} style={{ width: '48%', padding: 14, borderRadius: R.l, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line }}>
                      <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors[k], alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={17} color="#fff" strokeWidth={2.2} />
                      </View>
                      <Text style={[TYPE.title, { marginTop: 10 }]} numberOfLines={1}>{c.name}</Text>
                      <Text style={TYPE.small}>{num(c.pages ?? c.n ?? 0)} businesses</Text>
                    </View>
                  );
                })}
              </View>
            </Animated.View>
          )}

          <Animated.View entering={FadeInDown.delay(240).duration(350)} style={{ marginTop: 22 }}>
            <Label>OPPORTUNITIES</Label>
            <Card style={{ padding: 4 }}>
              {SIG.map(([k, Icon, l], n) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, height: 48, borderTopWidth: n ? 1 : 0, borderTopColor: C.line }}>
                  <Icon size={17} color={C.brand} strokeWidth={2} />
                  <Text style={[TYPE.title, { flex: 1, fontFamily: F.medium }]}>{l}</Text>
                  <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{num(S[k] || 0)}</Text>
                </View>
              ))}
            </Card>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </Plain>
  );
}

function Stat({ n, l, dot }) {
  return (
    <View style={{ width: '48%', padding: 14, borderRadius: R.l, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} />
        <Text style={TYPE.small}>{l}</Text>
      </View>
      <Text style={{ fontFamily: F.display, fontSize: 22, color: C.ink, marginTop: 4 }}>{n}</Text>
    </View>
  );
}
