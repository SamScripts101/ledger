import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { currentMonthIndex, MAIN_BOOK_ID, monthKey } from './logic';
import type { Book, Entry, MonthKey, Store } from './types';

const STORAGE_KEY = 'ledger-store-v2';
const LEGACY_STORAGE_KEY = 'ledger-store-v1';

const DEFAULT_START = 0;

function emptyStore(): Store {
  return {
    version: 2,
    startDefaults: [{ from: 0, amount: DEFAULT_START }],
    starts: {},
    entries: {},
    currency: '$',
    nextId: 1,
    onboarded: false,
  };
}

/** v1 had several accounts, each with a budget. Fold them into one starting balance. */
function migrateV1(old: any): Store {
  const accounts: { id: string }[] = old.accounts ?? [];
  const defaults: Record<string, number> = old.defaultBudgets ?? {};
  const sumDefaults = accounts.reduce((t, a) => t + (Number(defaults[a.id]) || 0), 0);
  const starts: Record<MonthKey, number> = {};
  Object.entries((old.budgets ?? {}) as Record<string, Record<string, number>>).forEach(([key, perAcct]) => {
    starts[key] = accounts.reduce((t, a) => t + (Number(perAcct?.[a.id] ?? defaults[a.id]) || 0), 0);
  });
  const entries: Record<MonthKey, Entry[]> = {};
  Object.entries((old.entries ?? {}) as Record<string, any[]>).forEach(([key, list]) => {
    entries[key] = (list ?? []).map((e) => ({ id: e.id, amt: e.amt, note: e.note, ...(e.ex ? { ex: true } : {}) }));
  });
  return {
    version: 2,
    startDefaults: [{ from: 0, amount: sumDefaults }],
    starts,
    entries,
    currency: old.currency ?? '$',
    nextId: old.nextId ?? 1,
    onboarded: true,
  };
}

interface StoreContextValue {
  store: Store;
  hydrated: boolean;
  addEntry: (y: number, m: number, entry: Omit<Entry, 'id'>) => void;
  /** Add many entries to one month at once (pasted import). */
  importEntries: (y: number, m: number, list: Omit<Entry, 'id'>[]) => void;
  toggleException: (y: number, m: number, id: number) => void;
  removeEntry: (y: number, m: number, id: number) => void;
  /** Change an existing entry's amount, description or follow-up flag. */
  updateEntry: (y: number, m: number, id: number, patch: Partial<Omit<Entry, 'id'>>) => void;
  /** Change the starting balance for one month only. */
  setMonthStart: (y: number, m: number, value: number) => void;
  /** Drop a month's own starting balance so it follows the default again. */
  clearMonthStart: (y: number, m: number) => void;
  /** Change the default starting balance from the current month onward. Earlier months keep theirs. */
  setDefaultStart: (value: number) => void;
  setCurrency: (symbol: string) => void;
  setHideFollowUps: (hide: boolean) => void;
  addPayMethod: (name: string) => void;
  /** Renames a method and every entry that used it. */
  renamePayMethod: (from: string, to: string) => void;
  /** Removes a method from the list; past entries keep their label. */
  removePayMethod: (name: string) => void;
  movePayMethod: (name: string, dir: -1 | 1) => void;
  setLastPay: (name: string | undefined) => void;
  /** Open another budget. */
  switchBook: (id: string) => void;
  /** Create a budget with its own starting balance, and open it. */
  addBook: (name: string, start: number) => void;
  renameBook: (id: string, name: string) => void;
  /** Delete a closed budget and everything in it. */
  deleteBook: (id: string) => void;
  /** Budget the app opens to; undefined = the last one used. */
  setDefaultBook: (id: string | undefined) => void;
  /** Start next month now (closing out the current one early), or undo that. */
  startNextMonthEarly: () => void;
  undoEarlyStart: () => void;
  /** Saved address for "Email me"; empty string clears it. */
  setEmail: (email: string) => void;
  /** Finish the welcome questions for a new user. */
  completeOnboarding: (start: number, email?: string) => void;
  resetAll: () => void;
}

/** Package the open budget so it can be stored with the closed ones. */
function closeBook(s: Store): Book {
  return {
    id: s.bookId ?? MAIN_BOOK_ID,
    name: s.bookName ?? 'Main',
    startDefaults: s.startDefaults,
    starts: s.starts,
    entries: s.entries,
  };
}

