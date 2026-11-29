// Credits: the balance, and up to 100 free ones — 20 welcome (given on the first visit), connect Facebook (+10),
// connect LinkedIn (+10), post our poster on social media and paste the link (+60). 1 credit = one business in
// full: name, phone, WhatsApp, email, website. Each bonus once per account; the server checks every one.
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Check, CircleAlert, CircleCheck, Coins, Gift, Share2 } from 'lucide-react-native';
import { Text, TextInput } from '../components/T';
import { Btn, Card, Chip, Plain, StepHeader, tap } from '../components/ui';
import { api, num, url } from '../lib/api';
import { useAuth } from '../lib/auth';
import { sharePicture } from '../lib/share';
import { C, F, R, TYPE, shadow } from '../lib/theme';

const DISTRICTS = [['', 'All Bangladesh'], ['dhaka', 'Dhaka'], ['chittagong', 'Chittagong'], ['narayanganj', 'Narayanganj'], ['gazipur', 'Gazipur'], ['sylhet', 'Sylhet'], ['comilla', 'Comilla'], ['rajshahi', 'Rajshahi'], ['khulna', 'Khulna'], ['bogra', 'Bogra']];
const BRAND = {
  facebook: { name: 'Facebook', bg: '#1877F2', d: 'M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z' },
  linkedin: { name: 'LinkedIn', bg: '#0A66C2', d: 'M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z' },
};

// "bdadmap://credits?connect=facebook&ok=1" → { connect: 'facebook', ok: '1' } (React Native's URL has no searchParams)
const queryOf = (u) =>
  Object.fromEntries(
    String(u.split('?')[1] || '')
      .split('#')[0]
      .split('&')
      .filter(Boolean)
      .map((kv) => kv.split('=').map((x) => decodeURIComponent(x.replace(/\+/g, ' ')))),
  );

function Step({ n, title, sub }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 12 }}>{n}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={TYPE.title}>{title}</Text>
        {!!sub && <Text style={TYPE.small}>{sub}</Text>}
      </View>
    </View>
  );
}

const Done = ({ n }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 28, borderRadius: R.pill, backgroundColor: C.greenSoft }}>
    <Check size={13} color={C.green} strokeWidth={3} />
    <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: '#047857' }}>+{n}</Text>
  </View>
);

/** One way to free credits: icon, what, and done / connect / coming soon. */
function Way({ icon, title, sub, right }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={TYPE.title}>{title}</Text>
        <Text style={TYPE.small}>{sub}</Text>
      </View>
      {right}
    </View>
  );
}

