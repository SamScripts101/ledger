import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/lib/theme';

const VENMO_HANDLE = 'SM-ME';
const VENMO_URL = `https://venmo.com/u/${VENMO_HANDLE}`;

/** Tip jar shown at the bottom of the Share tab. Opens the Venmo app if installed, otherwise the website. */
export function SupportBanner() {
  return (
    <View style={styles.banner}>
      <View style={styles.textCol}>
        <Text style={styles.title}>Did you find this useful?</Text>
        <Text style={styles.body}>Support this project and future ones.</Text>
      </View>
      <Pressable onPress={() => Linking.openURL(VENMO_URL)} style={styles.btn} accessibilityRole="link">
        <Text style={styles.btnLabel}>Venmo</Text>
        <Text style={styles.btnHandle}>@{VENMO_HANDLE}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.cardBorder,
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.ink,
  },
  body: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted55,
  },
  btn: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: '#008CFF',
  },
  btnLabel: {
    fontFamily: fonts.sans600,
    fontSize: 13,
    color: '#FFFFFF',
  },
  btnHandle: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.85)',
  },
});
