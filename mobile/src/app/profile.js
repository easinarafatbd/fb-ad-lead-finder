// Profile: who you are, your plan and credits, the businesses you opened (tap: the map flies there), log out.
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ChevronRight, Eye, Globe, LogOut, ShieldCheck, Star } from 'lucide-react-native';
import { Text } from '../components/T';
import { Btn, Card, Label, Plain, StepHeader, tap } from '../components/ui';
import { initials, num } from '../lib/api';
import { useAuth } from '../lib/auth';
import { flyTo } from '../lib/bus';
import { loadMapData, placeOf } from '../lib/mapData';
import { C, F, R, TYPE } from '../lib/theme';

export default function Profile() {
  const { me, acct, logout, refresh } = useAuth();
  const [data, setData] = useState(null);
  useEffect(() => {
    refresh();
    loadMapData().then(setData).catch(() => {});
  }, []);
  const u = me?.user || {};
  const opened = acct?.revealed || [];
  return (
    <Plain>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step="Profile" onBack={() => router.back()} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <Animated.View entering={FadeInDown.duration(350)}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.bold, color: '#fff', fontSize: 19 }}>{initials(u.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={TYPE.h2} numberOfLines={1}>{u.name}</Text>
                <Text style={TYPE.small} numberOfLines={1}>{u.email}</Text>
                {!!u.phone && <Text style={TYPE.small}>{u.phone}</Text>}
              </View>
            </Card>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <Mini big={acct?.names ? '∞' : num(acct?.credits || 0)} small="credits" onPress={() => router.push('/credits')} />
              <Mini big={num(opened.length)} small="opened" />
              <Mini big={acct?.names ? 'Pro' : 'Free'} small="plan" onPress={() => Linking.openURL('https://specter.monster/billing')} />
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(80).duration(350)} style={{ marginTop: 22 }}>
            <Label>BUSINESSES YOU OPENED</Label>
            <Card style={{ padding: 4 }}>
              {opened.length === 0 && <Text style={[TYPE.body, { padding: 14, textAlign: 'center' }]}>None yet — tap a business on the map, then “View details”.</Text>}
              {opened.slice().reverse().map((r, k) => (
                <Pressable
                  key={r.i}
                  onPress={() => {
                    if (!data) return;
                    tap();
                    flyTo({ lng: data.points.lng[r.i], lat: data.points.lat[r.i], zoom: 16, name: r.name });
                    router.back();
                  }}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: k ? 1 : 0, borderTopColor: C.line }, pressed && { backgroundColor: C.bg }]}
                >
                  <Eye size={16} color={C.brand} />
                  <View style={{ flex: 1 }}>
                    <Text style={TYPE.title} numberOfLines={1}>{r.name}</Text>
                    {data && <Text style={TYPE.small} numberOfLines={1}>{placeOf(data, r.i)}</Text>}
                  </View>
                  <ChevronRight size={16} color={C.faint} />
                </Pressable>
              ))}
            </Card>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(160).duration(350)} style={{ marginTop: 22 }}>
            <Card style={{ padding: 4 }}>
              <Link Icon={Star} t="Upgrade — see every business" onPress={() => Linking.openURL('https://specter.monster/pricing')} />
              <Link Icon={Globe} t="Open the website" onPress={() => Linking.openURL('https://map.specter.monster')} border />
              <Link Icon={ShieldCheck} t="Privacy policy" onPress={() => Linking.openURL('https://specter.monster/privacy.html')} border />
            </Card>
            <Btn
              title="Log out"
              kind="ghost"
              icon={LogOut}
              onPress={async () => {
                await logout();
                router.replace('/welcome');
              }}
              style={{ marginTop: 18 }}
            />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </Plain>
  );
}

function Mini({ big, small, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [{ flex: 1, paddingVertical: 14, borderRadius: R.l, backgroundColor: '#fff', alignItems: 'center', borderWidth: 1, borderColor: C.line }, pressed && { opacity: 0.8 }]}>
      <Text style={{ fontFamily: F.display, fontSize: 20, color: C.ink }}>{big}</Text>
      <Text style={TYPE.small}>{small}</Text>
    </Pressable>
  );
}
function Link({ Icon, t, onPress, border }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, height: 50, borderTopWidth: border ? 1 : 0, borderTopColor: C.line }, pressed && { backgroundColor: C.bg }]}>
      <Icon size={17} color={C.ink2} strokeWidth={2} />
      <Text style={[TYPE.title, { flex: 1, fontFamily: F.medium }]}>{t}</Text>
      <ChevronRight size={16} color={C.faint} />
    </Pressable>
  );
}
