import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format } from 'date-fns';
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
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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
    setLoading(false);
  };

  const chartData = useMemo(() => snapshots.map((snapshot, index) => ({
    value: Number(snapshot.balance),
    label: index % 2 === 0 ? format(new Date(snapshot.captured_at), 'MMM', { locale: es }) : '',
    dataPointText: formatCurrency(snapshot.balance),
  })), [snapshots]);

  const firstBalance = snapshots.length > 0 ? Number(snapshots[0].balance) : 0;
  const currentBalance = snapshots.length > 0 ? Number(snapshots[snapshots.length - 1].balance) : 0;
  const diff = currentBalance - firstBalance;
  const diffPercent = firstBalance !== 0 ? (diff / Math.abs(firstBalance)) * 100 : 0;
  const chartWidth = Math.max(width - 80, 260);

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
                <Ionicons name={diff >= 0 ? 'trending-up' : 'trending-down'} size={16} color={diff >= 0 ? colors.income : colors.expense} />
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: diff >= 0 ? colors.income : colors.expense }}>
                  {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diffPercent >= 0 ? '+' : ''}{diffPercent.toFixed(1)}%)
                </Text>
                <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary }}>
                  desde el primer registro
                </Text>
              </View>
            </Card>
          </View>

          <View style={{ marginTop: 18 }}>
            <Card>
              <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 4 }}>
                Progreso anual
              </Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginBottom: 22 }}>
                Se guarda un punto por quincena.
              </Text>

              {chartData.length < 2 ? (
                <View style={{ alignItems: 'center', paddingVertical: 44 }}>
                  <Ionicons name="analytics-outline" size={42} color={colors.textTertiary} />
                  <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 12, textAlign: 'center' }}>
                    Aún no hay suficientes snapshots para dibujar la evolución.
                  </Text>
                </View>
              ) : (
                <LineChart
                  data={chartData}
                  width={chartWidth}
                  height={240}
                  spacing={Math.max(34, chartWidth / Math.max(chartData.length - 1, 1))}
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
                />
              )}
            </Card>
          </View>
        </ScrollView>
      )}
    </View>
  );
}