/** Open another budget: the current one is closed and the target's data moves into the Store's fields. */
function openBook(s: Store, id: string): Store {
  const activeId = s.bookId ?? MAIN_BOOK_ID;
  if (id === activeId) return s;
  const target = (s.otherBooks ?? []).find((b) => b.id === id);
  if (!target) return s;
  return {
    ...s,
    bookId: target.id,
    bookName: target.name,
    startDefaults: target.startDefaults,
    starts: target.starts,
    entries: target.entries,
    otherBooks: [...(s.otherBooks ?? []).filter((b) => b.id !== id), closeBook(s)],
    bookOrder: s.bookOrder ?? [activeId, ...(s.otherBooks ?? []).map((b) => b.id)],
  };
}

function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<Store>(emptyStore);
  const [hydrated, setHydrated] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Store;
          // Data saved before the welcome flow existed belongs to someone already using the app.
          const ready = { ...saved, onboarded: saved.onboarded ?? true };
          // The app always opens on the default budget: Main unless another was chosen in Settings.
          setStore(openBook(ready, ready.defaultBookId ?? MAIN_BOOK_ID));
        } else {
          const legacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
          if (legacy) setStore(migrateV1(JSON.parse(legacy)));
        }
      } finally {
        loadedRef.current = true;
        setHydrated(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(store)).catch(() => {});
  }, [store]);

  const addEntry = useCallback((y: number, m: number, entry: Omit<Entry, 'id'>) => {
    setStore((s) => {
      const key = monthKey(y, m);
      const e: Entry = { ...entry, id: s.nextId };
      return {
        ...s,
        nextId: s.nextId + 1,
        entries: { ...s.entries, [key]: [...(s.entries[key] ?? []), e] },
      };
    });
  }, []);

  const importEntries = useCallback((y: number, m: number, list: Omit<Entry, 'id'>[]) => {
    setStore((s) => {
      const key = monthKey(y, m);
      const added: Entry[] = list.map((e, i) => {
        const entry: Entry = { amt: e.amt, note: e.note, id: s.nextId + i };
        if (e.ex) entry.ex = true;
        if (e.pay) entry.pay = e.pay;
        return entry;
      });
      return {
        ...s,
        nextId: s.nextId + list.length,
        entries: { ...s.entries, [key]: [...(s.entries[key] ?? []), ...added] },
      };
    });
  }, []);

  const patchEntries = useCallback((y: number, m: number, fn: (list: Entry[]) => Entry[]) => {
    setStore((s) => {
      const key = monthKey(y, m);
      return { ...s, entries: { ...s.entries, [key]: fn(s.entries[key] ?? []) } };
    });
  }, []);

  const toggleException = useCallback(
    (y: number, m: number, id: number) =>
      patchEntries(y, m, (list) => list.map((e) => (e.id === id ? { ...e, ex: !e.ex } : e))),
    [patchEntries],
  );

  const removeEntry = useCallback(
    (y: number, m: number, id: number) => patchEntries(y, m, (list) => list.filter((e) => e.id !== id)),
    [patchEntries],
  );

  const updateEntry = useCallback(
    (y: number, m: number, id: number, patch: Partial<Omit<Entry, 'id'>>) =>
      patchEntries(y, m, (list) =>
        list.map((e) => {
          if (e.id !== id) return e;
          const next = { ...e, ...patch };
          if (!next.ex) delete next.ex;
          if (!next.pay) delete next.pay;
          return next;
        }),
      ),
    [patchEntries],
  );

  const setMonthStart = useCallback((y: number, m: number, value: number) => {
    setStore((s) => ({ ...s, starts: { ...s.starts, [monthKey(y, m)]: value } }));
  }, []);

  const clearMonthStart = useCallback((y: number, m: number) => {
    setStore((s) => {
      const starts = { ...s.starts };
      delete starts[monthKey(y, m)];
      return { ...s, starts };
    });
  }, []);

  const setDefaultStart = useCallback((value: number) => {
    setStore((s) => {
      const from = currentMonthIndex();
      const kept = s.startDefaults.filter((step) => step.from < from);
      return { ...s, startDefaults: [...kept, { from, amount: value }] };
    });
  }, []);

  const setCurrency = useCallback((symbol: string) => {
    setStore((s) => ({ ...s, currency: symbol }));
  }, []);

  const setHideFollowUps = useCallback((hide: boolean) => {
    setStore((s) => ({ ...s, hideFollowUps: hide }));
  }, []);

  const addPayMethod = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setStore((s) => {
      const list = s.payMethods ?? [];
      if (list.some((n) => n.toLowerCase() === clean.toLowerCase())) return s;
      return { ...s, payMethods: [...list, clean] };
    });
  }, []);

  const renamePayMethod = useCallback((from: string, to: string) => {
    const clean = to.trim();
    if (!clean || clean === from) return;
    setStore((s) => {
      const entries: Store['entries'] = {};
      for (const [k, list] of Object.entries(s.entries)) {
        entries[k] = list.map((e) => (e.pay === from ? { ...e, pay: clean } : e));
      }
      return {
        ...s,
        entries,
        payMethods: (s.payMethods ?? []).map((n) => (n === from ? clean : n)),
        lastPay: s.lastPay === from ? clean : s.lastPay,
      };
    });
  }, []);

  const removePayMethod = useCallback((name: string) => {
    setStore((s) => ({
      ...s,
      payMethods: (s.payMethods ?? []).filter((n) => n !== name),
      lastPay: s.lastPay === name ? undefined : s.lastPay,
    }));
  }, []);

  const movePayMethod = useCallback((name: string, dir: -1 | 1) => {
    setStore((s) => {
      const list = [...(s.payMethods ?? [])];
      const i = list.indexOf(name);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return s;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...s, payMethods: list };
    });
  }, []);

  const setLastPay = useCallback((name: string | undefined) => {
    setStore((s) => ({ ...s, lastPay: name }));
  }, []);

  const switchBook = useCallback((id: string) => {
    setStore((s) => openBook(s, id));
  }, []);

  const addBook = useCallback((name: string, start: number) => {
    const clean = name.trim();
    if (!clean) return;
    setStore((s) => {
      const activeId = s.bookId ?? MAIN_BOOK_ID;
      const id = `b${Date.now().toString(36)}`;
      const order = s.bookOrder ?? [activeId, ...(s.otherBooks ?? []).map((b) => b.id)];
      return {
        ...s,
        bookId: id,
        bookName: clean,
        startDefaults: [{ from: 0, amount: start }],
        starts: {},
        entries: {},
        otherBooks: [...(s.otherBooks ?? []), closeBook(s)],
        bookOrder: [...order, id],
      };
    });
  }, []);

  const setDefaultBook = useCallback((id: string | undefined) => {
    setStore((s) => ({ ...s, defaultBookId: id }));
  }, []);

  const startNextMonthEarly = useCallback(() => {
    setStore((s) => ({ ...s, earlyStart: { month: currentMonthIndex() + 1, since: isoToday() } }));
  }, []);

  const undoEarlyStart = useCallback(() => {
    setStore((s) => {
      const { earlyStart: _drop, ...rest } = s;
      return rest;
    });
  }, []);

  const renameBook = useCallback((id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setStore((s) => {
      if (id === (s.bookId ?? MAIN_BOOK_ID)) return { ...s, bookName: clean };
      return { ...s, otherBooks: (s.otherBooks ?? []).map((b) => (b.id === id ? { ...b, name: clean } : b)) };
    });
  }, []);

  const deleteBook = useCallback((id: string) => {
    setStore((s) => {
      if (id === (s.bookId ?? MAIN_BOOK_ID)) return s;
      return {
        ...s,
        otherBooks: (s.otherBooks ?? []).filter((b) => b.id !== id),
        bookOrder: (s.bookOrder ?? []).filter((x) => x !== id),
        defaultBookId: s.defaultBookId === id ? undefined : s.defaultBookId,
      };
    });
  }, []);

  const setEmail = useCallback((email: string) => {
    setStore((s) => {
      const { email: _old, ...rest } = s;
      const clean = email.trim();
      return clean ? { ...rest, email: clean } : rest;
    });
  }, []);

  const completeOnboarding = useCallback((start: number, email?: string) => {
    setStore((s) => ({
      ...s,
      startDefaults: [{ from: 0, amount: start }],
      ...(email?.trim() ? { email: email.trim() } : {}),
      onboarded: true,
    }));
  }, []);

  const resetAll = useCallback(() => {
    setStore(emptyStore());
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      store,
      hydrated,
      addEntry,
      importEntries,
      toggleException,
      removeEntry,
      updateEntry,
      setMonthStart,
      clearMonthStart,
      setDefaultStart,
      setCurrency,
      setHideFollowUps,
      addPayMethod,
      renamePayMethod,
      removePayMethod,
      movePayMethod,
      setLastPay,
      switchBook,
      addBook,
      renameBook,
      deleteBook,
      setDefaultBook,
      startNextMonthEarly,
      undoEarlyStart,
      setEmail,
      completeOnboarding,
      resetAll,
    }),
    [
      store,
      hydrated,
      addEntry,
      importEntries,
      toggleException,
      removeEntry,
      updateEntry,
      setMonthStart,
      clearMonthStart,
      setDefaultStart,
      setCurrency,
      setHideFollowUps,
      addPayMethod,
      renamePayMethod,
      removePayMethod,
      movePayMethod,
      setLastPay,
      switchBook,
      addBook,
      renameBook,
      deleteBook,
      setDefaultBook,
      startNextMonthEarly,
      undoEarlyStart,
      setEmail,
      completeOnboarding,
      resetAll,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within a StoreProvider');
  return ctx;
}
