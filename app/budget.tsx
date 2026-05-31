import { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Budget } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, getCurrentMonthRange, formatMonth } from '@/utils/formatters';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export default function BudgetScreen() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const { month, year } = getCurrentMonthRange();
  const insets = useSafeAreaInsets();

  const deleteBudget = (budget: Budget) => {
    Alert.alert('Eliminar presupuesto', `¿Eliminar el presupuesto de "${budget.category?.name ?? 'esta categoría'}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('budgets').delete().eq('id', budget.id);
          fetchBudgets();
        },
      },
    ]);
  };

  const fetchBudgets = useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data } = await supabase
      .from('budgets')
      .select('*, category:categories(*)')
      .eq('user_id', user.id)
      .eq('month', month)
      .eq('year', year);

    const from = new Date(year, month - 1, 1).toISOString();
    const to = new Date(year, month, 0, 23, 59, 59).toISOString();
    const { data: txs } = await supabase
      .from('transactions')
      .select('amount, category_id')
      .eq('user_id', user.id)
      .eq('type', 'expense')
      .gte('date', from)
      .lte('date', to);

    const spentByCategory: Record<string, number> = {};
    txs?.forEach((t) => {
      if (t.category_id) spentByCategory[t.category_id] = (spentByCategory[t.category_id] ?? 0) + t.amount;
    });

    setBudgets((data ?? []).map((b) => ({ ...b, spent: spentByCategory[b.category_id] ?? 0 })));
    setLoading(false);
  }, [month, year]);

  useFocusEffect(
    useCallback(() => {
      fetchBudgets();
    }, [fetchBudgets])
  );

  const totalBudget = budgets.reduce((s, b) => s + b.amount, 0);
  const totalSpent = budgets.reduce((s, b) => s + (b.spent ?? 0), 0);
  const globalPct = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;
  const globalColor = globalPct >= 100 ? colors.expense : globalPct >= 80 ? colors.transfer : colors.income;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
              Presupuesto
            </Text>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2, textTransform: 'capitalize' }}>
              {formatMonth(month, year)}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/add-budget')}
            style={{
              width: 36, height: 36, borderRadius: 18,
              backgroundColor: colors.surface,
              alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Ionicons name="add" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: 16 }}>
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary }}>Presupuestado</Text>
            <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.textPrimary }}>{formatCurrency(totalBudget)}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary }}>Gastado</Text>
            <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.expense }}>{formatCurrency(totalSpent)}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary }}>Disponible</Text>
            <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.income }}>{formatCurrency(totalBudget - totalSpent)}</Text>
          </View>
          {totalBudget > 0 && (
            <View style={{ height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' }}>
              <View style={{ height: '100%', borderRadius: 3, width: `${globalPct}%`, backgroundColor: globalColor }} />
            </View>
          )}
        </Card>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
        {loading ? (
          <View style={{ paddingVertical: 32, alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : budgets.length === 0 ? (
          <EmptyState
            icon="pie-chart-outline"
            message="Sin presupuesto configurado"
            actionLabel="Configurar presupuesto"
            onAction={() => router.push('/add-budget')}
          />
        ) : (
          budgets.map((b) => {
            const spent = b.spent ?? 0;
            const pct = b.amount > 0 ? Math.min((spent / b.amount) * 100, 100) : 0;
            const barColor = pct >= 100 ? colors.expense : pct >= 80 ? colors.transfer : colors.income;
            return (
              <TouchableOpacity key={b.id} onPress={() => router.push(`/add-budget?id=${b.id}`)} onLongPress={() => deleteBudget(b)} activeOpacity={0.78}>
                <Card style={{ marginBottom: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                    <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.textPrimary }}>
                      {b.category?.name ?? '—'}
                    </Text>
                    <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textSecondary }}>
                      {formatCurrency(spent)} / {formatCurrency(b.amount)}
                    </Text>
                  </View>
                  <View style={{ height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden', marginBottom: 6 }}>
                    <View style={{ height: '100%', borderRadius: 3, width: `${pct}%`, backgroundColor: barColor }} />
                  </View>
                  <Text style={{ fontSize: 12, fontFamily: fonts.medium, color: barColor }}>
                    {Math.round(pct)}% usado
                  </Text>
                </Card>
              </TouchableOpacity>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}
