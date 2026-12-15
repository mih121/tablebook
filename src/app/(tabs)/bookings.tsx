import { useFocusEffect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Button, Card, ErrorBox, StatusBadge } from '@/components/ui';
import { api, IS_DEMO } from '@/lib/api';
import { confirmDialog, notify } from '@/lib/dialog';
import { colors, radius } from '@/lib/theme';
import { formatInZone } from '@/lib/time';
import type { GuestAction, MyReservation } from '@/lib/types';

export default function BookingsScreen() {
  const [items, setItems] = useState<MyReservation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setError(null); setItems(await api.myReservations()); }
    catch (e) { setError((e as Error).message || 'Could not load bookings'); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  // Live updates: the moment the restaurant clicks in their email, this list changes.
  useEffect(() => api.subscribeMine(() => { load(); }), [load]);

  const act = async (r: MyReservation, action: GuestAction) => {
    const q = {
      cancel: ['Cancel booking?', `Your table at ${r.restaurant.name} will be released.`, 'Cancel booking'],
      accept_rebook: ['Accept new time?', `${formatInZone(r.proposed_starts_at!, r.restaurant.timezone)} at ${r.restaurant.name}.`, 'Accept'],
      decline_rebook: ['Decline new time?', 'The booking will be cancelled.', 'Decline'],
    }[action];
    if (!(await confirmDialog(q[0], q[1], q[2], action !== 'accept_rebook'))) return;
    setBusyId(r.id);
    try { await api.guestAction(r.id, action); await load(); }
    catch (e) { notify('Could not update', (e as Error).message); }
    finally { setBusyId(null); }
  };

  if (error && !items) return <ErrorBox message={error} onRetry={load} />;
  if (!items) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  const now = Date.now();
  const upcoming = items.filter((r) => new Date(r.ends_at).getTime() > now && r.status !== 'cancelled');
  const past = items.filter((r) => !upcoming.includes(r));

  return (
    <FlatList
      data={[...upcoming, ...past]}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListEmptyComponent={
        <View style={{ alignItems: 'center', marginTop: 60 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>No bookings yet</Text>
          <Text style={{ color: colors.muted, marginTop: 6, marginBottom: 18 }}>Pick a restaurant and choose your table.</Text>
          <Button title="Find a table" onPress={() => router.navigate('/')} />
        </View>
      }
      renderItem={({ item: r, index }) => {
        const isPast = !upcoming.includes(r);
        const tz = r.restaurant.timezone;
        return (
          <View>
            {index === upcoming.length && past.length > 0 && <Text style={s.section}>Past & cancelled</Text>}
            <Card style={[s.card, isPast && { opacity: 0.6 }]}>
              <View style={s.row}>
                <Text style={s.name}>{r.restaurant.name}</Text>
                <StatusBadge status={r.status} />
              </View>
              <Text style={s.when}>{formatInZone(r.starts_at, tz)}</Text>
              <Text style={s.meta}>{r.party_size} {r.party_size === 1 ? 'guest' : 'guests'} · Table {r.table?.label ?? '–'}</Text>
              {r.status === 'cancelled' && r.cancelled_by === 'restaurant' && (
                <Text style={s.info}>The restaurant could not take this booking{r.restaurant_message ? `: “${r.restaurant_message}”` : '.'}</Text>
              )}
              {r.status === 'pending' && <Text style={s.info}>Waiting for {r.restaurant.name} to confirm. You'll be notified.</Text>}

              {r.status === 'rebook_proposed' && r.proposed_starts_at && (
                <View style={s.proposal}>
                  <Text style={s.propTitle}>The restaurant suggests another time</Text>
                  <Text style={s.propWhen}>{formatInZone(r.proposed_starts_at, tz)}{r.proposed_table ? ` · Table ${r.proposed_table.label}` : ''}</Text>
                  {r.restaurant_message ? <Text style={s.info}>“{r.restaurant_message}”</Text> : null}
                  <View style={s.actions}>
                    <Button title="Accept" style={{ flex: 1 }} color={colors.ok} loading={busyId === r.id} onPress={() => act(r, 'accept_rebook')} />
                    <Button title="Decline" variant="secondary" style={{ flex: 1 }} disabled={busyId === r.id} onPress={() => act(r, 'decline_rebook')} />
                  </View>
                </View>
              )}

              {!isPast && (
                <View style={s.links}>
                  {r.restaurant.phone ? (
                    <Pressable onPress={() => Linking.openURL(`tel:${r.restaurant.phone!.replace(/\s/g, '')}`)}>
                      <Text style={s.link}>Call restaurant</Text>
                    </Pressable>
                  ) : <View />}
                  {r.status !== 'rebook_proposed' && (
                    <Pressable onPress={() => act(r, 'cancel')} disabled={busyId === r.id}>
                      <Text style={[s.link, { color: colors.danger }]}>Cancel booking</Text>
                    </Pressable>
                  )}
                </View>
              )}

              {IS_DEMO && !isPast && 'demo_token' in r && (
                <View style={s.demo}>
                  <Text style={s.demoTitle}>Demo: be the restaurant</Text>
                  <Text style={s.demoText}>These are the buttons from the restaurant's email.</Text>
                  <View style={s.actions}>
                    {(['confirm', 'rebook', 'cancel'] as const).map((a) => (
                      <Pressable key={a} style={s.demoBtn}
                        onPress={() => router.push({ pathname: '/r/[token]', params: { token: String((r as { demo_token: string }).demo_token), a } })}>
                        <Text style={s.demoBtnText}>{a === 'confirm' ? '✓ Confirm' : a === 'rebook' ? '↻ New time' : '✕ Cancel'}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </Card>
          </View>
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1, marginVertical: 10 },
  card: { marginBottom: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 17, fontWeight: '800', color: colors.text, flexShrink: 1 },
  when: { fontSize: 16, fontWeight: '600', color: colors.text, marginTop: 8 },
  meta: { fontSize: 14, color: colors.muted, marginTop: 2 },
  info: { fontSize: 13, color: colors.muted, marginTop: 8, lineHeight: 18 },
  proposal: { backgroundColor: '#EFF6FF', borderRadius: radius.md, padding: 12, marginTop: 12 },
  propTitle: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
  propWhen: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand },
  demo: { marginTop: 14, borderTopWidth: 1, borderTopColor: colors.border, borderStyle: 'dashed', paddingTop: 12 },
  demoTitle: { fontSize: 13, fontWeight: '800', color: colors.warn },
  demoText: { fontSize: 12, color: colors.muted, marginTop: 2 },
  demoBtn: { flex: 1, backgroundColor: colors.warnSoft, borderRadius: radius.sm, paddingVertical: 9, alignItems: 'center' },
  demoBtnText: { fontSize: 13, fontWeight: '700', color: colors.warn },
});
