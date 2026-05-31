import { Account } from '@/types/database';
import { supabase } from '@/lib/supabase';

export function getCurrentBalancePeriodKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const half = date.getDate() <= 15 ? 'a' : 'b';
  return `${date.getFullYear()}-${month}-${half}`;
}

export async function captureCurrentBalanceSnapshot(accounts: Account[]) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || accounts.length === 0) return;

  const periodKey = getCurrentBalancePeriodKey();
  const capturedAt = new Date().toISOString();
  const totalBalance = accounts.reduce((sum, account) => sum + Number(account.balance), 0);
  const rows = [
    {
      user_id: user.id,
      account_id: null,
      balance: totalBalance,
      captured_at: capturedAt,
      period_key: periodKey,
    },
    ...accounts.map((account) => ({
      user_id: user.id,
      account_id: account.id,
      balance: Number(account.balance),
      captured_at: capturedAt,
      period_key: periodKey,
    })),
  ];

  const { data: existing } = await supabase
    .from('balance_snapshots')
    .select('account_id')
    .eq('user_id', user.id)
    .eq('period_key', periodKey);

  const existingKeys = new Set((existing ?? []).map((row) => row.account_id ?? 'general'));
  const missingRows = rows.filter((row) => !existingKeys.has(row.account_id ?? 'general'));

  if (missingRows.length > 0) {
    await supabase.from('balance_snapshots').insert(missingRows);
  }
}
