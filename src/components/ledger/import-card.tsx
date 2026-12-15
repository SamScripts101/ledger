import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { fmt, MONTHS, parseImport } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

/** Paste a list (for example from Notes) and add it to one month in a single step. */
export function ImportCard({ y, m }: { y: number; m: number }) {
  const { store, importEntries } = useStore();
  const [text, setText] = useState('');
  const [done, setDone] = useState<string | null>(null);

  const { entries, skipped } = parseImport(text);
  const counted = entries.filter((e) => !e.ex);
  const out = counted.filter((e) => e.amt > 0).reduce((t, e) => t + e.amt, 0);
  const inn = counted.filter((e) => e.amt < 0).reduce((t, e) => t - e.amt, 0);
  const flagged = entries.length - counted.length;
  const monthName = `${MONTHS[m]} ${y}`;

  function handleImport() {
    if (!entries.length) return;
    importEntries(y, m, entries);
    setDone(`Added ${entries.length} entries to ${monthName}.`);
    setText('');
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Import entries</Text>
      <Text style={styles.help}>
        Paste one entry per line, amount first: "12.50 Coffee". Use a minus sign for money in (-20 Zelle). Put a * next to
        an amount to flag it as a follow-up.
      </Text>
      <TextInput
        value={text}
        onChangeText={(t) => {
          setText(t);
          setDone(null);
        }}
        multiline
        placeholder={'12.50\tCoffee\n-20\tZelle from Sam\n*86.38\tVPN on AMEX'}
        placeholderTextColor={colors.muted28}
        style={styles.box}
      />
      {entries.length > 0 && (
        <View style={styles.summary}>
          <Text style={styles.summaryLine}>
            {entries.length} entries · {fmt(out, store.currency)} out · {fmt(inn, store.currency)} in
          </Text>
          {flagged > 0 && <Text style={styles.summaryNote}>{flagged} flagged as follow-ups, kept out of the totals</Text>}
          {skipped.length > 0 && (
            <Text style={styles.summaryWarn}>
              {skipped.length} line{skipped.length === 1 ? '' : 's'} without an amount will be skipped: {skipped.slice(0, 3).join(', ')}
            </Text>
          )}
        </View>
      )}
      <Pressable
        onPress={handleImport}
        disabled={!entries.length}
        style={[styles.btn, !entries.length && styles.btnOff]}>
        <Text style={styles.btnText}>
          {entries.length ? `Add ${entries.length} to ${monthName}` : `Add to ${monthName}`}
        </Text>
      </Pressable>
      {done && <Text style={styles.done}>{done}</Text>}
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
  help: {
    marginTop: 8,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted60,
  },
  box: {
    marginTop: 10,
    minHeight: 130,
    maxHeight: 260,
    borderRadius: 9,
    padding: 10,
    fontFamily: fonts.mono400,
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
    backgroundColor: colors.page,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    textAlignVertical: 'top',
  },
  summary: {
    marginTop: 10,
    gap: 3,
  },
  summaryLine: {
    fontFamily: fonts.mono500,
    fontSize: 12,
    color: colors.ink,
  },
  summaryNote: {
    fontSize: 12,
    color: colors.muted55,
  },
  summaryWarn: {
    fontSize: 12,
    color: colors.red,
  },
  btn: {
    marginTop: 12,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  btnOff: {
    opacity: 0.3,
  },
  btnText: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.inkOnDark,
  },
  done: {
    marginTop: 8,
    fontSize: 12.5,
    color: colors.green,
  },
});
