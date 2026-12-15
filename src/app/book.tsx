import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, ErrorBox, Field } from '@/components/ui';
import { api, IS_DEMO } from '@/lib/api';
import { notify } from '@/lib/dialog';
import { loadProfile, saveProfile } from '@/lib/profile';
import { getPushToken } from '@/lib/push';
import { colors } from '@/lib/theme';
import { formatInZone } from '@/lib/time';
import type { RestaurantDetail } from '@/lib/types';

export default function BookScreen() {
  const p = useLocalSearchParams<{ rid: string; tid: string; start: string; party: string }>();
  const [data, setData] = useState<RestaurantDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getRestaurant(String(p.rid)).then(setData).catch((e) => setLoadError(e.message));
    loadProfile().then((pr) => { setName(pr.name); setPhone(pr.phone); setEmail(pr.email); });
  }, [p.rid]);

  if (loadError) return <ErrorBox message={loadError} />;
  if (!data) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  const r = data.restaurant;
  const table = data.tables.find((t) => t.id === p.tid);
  const party = Number(p.party);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Please enter your name.');
    if (!/^[+\d][\d\s\-()]{5,}$/.test(phone.trim())) return setError('Please enter a phone number the restaurant can call.');
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('That email address looks wrong.');
    setSending(true);
    try {
      await saveProfile({ name: name.trim(), phone: phone.trim(), email: email.trim() });
      const push_token = await getPushToken();
      await api.createReservation({
        restaurant_id: r.id, table_id: String(p.tid), starts_at: String(p.start), party_size: party,
        customer_name: name.trim(), customer_phone: phone.trim(), customer_email: email.trim() || undefined,
        note: note.trim() || undefined, push_token,
      });
      if (router.canDismiss()) router.dismissAll();
      router.replace('/bookings');
      notify('Request sent', `${r.name} has been notified. You'll see their answer in My bookings${push_token ? ' and get a notification' : ''}.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card style={{ marginBottom: 20 }}>
          <Text style={s.rName}>{r.name}</Text>
          <Text style={s.line}>{formatInZone(String(p.start), r.timezone)}</Text>
          <Text style={s.line}>{party} {party === 1 ? 'guest' : 'guests'} · Table {table?.label ?? '?'}{table?.area ? ` (${table.area})` : ''}</Text>
        </Card>

        <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder="Your name" />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="+386 …" />
        <Field label="Email (optional, for updates)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
        <Field label="Note for the restaurant (optional)" value={note} onChangeText={setNote} placeholder="Birthday, high chair, allergies…" multiline style={[s.note]} maxLength={500} />

        {error ? <Text style={s.error}>{error}</Text> : null}
        <Button title="Send booking request" onPress={submit} loading={sending} color={r.accent_color} />
        <Text style={s.hint}>
          The restaurant confirms by email, usually within minutes.{IS_DEMO ? ' (Demo: nothing is really sent.)' : ''}
        </Text>
        <View style={{ height: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  rName: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6 },
  line: { fontSize: 15, color: colors.text, marginTop: 2 },
  note: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14,
    paddingVertical: 12, fontSize: 16, minHeight: 80, textAlignVertical: 'top', color: colors.text,
  },
  error: { color: colors.danger, marginBottom: 12, fontWeight: '600' },
  hint: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 12 },
});
