import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { bookList } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

/** One tap to switch budgets. Hidden until there is more than one. */
export function BookSwitcher({ style }: { style?: object }) {
  const { store, switchBook } = useStore();
  const books = bookList(store);
  if (books.length < 2) return null;
  return (
    <ScrollView horizontal style={[styles.scroll, style]} contentContainerStyle={styles.row}>
      {books.map((b) => (
        <Pressable
          key={b.id}
          onPress={() => switchBook(b.id)}
          style={[styles.chip, b.active && styles.chipOn]}
          accessibilityLabel={`Open the ${b.name} budget`}>
          <Text style={[styles.text, b.active && styles.textOn]} numberOfLines={1}>
            {b.name}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 6,
    padding: 3,
    borderRadius: 12,
    backgroundColor: colors.fill,
    alignSelf: 'flex-start',
  },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 9,
  },
  chipOn: {
    backgroundColor: colors.ink,
  },
  text: {
    fontFamily: fonts.sans600,
    fontSize: 13,
    color: colors.muted55,
  },
  textOn: {
    color: colors.inkOnDark,
  },
});
