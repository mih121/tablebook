import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '@/lib/theme';
import type { DecorItem, Restaurant, RestaurantTable } from '@/lib/types';

const FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' : undefined;
/** Below this width the plan gets too small to tap comfortably, so it scrolls sideways instead. */
const MIN_MAP_WIDTH = 600;

export type TableState = 'free' | 'selected' | 'taken' | 'unfit';

const DECOR: Record<string, { fill: string; stroke: string; dash?: string }> = {
  kitchen: { fill: '#FEF3C7', stroke: '#F59E0B' },
  bar: { fill: '#E0E7FF', stroke: '#6366F1' },
  window: { fill: '#BAE6FD', stroke: '#0EA5E9' },
  entrance: { fill: '#FECACA', stroke: '#EF4444' },
  terrace: { fill: '#F7FBF4', stroke: '#86EFAC', dash: '10 8' },
  garden: { fill: '#ECFCCB', stroke: '#84CC16', dash: '10 8' },
  stage: { fill: '#F3E8FF', stroke: '#A855F7' },
};

export function tableState(t: RestaurantTable, party: number, busy: Set<string>, selectedId: string | null): TableState {
  if (busy.has(t.id)) return 'taken';
  if (t.seats < party || t.min_party > party) return 'unfit';
  return t.id === selectedId ? 'selected' : 'free';
}

