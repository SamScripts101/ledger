// Latte theme, matching samscripts101's website: cream ground, off-white panels, espresso ink, coffee-brown accent.
export const colors = {
  page: '#f2eae0',
  pinned: '#eadfcf',
  ink: '#4a3a2c',
  inkOnDark: '#fbf6ef',
  white: '#fbf6ef',
  accent: '#8c5a3a',
  amber: '#d9922e',
  hairline: 'rgba(58,45,34,.09)',
  hairlineStrong: 'rgba(58,45,34,.15)',
  hairlineDashed: 'rgba(58,45,34,.26)',
  fieldBorder: 'rgba(58,45,34,.14)',
  cardBorder: 'rgba(58,45,34,.11)',
  fill: 'rgba(58,45,34,.08)',
  fillLight: 'rgba(58,45,34,.06)',
  cardBg: 'rgba(58,45,34,.04)',
  heldBg: 'rgba(217,146,46,.07)',
  muted28: 'rgba(58,45,34,.36)',
  muted35: 'rgba(58,45,34,.42)',
  muted38: 'rgba(58,45,34,.45)',
  muted40: 'rgba(58,45,34,.48)',
  muted45: 'rgba(58,45,34,.6)',
  muted55: 'rgba(58,45,34,.68)',
  muted60: 'rgba(58,45,34,.72)',
  onDarkMuted: 'rgba(251,246,239,.6)',
  onDarkTrack: 'rgba(251,246,239,.22)',
  green: '#4f7a4a',
  greenLight: '#a9c79a',
  red: '#a24b3c',
  redLight: '#e2a396',
} as const;

export const fonts = {
  sans400: 'InstrumentSans_400Regular',
  sans500: 'InstrumentSans_500Medium',
  sans600: 'InstrumentSans_600SemiBold',
  mono400: 'IBMPlexMono_400Regular',
  mono500: 'IBMPlexMono_500Medium',
} as const;

export const radii = {
  input: 9,
  button: 11,
  card: 12,
  exportCard: 14,
  circleSmall: 17,
  circleLarge: 19,
} as const;
