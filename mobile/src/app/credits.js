// Credits: the balance, and the 10 free ones — share our poster on Facebook (straight from the phone's share sheet),
// paste the post's link, get 10 credits. 1 credit = one business in full.
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { CircleCheck, Coins, Gift, Share2 } from 'lucide-react-native';
import { Text, TextInput } from '../components/T';
import { Btn, Card, Chip, Plain, StepHeader } from '../components/ui';
import { api, num, url } from '../lib/api';
import { useAuth } from '../lib/auth';
import { sharePicture } from '../lib/share';
import { C, F, R, TYPE, shadow } from '../lib/theme';

const DISTRICTS = [['', 'All Bangladesh'], ['dhaka', 'Dhaka'], ['chittagong', 'Chittagong'], ['narayanganj', 'Narayanganj'], ['gazipur', 'Gazipur'], ['sylhet', 'Sylhet'], ['comilla', 'Comilla'], ['rajshahi', 'Rajshahi'], ['khulna', 'Khulna'], ['bogra', 'Bogra']];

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

export default function Credits() {
  const { acct, setAcct } = useAuth();
  const [dist, setDist] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState({ t: '', ok: false });
  const [done, setDone] = useState(false);
  const credits = acct?.credits || 0;
  const n = acct?.shareCredits || 10;
  const claimed = acct?.shareClaimed || done;
  const poster = `/api/map/poster.png?size=square${dist ? `&district=${dist}` : ''}`;
  const caption = `${dist ? `Businesses in ${DISTRICTS.find((d) => d[0] === dist)[1]}` : 'Thousands of businesses in Bangladesh'} are advertising on Facebook right now — see the live map: https://map.specter.monster${dist ? `/d/${dist}` : ''}`;

  const share = async () => {
    setBusy('share');
    setMsg({ t: '', ok: false });
    try {
      await Clipboard.setStringAsync(caption);
      await sharePicture(poster, `bd-ad-map${dist ? `-${dist}` : ''}.png`, 'Post it on Facebook');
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
      setAcct((a) => ({ ...a, credits: r.credits, shareClaimed: true }));
      setDone(true);
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    } finally {
      setBusy('');
    }
  };

  return (
    <Plain>
      <SafeAreaView style={{ flex: 1 }}>
        <StepHeader step="Credits" onBack={() => router.back()} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Animated.View entering={ZoomIn.duration(350)}>
              <LinearGradient colors={['#3F78FF', C.brandDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ borderRadius: R.xl, padding: 20, flexDirection: 'row', alignItems: 'center' }, shadow(2)]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>Your credits</Text>
                  <Text style={{ fontFamily: F.display, color: '#fff', fontSize: 40, letterSpacing: -1 }}>{acct?.names ? 'Unlimited' : num(credits)}</Text>
                  <Text style={{ fontFamily: F.medium, fontSize: 12.5, color: 'rgba(255,255,255,0.85)' }}>{acct?.names ? 'Your plan shows every business' : '1 credit shows one business in full'}</Text>
                </View>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
                  <Coins size={28} color="#FCD34D" strokeWidth={2} />
                </View>
              </LinearGradient>
            </Animated.View>

            {done ? (
              <Animated.View entering={ZoomIn} style={{ alignItems: 'center', marginTop: 34 }}>
                <CircleCheck size={56} color={C.green} strokeWidth={1.8} />
                <Text style={[TYPE.h1, { textAlign: 'center', marginTop: 10 }]}>You got {n} credits</Text>
                <Text style={[TYPE.body, { textAlign: 'center', marginTop: 4 }]}>Tap any business on the map, then “View details”.</Text>
                <Btn title="Back to the map" kind="dark" onPress={() => router.back()} style={{ marginTop: 22, alignSelf: 'stretch' }} />
              </Animated.View>
            ) : (
              <Animated.View entering={FadeInDown.delay(80)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24 }}>
                  <Gift size={20} color={C.brand} />
                  <Text style={TYPE.h2}>{claimed ? 'Share the live map' : `Get ${n} free credits`}</Text>
                </View>
                <Text style={[TYPE.body, { marginTop: 2, marginBottom: 12 }]}>{claimed ? 'You already got your free credits — sharing is still free.' : 'Post our poster on Facebook, then paste the post link here.'}</Text>

                <Card>
                  <Step n={1} title="Pick a poster" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 12 }}>
                    {DISTRICTS.map(([k, l]) => <Chip key={k || 'bd'} label={l} on={dist === k} onPress={() => setDist(k)} />)}
                  </ScrollView>
                  <Image source={{ uri: url(poster) }} style={{ width: '100%', aspectRatio: 1, borderRadius: R.m, backgroundColor: C.brandSoft }} />
                  <View style={{ height: 16 }} />
                  <Step n={2} title="Post it on Facebook" sub="Choose Facebook in the share menu, post as Public" />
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
                        style={{ flex: 1, height: 46, borderRadius: R.m, backgroundColor: C.field, paddingHorizontal: 14, fontFamily: F.medium, fontSize: 14, color: C.ink }}
                      />
                      <Pressable onPress={async () => setLink((await Clipboard.getStringAsync()) || '')} style={{ height: 46, paddingHorizontal: 14, borderRadius: R.m, backgroundColor: C.brandSoft, justifyContent: 'center' }}>
                        <Text style={{ fontFamily: F.semi, fontSize: 13.5, color: C.brand }}>Paste</Text>
                      </Pressable>
                    </View>
                    <Btn title={`Get my ${n} credits`} kind="dark" icon={Gift} loading={busy === 'claim'} disabled={link.trim().length < 15} onPress={claim} style={{ marginTop: 12 }} />
                    <Text style={[TYPE.small, { textAlign: 'center', marginTop: 8 }]}>One time per account. Keep the post public.</Text>
                  </Card>
                )}
                {!!msg.t && <Text style={{ marginTop: 12, textAlign: 'center', fontFamily: F.semi, fontSize: 13, color: msg.ok ? C.green : C.red }}>{msg.t}</Text>}
              </Animated.View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Plain>
  );
}