/** Chair positions around a table, in floor units. */
function chairs(t: RestaurantTable) {
  const out: { x: number; y: number }[] = [];
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  if (t.shape === 'round') {
    const r = Math.max(t.w, t.h) / 2 + 14;
    for (let i = 0; i < t.seats; i++) {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2;
      out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return out;
  }
  const horizontal = t.w >= t.h;
  const longSide = Math.ceil(t.seats / 2);
  const sideA = longSide, sideB = t.seats - longSide;
  const place = (n: number, first: boolean) => {
    for (let i = 0; i < n; i++) {
      const f = (i + 1) / (n + 1);
      if (horizontal) out.push({ x: t.x + t.w * f, y: first ? t.y - 14 : t.y + t.h + 14 });
      else out.push({ x: first ? t.x - 14 : t.x + t.w + 14, y: t.y + t.h * f });
    }
  };
  place(sideA, true);
  place(sideB, false);
  return out;
}

export function FloorMap({
  restaurant, tables, busy, partySize, selectedId, onSelect, loading,
}: {
  restaurant: Restaurant; tables: RestaurantTable[]; busy: Set<string>; partySize: number;
  selectedId: string | null; onSelect: (t: RestaurantTable) => void; loading?: boolean;
}) {
  const [box, setBox] = useState(0);
  const width = box ? Math.max(box, MIN_MAP_WIDTH) : 0;
  const scrolls = box > 0 && box < MIN_MAP_WIDTH;
  const fw = restaurant.floor_width, fh = restaurant.floor_height;
  const scale = width / fw;
  const accent = restaurant.accent_color;

  const style = (st: TableState) => {
    switch (st) {
      case 'selected': return { fill: accent, stroke: accent, text: '#fff', chair: accent, opacity: 1 };
      case 'free': return { fill: '#FFFFFF', stroke: '#16A34A', text: colors.text, chair: '#86EFAC', opacity: 1 };
      case 'taken': return { fill: '#E7E5E4', stroke: '#A8A29E', text: '#78716C', chair: '#D6D3D1', opacity: 1 };
      default: return { fill: '#F5F5F4', stroke: '#D6D3D1', text: '#A8A29E', chair: '#E7E5E4', opacity: 0.6 };
    }
  };

  return (
    <View onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      <ScrollView horizontal scrollEnabled={scrolls} showsHorizontalScrollIndicator={scrolls} style={s.frame}>
      <View
        style={[s.canvas, { width: width || '100%', height: width ? width * (fh / fw) : 260, opacity: loading ? 0.6 : 1 }]}
        accessibilityLabel="Restaurant floor plan"
      >
        {width > 0 && (
          <>
            <Svg width={width} height={width * (fh / fw)} viewBox={`0 0 ${fw} ${fh}`}>
              <Rect x={0} y={0} width={fw} height={fh} fill="#FFFDF9" />
              {(restaurant.floor_decor as DecorItem[]).map((d, i) => {
                const c = DECOR[d.type] ?? { fill: '#F5F5F4', stroke: '#D6D3D1' };
                const vertical = d.h > d.w * 1.6;
                return (
                  <G key={i}>
                    <Rect x={d.x} y={d.y} width={d.w} height={d.h} rx={8} fill={c.fill} stroke={c.stroke} strokeWidth={2} strokeDasharray={c.dash} />
                    {Math.max(d.w, d.h) > 60 && (
                      <SvgText
                        x={d.x + d.w / 2} y={d.y + d.h / 2 + 8} fontSize={24} fontWeight="600" fill="#57534E" fontFamily={FONT} textAnchor="middle"
                        transform={vertical ? `rotate(-90 ${d.x + d.w / 2} ${d.y + d.h / 2})` : undefined}
                        opacity={0.75}
                      >
                        {d.label}
                      </SvgText>
                    )}
                  </G>
                );
              })}
              {tables.map((t) => {
                const st = style(tableState(t, partySize, busy, selectedId));
                const state = tableState(t, partySize, busy, selectedId);
                return (
                  <G key={t.id} opacity={st.opacity}>
                    {chairs(t).map((c, i) => <Circle key={i} cx={c.x} cy={c.y} r={10} fill={st.chair} />)}
                    {t.shape === 'round'
                      ? <Circle cx={t.x + t.w / 2} cy={t.y + t.h / 2} r={Math.max(t.w, t.h) / 2} fill={st.fill} stroke={st.stroke} strokeWidth={4} />
                      : <Rect x={t.x} y={t.y} width={t.w} height={t.h} rx={12} fill={st.fill} stroke={st.stroke} strokeWidth={4} />}
                    <SvgText x={t.x + t.w / 2} y={t.y + t.h / 2 + 2} fontSize={30} fontWeight="700" fill={st.text} fontFamily={FONT} textAnchor="middle">{t.label}</SvgText>
                    <SvgText x={t.x + t.w / 2} y={t.y + t.h / 2 + 28} fontSize={19} fill={st.text} fontFamily={FONT} textAnchor="middle">
                      {state === 'taken' ? 'taken' : `${t.seats} seats`}
                    </SvgText>
                  </G>
                );
              })}
            </Svg>
            {/* Tap targets (plain views work the same on iOS, Android and web) */}
            {tables.map((t) => {
              const state = tableState(t, partySize, busy, selectedId);
              const pad = 16;
              return (
                <Pressable
                  key={t.id}
                  disabled={state === 'taken' || state === 'unfit'}
                  onPress={() => onSelect(t)}
                  accessibilityRole="button"
                  accessibilityLabel={`Table ${t.label}, ${t.seats} seats, ${state === 'taken' ? 'taken' : state === 'unfit' ? 'not for this party size' : 'available'}`}
                  style={{
                    position: 'absolute', left: (t.x - pad) * scale, top: (t.y - pad) * scale,
                    width: (t.w + pad * 2) * scale, height: (t.h + pad * 2) * scale,
                    borderRadius: t.shape === 'round' ? 999 : 8,
                  }}
                />
              );
            })}
          </>
        )}
      </View>
      </ScrollView>
      {scrolls && <Text style={s.hint}>Swipe sideways to see the whole room</Text>}
      <View style={s.legend}>
        <Legend color="#FFFFFF" border="#16A34A" label="Available" />
        <Legend color={accent} border={accent} label="Your pick" />
        <Legend color="#E7E5E4" border="#A8A29E" label="Taken" />
        <Legend color="#F5F5F4" border="#D6D3D1" label="Wrong size" faded />
      </View>
    </View>
  );
}

function Legend({ color, border, label, faded }: { color: string; border: string; label: string; faded?: boolean }) {
  return (
    <View style={[s.legendItem, faded && { opacity: 0.6 }]}>
      <View style={[s.swatch, { backgroundColor: color, borderColor: border }]} />
      <Text style={s.legendText}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  frame: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFDF9' },
  canvas: { backgroundColor: '#FFFDF9' },
  hint: { fontSize: 12, color: colors.faint, marginTop: 6, textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 2, marginRight: 6 },
  legendText: { fontSize: 12, color: colors.muted },
});
