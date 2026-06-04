import { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, Alert, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Debt } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { EmptyState } from '@/components/ui/EmptyState';

type Filter = 'all' | 'i_owe' | 'they_owe' | 'settled';

const STATUS_CONFIG: Record<string, { bg: string; text: string; label: string }> = {
  pending: { bg: colors.transferLight, text: colors.transfer, label: 'Pendiente' },
  partial: { bg: colors.primaryLight, text: colors.primary, label: 'Parcial' },
  settled: { bg: colors.incomeLight, text: colors.income, label: 'Saldada' },
};

export default function DebtsScreen() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();

  const fetchDebts = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const { data } = await supabase
      .from('debts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    setDebts(data ?? []);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => {
    fetchDebts();
  }, [fetchDebts]));

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDebts();
    setRefreshing(false);
  };

  const iOwe = debts.filter((d) => d.direction === 'i_owe' && d.status !== 'settled');
  const theyOwe = debts.filter((d) => d.direction === 'they_owe' && d.status !== 'settled');
  const iOweTotal = iOwe.reduce((s, d) => s + Number(d.pending_amount), 0);
  const theyOweTotal = theyOwe.reduce((s, d) => s + Number(d.pending_amount), 0);

  const filtered = debts.filter((d) => {
    if (filter === 'all') return true;
    if (filter === 'settled') return d.status === 'settled';
    return d.direction === filter && d.status !== 'settled';
  });

  const deleteDebt = (debt: Debt) => {
    Alert.alert('Eliminar', `¿Eliminar la deuda con "${debt.contact_name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('debts').delete().eq('id', debt.id);
          fetchDebts();
        },
      },
    ]);
  };

  const renderDebtCard = ({ item }: { item: Debt }) => {
    const statusCfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.pending;
    const isIOwe = item.direction === 'i_owe';
    const paid = Number(item.total_amount) - Number(item.pending_amount);

    return (
      <TouchableOpacity
        style={{
          backgroundColor: colors.surface,
          borderRadius: 16,
          padding: 16,
          marginBottom: 12,
        }}
        onPress={() => router.push(`/debt/${item.id}`)}
        onLongPress={() => {
          Alert.alert(item.contact_name, undefined, [
            { text: 'Registrar pago', onPress: () => router.push(`/debt/${item.id}`) },
            { text: 'Editar', onPress: () => router.push(`/add-debt?id=${item.id}`) },
            { text: 'Eliminar', style: 'destructive', onPress: () => deleteDebt(item) },
            { text: 'Cancelar', style: 'cancel' },
          ]);
        }}
        activeOpacity={0.7}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <View style={{
            width: 40, height: 40, borderRadius: 20,
            backgroundColor: isIOwe ? colors.expenseLight : colors.incomeLight,
            alignItems: 'center', justifyContent: 'center', marginRight: 12,
          }}>
            <Ionicons
              name={isIOwe ? 'arrow-up' : 'arrow-down'}
              size={20}
              color={isIOwe ? colors.expense : colors.income}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>
              {item.contact_name}
            </Text>
            <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
              {isIOwe ? 'Le debes' : 'Te debe'}
            </Text>
          </View>
          <View style={{
            paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8,
            backgroundColor: statusCfg.bg,
          }}>
            <Text style={{ fontSize: 11, fontFamily: fonts.semibold, color: statusCfg.text }}>
              {statusCfg.label}
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 22, fontFamily: fonts.bold, color: isIOwe ? colors.expense : colors.income }}>
          {formatCurrency(Number(item.pending_amount))}
        </Text>

        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 16 }}>
          <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>
            de {formatCurrency(Number(item.total_amount))}
          </Text>
          {item.due_date && (
            <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>
              Vence {formatDate(item.due_date)}
            </Text>
          )}
        </View>

        {item.status !== 'settled' && paid > 0 && (
          <View style={{ marginTop: 10, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}>
            <View style={{
              width: `${(paid / Number(item.total_amount)) * 100}%`,
              height: '100%',
              backgroundColor: isIOwe ? colors.expense : colors.income,
              borderRadius: 2,
            }} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Deudas y préstamos
          </Text>
          <TouchableOpacity
            style={{
              width: 36, height: 36, borderRadius: 18,
              backgroundColor: colors.primary,
              alignItems: 'center', justifyContent: 'center',
            }}
            onPress={() => router.push('/add-debt')}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ flexDirection: 'row', paddingHorizontal: 20, marginBottom: 16, gap: 12 }}>
        <View style={{ flex: 1, backgroundColor: colors.expenseLight, borderRadius: 16, padding: 14 }}>
          <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.expense, marginBottom: 4 }}>Debes</Text>
          <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.expense }}>
            {formatCurrency(iOweTotal)}
          </Text>
          <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary }}>
            {iOwe.length} deuda{iOwe.length !== 1 ? 's' : ''}
          </Text>
        </View>
        <View style={{ flex: 1, backgroundColor: colors.incomeLight, borderRadius: 16, padding: 14 }}>
          <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.income, marginBottom: 4 }}>Te deben</Text>
          <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.income }}>
            {formatCurrency(theyOweTotal)}
          </Text>
          <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary }}>
            {theyOwe.length} deuda{theyOwe.length !== 1 ? 's' : ''}
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', paddingHorizontal: 20, marginBottom: 12, gap: 8 }}>
        {([
          { value: 'all' as Filter, label: 'Todas' },
          { value: 'i_owe' as Filter, label: 'Debes' },
          { value: 'they_owe' as Filter, label: 'Te deben' },
          { value: 'settled' as Filter, label: 'Saldadas' },
        ]).map((f) => {
          const active = filter === f.value;
          return (
            <TouchableOpacity
              key={f.value}
              style={{
                paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999,
                backgroundColor: active ? colors.primary : colors.surface,
              }}
              onPress={() => setFilter(f.value)}
              activeOpacity={0.7}
            >
              <Text style={{
                fontSize: 13, fontFamily: fonts.medium,
                color: active ? '#FFFFFF' : colors.textSecondary,
              }}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {filtered.length === 0 && !loading ? (
        <EmptyState
          icon="git-compare-outline"
          message={filter === 'all' ? 'Sin deudas ni préstamos' : 'Sin resultados'}
          actionLabel="Añadir deuda"
          onAction={() => router.push('/add-debt')}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderDebtCard}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}
