// ── Dark Theme Palette ─────────────────────────────────────────────────────
export const colors = {
  // Backgrounds
  background: '#000000',
  surface: '#1C1C1E',
  surfaceElevated: '#2C2C2E',
  surfaceSecondary: '#111113',

  // Borders
  border: '#2C2C2E',
  borderLight: '#1C1C1E',

  // Text
  textPrimary: '#FFFFFF',
  textSecondary: '#9CA3AF',
  textTertiary: '#6B7280',
  textInverse: '#000000',

  // Brand
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  primaryLight: '#3B82F626',

  // Semantic
  income: '#34C759',
  incomeLight: '#34C75926',
  expense: '#FF453A',
  expenseLight: '#FF453A26',
  transfer: '#FF9F0A',
  transferLight: '#FF9F0A26',

  // Account type colors
  bank: '#3B82F6',
  card: '#AF52DE',
  cash: '#34C759',
  investment: '#FF9F0A',
} as const;

// ── Font Family ────────────────────────────────────────────────────────────
export const fonts = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
} as const;

// ── Spacing ────────────────────────────────────────────────────────────────
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

// ── Border Radius ──────────────────────────────────────────────────────────
export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

// ── Typography ─────────────────────────────────────────────────────────────
export const typography = {
  largeTitle: { fontSize: 34, fontFamily: fonts.bold, color: colors.textPrimary },
  h1: { fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary },
  h2: { fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary },
  h3: { fontSize: 18, fontFamily: fonts.semibold, color: colors.textPrimary },
  h4: { fontSize: 15, fontFamily: fonts.semibold, color: colors.textPrimary },
  body: { fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary },
  bodyMedium: { fontSize: 15, fontFamily: fonts.medium, color: colors.textPrimary },
  bodySmall: { fontSize: 13, fontFamily: fonts.regular, color: colors.textSecondary },
  caption: { fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary },
  amount: { fontSize: 36, fontFamily: fonts.bold, color: colors.textPrimary },
} as const;

// ── Categorías por defecto ─────────────────────────────────────────────────
export const DEFAULT_CATEGORIES = {
  expense: [
    { name: 'Vivienda',      icon: 'home',           color: '#3B82F6' },
    { name: 'Alimentación',  icon: 'cart',           color: '#34C759' },
    { name: 'Transporte',    icon: 'car',            color: '#FF9F0A' },
    { name: 'Restaurantes',  icon: 'restaurant',     color: '#FF453A' },
    { name: 'Ocio',          icon: 'game-controller', color: '#AF52DE' },
    { name: 'Suscripciones', icon: 'refresh',        color: '#FF2D55' },
    { name: 'Salud',         icon: 'medkit',         color: '#30D158' },
    { name: 'Farmacia',      icon: 'medical',        color: '#64D2FF' },
    { name: 'Ropa',          icon: 'shirt',          color: '#FF9F0A' },
    { name: 'Educación',     icon: 'school',         color: '#5E5CE6' },
    { name: 'Deporte',       icon: 'fitness',        color: '#30D158' },
    { name: 'Viajes',        icon: 'airplane',       color: '#0A84FF' },
    { name: 'Hogar',         icon: 'hammer',         color: '#8E8E93' },
    { name: 'Mascotas',      icon: 'paw',            color: '#FF9F0A' },
    { name: 'Seguros',       icon: 'shield',         color: '#636366' },
    { name: 'Otros',         icon: 'ellipsis-horizontal', color: '#8E8E93' },
  ],
  income: [
    { name: 'Sueldo',        icon: 'cash',           color: '#34C759' },
    { name: 'Freelance',     icon: 'laptop',         color: '#3B82F6' },
    { name: 'Inversiones',   icon: 'trending-up',    color: '#FF9F0A' },
    { name: 'Alquiler',      icon: 'business',       color: '#AF52DE' },
    { name: 'Reembolsos',    icon: 'return-up-back', color: '#30D158' },
    { name: 'Otros ingresos', icon: 'add-circle',    color: '#8E8E93' },
  ],
} as const;
