// Home: the live map. A clean white top panel (search, credits, you; category chips), a small "where" label,
// and a white bottom panel: the biggest advertisers in view, then the tab bar. A tap on a business opens its sheet.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import Animated, { FadeIn, FadeInDown, FadeInUp, FadeOutDown, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { Coins, Compass, LayoutGrid, LocateFixed, Map as MapIcon, MapPin, Search, User, X } from 'lucide-react-native';
import { Text } from '../components/T';
import { Chip, tap } from '../components/ui';
import BusinessSheet from '../components/BusinessSheet';
import { useAuth } from '../lib/auth';
import { compact, initials, num } from '../lib/api';
import { catIcon } from '../lib/icons';
import { loadMapData, nearestDistrict, placeOf } from '../lib/mapData';
import { mapStyle } from '../lib/mapStyle';
import { onFly, takeFly } from '../lib/bus';
import { C, F, R, TYPE, shadow } from '../lib/theme';

const BD = { center: [90.3, 23.75], zoom: 6.4 };
// a bubble's number, short: 533 · 1.8k · 42k (the map library's own shortening prints "41.982000k" on Android)
const N = ['get', 'point_count'];
const COUNT_LABEL = [
  'case',
  ['>=', N, 10000], ['concat', ['to-string', ['round', ['/', N, 1000]]], 'k'],
  ['>=', N, 1000], ['concat', ['to-string', ['/', ['round', ['/', N, 100]], 10]], 'k'],
  ['to-string', N],
];

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { me, acct } = useAuth();
  const map = useRef(null);
  const cam = useRef(null);
  const src = useRef(null);
  const [style, setStyle] = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [cat, setCat] = useState(-1);
  const [view, setView] = useState({ center: BD.center, zoom: BD.zoom, bounds: null });
  const [sel, setSel] = useState(null);
  const [pin, setPin] = useState(null);
  const [here, setHere] = useState(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    mapStyle().then(setStyle).catch(() => setErr('Could not load the map — check your internet.'));
    loadMapData().then(setData).catch((e) => setErr(e.message));
  }, []);

  // other screens ask the map to fly somewhere (a district from Explore, a place from Search)
  const fly = useCallback((t) => {
    if (!t) return;
    if (t.name) setPin(t);
    setSel(null);
    cam.current?.flyTo({ center: [t.lng, t.lat], zoom: t.zoom ?? 13, pitch: (t.zoom ?? 13) > 13 ? 45 : 20, duration: 1600 });
  }, []);
  useEffect(() => onFly(fly), [fly]);
  useFocusEffect(useCallback(() => fly(takeFly()), [fly]));

  const names = useMemo(() => new globalThis.Map((acct?.revealed || []).map((r) => [r.i, r.name])), [acct]);
  const nameOf = (i) => names.get(i) || data.points.name[i];

  const cats = useMemo(() => {
    if (!data) return [];
    const n = new Array(data.categories.length).fill(0);
    for (const c of data.points.cat) n[c]++;
    return data.categories.map((name, i) => ({ name, i, n: n[i] })).filter((c) => c.name !== 'Other').sort((a, b) => b.n - a.n).slice(0, 12);
  }, [data]);

  const geojson = useMemo(() => {
    if (!data) return null;
    const p = data.points;
    const features = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cat >= 0 && p.cat[i] !== cat) continue;
      features.push({ type: 'Feature', id: i, properties: { i, c: p.cat[i], a: p.ads[i], x: p.acc?.[i] ?? 0 }, geometry: { type: 'Point', coordinates: [p.lng[i], p.lat[i]] } });
    }
    return { type: 'FeatureCollection', features };
  }, [data, cat]);

  // the biggest advertisers inside the view
  const inView = useMemo(() => {
    if (!data || !view.bounds) return { n: 0, top: [] };
    const [[w, s], [e, n]] = view.bounds;
    const p = data.points;
    const top = [];
    let count = 0;
    for (let i = 0; i < p.lng.length; i++) {
      if (cat >= 0 && p.cat[i] !== cat) continue;
      if (p.lng[i] < w || p.lng[i] > e || p.lat[i] < s || p.lat[i] > n) continue;
      count++;
      if (top.length < 10) top.push(i);
      else if (p.ads[i] > p.ads[top[9]]) top[9] = i;
      else continue;
      top.sort((a, b) => p.ads[b] - p.ads[a]);
    }
    return { n: count, top };
  }, [data, view, cat]);

  const onRegion = (e) => {
    const v = e.nativeEvent;
    const b = v.bounds;
    const bounds = Array.isArray(b?.[0]) ? b : b ? [[b[0], b[1]], [b[2], b[3]]] : null;
    setView({ center: v.center, zoom: v.zoom, bounds });
  };

  const onPress = async (e) => {
    const feats = (await map.current?.queryRenderedFeatures(e.nativeEvent.point, { layers: ['clusters', 'points'] }).catch(() => [])) || [];
    const f = feats[0];
    if (!f) return setSel(null);
    tap();
    if (f.properties?.cluster) {
      const z = await src.current?.getClusterExpansionZoom(f.properties.cluster_id).catch(() => null);
      cam.current?.easeTo({ center: f.geometry.coordinates, zoom: (z ?? view.zoom + 2) + 0.3, duration: 650 });
    } else openBiz(f.properties.i);
  };
  const openBiz = (i) => {
    setSel(i);
    const p = data.points;
    cam.current?.flyTo({ center: [p.lng[i], p.lat[i] - 0.0015], zoom: Math.max(15, view.zoom), pitch: 45, duration: 900 });
  };

  const nearMe = async () => {
    tap();
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') throw new Error('Location is off for this app — allow it in Settings to see businesses near you.');
      const loc = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const h = { lng: loc.coords.longitude, lat: loc.coords.latitude };
      setHere(h);
      cam.current?.flyTo({ center: [h.lng, h.lat], zoom: 14.5, pitch: 40, duration: 1600 });
    } catch (x) {
      setErr(x.message);
      setTimeout(() => setErr(''), 5000);
    } finally {
      setLocating(false);
    }
  };

  const where = data ? (view.zoom < 7 ? 'Bangladesh' : nearestDistrict(data, view.center[0], view.center[1]).en) : 'Bangladesh';
  const colorExpr = data ? ['match', ['get', 'c'], ...data.colors.flatMap((c, i) => [i, c]), '#9491aa'] : C.brand2;
  // bubbles: one calm blue family, darker = more
  const bubble = ['step', ['get', 'point_count'], '#6C9BFF', 50, '#3F78FF', 300, '#1A56F0', 2000, '#0E36C9'];
  const size = ['step', ['get', 'point_count'], 13, 50, 16, 300, 20, 2000, 25];
  const radius = (extra) => ['interpolate', ['linear'], ['zoom'], 8, ['+', extra, ['+', 2.5, ['min', 2.5, ['/', ['get', 'a'], 20]]]], 15, ['+', extra, ['+', 5, ['min', 4, ['/', ['get', 'a'], 10]]]], 18, ['+', extra, ['+', 7, ['min', 6, ['/', ['get', 'a'], 8]]]]];
  const panelTop = insets.top + 8;
  const showList = data && sel == null && inView.top.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {style && (
        <Map ref={map} style={{ flex: 1 }} mapStyle={style} logo={false} compass={false} attributionPosition={{ top: insets.top + 160, left: 8 }} onPress={onPress} onRegionDidChange={onRegion}>
          <Camera ref={cam} initialViewState={{ center: BD.center, zoom: BD.zoom }} minZoom={5} maxZoom={19} maxBounds={[85.5, 19.5, 95.5, 27.8]} />
          {geojson && (
            <GeoJSONSource id="biz" ref={src} data={geojson} cluster clusterRadius={60} clusterMaxZoom={12}>
              {/* dots first, bubbles on top (so a dot never covers a bubble's number) */}
              <Layer type="circle" id="points-shadow" filter={['!', ['has', 'point_count']]} paint={{ 'circle-color': '#0f172a', 'circle-opacity': 0.18, 'circle-radius': radius(2), 'circle-blur': 0.9, 'circle-translate': [0, 1] }} />
              <Layer type="circle" id="points" filter={['!', ['has', 'point_count']]} paint={{ 'circle-color': ['case', ['==', ['get', 'x'], 2], '#ffffff', colorExpr], 'circle-radius': radius(0), 'circle-stroke-width': ['case', ['==', ['get', 'x'], 2], 2.4, 1.8], 'circle-stroke-color': ['case', ['==', ['get', 'x'], 2], colorExpr, '#ffffff'] }} />
              <Layer type="circle" id="clusters-glow" filter={['has', 'point_count']} paint={{ 'circle-color': bubble, 'circle-radius': ['+', size, 7], 'circle-opacity': 0.16 }} />
              <Layer type="circle" id="clusters" filter={['has', 'point_count']} paint={{ 'circle-color': bubble, 'circle-radius': size, 'circle-stroke-width': 2.5, 'circle-stroke-color': '#ffffff' }} />
              <Layer type="symbol" id="cluster-count" filter={['has', 'point_count']} layout={{ 'text-field': COUNT_LABEL, 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-allow-overlap': true, 'text-ignore-placement': true }} paint={{ 'text-color': '#ffffff' }} />
            </GeoJSONSource>
          )}
          {sel != null && data && (
            <Marker id="sel" lngLat={[data.points.lng[sel], data.points.lat[sel]]} anchor="bottom">
              <SelectedPin color={data.colors[data.points.cat[sel]]} Icon={catIcon(data.categories[data.points.cat[sel]])} />
            </Marker>
          )}
          {pin && (
            <Marker id="pin" lngLat={[pin.lng, pin.lat]} anchor="bottom">
              <View style={{ alignItems: 'center' }}>
                <View style={[{ backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, marginBottom: 3 }, shadow(1)]}>
                  <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.ink }}>{pin.name}</Text>
                </View>
                <MapPin size={30} color="#fff" fill={C.pin} strokeWidth={1.5} />
              </View>
            </Marker>
          )}
          {here && (
            <Marker id="here" lngLat={[here.lng, here.lat]} anchor="center">
              <HereDot />
            </Marker>
          )}
        </Map>
      )}
      {(!style || !data) && !err && (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={C.brand} />
          <Text style={[TYPE.small, { marginTop: 10 }]}>Placing businesses on the map…</Text>
        </View>
      )}

      {/* ---------- top panel ---------- */}
      <Animated.View entering={FadeInDown.duration(450)} style={[{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: panelTop, backgroundColor: '#fff', borderBottomLeftRadius: R.xl, borderBottomRightRadius: R.xl }, shadow(1.5)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
          <Pressable onPress={() => router.push('/search')} style={({ pressed }) => [{ flex: 1, height: 44, borderRadius: R.pill, backgroundColor: C.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }, pressed && { opacity: 0.8 }]}>
            <Search size={18} color={C.muted} strokeWidth={2.2} />
            <Text style={{ flex: 1, fontFamily: F.medium, fontSize: 14, color: C.faint }} numberOfLines={1}>Search area, market or district</Text>
            {pin && (
              <Pressable onPress={() => setPin(null)} hitSlop={10} accessibilityLabel="Remove the pin">
                <X size={16} color={C.muted} />
              </Pressable>
            )}
          </Pressable>
          <Pressable onPress={() => router.push('/credits')} style={({ pressed }) => [{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: R.pill, backgroundColor: '#FFF7E6' }, pressed && { opacity: 0.8 }]}>
            <Coins size={16} color={C.amber} strokeWidth={2.4} />
            <Text style={{ fontFamily: F.bold, fontSize: 13.5, color: '#92400E' }}>{acct?.names ? 'Pro' : num(acct?.credits || 0)}</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/profile')} accessibilityLabel="Profile" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 14 }}>{initials(me?.user?.name)}</Text>
          </Pressable>
        </View>
        <FlatList
          horizontal
          data={[{ i: -1, name: 'All' }, ...cats]}
          keyExtractor={(c) => String(c.i)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 6 }}
          renderItem={({ item }) => <Chip label={item.i < 0 ? 'All' : item.name} icon={item.i < 0 ? LayoutGrid : catIcon(item.name)} on={cat === item.i} onPress={() => setCat(cat === item.i ? -1 : item.i)} />}
        />
      </Animated.View>

      {/* where you're looking */}
      {data && (
        <Animated.View entering={FadeIn.delay(300)} pointerEvents="none" style={[{ position: 'absolute', top: panelTop + 106, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 30, borderRadius: R.pill, backgroundColor: C.glass }, shadow(1)]}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.green }} />
          <Text style={{ fontFamily: F.semi, fontSize: 12.5, color: C.ink }}>{where}</Text>
          <Text style={{ fontFamily: F.medium, fontSize: 12.5, color: C.muted }}>· {num(inView.n)} businesses</Text>
        </Animated.View>
      )}

      {!!err && (
        <View style={[{ position: 'absolute', top: panelTop + 150, left: 24, right: 24, padding: 12, borderRadius: R.m, backgroundColor: C.ink }, shadow(2)]}>
          <Text style={{ color: '#fff', fontFamily: F.medium, fontSize: 13, textAlign: 'center' }}>{err}</Text>
        </View>
      )}

      {/* ---------- bottom panel: the biggest advertisers here + tabs ---------- */}
      {sel == null && (
        <Animated.View entering={FadeInUp.duration(400)} exiting={FadeOutDown.duration(200)} layout={LinearTransition} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <Pressable onPress={nearMe} accessibilityLabel="Show my location" style={[{ position: 'absolute', right: 14, top: -58, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, shadow(1.5)]}>
            {locating ? <ActivityIndicator color={C.brand} size="small" /> : <LocateFixed size={20} color={C.brand} strokeWidth={2.2} />}
          </Pressable>
          <View style={[{ backgroundColor: '#fff', borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, paddingBottom: insets.bottom }, shadow(3)]}>
            <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: C.line, marginTop: 8 }} />
            {showList && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 18, marginTop: 10 }}>
                  <Text style={TYPE.h2}>Top advertisers here</Text>
                  <Text style={TYPE.small}>{compact(inView.n)} in view</Text>
                </View>
                <FlatList
                  horizontal
                  data={inView.top}
                  keyExtractor={(i) => String(i)}
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={width * 0.66 + 10}
                  decelerationRate="fast"
                  contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 12, gap: 10 }}
                  renderItem={({ item: i }) => <BizCard data={data} i={i} name={nameOf(i)} locked={data.locked && !names.has(i)} w={width * 0.66} onPress={() => openBiz(i)} />}
                />
              </>
            )}
            <View style={{ flexDirection: 'row', borderTopWidth: showList ? 1 : 0, borderTopColor: C.line, paddingTop: 6, paddingHorizontal: 8 }}>
              <Tab icon={MapIcon} label="Map" on onPress={() => cam.current?.flyTo({ center: BD.center, zoom: BD.zoom, pitch: 0, duration: 1400 })} />
              <Tab icon={Compass} label="Explore" onPress={() => router.push('/explore')} />
              <Tab icon={Coins} label="Credits" onPress={() => router.push('/credits')} />
              <Tab icon={User} label="Profile" onPress={() => router.push('/profile')} />
            </View>
          </View>
        </Animated.View>
      )}

      {sel != null && data && <BusinessSheet data={data} i={sel} onClose={() => setSel(null)} />}
    </View>
  );
}

