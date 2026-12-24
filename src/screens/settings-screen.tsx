import { Feather } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shareXlsxFile } from '@/lib/export';
import { buildXlsx, xlsxFilename } from '@/lib/xlsx';
import { bookLabel, currentDefaultStart, currentMonthIndex, hasStartOverride, MONTHS } from '@/lib/logic';
import { BooksCard } from '@/components/ledger/books-card';
import { ImportCard } from '@/components/ledger/import-card';
import { MonthCard } from '@/components/ledger/month-card';
import { PayMethodsCard } from '@/components/ledger/pay-methods-card';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

interface SettingsScreenProps {
  visible: boolean;
  y: number;
  m: number;
  onClose: () => void;
}

const CURRENCIES = ['$', '£', '€'];

export function SettingsScreen({ visible, y, m, onClose }: SettingsScreenProps) {
  const { store, setDefaultStart, clearMonthStart, setCurrency, setEmail, resetAll } = useStore();
  const [emailDraft, setEmailDraft] = useState(store.email ?? '');
  useEffect(() => {
    setEmailDraft(store.email ?? '');
  }, [store.email]);
  const emailBad = emailDraft.trim() !== '' && !/.+@.+\..+/.test(emailDraft.trim());
  const insets = useSafeAreaInsets();

  const defaultStart = currentDefaultStart(store);
  const [draft, setDraft] = useState(String(defaultStart));
  useEffect(() => {
    if ((Number(draft) || 0) !== defaultStart) setDraft(String(defaultStart));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultStart]);

  const nowIdx = currentMonthIndex();
  const thisMonthName = `${MONTHS[nowIdx % 12]} ${Math.floor(nowIdx / 12)}`;
  const viewedHasOwn = hasStartOverride(store, y, m);

  function handleReset() {
    Alert.alert('Reset all data', 'This deletes every entry and starting balance permanently. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: resetAll },
    ]);
  }

  async function handleExportEverything() {
    await shareXlsxFile(buildXlsx(store, { scope: 'all', y, m, includeEx: true }), xlsxFilename(store, { scope: 'all', y, m }));
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <Text style={styles.headerTitle}>Settings</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8} accessibilityLabel="Close settings">
            <Feather name="x" size={18} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <MonthCard />

          <BooksCard />

          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Monthly starting balance{bookLabel(store) ? ` · ${bookLabel(store)}` : ''}
            </Text>
            <View style={styles.budgetRow}>
              <Text style={styles.rowName}>Each month starts at</Text>
              <TextInput
                value={draft}
                onChangeText={(t) => {
                  const clean = t.replace(/[^\d.]/g, '');
                  setDraft(clean);
                  setDefaultStart(Number(clean) || 0);
                }}
                inputMode="decimal"
                style={styles.budgetField}
              />
            </View>
            <Text style={styles.footnote}>
              Changes apply from {thisMonthName} onward. Earlier months keep the balance they started with. Tap the
              starting balance on the Ledger to change just one month.
            </Text>
            {viewedHasOwn && (
              <Pressable onPress={() => clearMonthStart(y, m)} style={styles.textBtn}>
                <Text style={styles.textBtnLabel}>Use the default for {MONTHS[m]} {y}</Text>
              </Pressable>
            )}
          </View>

          <PayMethodsCard />

          <ImportCard y={y} m={m} />

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Your email</Text>
            <TextInput
              value={emailDraft}
              onChangeText={setEmailDraft}
              onBlur={() => {
                if (!emailBad) setEmail(emailDraft);
              }}
              onSubmitEditing={() => {
                if (!emailBad) setEmail(emailDraft);
              }}
              placeholder="name@email.com"
              placeholderTextColor={colors.muted28}
              inputMode="email"
              autoCapitalize="none"
              style={[styles.emailField, emailBad && { borderColor: colors.red }]}
            />
            <Text style={styles.footnote}>
              Optional. Fills in the To line for "Email me" on the Share tab. Saved only on this phone.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Currency</Text>
            <View style={styles.currencyRow}>
              {CURRENCIES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCurrency(c)}
                  style={[styles.currencyChip, store.currency === c && styles.currencyChipActive]}>
                  <Text style={[styles.currencyChipText, store.currency === c && styles.currencyChipTextActive]}>{c}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Data</Text>
            <Text style={styles.footnote}>
              Your entries are saved only on this phone. There is no account or server, so nobody else can see them,
              including the person who made this app. Deleting the app deletes your entries, so export a copy now and
              then.
            </Text>
            <Pressable onPress={handleExportEverything} style={[styles.secondaryBtn, { marginTop: 12 }]}>
              <Text style={styles.secondaryBtnText}>Export everything {'·'} Excel</Text>
            </Pressable>
            <Pressable onPress={handleReset} style={styles.destructiveBtn}>
              <Text style={styles.destructiveBtnText}>Reset all data</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerTitle: {
    fontFamily: fonts.sans600,
    fontSize: 19,
    letterSpacing: -0.19,
    color: colors.ink,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.fillLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 14,
  },
  card: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  cardTitle: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.muted45,
    marginBottom: 10,
  },
  budgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  rowName: {
    fontSize: 14,
    color: colors.ink,
  },
  budgetField: {
    fontFamily: fonts.mono500,
    fontSize: 15,
    textAlign: 'right',
    width: 110,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: colors.muted40,
    color: colors.ink,
    paddingVertical: 2,
  },
  emailField: {
    marginTop: 10,
    height: 42,
    borderRadius: 9,
    paddingHorizontal: 12,
    fontSize: 15,
    fontFamily: fonts.sans400,
    color: colors.ink,
    backgroundColor: colors.page,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  footnote: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted55,
  },
  textBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  textBtnLabel: {
    fontSize: 12.5,
    fontFamily: fonts.sans500,
    color: colors.muted60,
    textDecorationLine: 'underline',
  },
  currencyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  currencyChip: {
    width: 44,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyChipActive: {
    backgroundColor: colors.ink,
  },
  currencyChipText: {
    fontSize: 15,
    fontFamily: fonts.sans500,
    color: colors.ink,
  },
  currencyChipTextActive: {
    color: colors.inkOnDark,
  },
  secondaryBtn: {
    borderRadius: 11,
    padding: 13,
    paddingLeft: 15,
    backgroundColor: colors.fill,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontFamily: fonts.sans500,
    color: colors.ink,
  },
  destructiveBtn: {
    marginTop: 8,
    borderRadius: 11,
    padding: 13,
    paddingLeft: 15,
  },
  destructiveBtnText: {
    fontSize: 14,
    fontFamily: fonts.sans500,
    color: colors.red,
  },
});

