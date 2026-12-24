import { Feather } from '@expo/vector-icons';
import * as MailComposer from 'expo-mail-composer';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BookSwitcher } from '@/components/ledger/book-switcher';
import { Header } from '@/components/ledger/header';
import { SupportBanner } from '@/components/ledger/support-banner';
import { shareBytesOnWeb, shareCsvFile, shareXlsxFile, writeBytesFile, XLSX_MIME } from '@/lib/export';
import { buildXlsx, xlsxFilename } from '@/lib/xlsx';
import { buildCsv, bookLabel, csvFilename, fmt, MONTHS, monthStats, SHORT } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

interface ShareScreenProps {
  y: number;
  m: number;
  onShiftMonth: (delta: number) => void;
  onOpenSettings: () => void;
}

const EMAIL_RE = /.+@.+\..+/;

/** Home-screen web app on a phone: the share sheet attaches the CSV, and you pick the recipient in Mail. */
function webCanShareFiles(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return !!nav.share && !!nav.canShare?.({ files: [new File([''], 'x.csv', { type: 'text/csv' })] });
  } catch {
    return false;
  }
}

export function ShareScreen({ y, m, onShiftMonth, onOpenSettings }: ShareScreenProps) {
  const { store } = useStore();
  const viaShareSheet = webCanShareFiles();
  const [includeEx, setIncludeEx] = useState(true);
  const [email, setEmail] = useState(store.email ?? '');
  const [range, setRange] = useState<'month' | 'year'>('month');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const csvPreview = buildCsv(store, { scope: 'month', y, m, includeEx }).split('\n').slice(0, 5).join('\n');

  async function handleExport(scope: 'month' | 'year') {
    const bytes = buildXlsx(store, { scope, y, m, includeEx });
    await shareXlsxFile(bytes, xlsxFilename(store, { scope, y, m }));
  }

  /** Plain CSV, for anyone who wants raw rows. */
  async function handleExportCsv() {
    const csv = buildCsv(store, { scope: 'month', y, m, includeEx });
    await shareCsvFile(csv, csvFilename({ scope: 'month', y, m, book: bookLabel(store) }));
  }

  /** Opens Mail addressed to the saved email, with the totals and the CSV rows in the body. */
  function handleEmailMe() {
    if (!store.email) return;
    const csv = buildCsv(store, { scope: range, y, m, includeEx });
    const stats = range === 'year' ? null : monthStats(store, y, m);
    const label = range === 'year' ? String(y) : `${MONTHS[m]} ${y}`;
    const totals = stats
      ? `${label} summary\n\n${fmt(stats.net, store.currency)} net (${fmt(stats.out, store.currency)} out · ${fmt(stats.inn, store.currency)} in)`
      : `${label} summary.`;
    const body = `${totals}\n\nEntries (paste into a spreadsheet):\n\n${csv}`;
    const subject = `Ledger summary — ${bookLabel(store) ? `${bookLabel(store)} · ` : ''}${label}`;
    Linking.openURL(
      `mailto:${encodeURIComponent(store.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    ).catch(() => Alert.alert('Mail not available', 'No mail app could be opened on this device.'));
  }

  async function handleSendEmail() {
    const ready = viaShareSheet || EMAIL_RE.test(email);
    if (!ready || sending) return;
    setSending(true);
    try {
      const bytes = buildXlsx(store, { scope: range, y, m, includeEx });
      const filename = xlsxFilename(store, { scope: range, y, m });
      const stats = range === 'year' ? null : monthStats(store, y, m);
      const label = range === 'year' ? String(y) : `${MONTHS[m]} ${y}`;
      const subject = `Ledger summary — ${bookLabel(store) ? `${bookLabel(store)} · ` : ''}${label}`;
      const totals = stats
        ? `${label} summary\n\n${fmt(stats.net, store.currency)} net (${fmt(stats.out, store.currency)} out · ${fmt(stats.inn, store.currency)} in)`
        : `${label} summary.`;

      // Home-screen web app: the share sheet attaches the Excel file. Pick Mail or Gmail, then send.
      if (Platform.OS === 'web') {
        const shared = await shareBytesOnWeb(bytes, filename, XLSX_MIME, `${totals}\n\nFull detail attached as an Excel file.`, subject);
        if (shared === 'shared') setSent(true);
        if (shared !== 'unsupported') return;
      }

      const available = await MailComposer.isAvailableAsync();
      if (!available) {
        Alert.alert('Mail not set up', 'Add a mail account to this device to send from here.');
        return;
      }
      const onWeb = Platform.OS === 'web';
      const body = `${totals}\n\n${onWeb ? 'The matching Excel file was downloaded separately. Attach it here.' : 'Full detail attached as an Excel file.'}`;
      const { uri } = await writeBytesFile(bytes, filename);
      if (onWeb) await shareXlsxFile(bytes, filename);
      const result = await MailComposer.composeAsync({
        recipients: [email],
        subject,
        body,
        attachments: uri ? [uri] : undefined,
      });
      if (result.status !== MailComposer.MailComposerStatus.CANCELLED) setSent(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.container}>
      <Header
        title="Share & export"
        subtitle={`${MONTHS[m]} ${y}`}
        onPrev={() => onShiftMonth(-1)}
        onNext={() => onShiftMonth(1)}
        rightIcon={<Feather name="settings" size={16} color={colors.ink} />}
        onRightIconPress={onOpenSettings}
      />
      <BookSwitcher style={{ marginHorizontal: 20, marginBottom: 12 }} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Spreadsheet export</Text>
          <Text style={styles.cardExplainer}>
            A styled Excel file: your balance, totals by card or account, and every entry. Follow-ups get their own column and their own tab, so they never count toward your balance. Opens in Excel, Numbers or Google Sheets.
          </Text>
          <View style={styles.buttonCol}>
            <Pressable onPress={() => handleExport('month')} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Export {SHORT[m]} {y} {'·'} Excel</Text>
            </Pressable>
            <Pressable onPress={() => handleExport('year')} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Export {y} {'·'} Excel</Text>
            </Pressable>
          </View>
          <Pressable onPress={() => setIncludeEx((v) => !v)} style={styles.checkboxRow}>
            <View style={[styles.checkbox, includeEx && styles.checkboxChecked]}>
              {includeEx && <Feather name="check" size={11} color={colors.inkOnDark} />}
            </View>
            <Text style={styles.checkboxLabel}>Include follow-ups (in their own column)</Text>
          </Pressable>
          <Pressable onPress={handleExportCsv} style={styles.csvLink}>
            <Text style={styles.csvLinkText}>Need plain rows instead? Export {SHORT[m]} as CSV</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Email summary</Text>
          {!viaShareSheet && (
            <TextInput
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setSent(false);
              }}
              placeholder="name@email.com"
              placeholderTextColor="rgba(28,26,23,.32)"
              inputMode="email"
              autoCapitalize="none"
              style={styles.emailField}
            />
          )}
          <View style={styles.emailRow}>
            <Pressable
              onPress={() => {
                setRange((r) => (r === 'month' ? 'year' : 'month'));
                setSent(false);
              }}
              style={styles.rangeChip}>
              <Text style={styles.rangeChipText}>{range === 'month' ? `${SHORT[m]} only` : `Full ${y}`}</Text>
            </Pressable>
            <Pressable
              onPress={handleSendEmail}
              disabled={!(viaShareSheet || EMAIL_RE.test(email)) || sending}
              style={[styles.sendBtn, { backgroundColor: sent ? colors.green : colors.ink, opacity: viaShareSheet || EMAIL_RE.test(email) ? 1 : 0.5 }]}>
              <Text style={styles.sendBtnText}>{sent ? (viaShareSheet ? 'Shared ✓' : 'Sent ✓') : sending ? 'Opening…' : viaShareSheet ? 'Email summary' : 'Send summary'}</Text>
            </Pressable>
          </View>
          <Text style={styles.emailNote}>
            {viaShareSheet
              ? sent
                ? 'Shared · Excel file attached'
                : `Opens your share sheet with the Excel file attached. Pick Mail or Gmail and add the recipient there.`
              : sent
                ? `Sent to ${email} · Excel file attached`
                : `Attaches the same Excel file plus a plain-text total${includeEx ? ' and the follow-ups.' : '.'}`}
          </Text>
          {viaShareSheet &&
            (store.email ? (
              <View style={styles.emailMeBlock}>
                <Pressable onPress={handleEmailMe} style={styles.emailMeBtn}>
                  <Text style={styles.emailMeLabel}>Email me</Text>
                  <Text style={styles.emailMeAddr} numberOfLines={1}>
                    {store.email}
                  </Text>
                </Pressable>
                <Text style={styles.emailNote}>Opens Mail already addressed to you. The entries go in the message as text, not as a file.</Text>
              </View>
            ) : (
              <Pressable onPress={onOpenSettings} style={styles.emailMeHint}>
                <Text style={styles.emailMeHintText}>Save your email in Settings for a one-tap "Email me" button.</Text>
              </Pressable>
            ))}
        </View>

        <View style={styles.previewCard}>
          <Text style={styles.cardTitle}>Preview {'·'} first rows</Text>
          <Text style={styles.previewText}>{csvPreview}</Text>
        </View>

        <SupportBanner />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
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
  },
  cardExplainer: {
    marginTop: 8,
    marginBottom: 13,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted60,
  },
  buttonCol: {
    gap: 8,
  },
  primaryBtn: {
    borderRadius: 11,
    padding: 13,
    paddingLeft: 15,
    backgroundColor: colors.ink,
  },
  primaryBtnText: {
    fontSize: 14,
    fontFamily: fonts.sans500,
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
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.muted40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  checkboxLabel: {
    fontSize: 12.5,
    color: colors.muted60,
    flex: 1,
  },
  emailField: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.page,
    padding: 12,
    fontSize: 14,
    color: colors.ink,
  },
  emailRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 9,
  },
  rangeChip: {
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 11,
    backgroundColor: colors.fill,
  },
  rangeChipText: {
    fontFamily: fonts.mono400,
    fontSize: 10.5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  sendBtn: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: 'center',
  },
  sendBtnText: {
    fontSize: 13.5,
    fontFamily: fonts.sans500,
    color: colors.inkOnDark,
  },
  emailNote: {
    marginTop: 10,
    fontFamily: fonts.mono400,
    fontSize: 10,
    lineHeight: 16,
    color: colors.muted40,
  },
  csvLink: {
    marginTop: 10,
  },
  csvLinkText: {
    fontSize: 12.5,
    color: colors.muted55,
    textDecorationLine: 'underline',
  },
  emailMeBlock: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  emailMeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: colors.fill,
  },
  emailMeLabel: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.ink,
  },
  emailMeAddr: {
    flex: 1,
    textAlign: 'right',
    fontFamily: fonts.mono400,
    fontSize: 11,
    color: colors.muted55,
  },
  emailMeHint: {
    marginTop: 10,
  },
  emailMeHintText: {
    fontSize: 12.5,
    color: colors.ink,
    textDecorationLine: 'underline',
  },
  previewCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.heldBg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(28,26,23,.2)',
  },
  previewText: {
    marginTop: 9,
    fontFamily: fonts.mono400,
    fontSize: 10,
    lineHeight: 17.5,
    color: colors.muted55,
  },
});
