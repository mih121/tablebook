export const colors = {
  bg: '#FAF7F2',
  card: '#FFFFFF',
  text: '#1C1917',
  muted: '#78716C',
  faint: '#A8A29E',
  border: '#E7E2DA',
  brand: '#C2410C',
  brandSoft: '#FFEDD5',
  ok: '#15803D',
  okSoft: '#DCFCE7',
  warn: '#B45309',
  warnSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
};

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };

export const statusColors = {
  pending: { fg: colors.warn, bg: colors.warnSoft },
  confirmed: { fg: colors.ok, bg: colors.okSoft },
  rebook_proposed: { fg: '#1D4ED8', bg: '#DBEAFE' },
  cancelled: { fg: colors.danger, bg: colors.dangerSoft },
} as const;

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};
