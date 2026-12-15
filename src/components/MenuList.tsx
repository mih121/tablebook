import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/lib/theme';
import type { MenuCategory } from '@/lib/types';
import { Chip } from './ui';

const TAG: Record<string, { label: string; color: string }> = {
  vegetarian: { label: 'Vegetarian', color: '#15803D' },
  vegan: { label: 'Vegan', color: '#166534' },
  spicy: { label: 'Spicy', color: '#B91C1C' },
  'gluten-free': { label: 'Gluten-free', color: '#A16207' },
};

export const formatPrice = (price: number, currency: string) => {
  try {
    return new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(price);
  } catch {
    return `${price.toFixed(2)} ${currency}`;
  }
};

export function MenuList({ menu, accent }: { menu: MenuCategory[]; accent: string }) {
  const [filter, setFilter] = useState<string | null>(null);
  if (!menu.length) return <Text style={{ color: colors.muted, padding: 16 }}>This restaurant hasn't added a menu yet.</Text>;

  const tags = [...new Set(menu.flatMap((c) => c.items.flatMap((i) => i.tags)))].filter((t) => TAG[t]);
  const cats = menu
    .map((c) => ({ ...c, items: filter ? c.items.filter((i) => i.tags.includes(filter)) : c.items }))
    .filter((c) => c.items.length);

  return (
    <View>
      {tags.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          <Chip label="All" active={!filter} onPress={() => setFilter(null)} color={accent} />
          {tags.map((t) => <Chip key={t} label={TAG[t].label} active={filter === t} onPress={() => setFilter(t)} color={accent} />)}
        </ScrollView>
      )}
      {cats.map((c) => (
        <View key={c.id} style={{ marginBottom: 18 }}>
          <Text style={s.cat}>{c.name}</Text>
          {c.items.map((i) => (
            <View key={i.id} style={s.item}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={s.name}>{i.name}</Text>
                {i.description ? <Text style={s.desc}>{i.description}</Text> : null}
                {i.tags.length > 0 && (
                  <View style={s.tags}>
                    {i.tags.filter((t) => TAG[t]).map((t) => (
                      <Text key={t} style={[s.tag, { color: TAG[t].color, borderColor: TAG[t].color + '55' }]}>{TAG[t].label}</Text>
                    ))}
                  </View>
                )}
              </View>
              <Text style={s.price}>{formatPrice(Number(i.price), i.currency)}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  cat: { fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', color: colors.muted, marginBottom: 6 },
  item: { flexDirection: 'row', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  desc: { fontSize: 14, color: colors.muted, marginTop: 2, lineHeight: 19 },
  price: { fontSize: 16, fontWeight: '700', color: colors.text },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  tag: { fontSize: 11, fontWeight: '700', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
});
