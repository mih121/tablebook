import { Link } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { ErrorBox } from '@/components/ui';
import { api, IS_DEMO } from '@/lib/api';
import { colors, radius, shadow } from '@/lib/theme';
import type { Restaurant } from '@/lib/types';

export default function RestaurantsScreen() {
  const [items, setItems] = useState<Restaurant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      setError(null);
      setItems(await api.listRestaurants());
    } catch (e) {
      setError((e as Error).message || 'Could not load restaurants');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!items || !term) return items ?? [];
    return items.filter((r) => [r.name, r.cuisine, r.address].some((x) => x?.toLowerCase().includes(term)));
  }, [items, q]);

  if (error && !items) return <ErrorBox message={error} onRetry={load} />;
  if (!items) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  return (
    <FlatList
      data={filtered}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={
        <View>
          {IS_DEMO && (
            <View style={s.demo}>
              <Text style={s.demoText}>Demo mode: sample restaurants, nothing is really booked.</Text>
            </View>
          )}
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search by name, cuisine or street"
            placeholderTextColor={colors.faint}
            style={s.search}
            clearButtonMode="while-editing"
          />
        </View>
      }
      ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 30 }}>No restaurants match "{q}".</Text>}
      renderItem={({ item: r }) => (
        <Link href={{ pathname: '/restaurant/[id]', params: { id: r.id } }} asChild>
          <Pressable style={({ pressed }) => [s.card, pressed && { opacity: 0.9 }]}>
            <View style={[s.cover, { backgroundColor: r.accent_color }]}>
              <Text style={s.coverInitial}>{r.name.charAt(0)}</Text>
              {r.cuisine ? <Text style={s.cuisine}>{r.cuisine}</Text> : null}
            </View>
            <View style={{ padding: 14 }}>
              <Text style={s.name}>{r.name}</Text>
              {r.description ? <Text style={s.desc} numberOfLines={2}>{r.description}</Text> : null}
              <Text style={s.meta}>
                {r.address} · {r.open_time.slice(0, 5)}–{r.close_time.slice(0, 5)}
              </Text>
            </View>
          </Pressable>
        </Link>
      )}
    />
  );
}

const s = StyleSheet.create({
  demo: { backgroundColor: colors.warnSoft, borderRadius: radius.md, padding: 10, marginBottom: 12 },
  demoText: { color: colors.warn, fontSize: 13, fontWeight: '600' },
  search: {
    backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 16, color: colors.text,
  },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, marginBottom: 16, overflow: 'hidden', ...shadow },
  cover: { height: 110, justifyContent: 'flex-end', padding: 14 },
  coverInitial: { position: 'absolute', right: 16, top: -8, fontSize: 110, fontWeight: '900', color: '#ffffff26' },
  cuisine: {
    alignSelf: 'flex-start', backgroundColor: '#ffffffe6', color: colors.text, fontWeight: '700', fontSize: 12,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden',
  },
  name: { fontSize: 19, fontWeight: '800', color: colors.text },
  desc: { fontSize: 14, color: colors.muted, marginTop: 4, lineHeight: 19 },
  meta: { fontSize: 13, color: colors.faint, marginTop: 8 },
});
