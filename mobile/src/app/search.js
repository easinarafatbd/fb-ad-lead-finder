// Search a place like Google Maps (areas, markets, malls, villages, districts — English or Bangla); on plans that
// show names, businesses by name too. A pick flies the map there and drops a red pin.
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Building2, ChevronLeft, ChevronRight, Clock, House, Map as MapIcon, MapPin, Search as SearchIcon, ShoppingBag, Store, Trees, X } from 'lucide-react-native';
import { Text, TextInput } from '../components/T';
import { Label, Plain, tap } from '../components/ui';
import { api } from '../lib/api';
import { flyTo } from '../lib/bus';
import { catIcon } from '../lib/icons';
import { loadMapData, placeOf } from '../lib/mapData';
import { C, F, R, TYPE } from '../lib/theme';

const SUGGEST = ['Gulshan', 'Dhanmondi', 'Mirpur', 'Uttara', 'Bashundhara City', 'Chittagong', 'Sylhet', 'New Market'];
const KIND_ICON = { District: MapIcon, 'Upazila / area': House, 'City area': Building2, Town: House, City: Building2, 'Shopping mall': ShoppingBag, Market: Store, Village: Trees };

export default function Search() {
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState([]);
  const [data, setData] = useState(null);
  useEffect(() => {
    loadMapData().then(setData).catch(() => {});
  }, []);
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) return setPlaces([]);
    let gone = false;
    const t = setTimeout(() => api(`/map/places?q=${encodeURIComponent(s)}`).then((r) => !gone && setPlaces(r.results)).catch(() => {}), 180);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [q]);
  const biz = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!data || data.locked || s.length < 2) return [];
    const out = [];
    for (let i = 0; i < data.points.name.length && out.length < 5; i++) if (data.points.name[i].toLowerCase().includes(s)) out.push(i);
    return out;
  }, [q, data]);

  const pick = (t) => {
    tap();
    flyTo(t);
    api('/map/event', { method: 'POST', body: { type: 'search', data: { place: t.name } } }).catch(() => {});
    router.back();
  };
  const rows = [...places.map((p) => ({ k: `p${p.name}${p.lat}`, p })), ...biz.map((i) => ({ k: `b${i}`, i }))];

  return (
    <Plain>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: C.line }}>
          <Pressable onPress={() => router.back()} accessibilityLabel="Back" hitSlop={8} style={{ width: 36, height: 44, justifyContent: 'center' }}>
            <ChevronLeft size={24} color={C.ink} />
          </Pressable>
          <View style={{ flex: 1, height: 44, borderRadius: R.pill, backgroundColor: C.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
            <SearchIcon size={18} color={C.muted} />
            <TextInput
              autoFocus
              value={q}
              onChangeText={setQ}
              placeholder="Area, market, mall, district…"
              placeholderTextColor={C.faint}
              returnKeyType="search"
              onSubmitEditing={() => places[0] && pick(places[0])}
              style={{ flex: 1, color: C.ink, fontFamily: F.medium, fontSize: 15, paddingVertical: 0 }}
            />
            {!!q && (
              <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear">
                <X size={16} color={C.muted} />
              </Pressable>
            )}
          </View>
        </View>

        {q.trim().length < 2 ? (
          <Animated.View entering={FadeIn} style={{ padding: 18 }}>
            <Label>POPULAR</Label>
            <View style={{ borderRadius: R.l, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line }}>
              {SUGGEST.map((s, k) => (
                <Pressable key={s} onPress={() => setQ(s)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 48, borderTopWidth: k ? 1 : 0, borderTopColor: C.line }, pressed && { backgroundColor: C.bg }]}>
                  <Clock size={16} color={C.faint} />
                  <Text style={[TYPE.title, { flex: 1, fontFamily: F.medium }]}>{s}</Text>
                  <ChevronRight size={16} color={C.faint} />
                </Pressable>
              ))}
            </View>
          </Animated.View>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(r) => r.k}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
            ListEmptyComponent={<Text style={[TYPE.body, { textAlign: 'center', marginTop: 30 }]}>No place found — try another spelling</Text>}
            renderItem={({ item, index }) => (
              <Animated.View entering={FadeInDown.delay(index * 25).duration(250)}>
                {item.p ? (
                  <Row Icon={KIND_ICON[item.p.kind] || MapPin} tint={C.pin} title={item.p.name} sub={`${item.p.kind} · ${item.p.sub}`} onPress={() => pick(item.p)} />
                ) : (
                  <Row
                    Icon={catIcon(data.categories[data.points.cat[item.i]])}
                    tint={data.colors[data.points.cat[item.i]]}
                    title={data.points.name[item.i]}
                    sub={`${data.categories[data.points.cat[item.i]]} · ${placeOf(data, item.i)}`}
                    onPress={() => pick({ lng: data.points.lng[item.i], lat: data.points.lat[item.i], zoom: 16, name: data.points.name[item.i] })}
                  />
                )}
              </Animated.View>
            )}
          />
        )}
      </SafeAreaView>
    </Plain>
  );
}

function Row({ Icon, tint, title, sub, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: R.l, backgroundColor: '#fff', marginBottom: 6 }, pressed && { opacity: 0.8 }]}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: `${tint}18`, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={18} color={tint} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={TYPE.title} numberOfLines={1}>{title}</Text>
        <Text style={TYPE.small} numberOfLines={1}>{sub}</Text>
      </View>
      <ChevronRight size={16} color={C.faint} />
    </Pressable>
  );
}
