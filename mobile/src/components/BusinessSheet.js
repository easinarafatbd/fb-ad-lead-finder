// One business, sliding up over the map: what it sells, where, how much it advertises, what it may need, and —
// on the free plan — "View details · 1 credit" to see everything: name, phone, WhatsApp, email, website, Facebook Page.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { BadgeCheck, Check, Copy, Eye, Gift, Globe, Lock, Mail, MapPin, MessageCircle, Phone, Share2, X } from 'lucide-react-native';
import { Text } from './T';
import { Btn, Label, tap } from './ui';
import { api, num } from '../lib/api';
import { freeLeft, useAuth } from '../lib/auth';
import { catIcon, SIGNALS } from '../lib/icons';
import { placeOf, roughSpot } from '../lib/mapData';
import { sharePicture } from '../lib/share';
import { C, F, R, TYPE, shadow } from '../lib/theme';

export default function BusinessSheet({ data, i, onClose }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { acct, setAcct } = useAuth();
  const [card, setCard] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState('');
  const p = data.points;
  const color = data.colors[p.cat[i]];
  const cat = data.categories[p.cat[i]];
  const Icon = catIcon(cat);

  useEffect(() => {
    setCard(null);
    setMsg('');
    let gone = false;
    api(`/map/business/${i}`)
      .then((c) => !gone && setCard(c))
      .catch((e) => !gone && setCard({ error: e.message }));
    api('/map/event', { method: 'POST', body: { type: 'view-business', data: { category: cat, district: data.districts[p.dist[i]]?.en || '' } } }).catch(() => {});
    return () => {
      gone = true;
    };
  }, [i]);

  const reveal = async () => {
    setBusy('reveal');
    setMsg('');
    try {
      const r = await api(`/map/reveal/${i}`, { method: 'POST' });
      setCard(r.card);
      setAcct((a) => ({ ...a, credits: r.credits, revealed: [...(a?.revealed || []), { i, name: r.card.name }] }));
    } catch (e) {
      setMsg(e.status === 402 ? 'You have no credits left.' : e.message);
    } finally {
      setBusy('');
    }
  };
  const shareCard = async () => {
    setBusy('share');
    try {
      await sharePicture(`/api/map/card/${card.slug}.png?size=square`, `${card.slug}.png`, 'Share the Advertiser Card');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy('');
    }
  };

  const open = card && !card.error && !card.locked;
  const name = open ? card.name : card?.name || p.name[i];
  const credits = acct?.credits || 0;
  const live = !!(p.flags[i] & 16);
  const signals = SIGNALS.filter(([bit]) => p.flags[i] & bit);
  const contacts = card && !card.error ? contactRows(card, open) : [];
  const chips = card && !card.error
    ? [...(card.orderVia || []).map((x) => `Orders via ${x}`), ...(card.formats || []), ...(card.offers || []), ...(card.priceMin ? [`Prices ৳${card.priceMin}${card.priceMax && card.priceMax !== card.priceMin ? `–${card.priceMax}` : ''}`] : [])]
    : [];
  const copy = async (v) => {
    await Clipboard.setStringAsync(v);
    tap();
    setMsg('');
    setCopied(v);
    setTimeout(() => setCopied(''), 1500);
  };
  const since = p.since[i] >= 0 ? new Date(data.epoch + p.since[i] * 864e5).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—';

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(20).stiffness(180)}
      exiting={SlideOutDown.duration(200)}
      style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: height * 0.7, backgroundColor: '#fff', borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl }, shadow(4)]}
    >
      <Pressable onPress={onClose} accessibilityLabel="Close" style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 4 }}>
        <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: C.line }} />
      </Pressable>

      {/* header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 6 }}>
        <View style={{ width: 50, height: 50, borderRadius: 16, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={22} color="#fff" strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[TYPE.h2, { fontSize: 18 }]} numberOfLines={1}>{name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <MapPin size={12} color={C.muted} />
            <Text style={TYPE.small} numberOfLines={1}>{cat} · {placeOf(data, i)}{roughSpot(data, i) ? ' (approximate)' : ''}</Text>
          </View>
        </View>
        <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={10} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' }}>
          <X size={16} color={C.ink2} strokeWidth={2.4} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        {/* facts in one row */}
        <View style={{ flexDirection: 'row', marginTop: 16, paddingVertical: 12, borderRadius: R.l, backgroundColor: C.bg }}>
          <Fact big={num(p.ads[i])} small="ads" />
          <View style={{ width: 1, backgroundColor: C.line }} />
          <Fact big={since} small="advertising since" />
          <View style={{ width: 1, backgroundColor: C.line }} />
          <Fact big={live ? 'Live' : 'Paused'} small="right now" color={live ? C.green : C.muted} />
        </View>

        {signals.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Label>OPPORTUNITIES</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {signals.map(([bit, label, SIcon]) => (
                <View key={bit} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 30, borderRadius: R.pill, backgroundColor: C.brandSoft }}>
                  <SIcon size={13} color={C.brand} strokeWidth={2.2} />
                  <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.brand }}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {!card && <ActivityIndicator color={C.brand} style={{ marginTop: 20 }} />}
        {card?.error && <Text style={[TYPE.body, { marginTop: 16, color: C.red }]}>{card.error}</Text>}

        {!!card?.hook && (
          <Animated.View entering={FadeIn} style={{ marginTop: 18, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: color }}>
            <Text style={[TYPE.body, { color: C.ink2, fontStyle: 'italic' }]}>“{card.hook}”</Text>
          </Animated.View>
        )}

        {chips.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
            {chips.map((x) => (
              <View key={x} style={{ paddingHorizontal: 10, height: 28, justifyContent: 'center', borderRadius: R.pill, backgroundColor: C.field }}>
                <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.ink2 }}>{x}</Text>
              </View>
            ))}
          </View>
        )}

        {contacts.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Label>CONTACTS</Label>
            <View style={{ borderRadius: R.l, borderWidth: 1, borderColor: C.line }}>
              {contacts.map(({ Icon: CIcon, label, v, href, act }, k) => (
                <View key={`${label}${v}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 6, minHeight: 52, borderTopWidth: k ? 1 : 0, borderTopColor: C.line }}>
                  <CIcon size={16} color={C.muted} strokeWidth={2} />
                  <Text selectable={open} accessibilityLabel={`${label}: ${v}`} style={{ flex: 1, fontFamily: F.medium, fontSize: 14, color: open ? C.ink : C.ink2, letterSpacing: open ? 0 : 0.5 }}>{v}</Text>
                  {open ? (
                    <>
                      <Pressable onPress={() => copy(v)} accessibilityLabel={copied === v ? `${label} copied` : `Copy ${label.toLowerCase()}`} hitSlop={4} style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
                        {copied === v ? <Check size={17} color={C.green} strokeWidth={2.4} /> : <Copy size={17} color={C.muted} strokeWidth={2} />}
                      </Pressable>
                      <Pressable
                        onPress={() => { tap(); Linking.openURL(href).catch(() => setMsg(`Could not open ${label.toLowerCase()}.`)); api('/map/event', { method: 'POST', body: { type: 'contact', data: { kind: label } } }).catch(() => {}); }}
                        accessibilityLabel={`${act} ${v}`}
                        style={({ pressed }) => ({ height: 38, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pressed ? C.brandDark : C.brand, alignItems: 'center', justifyContent: 'center' })}
                      >
                        <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#fff' }}>{act}</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Lock size={14} color={C.faint} style={{ marginRight: 8 }} />
                  )}
                </View>
              ))}
            </View>
          </View>
        )}
        {!!msg && <Text style={{ marginTop: 12, textAlign: 'center', fontFamily: F.semi, fontSize: 13, color: C.red }}>{msg}</Text>}
      </ScrollView>

      {/* the action, always in reach */}
      {card && !card.error && (
        <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: C.line }}>
          {card.locked ? (
            credits > 0 ? (
              <>
                <Btn title="View details · 1 credit" icon={Eye} loading={busy === 'reveal'} onPress={reveal} />
                <Text style={[TYPE.small, { textAlign: 'center', marginTop: 6 }]}>Name, phone, WhatsApp, email · you have {num(credits)} {credits === 1 ? 'credit' : 'credits'}</Text>
              </>
            ) : (
              <>
                <Btn title={freeLeft(acct) > 0 ? `Get ${freeLeft(acct)} free credits` : 'Get more credits'} icon={Gift} onPress={() => { tap(); router.push('/credits'); }} />
                <Text style={[TYPE.small, { textAlign: 'center', marginTop: 6 }]}>1 credit shows this business's name, phone and email</Text>
              </>
            )
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {!!card.adLibrary && <Btn small kind="ghost" title="Verify on Meta" icon={BadgeCheck} onPress={() => Linking.openURL(card.adLibrary)} style={{ flex: 1 }} />}
              {!!card.slug && <Btn small kind="dark" title="Share card" icon={Share2} loading={busy === 'share'} onPress={shareCard} style={{ flex: 1 }} />}
            </View>
          )}
        </View>
      )}
    </Animated.View>
  );
}

const digitsOf = (s) => String(s || '').replace(/\D/g, '');
/** The card's contacts as rows: masked (locked) or real with an action (call, WhatsApp, email, open). */
function contactRows(card, open) {
  const many = (list, one) => (open && list?.length ? list : one ? [one] : []);
  return [
    ...many(card.phones, card.phone).map((v) => ({ Icon: Phone, label: 'Phone', v, href: `tel:${v.replace(/[^\d+]/g, '')}`, act: 'Call' })),
    ...many(card.whatsapps, card.whatsapp).map((v) => ({ Icon: MessageCircle, label: 'WhatsApp', v, href: `https://wa.me/${digitsOf(v).replace(/^0/, '880')}`, act: 'Chat' })),
    ...many(card.emails, card.email).map((v) => ({ Icon: Mail, label: 'Email', v, href: `mailto:${v}`, act: 'Email' })),
    ...(card.website ? [{ Icon: Globe, label: 'Website', v: card.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: /^https?:/.test(card.website) ? card.website : `https://${card.website}`, act: 'Open' }] : []),
  ];
}

function Fact({ big, small, color = C.ink }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 4 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 15, color }} numberOfLines={1}>{big}</Text>
      <Text style={{ fontFamily: F.medium, fontSize: 11, color: C.faint, marginTop: 2 }} numberOfLines={1}>{small}</Text>
    </View>
  );
}
