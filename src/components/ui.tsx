import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { statusLabel } from '@/lib/api';
import { colors, radius, statusColors } from '@/lib/theme';
import type { ReservationStatus } from '@/lib/types';

export function Button({
  title, onPress, variant = 'primary', loading, disabled, color, style,
}: {
  title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean; disabled?: boolean; color?: string; style?: StyleProp<ViewStyle>;
}) {
  const bg = variant === 'primary' ? color ?? colors.brand : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.card : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? '#fff' : variant === 'ghost' ? color ?? colors.brand : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.border }, style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, sub, active, onPress, color = colors.brand, disabled }: {
  label: string; sub?: string; active?: boolean; onPress?: () => void; color?: string; disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      style={[s.chip, active && { backgroundColor: color, borderColor: color }, disabled && { opacity: 0.35 }]}
    >
      <Text style={[s.chipText, active && { color: '#fff' }]}>{label}</Text>
      {sub ? <Text style={[s.chipSub, active && { color: '#ffffffcc' }]}>{sub}</Text> : null}
    </Pressable>
  );
}

export function StatusBadge({ status }: { status: ReservationStatus }) {
  const c = statusColors[status];
  return (
    <View style={[s.badge, { backgroundColor: c.bg }]}>
      <Text style={[s.badgeText, { color: c.fg }]}>{statusLabel[status]}</Text>
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.faint} style={s.input} {...props} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={s.centered}>{children}</View>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Centered>
      <Text style={{ color: colors.danger, textAlign: 'center', marginBottom: 12 }}>{message}</Text>
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} /> : null}
    </Centered>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: 50, paddingHorizontal: 20, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  chip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.card, alignItems: 'center', minWidth: 62, marginRight: 8,
  },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.text },
  chipSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontSize: 12, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted, marginBottom: 6 },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text,
  },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
