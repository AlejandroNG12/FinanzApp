import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Subscription, RecurringTransaction } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { MONTHLY_CYCLE_MULTIPLIER } from '@/lib/notifications';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

const STATUS_CONFIG: Record<string, { bg: string; text: string; label: string }> = {
  active: { bg: colors.incomeLight, text: colors.income, label: 'Activa' },
  paused: { bg: colors.transferLight, text: colors.transfer, label: 'Pausada' },
  cancelled: { bg: colors.expenseLight, text: colors.expense, label: 'Cancelada' },
};

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'mes',
  yearly: 'año',
  weekly: 'sem',
};

const CYCLE_MONTHLY_MULTIPLIER: Record<string, number> = {
  weekly: 4.33,
  monthly: 1,
  yearly: 1 / 12,
};

type Tab = 'subscriptions' | 'recurring';

export default function SubscriptionsScreen() {
  const [tab, setTab] = useState<Tab>('subscriptions');
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user) {
        setUserId(data.user.id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  const fetchSubs = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from('subscriptions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('user_id', uid)
      .order('next_renewal_date', { ascending: true });
    setSubs(data ?? []);
  }, []);

  const fetchRecurring = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from('recurring_transactions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('user_id', uid)
      .order('next_run_date', { ascending: true });
    setRecurring(data ?? []);
  }, []);

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    setLoading(true);
    Promise.all([fetchSubs(userId), fetchRecurring(userId)]).finally(() => setLoading(false));
  }, [userId, fetchSubs, fetchRecurring]));

  const activeSubs = subs.filter((s) => s.status === 'active');
  const monthlyTotal = activeSubs.reduce((sum, s) => sum + s.amount * MONTHLY_CYCLE_MULTIPLIER[s.billing_cycle], 0);

  const activeRecurring = recurring.filter((r) => r.status === 'active');
  const recurringMonthlyIncome = activeRecurring
    .filter((r) => r.type === 'income')
    .reduce((sum, r) => sum + r.amount * CYCLE_MONTHLY_MULTIPLIER[r.recurrence_rule], 0);
  const recurringMonthlyExpense = activeRecurring
    .filter((r) => r.type === 'expense')
    .reduce((sum, r) => sum + r.amount * CYCLE_MONTHLY_MULTIPLIER[r.recurrence_rule], 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Pagos recurrentes
          </Text>
          <TouchableOpacity
            onPress={() => router.push(tab === 'subscriptions' ? '/add-subscription' : '/add-recurring-transaction')}
            style={{
              width: 36, height: 36, borderRadius: 18,
              backgroundColor: colors.primary,
              alignItems: 'center', justifyContent: 'center',
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Segmented control */}
      <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 12, padding: 3 }}>
          <TouchableOpacity
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 10,
              backgroundColor: tab === 'subscriptions' ? colors.primary : 'transparent',
              alignItems: 'center',
            }}
            onPress={() => setTab('subscriptions')}
            activeOpacity={0.7}
          >
            <Text style={{
              fontSize: 13, fontFamily: fonts.semibold,
              color: tab === 'subscriptions' ? '#FFFFFF' : colors.textSecondary,
            }}>
              Suscripciones
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 10,
              backgroundColor: tab === 'recurring' ? colors.primary : 'transparent',
              alignItems: 'center',
            }}
            onPress={() => setTab('recurring')}
            activeOpacity={0.7}
          >
            <Text style={{
              fontSize: 13, fontFamily: fonts.semibold,
              color: tab === 'recurring' ? '#FFFFFF' : colors.textSecondary,
            }}>
              Pagos recurrentes
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {tab === 'subscriptions' && (
        <>
          {/* Summary */}
          <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
            <Card style={{ backgroundColor: colors.primary }}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
                    Mensual
                  </Text>
                  <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: '#FFFFFF' }}>
                    {formatCurrency(monthlyTotal)}
                  </Text>
                </View>
                <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
                    Anual
                  </Text>
                  <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: '#FFFFFF' }}>
                    {formatCurrency(monthlyTotal * 12)}
                  </Text>
                </View>
                <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
                    Activas
                  </Text>
                  <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: '#FFFFFF' }}>
                    {activeSubs.length}
                  </Text>
                </View>
              </View>
            </Card>
          </View>

          <FlatList
            data={subs}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
            refreshing={loading}
            onRefresh={() => userId && Promise.all([fetchSubs(userId), fetchRecurring(userId)])}
            ListEmptyComponent={
              loading ? (
                <View style={{ paddingTop: 60 }}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              ) : (
                <EmptyState
                  icon="refresh-circle-outline"
                  message="Sin suscripciones"
                  actionLabel="Añadir suscripción"
                  onAction={() => router.push('/add-subscription')}
                />
              )
            }
            renderItem={({ item: sub }) => {
              const sc = STATUS_CONFIG[sub.status] ?? STATUS_CONFIG.active;
              const monthlyCost = sub.amount * MONTHLY_CYCLE_MULTIPLIER[sub.billing_cycle];
              return (
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: colors.surface,
                    borderRadius: 14,
                    padding: 16,
                    marginBottom: 8,
                  }}
                  activeOpacity={0.7}
                  onPress={() => router.push(`/subscription/${sub.id}`)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>
                      {sub.name}
                    </Text>
                    <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 4 }}>
                      Renueva {formatDate(sub.next_renewal_date)}
                      {sub.account ? ` · ${sub.account.name}` : ''}
                    </Text>
                    <View style={{
                      alignSelf: 'flex-start',
                      backgroundColor: sc.bg,
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                      borderRadius: 999,
                      marginTop: 8,
                    }}>
                      <Text style={{ fontSize: 11, fontFamily: fonts.semibold, color: sc.text }}>
                        {sc.label}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: colors.textPrimary }}>
                      {formatCurrency(sub.amount)}
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
                      /{CYCLE_LABELS[sub.billing_cycle] ?? sub.billing_cycle}
                    </Text>
                    {sub.billing_cycle !== 'monthly' && (
                      <Text style={{ fontSize: 10, fontFamily: fonts.medium, color: colors.textTertiary, marginTop: 4 }}>
                        {formatCurrency(monthlyCost)}/mes
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </>
      )}

      {tab === 'recurring' && (
        <>
          {/* Summary */}
          <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
            <Card style={{ backgroundColor: colors.primary }}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
                    Gastos/mes
                  </Text>
                  <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: '#FFFFFF' }}>
                    {formatCurrency(recurringMonthlyExpense)}
                  </Text>
                </View>
                <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
                    Ingresos/mes
                  </Text>
                  <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: '#FFFFFF' }}>
                    {formatCurrency(recurringMonthlyIncome)}
                  </Text>
                </View>
                <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
                    Activas
                  </Text>
                  <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: '#FFFFFF' }}>
                    {activeRecurring.length}
                  </Text>
                </View>
              </View>
            </Card>
          </View>

          <FlatList
            data={recurring}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
            refreshing={loading}
            onRefresh={() => userId && Promise.all([fetchSubs(userId), fetchRecurring(userId)])}
            ListEmptyComponent={
              loading ? (
                <View style={{ paddingTop: 60 }}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              ) : (
                <EmptyState
                  icon="repeat-outline"
                  message="Sin movimientos recurrentes"
                  actionLabel="Añadir movimiento recurrente"
                  onAction={() => router.push('/add-recurring-transaction')}
                />
              )
            }
            renderItem={({ item: rt }) => {
              const sc = STATUS_CONFIG[rt.status] ?? STATUS_CONFIG.active;
              const typeColor = rt.type === 'expense' ? colors.expense : colors.income;
              const typeLabel = rt.type === 'expense' ? 'Gasto' : 'Ingreso';
              return (
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: colors.surface,
                    borderRadius: 14,
                    padding: 16,
                    marginBottom: 8,
                  }}
                  activeOpacity={0.7}
                  onPress={() => router.push(`/recurring-transaction/${rt.id}`)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>
                      {rt.description ?? 'Sin descripción'}
                    </Text>
                    <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 4 }}>
                      Próxima: {formatDate(rt.next_run_date)}
                      {rt.account ? ` · ${rt.account.name}` : ''}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                      <View style={{
                        backgroundColor: typeColor + '26',
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}>
                        <Text style={{ fontSize: 11, fontFamily: fonts.semibold, color: typeColor }}>
                          {typeLabel}
                        </Text>
                      </View>
                      <View style={{
                        backgroundColor: sc.bg,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}>
                        <Text style={{ fontSize: 11, fontFamily: fonts.semibold, color: sc.text }}>
                          {sc.label}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: colors.textPrimary }}>
                      {formatCurrency(rt.amount)}
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
                      /{CYCLE_LABELS[rt.recurrence_rule] ?? rt.recurrence_rule}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </>
      )}
    </View>
  );
}
