export type AccountType = 'bank' | 'card' | 'cash' | 'investment';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type BillingCycle = 'weekly' | 'monthly' | 'yearly';
export type RecurrenceRule = 'weekly' | 'monthly' | 'yearly';
export type RecurringStatus = 'active' | 'paused' | 'cancelled';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';
export type DebtDirection = 'i_owe' | 'they_owe';
export type DebtStatus = 'pending' | 'partial' | 'settled';
export type AssetType = 'stock' | 'etf' | 'crypto' | 'other';
export type GoalStatus = 'active' | 'completed' | 'cancelled';

export interface Profile {
  id: string;
  name: string | null;
  currency: string;
  created_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  balance: number;
  color: string | null;
  currency: string;
  is_active: boolean;
  created_at: string;
}

export interface BalanceSnapshot {
  id: string;
  user_id: string;
  account_id: string | null;
  balance: number;
  captured_at: string;
  period_key: string;
  created_at: string;
  account?: Account;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  icon: string | null;
  color: string | null;
  type: 'expense' | 'income' | 'both';
  parent_id: string | null;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  description: string | null;
  notes: string | null;
  date: string;
  receipt_url: string | null;
  is_recurring: boolean;
  recurrence_rule: string | null;
  recurring_transaction_id: string | null;
  tags: string[] | null;
  created_at: string;
  // joined
  account?: Account;
  category?: Category;
}

export interface RecurringTransaction {
  id: string;
  user_id: string;
  account_id: string | null;
  category_id: string | null;
  type: 'expense' | 'income';
  amount: number;
  description: string | null;
  notes: string | null;
  recurrence_rule: RecurrenceRule;
  next_run_date: string;
  status: RecurringStatus;
  notify_days_before: number | null;
  notification_id: string | null;
  created_at: string;
  // joined
  account?: Account;
  category?: Category;
}

export interface Subscription {
  id: string;
  user_id: string;
  account_id: string | null;
  category_id: string | null;
  name: string;
  amount: number;
  billing_cycle: BillingCycle;
  next_renewal_date: string;
  status: SubscriptionStatus;
  notify_days_before: number | null;
  notification_id: string | null;
  notes: string | null;
  created_at: string;
  // joined
  account?: Account;
  category?: Category;
}

export interface Budget {
  id: string;
  user_id: string;
  category_id: string;
  amount: number;
  month: number;
  year: number;
  created_at: string;
  // joined
  category?: Category;
  spent?: number;
}

export interface NotificationPreferences {
  user_id: string;
  weekly_summary: boolean;
  budget_80_alert: boolean;
  budget_100_alert: boolean;
  monthly_summary: boolean;
  subscription_days_before: number;
  recurring_transaction_days_before: number;
  updated_at: string;
}

export interface NotificationEvent {
  id: string;
  user_id: string;
  type: string;
  category_id: string | null;
  month: number | null;
  year: number | null;
  threshold: number | null;
  created_at: string;
}

export interface PushToken {
  id: string;
  user_id: string;
  token: string;
  platform: string | null;
  device_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavingGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  icon: string | null;
  color: string | null;
  status: GoalStatus;
  created_at: string;
}

export interface Debt {
  id: string;
  user_id: string;
  contact_name: string;
  direction: DebtDirection;
  total_amount: number;
  pending_amount: number;
  description: string | null;
  due_date: string | null;
  status: DebtStatus;
  created_at: string;
}

export interface Investment {
  id: string;
  user_id: string;
  account_id: string | null;
  asset_name: string;
  asset_type: AssetType;
  ticker: string | null;
  quantity: number;
  purchase_price: number;
  current_price: number | null;
  purchase_date: string;
  notes: string | null;
  created_at: string;
}

export interface MonthlyReport {
  id: string;
  user_id: string;
  month: number;
  year: number;
  file_url: string;
  generated_at: string;
}
