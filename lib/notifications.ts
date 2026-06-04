import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { addDays, addWeeks, addMonths, addYears } from 'date-fns';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { BillingCycle, NotificationPreferences } from '@/types/database';
import { getOrCreateNotificationPreferences } from '@/lib/notificationPreferences';

export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const WEEKLY_SUMMARY_NOTIFICATION_ID = 'weekly-summary';
const MONTHLY_SUMMARY_NOTIFICATION_ID = 'monthly-summary';

export async function requestNotificationPermission(): Promise<boolean> {
  if (isExpoGo) return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function registerPushToken(userId: string): Promise<string | null> {
  if (isExpoGo) return null;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await supabase.from('push_tokens').upsert({
    user_id: userId,
    token,
    platform: Platform.OS,
    device_name: Constants.deviceName ?? null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,token' });

  return token;
}

export async function scheduleReminder(
  subscriptionId: string,
  name: string,
  amount: number,
  nextRenewalDate: string,
  billingCycle: BillingCycle,
  notifyDaysBefore: number | null,
): Promise<string | null> {
  if (isExpoGo || notifyDaysBefore === null) return null;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;

  const triggerDate = addDays(new Date(nextRenewalDate), -notifyDaysBefore);
  if (triggerDate <= new Date()) return null;

  await Notifications.cancelScheduledNotificationAsync(subscriptionId);

  const identifier = await Notifications.scheduleNotificationAsync({
    identifier: subscriptionId,
    content: {
      title: 'Renovación próxima',
      body: `${name} — ${amount.toFixed(2)} EUR /${billingCycle === 'weekly' ? 'sem' : billingCycle === 'monthly' ? 'mes' : 'año'}`,
      data: { subscriptionId },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: triggerDate,
    },
  });

  return identifier;
}

export async function cancelRecurringTransactionReminder(recurringId: string): Promise<void> {
  if (isExpoGo) return;
  await Notifications.cancelScheduledNotificationAsync(`recurring:${recurringId}`);
}

export async function scheduleRecurringTransactionReminder(
  recurringId: string,
  description: string,
  amount: number,
  nextRunDate: string,
  recurrenceRule: string,
  notifyDaysBefore: number | null,
): Promise<string | null> {
  if (isExpoGo || notifyDaysBefore === null) return null;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;

  const triggerDate = addDays(new Date(nextRunDate), -notifyDaysBefore);
  if (triggerDate <= new Date()) return null;

  await Notifications.cancelScheduledNotificationAsync(`recurring:${recurringId}`);

  const identifier = await Notifications.scheduleNotificationAsync({
    identifier: `recurring:${recurringId}`,
    content: {
      title: 'Movimiento recurrente próximo',
      body: `${description} — ${amount.toFixed(2)} EUR /${recurrenceRule === 'weekly' ? 'sem' : recurrenceRule === 'monthly' ? 'mes' : 'año'}`,
      data: { recurringTransactionId: recurringId, url: `/recurring-transaction/${recurringId}` },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: triggerDate,
    },
  });

  return identifier;
}

export async function cancelReminder(subscriptionId: string): Promise<void> {
  if (isExpoGo) return;
  await Notifications.cancelScheduledNotificationAsync(subscriptionId);
}

export async function sendBudgetThresholdNotifications(
  userId: string,
  categoryId: string,
  transactionDate: Date,
): Promise<void> {
  if (isExpoGo) return;

  const preferences = await getOrCreateNotificationPreferences(userId);
  if (!preferences?.budget_80_alert && !preferences?.budget_100_alert) return;

  const month = transactionDate.getMonth() + 1;
  const year = transactionDate.getFullYear();

  const { data: budget } = await supabase
    .from('budgets')
    .select('*, category:categories(*)')
    .eq('user_id', userId)
    .eq('category_id', categoryId)
    .eq('month', month)
    .eq('year', year)
    .maybeSingle();

  if (!budget) return;

  const from = new Date(year, month - 1, 1).toISOString();
  const to = new Date(year, month, 0, 23, 59, 59).toISOString();
  const { data: txs } = await supabase
    .from('transactions')
    .select('amount')
    .eq('user_id', userId)
    .eq('category_id', categoryId)
    .eq('type', 'expense')
    .gte('date', from)
    .lte('date', to);

  const spent = txs?.reduce((sum, tx) => sum + Number(tx.amount), 0) ?? 0;
  const percentage = Number(budget.amount) > 0 ? (spent / Number(budget.amount)) * 100 : 0;
  const categoryName = budget.category?.name ?? 'esta categoría';

  await maybeSendBudgetThresholdNotification(userId, categoryId, month, year, 80, percentage, categoryName, preferences.budget_80_alert);
  await maybeSendBudgetThresholdNotification(userId, categoryId, month, year, 100, percentage, categoryName, preferences.budget_100_alert);
}

async function maybeSendBudgetThresholdNotification(
  userId: string,
  categoryId: string,
  month: number,
  year: number,
  threshold: number,
  percentage: number,
  categoryName: string,
  enabled: boolean,
) {
  if (!enabled || percentage < threshold) return;

  const { data: existing } = await supabase
    .from('notification_events')
    .select('id')
    .eq('user_id', userId)
    .eq('type', 'budget_threshold')
    .eq('category_id', categoryId)
    .eq('month', month)
    .eq('year', year)
    .eq('threshold', threshold)
    .maybeSingle();

  if (existing) return;

  const { error } = await supabase.from('notification_events').insert({
    user_id: userId,
    type: 'budget_threshold',
    category_id: categoryId,
    month,
    year,
    threshold,
  });
  if (error) return;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: threshold >= 100 ? 'Presupuesto alcanzado' : 'Presupuesto al 80%',
      body: `${categoryName}: ${Math.round(percentage)}% usado este mes.`,
      data: { url: '/budget', categoryId, threshold },
    },
    trigger: null,
  });
}