export default function Credits() {
  const { acct, setAcct } = useAuth();
  const params = useLocalSearchParams();
  const [dist, setDist] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState({ t: '', ok: false });
  const [news, setNews] = useState(null); // after a connect: { ok, t }
  const [done, setDone] = useState(false);
  const credits = acct?.credits || 0;
  const b = acct?.bonus;
  const n = acct?.shareCredits || 60;
  const claimed = acct?.shareClaimed || done;
  const total = b?.total || 100;
  const earned = b ? ['welcome', 'facebook', 'linkedin', 'post'].reduce((s, k) => s + (b[k].done ? b[k].credits : 0), 0) : 0;
  const poster = `/api/map/poster.png?size=square${dist ? `&district=${dist}` : ''}`;
  const caption = `${dist ? `Businesses in ${DISTRICTS.find((d) => d[0] === dist)[1]}` : 'Thousands of businesses in Bangladesh'} are advertising on Facebook right now — see the live map: https://map.specter.monster${dist ? `/d/${dist}` : ''}`;

  const reload = async () => {
    const a = await api('/map/me').catch(() => null);
    if (a) setAcct(a);
  };
  const showResult = (q) => {
    const who = BRAND[q.connect]?.name || 'Account';
    if (q.ok === '1') setNews({ ok: true, t: Number(q.credits) > 0 ? `${who} connected — you got ${q.credits} credits.` : `${who} is connected.` });
    else if (q.error) setNews({ ok: false, t: String(q.error) });
  };
  // opened by the link back from Facebook / LinkedIn (bdadmap://credits?connect=…)
  useEffect(() => {
    if (params.connect) {
      showResult(params);
      reload();
    }
  }, [params.connect]);

  const connect = async (k) => {
    setBusy(k);
    setNews(null);
    try {
      const r = await api(`/map/connect/${k}`, { method: 'POST', body: { client: 'app' } });
      const res = await WebBrowser.openAuthSessionAsync(r.url, 'bdadmap://credits');
      if (res.type === 'success' && res.url) showResult(queryOf(res.url));
      await reload();
    } catch (e) {
      setNews({ ok: false, t: e.message });
    } finally {
      setBusy('');
    }
  };
  const share = async () => {
    setBusy('share');
    setMsg({ t: '', ok: false });
    try {
      await Clipboard.setStringAsync(caption);
      await sharePicture(poster, `bd-ad-map${dist ? `-${dist}` : ''}.png`, 'Post it on social media');
      setMsg({ t: 'Text copied — paste it with the picture.', ok: true });
      api('/map/event', { method: 'POST', body: { type: 'poster-download', data: { district: dist || 'bd', from: 'app' } } }).catch(() => {});
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    } finally {
      setBusy('');
    }
  };
  const claim = async () => {
    setBusy('claim');
    setMsg({ t: '', ok: false });
    try {
      const r = await api('/map/share-claim', { method: 'POST', body: { url: link.trim() } });
      setAcct((a) => ({ ...a, credits: r.credits, shareClaimed: true, bonus: a?.bonus && { ...a.bonus, post: { ...a.bonus.post, done: true } } }));
      setDone(true);
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    } finally {
      setBusy('');
    }
  };

  const social = (k) => {
    const s = b?.[k];
    if (!s) return null;
    const right = s.done ? (
      <Done n={s.credits} />
    ) : s.ready === false ? (
      <View style={{ paddingHorizontal: 10, height: 28, justifyContent: 'center', borderRadius: R.pill, backgroundColor: C.field }}>
        <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.muted }}>Coming soon</Text>
      </View>
    ) : (
      <Pressable
        onPress={() => { tap(); connect(k); }}
        disabled={!!busy}
        accessibilityRole="button"
        accessibilityLabel={`Connect ${BRAND[k].name} for ${s.credits} credits`}
        style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: R.pill, backgroundColor: BRAND[k].bg, justifyContent: 'center', opacity: busy && busy !== k ? 0.5 : pressed ? 0.85 : 1 })}
      >
        <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#fff' }}>{busy === k ? 'Opening…' : `Connect · +${s.credits}`}</Text>
      </Pressable>
    );
    return (
      <Way
        icon={
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: BRAND[k].bg, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={20} height={20} viewBox="0 0 24 24"><Path d={BRAND[k].d} fill="#fff" /></Svg>
          </View>
        }
        title={`Connect ${BRAND[k].name}`}
        sub={s.done ? `Connected${s.name ? ` as ${s.name}` : ''}` : 'Just a login — we never post for you'}
        right={right}
      />
    );
  };

  return (
    <Plain>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step="Credits" onBack={() => (router.canGoBack() ? router.back() : router.replace('/map'))} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Animated.View entering={ZoomIn.duration(350)}>
              <LinearGradient colors={['#3F78FF', C.brandDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ borderRadius: R.xl, padding: 20 }, shadow(2)]}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>Your credits</Text>
                    <Text style={{ fontFamily: F.display, color: '#fff', fontSize: 40, letterSpacing: -1 }}>{acct?.names ? 'Unlimited' : num(credits)}</Text>
                    <Text style={{ fontFamily: F.medium, fontSize: 12.5, color: 'rgba(255,255,255,0.85)' }}>{acct?.names ? 'Your plan shows every business' : '1 credit = name, phone & email of one business'}</Text>
                  </View>
                  <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
                    <Coins size={28} color="#FCD34D" strokeWidth={2} />
                  </View>
                </View>
                {!!b && (
                  <View style={{ marginTop: 16 }} accessible accessibilityLabel={`${earned} of ${total} free credits earned`}>
                    <Text style={{ fontFamily: F.semi, fontSize: 12, color: 'rgba(255,255,255,0.85)' }}>{num(earned)} of {num(total)} free credits earned</Text>
                    <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.22)', marginTop: 6, overflow: 'hidden' }}>
                      <View style={{ height: 8, borderRadius: 4, backgroundColor: '#fff', width: `${Math.min(100, (earned / total) * 100)}%` }} />
                    </View>
                  </View>
                )}
              </LinearGradient>
            </Animated.View>

            {!!news && (
              <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 14, padding: 12, borderRadius: R.m, backgroundColor: news.ok ? C.greenSoft : '#FEF3C7' }}>
                {news.ok ? <CircleCheck size={18} color={C.green} /> : <CircleAlert size={18} color="#B45309" />}
                <Text style={{ flex: 1, fontFamily: F.semi, fontSize: 13.5, color: news.ok ? '#065F46' : '#78350F' }}>{news.t}</Text>
              </View>
            )}

            {!!b && (
              <Animated.View entering={FadeInDown.delay(60)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22, marginBottom: 6 }}>
                  <Gift size={20} color={C.brand} />
                  <Text style={TYPE.h2}>Get {total} free credits</Text>
                </View>
                <Card style={{ paddingVertical: 4 }}>
                  <Way
                    icon={<View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center' }}><Gift size={20} color="#fff" /></View>}
                    title="Welcome gift"
                    sub={`${b.welcome.credits} credits for joining`}
                    right={<Done n={b.welcome.credits} />}
                  />
                  <View style={{ height: 1, backgroundColor: C.line }} />
                  {social('facebook')}
                  <View style={{ height: 1, backgroundColor: C.line }} />
                  {social('linkedin')}
                  <View style={{ height: 1, backgroundColor: C.line }} />
                  <Way
                    icon={<View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#FBBF24', alignItems: 'center', justifyContent: 'center' }}><Share2 size={19} color={C.ink} /></View>}
                    title="Post about the map"
                    sub={claimed ? 'Thanks for sharing!' : 'Facebook, LinkedIn, Instagram, X… — steps below'}
                    right={claimed ? <Done n={n} /> : <View style={{ paddingHorizontal: 10, height: 28, justifyContent: 'center', borderRadius: R.pill, backgroundColor: '#FEF3C7' }}><Text style={{ fontFamily: F.bold, fontSize: 12.5, color: '#92400E' }}>+{n}</Text></View>}
                  />
                </Card>
              </Animated.View>
            )}

            {done ? (
              <Animated.View entering={ZoomIn} style={{ alignItems: 'center', marginTop: 28 }}>
                <CircleCheck size={56} color={C.green} strokeWidth={1.8} />
                <Text style={[TYPE.h1, { textAlign: 'center', marginTop: 10 }]}>You got {n} credits</Text>
                <Text style={[TYPE.body, { textAlign: 'center', marginTop: 4 }]}>Tap any business on the map, then “View details”.</Text>
                <Btn title="Back to the map" kind="dark" onPress={() => (router.canGoBack() ? router.back() : router.replace('/map'))} style={{ marginTop: 22, alignSelf: 'stretch' }} />
              </Animated.View>
            ) : (
              <Animated.View entering={FadeInDown.delay(120)}>
                <Text style={[TYPE.h2, { marginTop: 22 }]}>{claimed ? 'Share the live map' : `Post and get ${n} credits`}</Text>
                <Text style={[TYPE.body, { marginTop: 2, marginBottom: 12 }]}>{claimed ? 'You already got your post credits — sharing is still free.' : 'Post our poster on your social media, then paste the post link here.'}</Text>

                <Card>
                  <Step n={1} title="Pick a poster" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 12 }}>
                    {DISTRICTS.map(([k, l]) => <Chip key={k || 'bd'} label={l} on={dist === k} onPress={() => setDist(k)} />)}
                  </ScrollView>
                  <Image source={{ uri: url(poster) }} accessibilityLabel="The poster" style={{ width: '100%', aspectRatio: 1, borderRadius: R.m, backgroundColor: C.brandSoft }} />
                  <View style={{ height: 16 }} />
                  <Step n={2} title="Post it on social media" sub="Facebook, LinkedIn, Instagram, X — post as Public" />
                  <Btn title="Share poster" icon={Share2} loading={busy === 'share'} onPress={share} style={{ marginTop: 12 }} />
                </Card>

                {!claimed && (
                  <Card style={{ marginTop: 12 }}>
                    <Step n={3} title="Paste your post's link" sub="On your post: Share → Copy link" />
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      <TextInput
                        value={link}
                        onChangeText={setLink}
                        placeholder="https://www.facebook.com/…"
                        placeholderTextColor={C.faint}
                        autoCapitalize="none"
                        keyboardType="url"
                        accessibilityLabel="Your post's link"
                        style={{ flex: 1, height: 48, borderRadius: R.m, backgroundColor: C.field, paddingHorizontal: 14, fontFamily: F.medium, fontSize: 14, color: C.ink }}
                      />
                      <Pressable onPress={async () => setLink((await Clipboard.getStringAsync()) || '')} accessibilityRole="button" style={{ height: 48, paddingHorizontal: 14, borderRadius: R.m, backgroundColor: C.brandSoft, justifyContent: 'center' }}>
                        <Text style={{ fontFamily: F.semi, fontSize: 13.5, color: C.brand }}>Paste</Text>
                      </Pressable>
                    </View>
                    <Btn title={`Get my ${n} credits`} kind="dark" icon={Gift} loading={busy === 'claim'} disabled={link.trim().length < 15} onPress={claim} style={{ marginTop: 12 }} />
                    <Text style={[TYPE.small, { textAlign: 'center', marginTop: 8 }]}>One time per account. Keep the post public.</Text>
                  </Card>
                )}
                {!!msg.t && <Text accessibilityLiveRegion="polite" style={{ marginTop: 12, textAlign: 'center', fontFamily: F.semi, fontSize: 13, color: msg.ok ? C.green : C.red }}>{msg.t}</Text>}
              </Animated.View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Plain>
  );
}
