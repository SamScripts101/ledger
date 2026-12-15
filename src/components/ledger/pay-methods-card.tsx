import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { payColor } from '@/components/ledger/pay-picker';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

const SUGGESTIONS = ['Credit card', 'Debit card', 'Checking', 'Cash', 'Venmo', 'Zelle'];

/** Settings card: the user's own cards and accounts, used as "Paid with" labels on entries. */
export function PayMethodsCard() {
  const { store, addPayMethod, renamePayMethod, removePayMethod, movePayMethod } = useStore();
  const methods = store.payMethods ?? [];
  const [draft, setDraft] = useState('');

  function add(name: string) {
    addPayMethod(name);
    setDraft('');
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Payment methods</Text>
      <Text style={styles.help}>
        Add the cards and accounts you pay with, like "Chase card" or "Checking". You can tag each entry with one, and
        exports get a Paid with column. Names stay on this phone.
      </Text>

      {methods.map((n, i) => (
        <MethodRow
          key={n}
          name={n}
          color={payColor(store, n)}
          first={i === 0}
          last={i === methods.length - 1}
          onRename={(to) => renamePayMethod(n, to)}
          onMove={(dir) => movePayMethod(n, dir)}
          onRemove={() => removePayMethod(n)}
        />
      ))}

      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => add(draft)}
          placeholder="Add a card or account"
          placeholderTextColor={colors.muted28}
          style={styles.addField}
        />
        <Pressable onPress={() => add(draft)} disabled={!draft.trim()} style={[styles.addBtn, !draft.trim() && { opacity: 0.3 }]}>
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      {methods.length === 0 && (
        <View style={styles.suggest}>
          {SUGGESTIONS.map((sug) => (
            <Pressable key={sug} onPress={() => add(sug)} style={styles.sugChip}>
              <Text style={styles.sugText}>+ {sug}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function MethodRow({
  name,
  color,
  first,
  last,
  onRename,
  onMove,
  onRemove,
}: {
  name: string;
  color: string;
  first: boolean;
  last: boolean;
  onRename: (to: string) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [text, setText] = useState(name);
  return (
    <View style={styles.methodRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => (text.trim() ? onRename(text) : setText(name))}
        onSubmitEditing={() => (text.trim() ? onRename(text) : setText(name))}
        style={styles.methodName}
      />
      <Pressable onPress={() => onMove(-1)} disabled={first} style={[styles.iconBtn, first && styles.iconOff]} accessibilityLabel={`Move ${name} up`}>
        <Feather name="chevron-up" size={16} color={colors.muted55} />
      </Pressable>
      <Pressable onPress={() => onMove(1)} disabled={last} style={[styles.iconBtn, last && styles.iconOff]} accessibilityLabel={`Move ${name} down`}>
        <Feather name="chevron-down" size={16} color={colors.muted55} />
      </Pressable>
      <Pressable onPress={onRemove} style={styles.iconBtn} accessibilityLabel={`Remove ${name}`}>
        <Feather name="x" size={16} color={colors.muted55} />
      </Pressable>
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
    marginBottom: 6,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted60,
  },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  methodName: {
    flex: 1,
    height: 36,
    fontSize: 15,
    fontFamily: fonts.sans500,
    color: colors.ink,
  },
  iconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOff: {
    opacity: 0.25,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  addField: {
    flex: 1,
    height: 40,
    borderRadius: 9,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.page,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  addBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  addBtnText: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.inkOnDark,
  },
  suggest: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  sugChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.fill,
  },
  sugText: {
    fontSize: 12.5,
    color: colors.ink,
  },
});
