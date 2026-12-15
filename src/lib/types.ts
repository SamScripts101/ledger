export interface Entry {
  id: number;
  amt: number; // POSITIVE = spent, NEGATIVE = money added
  note: string;
  ex?: boolean; // true = exception, held for follow-up
  pay?: string; // payment method name, e.g. "Chase card" (optional)
  date?: string; // YYYY-MM-DD; missing on entries made before dates existed, or imported without one
}

export type MonthKey = string; // `${year}-${monthIndex}`

/** A default starting balance that applies from month `from` (year * 12 + monthIndex) onward. */
export interface BalanceStep {
  from: number;
  amount: number;
}

export interface Store {
  version: 2;
  /** Default starting balance history, sorted by `from`. Changing the default adds a step at the current month. */
  startDefaults: BalanceStep[];
  /** Per-month overrides set from the Ledger's balance card. */
  starts: Record<MonthKey, number>;
  entries: Record<MonthKey, Entry[]>;
  currency: string;
  nextId: number;
  /** Collapse the Ledger's held-for-follow-up section. */
  hideFollowUps?: boolean;
  /** False until a new user finishes the welcome questions. Missing on older saved data, which counts as done. */
  onboarded?: boolean;
  /** Optional address for "Email me". Saved on this phone only. */
  email?: string;
  /** The user's own payment methods, in display order. Empty for a new user. */
  payMethods?: string[];
  /** Method picked last time, preselected for the next entry. */
  lastPay?: string;
}
