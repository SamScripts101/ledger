import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fonts } from '@/lib/theme';

interface BalanceCardProps {
  left: string;
  leftNegative: boolean;
  /** Share of the month's money used so far, 0–100. */
  pct: number;
  start: number;
  /** True when this month has its own starting balance instead of the default. */
  custom: boolean;
  onStartChange: (value: number) => void;
}

export function BalanceCard({ left, leftNegative, pct, start, custom, onStartChange }: BalanceCardProps) {
  // Keep the raw text while typing so "12." or "" don't get rewritten mid-edit.
  const [draft, setDraft] = useState(String(start));
  useEffect(() => {
    if ((Number(draft) || 0) !== start) setDraft(String(start));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.name}>Left this month</Text>
        <View style={styles.startWrap}>
          <Text style={styles.startLabel}>{custom ? 'started at · this month' : 'started at'}</Text>
          <TextInput
            value={draft}
            onChangeText={(t) => {
              const clean = t.replace(/[^\d.]/g, '');
              setDraft(clean);
              onStartChange(Number(clean) || 0);
            }}
            inputMode="decimal"
            style={styles.startInput}
          />
        </View>
      </View>
      <Text style={[styles.leftAmount, { color: leftNegative ? colors.redLight : colors.inkOnDark }]}>{left}</Text>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${pct}%`, backgroundColor: leftNegative ? colors.redLight : colors.inkOnDark }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginBottom: 14,
    borderRadius: 12,
    paddingTop: 11,
    paddingHorizontal: 14,
    paddingBottom: 13,
    backgroundColor: colors.ink,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  name: {
    fontFamily: fonts.sans600,
    fontSize: 12,
    color: colors.inkOnDark,
  },
  startWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  startLabel: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    color: colors.onDarkMuted,
  },
  startInput: {
    width: 64,
    fontFamily: fonts.mono400,
    fontSize: 11.5,
    textAlign: 'right',
    color: colors.inkOnDark,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: colors.onDarkMuted,
    padding: 0,
  },
  leftAmount: {
    fontFamily: fonts.mono500,
    fontSize: 22,
    letterSpacing: -0.44,
    marginTop: 6,
  },
  track: {
    height: 3,
    borderRadius: 2,
    marginTop: 9,
    overflow: 'hidden',
    backgroundColor: colors.onDarkTrack,
  },
  bar: {
    height: 3,
  },
});
