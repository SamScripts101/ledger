import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Store } from '@/lib/types';
import { colors, fonts } from '@/lib/theme';

const PALETTE = ['#2f6f9f', '#b5542c', '#3f7a5a', '#7a4fa0', '#b9822a', '#4f6470', '#a0446a', '#5a7d2a'];

/** Each method keeps the same color everywhere, based on its place in the Settings list. */
export function payColor(store: Store, name?: string): string {
  if (!name) return colors.muted45;
  const i = (store.payMethods ?? []).indexOf(name);
  if (i < 0) return colors.muted45;
  return PALETTE[i % PALETTE.length];
}

interface PayPickerProps {
  store: Store;
  value?: string;
  onChange: (name: string | undefined) => void;
  /** Shown when no methods exist yet. */
  onSetUp?: () => void;
}

/** Row of payment-method chips. Tapping the selected one clears it. */
export function PayPicker({ store, value, onChange, onSetUp }: PayPickerProps) {
  const methods = store.payMethods ?? [];
  if (!methods.length) {
    return onSetUp ? (
      <Pressable onPress={onSetUp} style={styles.setup}>
        <Text style={styles.setupText}>+ Track which card or account you used</Text>
      </Pressable>
    ) : null;
  }
  return (
    <View style={styles.row}>
      {methods.map((n) => {
        const on = value === n;
        const c = payColor(store, n);
        return (
          <Pressable
            key={n}
            onPress={() => onChange(on ? undefined : n)}
            style={[styles.chip, on && { backgroundColor: c, borderColor: c }]}
            accessibilityLabel={`Paid with ${n}`}>
            <View style={[styles.dot, { backgroundColor: on ? '#fff' : c }]} />
            <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
              {n}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small colored label used on entry rows. */
export function PayTag({ store, name }: { store: Store; name?: string }) {
  if (!name) return null;
  const c = payColor(store, name);
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: c }]} />
      <Text style={[styles.tagText, { color: c }]} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.white,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  chipText: {
    fontFamily: fonts.sans500,
    fontSize: 12.5,
    color: colors.ink,
  },
  chipTextOn: {
    color: '#fff',
  },
  setup: {
    alignSelf: 'center',
    paddingVertical: 6,
  },
  setupText: {
    fontSize: 12.5,
    color: colors.muted55,
    textDecorationLine: 'underline',
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  tagText: {
    fontFamily: fonts.mono400,
    fontSize: 10,
    letterSpacing: 0.3,
  },
});
