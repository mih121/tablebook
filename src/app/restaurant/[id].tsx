import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FloorMap, tableState } from '@/components/FloorMap';
import { MenuList } from '@/components/MenuList';
import { Button, Chip, ErrorBox } from '@/components/ui';
import { api } from '@/lib/api';
import { colors, radius } from '@/lib/theme';
import { bookableDays, formatInZone, timeSlots } from '@/lib/time';
import type { RestaurantDetail, RestaurantTable } from '@/lib/types';

export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<RestaurantDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'book' | 'menu'>('book');

  const [party, setParty] = useState(2);
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [busyLoading, setBusyLoading] = useState(false);
  const [selected, setSelected] = useState<RestaurantTable | null>(null);

  const load = useCallback(async () => {
    try { setError(null); setData(await api.getRestaurant(String(id))); }
    catch (e) { setError((e as Error).message || 'Could not load restaurant'); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const r = data?.restaurant;
  const days = useMemo(() => (r ? bookableDays(r) : []), [r]);
  const slots = useMemo(() => (r && day ? timeSlots(r, day) : []), [r, day]);
  const maxSeats = useMemo(() => Math.max(1, ...(data?.tables.map((t) => t.seats) ?? [1])), [data]);
  const slot = slots.find((s) => s.time === time) ?? null;

  // Default to the first bookable day / first slot
  useEffect(() => { if (days.length && !day) setDay(days[0].key); }, [days, day]);
  useEffect(() => {
    if (!slots.length) { setTime(null); return; }
    if (!time || !slots.some((s) => s.time === time)) {
      const evening = slots.find((s) => s.time >= '19:00') ?? slots[0];
      setTime(evening.time);
    }
  }, [slots, time]);

  // Which tables are taken at the chosen time?
  useEffect(() => {
    if (!r || !slot) return;
    let alive = true;
    setBusyLoading(true);
    const end = new Date(slot.startsAt.getTime() + r.booking_minutes * 60000);
    api.busyTables(r.id, slot.startsAt, end)
      .then((b) => { if (alive) setBusy(b); })
      .catch(() => { if (alive) setBusy(new Set()); })
      .finally(() => alive && setBusyLoading(false));
    return () => { alive = false; };
  }, [r, slot?.startsAt.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drop the selection if it no longer fits
  useEffect(() => {
    if (selected && tableState(selected, party, busy, selected.id) !== 'selected') setSelected(null);
  }, [party, busy, selected]);

  if (error && !data) return <ErrorBox message={error} onRetry={load} />;
  if (!data || !r) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  const freeCount = data.tables.filter((t) => tableState(t, party, busy, null) === 'free').length;
  const accent = r.accent_color;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: r.name }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Text style={s.title}>{r.name}</Text>
        <Text style={s.sub}>{[r.cuisine, r.address].filter(Boolean).join(' · ')}</Text>
        {r.phone ? (
          <Pressable onPress={() => Linking.openURL(`tel:${r.phone!.replace(/\s/g, '')}`)}>
            <Text style={[s.sub, { color: accent, marginTop: 2 }]}>{r.phone}</Text>
          </Pressable>
        ) : null}

        <View style={s.segment}>
          {(['book', 'menu'] as const).map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} style={[s.segBtn, tab === k && { backgroundColor: colors.card }]}>
              <Text style={[s.segText, tab === k && { color: colors.text }]}>{k === 'book' ? 'Book a table' : 'Menu'}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'menu' ? (
          <MenuList menu={data.menu} accent={accent} />
        ) : (
          <>
            <Text style={s.h}>Guests</Text>
            <View style={s.stepper}>
              <StepBtn label="−" onPress={() => setParty((p) => Math.max(1, p - 1))} disabled={party <= 1} />
              <Text style={s.party}>{party} {party === 1 ? 'guest' : 'guests'}</Text>
              <StepBtn label="+" onPress={() => setParty((p) => Math.min(maxSeats, p + 1))} disabled={party >= maxSeats} />
            </View>

            <Text style={s.h}>Day</Text>
            {days.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {days.map((d) => <Chip key={d.key} label={d.label} sub={d.sub} active={d.key === day} onPress={() => setDay(d.key)} color={accent} />)}
              </ScrollView>
            ) : <Text style={s.muted}>No bookable days right now.</Text>}

            <Text style={s.h}>Time</Text>
            {slots.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {slots.map((sl) => <Chip key={sl.time} label={sl.time} active={sl.time === time} onPress={() => setTime(sl.time)} color={accent} />)}
              </ScrollView>
            ) : <Text style={s.muted}>No more times today. Pick another day.</Text>}

            {slot && (
              <>
                <View style={s.mapHead}>
                  <Text style={[s.h, { marginTop: 0, marginBottom: 0 }]}>Choose your table</Text>
                  <Text style={s.muted}>{busyLoading ? 'Checking…' : `${freeCount} available`}</Text>
                </View>
                <FloorMap
                  restaurant={r} tables={data.tables} busy={busy} partySize={party}
                  selectedId={selected?.id ?? null} onSelect={setSelected} loading={busyLoading}
                />
                {freeCount === 0 && !busyLoading && (
                  <Text style={[s.muted, { marginTop: 10 }]}>No table fits {party} guests at {time}. Try another time.</Text>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      {tab === 'book' && (
        <View style={[s.bar, { paddingBottom: 12 + insets.bottom }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            {selected && slot ? (
              <>
                <Text style={s.barTitle}>Table {selected.label}{selected.area ? ` · ${selected.area}` : ''}</Text>
                <Text style={s.barSub}>{formatInZone(slot.startsAt, r.timezone)} · {party} guests</Text>
              </>
            ) : (
              <Text style={s.barSub}>Tap a green table on the map</Text>
            )}
          </View>
          <Button
            title="Reserve"
            color={accent}
            disabled={!selected || !slot}
            onPress={() => selected && slot && router.push({
              pathname: '/book',
              params: { rid: r.id, tid: selected.id, start: slot.startsAt.toISOString(), party: String(party) },
            })}
          />
        </View>
      )}
    </View>
  );
}

function StepBtn({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[s.stepBtn, disabled && { opacity: 0.35 }]} accessibilityLabel={label === '+' ? 'More guests' : 'Fewer guests'}>
      <Text style={s.stepText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  sub: { fontSize: 14, color: colors.muted, marginTop: 4 },
  muted: { fontSize: 13, color: colors.muted },
  segment: { flexDirection: 'row', backgroundColor: '#EFEAE3', borderRadius: radius.md, padding: 4, marginVertical: 18 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, alignItems: 'center' },
  segText: { fontWeight: '700', color: colors.muted, fontSize: 15 },
  h: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 18, marginBottom: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  stepText: { fontSize: 22, fontWeight: '600', color: colors.text, marginTop: -2 },
  party: { fontSize: 17, fontWeight: '700', marginHorizontal: 18, minWidth: 80, textAlign: 'center', color: colors.text },
  mapHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 10 },
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border,
  },
  barTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  barSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
});
