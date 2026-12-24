import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookSwitcher } from '@/components/ledger/book-switcher';
import { ConfirmFlash, type FlashInfo } from '@/components/ledger/confirm-flash';
import { DateChip } from '@/components/ledger/date-chip';
import { PayPicker } from '@/components/ledger/pay-picker';
import { activeMonth, bookLabel, bookList, entriesFor, isEarlyStart, fmt, isoDate, shortDate, monthIndex, MONTHS, monthStats, startFor } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

/** Green while plenty is left, amber when it gets low, red near or past empty. */
function budgetColor(pctLeft: number): string {
  if (pctLeft > 50) return colors.green;
  if (pctLeft > 20) return '#b9822a';
  return colors.red;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'] as const;
const MAX_WHOLE_DIGITS = 7;

/** Apply one keypad press to the amount being typed. */
function pressKey(current: string, key: string): string {
  if (key === 'del') return current.slice(0, -1);
  if (key === '.') {
    if (current.includes('.')) return current;
    return current === '' ? '0.' : current + '.';
  }
  const [whole, frac] = current.split('.');
  if (frac != null) return frac.length >= 2 ? current : current + key;
  if (whole === '0') return key;
  if (whole.length >= MAX_WHOLE_DIGITS) return current;
  return current + key;
}

/** Shows the typed amount with thousands separators, keeping a trailing "." or "0" while typing. */
function displayAmount(raw: string, currency: string): string {
  if (!raw) return `${currency}0`;
  const [whole, frac] = raw.split('.');
  const grouped = Number(whole || '0').toLocaleString('en-US');
  return `${currency}${grouped}${frac != null ? '.' + frac : ''}`;
}

interface QuickAddScreenProps {
  onOpenLedger: () => void;
  onOpenSettings: () => void;
}

/** The screen the app opens to: keypad for the amount, then a description, then saved. */
export function QuickAddScreen({ onOpenLedger, onOpenSettings }: QuickAddScreenProps) {
  const { store, addEntry, removeEntry, setLastPay } = useStore();
  const insets = useSafeAreaInsets();
  // New entries go to the active month: this month, or next month if it was started early.
  const { y, m } = activeMonth(store);
  const early = isEarlyStart(store);

  const [raw, setRaw] = useState('');
  const [incoming, setIncoming] = useState(false);
  const [followUp, setFollowUp] = useState(false);
  const [pay, setPay] = useState<string | undefined>(store.lastPay);
  const [date, setDate] = useState<string>(isoDate());
  const [step, setStep] = useState<'amount' | 'note'>('amount');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<{ id: number; y: number; m: number; flash: FlashInfo } | null>(null);
  const noteRef = useRef<TextInput>(null);
  // The budget switcher adds a row at the top; floating pieces move down to match.
  const shift = bookList(store).length > 1 ? 48 : 0;

  const value = Number(raw) || 0;
  const canNext = value > 0;

  const stats = monthStats(store, y, m);
  const left = startFor(store, y, m) - stats.net;
  // Share of this month's money still available (starting balance plus money in).
  const available = startFor(store, y, m) + stats.inn;
  const pctLeft = available > 0 ? Math.max(0, Math.min(100, (left / available) * 100)) : 0;
  const meterColor = budgetColor(pctLeft);

  // Recent descriptions across all months, newest first, for one-tap reuse.
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const keys = Object.keys(store.entries)
      .map((k) => k.split('-').map(Number) as [number, number])
      .sort((a, b) => monthIndex(b[0], b[1]) - monthIndex(a[0], a[1]));
    for (const [ky, km] of keys) {
      const list = entriesFor(store, ky, km);
      for (let i = list.length - 1; i >= 0; i--) {
        const n = list[i].note.trim();
        if (!n || n === '—' || seen.has(n.toLowerCase())) continue;
        seen.add(n.toLowerCase());
        out.push(n);
        if (out.length >= 6) return out;
      }
    }
    return out;
  }, [store]);

  function goToNote() {
    if (!canNext) return;
    setStep('note');
    // Focus inside the tap itself so the phone's keyboard opens right away.
    noteRef.current?.focus();
  }

  function save(description: string) {
    if (!canNext) return;
    const amt = incoming ? -value : value;
    const text = description.trim() || '—';
    const id = store.nextId;
    // Dated today: the active month (next month, if started early). Another date: that date's month.
    const [dy, dm] = date.split('-').map(Number);
    const ey = date === isoDate() ? y : dy || y;
    const em = date === isoDate() ? m : dm ? dm - 1 : m;
    addEntry(ey, em, { amt, note: text, date, ...(followUp ? { ex: true } : {}), ...(pay ? { pay } : {}) });
    setLastPay(pay);
    setSaved({
      id,
      y: ey,
      m: em,
      flash: {
        key: id,
        kind: incoming ? 'received' : 'paid',
        amount: fmt(Math.abs(amt), store.currency),
        value: Math.abs(amt),
        currency: store.currency,
        note: text !== '—' ? text : undefined,
        pay,
        when: date !== isoDate() ? shortDate(date) : undefined,
        followUp,
        budget: bookLabel(store),
      },
    });
    setRaw('');
    setNote('');
    setIncoming(false);
    setFollowUp(false);
    setDate(isoDate());
    setStep('amount');
    noteRef.current?.blur();
  }

  function undo() {
    if (!saved) return;
    removeEntry(saved.y, saved.m, saved.id);
    setSaved(null);
  }

  // A confirmation from one budget shouldn't linger after switching to another.
  useEffect(() => {
    setSaved(null);
  }, [store.bookId]);


  // On a computer, the number keys and Enter work too.
  useEffect(() => {
    if (Platform.OS !== 'web' || step !== 'amount') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (/^[0-9.]$/.test(e.key)) setRaw((r) => pressKey(r, e.key));
      else if (e.key === 'Backspace') setRaw((r) => pressKey(r, 'del'));
      else if (e.key === 'Enter') {
        e.preventDefault();
        goToNote();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <BookSwitcher style={{ marginBottom: 10 }} />
      <View style={styles.topRow}>
        <View>
          <Text style={styles.month}>
            {MONTHS[m]} {y}
            {early ? ' · started early' : ''}
          </Text>
          <Text style={[styles.left, left < 0 && { color: colors.red }]}>{fmt(left, store.currency)} left</Text>
        </View>
        <Pressable onPress={onOpenLedger} style={styles.ledgerBtn} accessibilityLabel="Open the ledger">
          <Feather name="list" size={14} color={colors.ink} />
          <Text style={styles.ledgerBtnText}>Ledger</Text>
        </Pressable>
      </View>

      <View style={styles.meter} accessibilityLabel={`${Math.round(pctLeft)} percent of budget left`}>
        <View style={styles.meterTrack}>
          <View style={[styles.meterFill, { width: `${pctLeft}%`, backgroundColor: meterColor }]} />
        </View>
        <Text style={[styles.meterPct, { color: meterColor }]}>{Math.round(pctLeft)}% left</Text>
      </View>

      {step === 'amount' ? (
        <View style={styles.body}>
          <View style={styles.amountArea}>
            <Text style={[styles.amount, !raw && styles.amountEmpty, incoming && raw ? { color: colors.green } : null]} numberOfLines={1}>
              {incoming && raw ? '+' : ''}
              {displayAmount(raw, store.currency)}
            </Text>
            <View style={styles.toggles}>
              <View style={styles.segment}>
                <Pressable onPress={() => setIncoming(false)} style={[styles.segBtn, !incoming && styles.segBtnOn]}>
                  <Text style={[styles.segText, !incoming && styles.segTextOn]}>Spent</Text>
                </Pressable>
                <Pressable onPress={() => setIncoming(true)} style={[styles.segBtn, incoming && styles.segBtnOn]}>
                  <Text style={[styles.segText, incoming && styles.segTextOn]}>Money in</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => setFollowUp((f) => !f)} style={[styles.flag, followUp && styles.flagOn]}>
                <Text style={[styles.flagText, followUp && styles.flagTextOn]}>{'⚑'} Follow-up</Text>
              </Pressable>
            </View>
            <View style={styles.payRow}>
              <PayPicker store={store} value={pay} onChange={setPay} onSetUp={onOpenSettings} />
            </View>
          </View>

          <View style={styles.pad}>
            {KEYS.map((k) => (
              <Pressable
                key={k}
                onPress={() => setRaw((r) => pressKey(r, k))}
                style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
                accessibilityLabel={k === 'del' ? 'Delete' : k}>
                {k === 'del' ? (
                  <Feather name="delete" size={22} color={colors.ink} />
                ) : (
                  <Text style={styles.keyText}>{k}</Text>
                )}
              </Pressable>
            ))}
          </View>

          <Pressable onPress={goToNote} disabled={!canNext} style={[styles.primary, !canNext && styles.primaryOff]}>
            <Text style={styles.primaryText}>Next</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.body}>
          <Pressable onPress={() => setStep('amount')} style={styles.noteAmountRow}>
            <Feather name="chevron-left" size={18} color={colors.muted55} />
            <Text style={[styles.noteAmount, incoming && { color: colors.green }]}>
              {incoming ? '+' : ''}
              {displayAmount(raw, store.currency)}
            </Text>
            <Text style={styles.noteKind}>
              {incoming ? 'money in' : 'spent'}
              {pay ? ` · ${pay}` : ''}
              {followUp ? ' · follow-up' : ''}
            </Text>
          </Pressable>
          <View style={styles.noteLabelRow}>
            <Text style={styles.noteLabelText}>What was it for?</Text>
            <DateChip value={date} onChange={(d) => setDate(d ?? isoDate())} max={isoDate()} />
          </View>
          {recent.length > 0 && (
            <View style={styles.chips}>
              {recent.map((r) => (
                <Pressable key={r} onPress={() => setNote(r)} style={[styles.chip, note === r && styles.chipOn]}>
                  <Text style={[styles.chipText, note === r && styles.chipTextOn]} numberOfLines={1}>
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.flexSpacer} />
          <View style={styles.saveRow}>
            <Pressable onPress={() => save('')} style={styles.skip}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
            <Pressable onPress={() => save(note)} style={[styles.primary, styles.saveBtn]}>
              <Text style={styles.primaryText}>Save</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Always mounted so the Next tap can open the keyboard; shown only on the description step. */}
      <View style={[step === 'note' ? styles.noteFieldWrap : styles.noteFieldHidden, { top: insets.top + 172 + shift }]} pointerEvents={step === 'note' ? 'auto' : 'none'}>
        <TextInput
          ref={noteRef}
          value={note}
          onChangeText={setNote}
          onSubmitEditing={() => save(note)}
          placeholder="Description"
          placeholderTextColor={colors.muted28}
          returnKeyType="done"
          style={styles.noteField}
        />
      </View>

      {saved && <ConfirmFlash info={saved.flash} onUndo={undo} onDone={() => setSaved(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  month: {
    fontFamily: fonts.mono400,
    fontSize: 11,
    color: colors.muted45,
  },
  left: {
    marginTop: 2,
    fontFamily: fonts.mono500,
    fontSize: 15,
    color: colors.ink,
  },
  meter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  meterTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.fill,
  },
  meterFill: {
    height: 8,
    borderRadius: 4,
  },
  meterPct: {
    minWidth: 62,
    textAlign: 'right',
    fontFamily: fonts.mono500,
    fontSize: 13,
  },
  ledgerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.fill,
  },
  ledgerBtnText: {
    fontFamily: fonts.sans600,
    fontSize: 13,
    color: colors.ink,
  },
  body: {
    flex: 1,
    paddingBottom: 14,
  },
  amountArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 130,
  },
  amount: {
    fontFamily: fonts.mono500,
    fontSize: 52,
    letterSpacing: -1.5,
    color: colors.ink,
  },
  amountEmpty: {
    color: colors.muted28,
  },
  toggles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  segment: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    backgroundColor: colors.fill,
  },
  segBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  segBtnOn: {
    backgroundColor: colors.white,
  },
  segText: {
    fontFamily: fonts.sans500,
    fontSize: 13,
    color: colors.muted55,
  },
  segTextOn: {
    color: colors.ink,
  },
  flag: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.fill,
  },
  flagOn: {
    backgroundColor: colors.ink,
  },
  flagText: {
    fontFamily: fonts.sans500,
    fontSize: 13,
    color: colors.muted55,
  },
  flagTextOn: {
    color: colors.inkOnDark,
  },
  payRow: {
    marginTop: 12,
    alignSelf: 'stretch',
  },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginBottom: 12,
  },
  key: {
    width: '32%',
    height: 58,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  keyPressed: {
    backgroundColor: colors.fill,
  },
  keyText: {
    fontFamily: fonts.mono500,
    fontSize: 24,
    color: colors.ink,
  },
  primary: {
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  primaryOff: {
    opacity: 0.3,
  },
  primaryText: {
    fontFamily: fonts.sans600,
    fontSize: 16,
    color: colors.inkOnDark,
  },
  noteAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 22,
  },
  noteAmount: {
    fontFamily: fonts.mono500,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  noteKind: {
    fontFamily: fonts.mono400,
    fontSize: 11,
    color: colors.muted45,
  },
  noteLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  noteLabelText: {
    fontFamily: fonts.sans500,
    fontSize: 13,
    color: colors.muted55,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 72,
  },
  chip: {
    maxWidth: '100%',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.fill,
  },
  chipOn: {
    backgroundColor: colors.ink,
  },
  chipText: {
    fontFamily: fonts.sans500,
    fontSize: 13,
    color: colors.ink,
  },
  chipTextOn: {
    color: colors.inkOnDark,
  },
  flexSpacer: {
    flex: 1,
  },
  saveRow: {
    flexDirection: 'row',
    gap: 10,
  },
  skip: {
    height: 54,
    paddingHorizontal: 22,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  skipText: {
    fontFamily: fonts.sans600,
    fontSize: 15,
    color: colors.muted60,
  },
  saveBtn: {
    flex: 1,
  },
  noteFieldWrap: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 154,
  },
  noteFieldHidden: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 154,
    opacity: 0,
  },
  noteField: {
    height: 52,
    borderRadius: 13,
    paddingHorizontal: 15,
    fontSize: 17,
    fontFamily: fonts.sans400,
    color: colors.ink,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.ink,
  },
  toastText: {
    flex: 1,
    fontFamily: fonts.sans500,
    fontSize: 13.5,
    color: colors.inkOnDark,
  },
  toastUndo: {
    fontFamily: fonts.sans600,
    fontSize: 13.5,
    color: colors.greenLight,
  },
});