function Tab({ icon: Icon, label, on, onPress }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ flex: 1, alignItems: 'center', paddingVertical: 6, gap: 3 }, pressed && { opacity: 0.6 }]}
    >
      <View style={{ width: 48, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.brandSoft : 'transparent' }}>
        <Icon size={20} color={on ? C.brand : C.muted} strokeWidth={on ? 2.4 : 2} />
      </View>
      <Text style={{ fontFamily: on ? F.semi : F.medium, fontSize: 11.5, color: on ? C.brand : C.muted }}>{label}</Text>
    </Pressable>
  );
}

function BizCard({ data, i, name, locked, w, onPress }) {
  const p = data.points;
  const color = data.colors[p.cat[i]];
  const cat = data.categories[p.cat[i]];
  const Icon = catIcon(cat);
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ width: w, borderRadius: R.l, backgroundColor: C.bg, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, pressed && { opacity: 0.85 }]}
    >
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={20} color="#fff" strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[TYPE.title, { fontSize: 14 }]} numberOfLines={1}>{name}{locked ? '' : ''}</Text>
        <Text style={TYPE.small} numberOfLines={1}>{placeOf(data, i)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{compact(p.ads[i])}</Text>
        <Text style={{ fontFamily: F.medium, fontSize: 10.5, color: C.faint }}>ads</Text>
      </View>
    </Pressable>
  );
}

function SelectedPin({ color, Icon }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' }, shadow(2)]}>
        <Icon size={18} color="#fff" strokeWidth={2.4} />
      </View>
      <View style={{ width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#fff', marginTop: -1 }} />
    </View>
  );
}

function HereDot() {
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = withRepeat(withTiming(3, { duration: 1800 }), -1, false);
  }, [s]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: (3 - s.value) / 2.5 }));
  return (
    <View style={{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(26,86,240,0.35)' }, ring]} />
      <View style={[{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.brand, borderWidth: 3, borderColor: '#fff' }, shadow(1)]} />
    </View>
  );
}
