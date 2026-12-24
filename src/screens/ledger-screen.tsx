import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BalanceCard } from '@/components/ledger/balance-card';
import { ConfirmFlash, type FlashInfo } from '@/components/ledger/confirm-flash';
import { DateChip } from '@/components/ledger/date-chip';
import { payColor, PayTag } from '@/components/ledger/pay-picker';
import { EntryRow } from '@/components/ledger/entry-row';
import { BookSwitcher } from '@/components/ledger/book-switcher';
import { Header } from '@/components/ledger/header';
import { activeMonthIndex, bookLabel, defaultDateFor, isoDate, monthIndex, entriesFor, fmt, monthBounds, shortDate, hasStartOverride, MONTHS, parseAmount, startFor } from '@/lib/logic';
import { useStore } from '@/lib/store';
import type { Entry } from '@/lib/types';
import { colors, fonts } from '@/lib/theme';

interface LedgerScreenProps {
  y: number;
  m: number;
  onShiftMonth: (delta: number) => void;
}

export function LedgerScreen({ y, m, onShiftMonth }: LedgerScreenProps) {
  const { store, addEntry, updateEntry, toggleException, removeEntry, setMonthStart, setHideFollowUps, setLastPay } = useStore();
  const hideHeld = !!store.hideFollowUps;

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [exception, setException] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pay, setPay] = useState<string | undefined>(store.lastPay);
  // Viewing next month after starting it early: new entries are dated today, and the picker reaches back to that day.
  const earlyHere = store.earlyStart && monthIndex(y, m) === activeMonthIndex(store) && store.earlyStart.month === monthIndex(y, m);
  const todayFor = (yy: number, mm: number) => defaultDateFor(yy, mm) ?? (earlyHere ? isoDate() : undefined);
  const [date, setDate] = useState<string | undefined>(todayFor(y, m));
  const bounds = earlyHere ? { ...monthBounds(y, m), min: store.earlyStart!.since } : monthBounds(y, m);
  const [flash, setFlash] = useState<(FlashInfo & { id: number }) | null>(null);
  const methods = store.payMethods ?? [];

  const all = entriesFor(store, y, m);
  const shown = all.filter((e) => !e.ex);
  const exceptions = all.filter((e) => e.ex);

  const out = shown.filter((e) => e.amt > 0).reduce((a, e) => a + e.amt, 0);
  const inn = shown.filter((e) => e.amt < 0).reduce((a, e) => a - e.amt, 0);
  const net = out - inn;
  const start = startFor(store, y, m);
  const left = start - net;
  const available = start + inn;
  const pct = available > 0 ? Math.max(0, Math.min(100, (out / available) * 100)) : out > 0 ? 100 : 0;

  const entryWord = shown.length === 1 ? '1 entry' : `${shown.length} entries`;
  const subtitle = exceptions.length ? `${entryWord} · ${exceptions.length} held` : entryWord;

  function clearDraft() {
    setAmount('');
    setNote('');
    setException(false);
    setEditingId(null);
    setPay(store.lastPay);
    setDate(todayFor(y, m));
  }

  // Leave edit mode when switching months, or if the entry being edited is deleted.
  useEffect(() => {
    clearDraft();
  }, [y, m]);
  useEffect(() => {
    if (editingId != null && !all.some((e) => e.id === editingId)) clearDraft();
  }, [all, editingId]);

  function handleAdd() {
    const amt = parseAmount(amount);
    if (amt == null) return;
    const fields = { amt, note: note.trim() || '—', ex: exception, pay, date };
    if (editingId != null) updateEntry(y, m, editingId, fields);
    else {
      const id = store.nextId;
      addEntry(y, m, { amt: fields.amt, note: fields.note, ...(exception ? { ex: true } : {}), ...(pay ? { pay } : {}), ...(date ? { date } : {}) });
      setLastPay(pay);
      setFlash({
        id,
        key: id,
        kind: amt < 0 ? 'received' : 'paid',
        amount: fmt(Math.abs(amt), store.currency),
        value: Math.abs(amt),
        currency: store.currency,
        note: fields.note !== '—' ? fields.note : undefined,
        pay,
        when: date && date !== isoDate() ? shortDate(date) : undefined,
        followUp: exception,
        budget: bookLabel(store),
      });
    }
    clearDraft();
  }

  /** Tap to step through: none, then each payment method in order. */
  function cyclePay() {
    if (!methods.length) return;
    const i = pay ? methods.indexOf(pay) : -1;
    setPay(i + 1 < methods.length ? methods[i + 1] : undefined);
  }

  function toggleHeld() {
    // Don't leave a hidden follow-up sitting in the entry bar.
    if (!hideHeld && editingId != null && exceptions.some((e) => e.id === editingId)) clearDraft();
    setHideFollowUps(!hideHeld);
  }

  function startEdit(e: Entry) {
    if (editingId === e.id) {
      clearDraft();
      return;
    }
    setEditingId(e.id);
    setAmount(e.amt.toFixed(2));
    setNote(e.note === '—' ? '' : e.note);
    setException(!!e.ex);
    setPay(e.pay);
    setDate(e.date);
  }

  return (
    <View style={styles.container}>
      <Header
        title={`${MONTHS[m]} ${y}`}
        subtitle={subtitle}
        onPrev={() => onShiftMonth(-1)}
        onNext={() => onShiftMonth(1)}
      />
      <BookSwitcher style={{ marginHorizontal: 20, marginBottom: 12 }} />

      <BalanceCard
        left={fmt(left, store.currency)}
        leftNegative={left < 0}
        pct={pct}
        start={start}
        custom={hasStartOverride(store, y, m)}
        onStartChange={(v) => setMonthStart(y, m, v)}
      />

      <View style={styles.colHeaderRow}>
        <Text style={styles.colHeaderAmount}>Amount</Text>
        <Text style={styles.colHeaderItem}>Item</Text>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {shown.map((e) => (
          <EntryRow
            key={e.id}
            amount={fmt(e.amt, store.currency)}
            negative={e.amt < 0}
            note={e.note}
            tag={<RowTags store={store} entry={e} />}
            editing={editingId === e.id}
            onEdit={() => startEdit(e)}
            onToggleHold={() => toggleException(y, m, e.id)}
            onRemove={() => removeEntry(y, m, e.id)}
          />
        ))}

        {shown.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No entries this month.{'\n'}Positive to spend, negative to add.</Text>
          </View>
        )}

        {exceptions.length > 0 && (
          <View style={[styles.heldBlock, hideHeld && styles.heldBlockCollapsed]}>
            <View style={[styles.heldHeaderRow, hideHeld && styles.heldHeaderRowCollapsed]}>
              <Text style={styles.heldTitle}>
                {'⚑'} {hideHeld ? `${exceptions.length} held for follow-up` : 'Held for follow-up'}
              </Text>
              <View style={styles.heldHeaderRight}>
                {!hideHeld && <Text style={styles.heldNote}>excluded from totals</Text>}
                <Pressable onPress={toggleHeld} hitSlop={8} style={styles.heldToggle}>
                  <Text style={styles.heldToggleText}>{hideHeld ? 'Show' : 'Hide'}</Text>
                </Pressable>
              </View>
            </View>
            {!hideHeld &&
              exceptions.map((e) => (
                <EntryRow
                  key={e.id}
                  held
                  amount={fmt(e.amt, store.currency)}
                  negative={e.amt < 0}
                  note={e.note}
                  tag={<RowTags store={store} entry={e} />}
                  editing={editingId === e.id}
                  onEdit={() => startEdit(e)}
                  onToggleHold={() => toggleException(y, m, e.id)}
                  onRemove={() => removeEntry(y, m, e.id)}
                />
              ))}
          </View>
        )}
      </ScrollView>

      <View style={styles.entryBarWrap}>
        <View style={styles.entryBarRow}>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            placeholderTextColor="rgba(28,26,23,.32)"
            inputMode="decimal"
            onSubmitEditing={handleAdd}
            style={[styles.field, styles.amountField]}
          />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Description"
            placeholderTextColor="rgba(28,26,23,.32)"
            onSubmitEditing={handleAdd}
            style={[styles.field, styles.noteField]}
          />
          <Pressable onPress={handleAdd} style={styles.addBtn}>
            <Text style={styles.addBtnGlyph}>{editingId != null ? '✓' : '+'}</Text>
          </Pressable>
        </View>
        <View style={styles.entryBarOptions}>
          <DateChip value={date} onChange={setDate} min={bounds.min} max={bounds.max} />
          {methods.length > 0 && (
            <Pressable
              onPress={cyclePay}
              style={[styles.chip, pay ? { backgroundColor: payColor(store, pay) } : null]}
              accessibilityLabel="Change payment method">
              <Text style={[styles.chipText, pay ? { color: '#fff' } : null]} numberOfLines={1}>
                {pay ?? 'Paid with'}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setException((v) => !v)}
            style={[styles.chip, exception && styles.chipArmed]}>
            <Text style={[styles.chipText, exception && styles.chipTextArmed]}>{'⚑'} Exception</Text>
          </Pressable>
          {editingId != null && (
            <Pressable onPress={clearDraft} style={styles.chip}>
              <Text style={styles.chipText}>Cancel</Text>
            </Pressable>
          )}
          <Text style={styles.hint}>{editingId != null ? 'Editing · Enter to save' : 'Tap an entry to edit'}</Text>
        </View>

        <View style={styles.totalRow}>
          <Text style={[styles.totalAmount, { color: net < 0 ? colors.green : colors.ink }]}>
            {fmt(net, store.currency)}
          </Text>
          <View>
            <Text style={styles.totalLabel}>{net < 0 ? 'Net added this month' : 'Net spent this month'}</Text>
            <Text style={styles.totalBreakdown}>
              {fmt(out, store.currency)} out {'·'} {fmt(inn, store.currency)} in
            </Text>
          </View>
        </View>
      </View>
      {flash && (
        <ConfirmFlash
          info={flash}
          onUndo={() => {
            removeEntry(y, m, flash.id);
            setFlash(null);
          }}
          onDone={() => setFlash(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
  },
  colHeaderRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineStrong,
  },
  colHeaderAmount: {
    width: 96,
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.muted40,
  },
  colHeaderItem: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.muted40,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  empty: {
    paddingVertical: 30,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    color: colors.muted38,
    textAlign: 'center',
    lineHeight: 19,
  },
  heldBlock: {
    marginTop: 18,
    marginBottom: 6,
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.hairlineDashed,
    borderRadius: 12,
    backgroundColor: colors.heldBg,
  },
  heldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  heldBlockCollapsed: {
    paddingBottom: 9,
    paddingTop: 9,
  },
  heldHeaderRowCollapsed: {
    marginBottom: 0,
  },
  heldHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heldToggle: {
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: colors.fill,
  },
  heldToggleText: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.muted55,
  },
  heldTitle: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    letterSpacing: 0.95,
    textTransform: 'uppercase',
    color: colors.muted45,
  },
  heldNote: {
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    color: colors.muted35,
  },
  entryBarWrap: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineStrong,
    backgroundColor: colors.pinned,
  },
  entryBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 11,
  },
  field: {
    backgroundColor: colors.white,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    paddingVertical: 10,
    paddingHorizontal: 11,
    color: colors.ink,
  },
  amountField: {
    width: 96,
    fontFamily: fonts.mono400,
    fontSize: 15,
  },
  noteField: {
    flex: 1,
    fontSize: 14.5,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnGlyph: {
    color: colors.inkOnDark,
    fontSize: 19,
    lineHeight: 21,
  },
  entryBarOptions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 20,
    paddingTop: 9,
    paddingBottom: 11,
  },
  chip: {
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.fill,
  },
  chipArmed: {
    backgroundColor: colors.ink,
  },
  chipText: {
    fontFamily: fonts.mono400,
    fontSize: 10.5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  chipTextArmed: {
    color: colors.inkOnDark,
  },
  hint: {
    marginLeft: 'auto',
    fontFamily: fonts.mono400,
    fontSize: 9.5,
    color: colors.muted35,
  },
  totalRow: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.fieldBorder,
    paddingHorizontal: 20,
    paddingTop: 13,
    paddingBottom: 16,
    alignItems: 'center',
  },
  totalAmount: {
    minWidth: 96,
    fontFamily: fonts.mono500,
    fontSize: 22,
    letterSpacing: -0.44,
  },
  totalLabel: {
    fontFamily: fonts.sans500,
    fontSize: 13,
    color: colors.ink,
  },
  totalBreakdown: {
    fontFamily: fonts.mono400,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: colors.muted45,
    marginTop: 2,
  },
});

/** Date and payment method under an entry's description. */
function RowTags({ store, entry }: { store: Parameters<typeof PayTag>[0]['store']; entry: Entry }) {
  if (!entry.date && !entry.pay) return null;
  return (
    <View style={rowTagStyles.row}>
      {entry.date ? <Text style={rowTagStyles.date}>{shortDate(entry.date)}</Text> : null}
      <PayTag store={store} name={entry.pay} />
    </View>
  );
}

const rowTagStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  date: {
    marginTop: 3,
    fontFamily: fonts.mono400,
    fontSize: 10,
    letterSpacing: 0.3,
    color: colors.muted45,
  },
});
