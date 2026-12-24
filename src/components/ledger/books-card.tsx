import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { bookList, MAIN_BOOK_ID, parseAmount } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

/** Settings card: create, rename, open and delete budgets. */
export function BooksCard() {
  const { store, addBook, renameBook, deleteBook, switchBook, setDefaultBook } = useStore();
  const books = bookList(store);
  const [name, setName] = useState('');
  const [start, setStart] = useState('');

  function add() {
    if (!name.trim()) return;
    addBook(name, parseAmount(start) ?? 0);
    setName('');
    setStart('');
  }

  function confirmDelete(id: string, bookName: string) {
    Alert.alert(`Delete ${bookName}?`, 'This deletes every entry in this budget. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteBook(id) },
    ]);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Budgets</Text>
      <Text style={styles.help}>
        Keep separate budgets, each with its own starting balance and entries. Switch between them from the top of the
        Add and Ledger screens. Payment methods are shared.
      </Text>

      {books.map((b) => (
        <BookRow
          key={b.id}
          name={b.name}
          active={b.active}
          onOpen={() => switchBook(b.id)}
          onRename={(to) => renameBook(b.id, to)}
          onDelete={books.length > 1 && !b.active ? () => confirmDelete(b.id, b.name) : undefined}
        />
      ))}

      {books.length > 1 && (
        <View style={styles.opensOn}>
          <Text style={styles.opensLabel}>App opens on</Text>
          <View style={styles.opensChips}>
            {books.map((b) => {
              const on = (store.defaultBookId ?? MAIN_BOOK_ID) === b.id;
              return (
                <Pressable key={b.id} onPress={() => setDefaultBook(b.id)} style={[styles.opensChip, on && styles.opensChipOn]}>
                  <Text style={[styles.opensChipText, on && styles.opensChipTextOn]}>{b.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.addRow}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={books.length > 1 ? 'New budget name' : 'Second budget name'}
          placeholderTextColor={colors.muted28}
          style={[styles.field, { flex: 1 }]}
        />
        <TextInput
          value={start}
          onChangeText={(t) => setStart(t.replace(/[^\d.]/g, ''))}
          onSubmitEditing={add}
          placeholder="Starts at"
          placeholderTextColor={colors.muted28}
          inputMode="decimal"
          style={[styles.field, { width: 92 }]}
        />
      </View>
      <Pressable onPress={add} disabled={!name.trim()} style={[styles.addBtn, !name.trim() && { opacity: 0.3 }]}>
        <Text style={styles.addBtnText}>Add budget</Text>
      </Pressable>
    </View>
  );
}

function BookRow({
  name,
  active,
  onOpen,
  onRename,
  onDelete,
}: {
  name: string;
  active: boolean;
  onOpen: () => void;
  onRename: (to: string) => void;
  onDelete?: () => void;
}) {
  const [text, setText] = useState(name);
  return (
    <View style={styles.row}>
      <Pressable onPress={onOpen} style={styles.radio} accessibilityLabel={`Open ${name}`}>
        <View style={[styles.radioOuter, active && styles.radioOuterOn]}>{active && <View style={styles.radioInner} />}</View>
      </Pressable>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => (text.trim() ? onRename(text) : setText(name))}
        onSubmitEditing={() => (text.trim() ? onRename(text) : setText(name))}
        style={styles.rowName}
      />
      {active ? (
        <Text style={styles.openTag}>Open</Text>
      ) : onDelete ? (
        <Pressable onPress={onDelete} style={styles.iconBtn} accessibilityLabel={`Delete ${name}`}>
          <Feather name="trash-2" size={15} color={colors.muted55} />
        </Pressable>
      ) : null}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  radio: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.muted40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterOn: {
    borderColor: colors.ink,
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.ink,
  },
  rowName: {
    flex: 1,
    height: 36,
    fontSize: 15,
    fontFamily: fonts.sans500,
    color: colors.ink,
  },
  openTag: {
    fontFamily: fonts.mono400,
    fontSize: 10,
    color: colors.muted45,
    paddingHorizontal: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opensOn: {
    marginTop: 12,
    gap: 6,
  },
  opensLabel: {
    fontSize: 12.5,
    color: colors.muted60,
  },
  opensChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  opensChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.fill,
  },
  opensChipOn: {
    backgroundColor: colors.ink,
  },
  opensChipText: {
    fontFamily: fonts.sans500,
    fontSize: 13,
    color: colors.ink,
  },
  opensChipTextOn: {
    color: colors.inkOnDark,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  field: {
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
    marginTop: 8,
    height: 40,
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
});
