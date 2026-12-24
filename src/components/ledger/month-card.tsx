import { Pressable, StyleSheet, Text, View } from 'react-native';

import { currentMonthIndex, isEarlyStart, MONTHS, shortDate } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

const nameOf = (idx: number) => `${MONTHS[idx % 12]} ${Math.floor(idx / 12)}`;

/** Settings card: close out this month a few days early and start the next one now. */
export function MonthCard() {
  const { store, startNextMonthEarly, undoEarlyStart } = useStore();
  const now = currentMonthIndex();
  const early = isEarlyStart(store);
  const current = nameOf(now);
  const next = nameOf(now + 1);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Close out the month</Text>
      {early ? (
        <>
          <Text style={styles.status}>
            {next} started early{store.earlyStart?.since ? ` on ${shortDate(store.earlyStart.since)}` : ''}
          </Text>
          <Text style={styles.help}>
            New entries go to {MONTHS[(now + 1) % 12]}, in every budget. {current} stays closed, and you can still open it on
            the Ledger tab to look back or fix something.
          </Text>
          <Pressable onPress={undoEarlyStart} style={styles.secondary}>
            <Text style={styles.secondaryText}>Go back to {current}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.help}>
            Done with {MONTHS[now % 12]} a few days early? Start {MONTHS[(now + 1) % 12]} now. New entries go to{' '}
            {MONTHS[(now + 1) % 12]} with its fresh starting balance, in every budget, until the calendar catches up.
          </Text>
          <Pressable onPress={startNextMonthEarly} style={styles.primary}>
            <Text style={styles.primaryText}>Start {next} now</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  title: {
    fontFamily: fonts.mono400,
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.muted45,
  },
  status: {
    marginTop: 8,
    fontFamily: fonts.sans600,
    fontSize: 15,
    color: colors.accent,
  },
  help: {
    marginTop: 6,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted60,
  },
  primary: {
    marginTop: 12,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  primaryText: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.inkOnDark,
  },
  secondary: {
    marginTop: 12,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  secondaryText: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.ink,
  },
});