export async function scheduleWeeklySummary(): Promise<void> {
  if (isExpoGo) return;
  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return;

  await Notifications.cancelScheduledNotificationAsync(WEEKLY_SUMMARY_NOTIFICATION_ID);
  await Notifications.scheduleNotificationAsync({
    identifier: WEEKLY_SUMMARY_NOTIFICATION_ID,
    content: {
      title: 'Resumen semanal',
      body: 'Revisa cómo han ido tus finanzas esta semana.',
      data: { url: '/' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: 1,
      hour: 10,
      minute: 0,
    },
  });
}

export async function scheduleMonthlySummary(): Promise<void> {
  if (isExpoGo) return;
  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return;

  await Notifications.cancelScheduledNotificationAsync(MONTHLY_SUMMARY_NOTIFICATION_ID);
  await Notifications.scheduleNotificationAsync({
    identifier: MONTHLY_SUMMARY_NOTIFICATION_ID,
    content: {
      title: 'Reporte mensual',
      body: 'Tu CSV mensual estará disponible en el histórico de reportes.',
      data: { url: '/reports' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      day: 1,
      hour: 9,
      minute: 0,
    },
  });
}

export async function cancelWeeklySummary(): Promise<void> {
  if (isExpoGo) return;
  await Notifications.cancelScheduledNotificationAsync(WEEKLY_SUMMARY_NOTIFICATION_ID);
}

export async function cancelMonthlySummary(): Promise<void> {
  if (isExpoGo) return;
  await Notifications.cancelScheduledNotificationAsync(MONTHLY_SUMMARY_NOTIFICATION_ID);
}

export async function syncScheduledNotifications(preferences: Pick<NotificationPreferences, 'weekly_summary' | 'monthly_summary'>): Promise<void> {
  if (preferences.weekly_summary) await scheduleWeeklySummary();
  else await cancelWeeklySummary();

  if (preferences.monthly_summary) await scheduleMonthlySummary();
  else await cancelMonthlySummary();
}

export function computeNextRenewalDate(currentDate: string, billingCycle: BillingCycle): string {
  const date = new Date(currentDate);
  switch (billingCycle) {
    case 'weekly': return addWeeks(date, 1).toISOString().split('T')[0];
    case 'monthly': return addMonths(date, 1).toISOString().split('T')[0];
    case 'yearly': return addYears(date, 1).toISOString().split('T')[0];
  }
}

export const MONTHLY_CYCLE_MULTIPLIER: Record<BillingCycle, number> = {
  weekly: 4.33,
  monthly: 1,
  yearly: 1 / 12,
};
