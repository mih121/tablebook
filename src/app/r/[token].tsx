// The restaurant's one-click page. Email buttons link here: /r/<secret>?a=confirm|rebook|cancel
// Confirm and cancel happen immediately on open (one click). Rebook shows a time picker.
// Because the action runs from JavaScript, email link scanners that only fetch the URL can't trigger it.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Chip, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { colors, radius } from '@/lib/theme';
import { bookableDays, formatInZone, timeSlots } from '@/lib/time';
import type { ActionView } from '@/lib/types';

type Mode = 'working' | 'done' | 'rebook' | 'error';

export default function RestaurantActionScreen() {
  const { token, a } = useLocalSearchParams<{ token: string; a?: string }>();
  const [view, setView] = useState<ActionView | null>(null);
  const [mode, setMode] = useState<Mode>('working');
  const [error, setError] = useState<string | null>(null);
  const [justDid, setJustDid] = useState<string | null>(null);
  const started = useRef(false);

  const run = async (action: 'view' | 'confirm' | 'cancel' | 'rebook', extra?: { new_starts_at?: string; message?: string }) => {
    setMode('working'); setError(null);
    try {
      const v = await api.restaurantAction(String(token), action, extra);
      setView(v);
      setJustDid(action === 'view' ? null : action);
      setMode(action === 'view' && a === 'rebook' ? 'rebook' : 'done');
    } catch (e) {
      setError((e as Error).message);
      // Still try to show the booking so the restaurant can choose something else
      if (action !== 'view') {
        try { setView(await api.restaurantAction(String(token), 'view')); setMode('done'); return; } catch {}
      }
      setMode('error');
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (a === 'confirm' || a === 'cancel') run(a);
    else run('view');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const res = view?.reservation;
  const r = view?.restaurant;

  return (
    <ScrollView contentContainerStyle={s.page}>
      <Stack.Screen options={{ title: r?.name ?? 'Booking request' }} />
      <View style={s.wrap}>
        {mode === 'working' && !view && <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />}
        {mode === 'error' && !view && <Card><Text style={s.err}>{error}</Text></Card>}

        {res && r && (
          <>
            {justDid && !error && <Banner action={justDid} status={res.status} />}
            {error ? <Card style={{ marginBottom: 14, borderColor: colors.danger }}><Text style={s.err}>{error}</Text></Card> : null}

            <Card style={{ marginBottom: 16 }}>
              <View style={s.row}>
                <Text style={s.h1}>{res.customer_name}</Text>
                <StatusBadge status={res.status} />
              </View>
              <Detail k="When" v={formatInZone(res.starts_at, r.timezone)} />
              <Detail k="Guests" v={String(res.party_size)} />
              <Detail k="Table" v={res.table_label} />
              <Detail k="Phone" v={res.customer_phone} />
              {res.customer_email ? <Detail k="Email" v={res.customer_email} /> : null}
              {res.note ? <Detail k="Note" v={res.note} /> : null}
              {res.status === 'rebook_proposed' && res.proposed_starts_at && (
                <Detail k="You proposed" v={`${formatInZone(res.proposed_starts_at, r.timezone)}${res.proposed_table_label ? ` · Table ${res.proposed_table_label}` : ''} (waiting for guest)`} />
              )}
              {res.status === 'cancelled' && res.cancelled_by === 'guest' && <Text style={[s.err, { marginTop: 10 }]}>The guest cancelled this booking.</Text>}
            </Card>

            {mode === 'rebook'
              ? <RebookPicker view={view!} onCancel={() => setMode('done')} onSubmit={(iso, msg) => run('rebook', { new_starts_at: iso, message: msg })} />
              : !(res.status === 'cancelled' && res.cancelled_by === 'guest') && (
                <View style={{ gap: 10 }}>
                  {res.status !== 'confirmed' && <Button title="✓ Confirm booking" color={colors.ok} loading={mode === 'working'} onPress={() => run('confirm')} />}
                  <Button title="↻ Propose another time" variant="secondary" disabled={mode === 'working'} onPress={() => { setError(null); setMode('rebook'); }} />
                  {res.status !== 'cancelled' && <Button title="✕ Cancel booking" variant="ghost" color={colors.danger} disabled={mode === 'working'} onPress={() => run('cancel')} />}
                </View>
              )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Banner({ action, status }: { action: string; status: string }) {
  const map: Record<string, [string, string, string]> = {
    confirm: ['Booking confirmed ✓', 'The guest has been notified.', colors.ok],
    cancel: ['Booking cancelled', 'The guest has been notified and the table is free.', colors.danger],
    rebook: ['New time sent ↻', 'The guest can accept or decline it in the app. You will get an email.', '#1D4ED8'],
  };
  const m = map[action];
  if (!m || (action === 'confirm' && status !== 'confirmed')) return null;
  return (
    <View style={[s.banner, { backgroundColor: m[2] }]}>
      <Text style={s.bannerTitle}>{m[0]}</Text>
      <Text style={s.bannerText}>{m[1]}</Text>
    </View>
  );
}

function Detail({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.detail}>
      <Text style={s.k}>{k}</Text>
      <Text style={s.v}>{v}</Text>
    </View>
  );
}

function RebookPicker({ view, onSubmit, onCancel }: { view: ActionView; onSubmit: (iso: string, msg: string) => void; onCancel: () => void }) {
  const r = view.restaurant;
  const days = useMemo(() => bookableDays(r), [r]);
  const [day, setDay] = useState(days[0]?.key ?? '');
  const slots = useMemo(() => (day ? timeSlots(r, day) : []), [r, day]);
  const [time, setTime] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const chosen = slots.find((x) => x.time === time);

  return (
    <Card>
      <Text style={s.h2}>Propose another time</Text>
      <Text style={s.label}>Day</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {days.map((d) => <Chip key={d.key} label={d.label} sub={d.sub} active={d.key === day} onPress={() => { setDay(d.key); setTime(null); }} />)}
      </ScrollView>
      <Text style={s.label}>Time</Text>
      <View style={s.times}>
        {slots.length ? slots.map((sl) => (
          <View key={sl.time} style={{ marginBottom: 8 }}>
            <Chip label={sl.time} active={sl.time === time} onPress={() => setTime(sl.time)} />
          </View>
        )) : <Text style={s.label}>No times left on this day.</Text>}
      </View>
      <Text style={s.label}>Message to the guest (optional)</Text>
      <TextInput value={msg} onChangeText={setMsg} placeholder="e.g. We're full at 19:00, but 20:30 works!" placeholderTextColor={colors.faint} style={s.input} maxLength={300} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Button title="Back" variant="secondary" style={{ flex: 1 }} onPress={onCancel} />
        <Button title={chosen ? `Send ${time}` : 'Pick a time'} style={{ flex: 2 }} disabled={!chosen} onPress={() => chosen && onSubmit(chosen.startsAt.toISOString(), msg.trim())} />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 60, alignItems: 'center' },
  wrap: { width: '100%', maxWidth: 560 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 },
  h1: { fontSize: 22, fontWeight: '800', color: colors.text, flexShrink: 1 },
  h2: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 12 },
  detail: { flexDirection: 'row', paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  k: { width: 100, fontSize: 14, color: colors.muted, marginBottom: 6 },
  v: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  label: { fontSize: 14, color: colors.muted, marginBottom: 6, marginTop: 4 },
  err: { color: colors.danger, fontWeight: '600' },
  banner: { borderRadius: radius.lg, padding: 18, marginBottom: 14 },
  bannerTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  bannerText: { color: '#ffffffdd', fontSize: 14, marginTop: 4 },
  times: { flexDirection: 'row', flexWrap: 'wrap' },
  input: {
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.text,
  },
});
