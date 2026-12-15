import { createElement } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { isoDate, shortDate } from '@/lib/logic';
import { colors, fonts } from '@/lib/theme';

interface DateChipProps {
  value?: string;
  onChange: (iso: string | undefined) => void;
  min?: string;
  max?: string;
}

/**
 * Shows "Today" or "Dec 15"; tapping opens the phone's date picker.
 * Web only: an invisible date input sits over the label so the system picker opens on tap.
 */
export function DateChip({ value, onChange, min, max }: DateChipProps) {
  if (Platform.OS !== 'web') return null;
  const label = !value ? 'Add date' : value === isoDate() ? 'Today' : shortDate(value);
  return (
    <View style={styles.chip} accessibilityLabel="Date">
      <Text style={styles.text}>{label}</Text>
      {createElement('input', {
        type: 'date',
        value: value ?? '',
        min,
        max,
        'aria-label': 'Entry date',
        onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined),
        style: {
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0,
          border: 0,
          padding: 0,
          margin: 0,
          cursor: 'pointer',
          fontSize: 16,
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    position: 'relative',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 6,
    backgroundColor: colors.fill,
    overflow: 'hidden',
  },
  text: {
    fontFamily: fonts.mono400,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.muted55,
  },
});
