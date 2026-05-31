import { supabase } from '@/lib/supabase';
import { NotificationPreferences } from '@/types/database';

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  weekly_summary: true,
  budget_80_alert: true,
  budget_100_alert: true,
  monthly_summary: true,
  subscription_days_before: 3,
};

export type NotificationPreferencePayload = typeof DEFAULT_NOTIFICATION_PREFERENCES;

export async function getOrCreateNotificationPreferences(userId: string): Promise<NotificationPreferences | null> {
  const { data: existing, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) return existing;
  if (error) throw error;

  const { data, error: insertError } = await supabase
    .from('notification_preferences')
    .insert({ user_id: userId, ...DEFAULT_NOTIFICATION_PREFERENCES })
    .select('*')
    .single();

  if (insertError) throw insertError;
  return data;
}

export async function getSubscriptionReminderDays(userId: string): Promise<number> {
  const preferences = await getOrCreateNotificationPreferences(userId);
  return preferences?.subscription_days_before ?? DEFAULT_NOTIFICATION_PREFERENCES.subscription_days_before;
}
