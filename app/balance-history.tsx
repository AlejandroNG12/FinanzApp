import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, LayoutChangeEvent, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/constants/theme';
import { Account, BalanceSnapshot } from '@/types/database';
import { formatCurrency } from '@/utils/formatters';
import { Card } from '@/components/ui/Card';
import { captureCurrentBalanceSnapshot } from '@/utils/balanceSnapshots';

export default function BalanceHistoryScreen() {
  const { scope, accountId } = useLocalSearchParams<{ scope?: string; accountId?: string }>();
  const [snapshots, setSnapshots] = useState<BalanceSnapshot[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [monthlyData, setMonthlyData] = useState<{ month: number; year: number; income: number; expense: number; label: string }[]>([]);
  const insets = useSafeAreaInsets();
  const [chartContainerWidth, setChartContainerWidth] = useState(0);
  const year = new Date().getFullYear();
  const isAccountScope = scope === 'account' && !!accountId;

  useEffect(() => {
    loadHistory();
  }, [scope, accountId]);

  const loadHistory = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data: accountsData } = await supabase
      .from('accounts')
      .select('id, name, type, balance, color, currency, is_active, user_id, created_at')
      .eq('user_id', user.id)
      .eq('is_active', true);

    await captureCurrentBalanceSnapshot((accountsData ?? []) as Account[]);

    if (isAccountScope) {
      setAccount(((accountsData ?? []) as Account[]).find((item) => item.id === accountId) ?? null);
    } else {
      setAccount(null);
    }

    const from = new Date(year, 0, 1).toISOString();
    const to = new Date(year, 11, 31, 23, 59, 59).toISOString();
    let query = supabase
      .from('balance_snapshots')
      .select('*')
      .eq('user_id', user.id)
      .gte('captured_at', from)
      .lte('captured_at', to)
      .order('captured_at', { ascending: true });

    query = isAccountScope
      ? query.eq('account_id', accountId)
      : query.is('account_id', null);

    const { data } = await query;
    setSnapshots((data ?? []) as BalanceSnapshot[]);

    // Load monthly income/expense for last 6 months
    const months: { month: number; year: number; label: string }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      months.push({ month: d.getMonth() + 1, year: d.getFullYear(), label: format(d, 'MMM', { locale: es }) });
    }

    const txFrom = startOfMonth(subMonths(now, 5)).toISOString();
    const txTo = endOfMonth(now).toISOString();
    let txQuery = supabase
      .from('transactions')
      .select('type, amount, date')
      .eq('user_id', user.id)
      .gte('date', txFrom)
      .lte('date', txTo);

    if (isAccountScope) {
      txQuery = txQuery.eq('account_id', accountId);
    }

    const { data: txData } = await txQuery;
    const txRows = (txData ?? []) as { type: string; amount: number; date: string }[];

    const aggregated = months.map((m) => {
      const monthTx = txRows.filter((tx) => {
        const d = new Date(tx.date);
        return d.getMonth() + 1 === m.month && d.getFullYear() === m.year;
      });
      const income = monthTx
        .filter((tx) => tx.type === 'income')
        .reduce((s, tx) => s + Number(tx.amount), 0);
      const expense = monthTx
        .filter((tx) => tx.type === 'expense')
        .reduce((s, tx) => s + Number(tx.amount), 0);
      return { ...m, income, expense };
    });
    setMonthlyData(aggregated);

    setLoading(false);
  };

  const chartData = useMemo(() => snapshots.map((snapshot, index) => ({
    value: Number(snapshot.balance),
    label: index % 2 === 0 ? format(new Date(snapshot.captured_at), 'MMM', { locale: es }) : '',
    dataPointText: formatCurrency(snapshot.balance),
  })), [snapshots]);

  const previousBalance = snapshots.length > 1 ? Number(snapshots[snapshots.length - 2].balance) : null;
  const currentBalance = snapshots.length > 0 ? Number(snapshots[snapshots.length - 1].balance) : 0;
  const weeklyDiff = previousBalance !== null ? currentBalance - previousBalance : null;
  const chartPadding = 48;
  const chartWidth = Math.max(chartContainerWidth - chartPadding, 0);
  const spacing = chartData.length > 1 ? chartWidth / (chartData.length - 1) : 0;

  const chartValues = useMemo(() => chartData.map(d => d.value), [chartData]);
  const dataMin = chartValues.length > 0 ? Math.min(...chartValues) : 0;
  const dataMax = chartValues.length > 0 ? Math.max(...chartValues) : 0;
  const dataRange = dataMax - dataMin || Math.abs(dataMin) * 0.1 || 10;
  const margin = dataRange * 0.08;
  const chartMaxValue = dataMax + margin;
  const chartMinValue = dataMin - margin;

  const onChartLayout = useCallback((e: LayoutChangeEvent) => {
    setChartContainerWidth(e.nativeEvent.layout.width);
  }, []);

  const maxMonthlyValue = Math.max(1, ...monthlyData.map(m => Math.max(m.income, m.expense)));
  const barData = monthlyData.flatMap((m) => [
    { value: m.income, frontColor: colors.income, label: m.label },
    { value: m.expense, frontColor: colors.expense, label: '' },
  ]);
  const totalBars = barData.length;
  const barChartWidth = Math.max(chartContainerWidth - 40, 0);
  const barSpacing = barChartWidth / (totalBars + 1);
  const barWidth = barSpacing * 0.5;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
              Evolución del balance
            </Text>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
              {isAccountScope ? account?.name ?? 'Cuenta' : 'General'} · {year}
            </Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
          <View style={{ marginTop: 18 }}>
            <Card>
              <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 8 }}>
                Balance actual
              </Text>
              <Text style={{ fontSize: 34, fontFamily: fonts.bold, color: currentBalance >= 0 ? colors.income : colors.expense }}>
                {formatCurrency(currentBalance)}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                {weeklyDiff !== null ? (
                  <>
                    <Ionicons name={weeklyDiff >= 0 ? 'trending-up' : 'trending-down'} size={16} color={weeklyDiff >= 0 ? colors.income : colors.expense} />
                    <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: weeklyDiff >= 0 ? colors.income : colors.expense }}>
                      {weeklyDiff >= 0 ? '+' : ''}{formatCurrency(weeklyDiff)}
                    </Text>
                    <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary }}>
                      desde la semana anterior
                    </Text>
                  </>
                ) : (
                  <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary }}>
                    Primer registro de balance
                  </Text>
                )}
              </View>
            </Card>
          </View>

          <View style={{ marginTop: 18 }}>
            <Card>
              <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 4 }}>
                Progreso anual
              </Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginBottom: 22 }}>
                Se guarda un punto por semana.
              </Text>

              {chartData.length < 2 ? (
                <View style={{ alignItems: 'center', paddingVertical: 44 }}>
                  <Ionicons name="analytics-outline" size={42} color={colors.textTertiary} />
                  <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 12, textAlign: 'center' }}>
                    Aún no hay suficientes snapshots para dibujar la evolución.
                  </Text>
                </View>
              ) : (
                <View onLayout={onChartLayout}>
                  <View style={{ overflow: 'hidden' }}>
                    <LineChart
                      data={chartData}
                      width={chartWidth}
                      height={240}
                      spacing={spacing}
                      initialSpacing={chartPadding / 2}
                      endSpacing={chartPadding / 2}
                      color={account?.color ?? colors.primary}
                      thickness={3}
                      curved
                      hideDataPoints={false}
                      dataPointsColor={account?.color ?? colors.primary}
                      dataPointsRadius={4}
                      yAxisTextStyle={{ color: colors.textTertiary, fontSize: 10 }}
                      xAxisLabelTextStyle={{ color: colors.textTertiary, fontSize: 10 }}
                      rulesColor={colors.border}
                      xAxisColor={colors.border}
                      yAxisColor={colors.border}
                      noOfSections={4}
                      areaChart
                      startFillColor={(account?.color ?? colors.primary) + '55'}
                      endFillColor={(account?.color ?? colors.primary) + '05'}
                      startOpacity={0.35}
                      endOpacity={0.02}
                      maxValue={chartMaxValue}
                      mostNegativeValue={chartMinValue}
                    />
                  </View>
                </View>
              )}
            </Card>
          </View>

          {/* Ingresos vs Gastos */}
          <View style={{ marginTop: 18 }}>
            <Card>
              <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 4 }}>
                Ingresos vs gastos
              </Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginBottom: 22 }}>
                Últimos 6 meses
              </Text>

              {monthlyData.length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 44 }}>
                  <Ionicons name="bar-chart-outline" size={42} color={colors.textTertiary} />
                  <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 12, textAlign: 'center' }}>
                    Aún no hay suficientes datos.
                  </Text>
                </View>
              ) : (
                <View onLayout={onChartLayout}>
                  <View style={{ overflow: 'hidden' }}>
                    <BarChart
                      data={barData}
                      width={barChartWidth}
                      height={180}
                      barWidth={barWidth}
                      spacing={barSpacing}
                      initialSpacing={barSpacing}
                      endSpacing={barSpacing}
                      yAxisTextStyle={{ color: colors.textTertiary, fontSize: 9 }}
                      xAxisLabelTextStyle={{ color: colors.textTertiary, fontSize: 9 }}
                      rulesColor={colors.border}
                      xAxisColor={colors.border}
                      yAxisColor={colors.border}
                      noOfSections={3}
                      maxValue={maxMonthlyValue * 1.15}
                      isAnimated
                      barBorderRadius={3}
                      showGradient={false}
                    />
                  </View>
                  {/* Legend */}
                  <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 14 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colors.income }} />
                      <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textSecondary }}>Ingresos</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colors.expense }} />
                      <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textSecondary }}>Gastos</Text>
                    </View>
                  </View>
                </View>
              )}
            </Card>
          </View>
        </ScrollView>
      )}
    </View>
  );
}
