import { useState, useCallback, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PieChart } from 'react-native-gifted-charts/dist/PieChart';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTransactionsStore } from '@/stores/transactionsStore';
import { useAuthStore } from '@/stores/authStore';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate, getCurrentMonthRange } from '@/utils/formatters';
import { Account, Transaction } from '@/types/database';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { isTransferTransaction } from '@/utils/transactions';
import { captureCurrentBalanceSnapshot } from '@/utils/balanceSnapshots';

const GENERAL_ID = 'general';

const FALLBACK_COLORS = [
  '#34C759', '#0A84FF', '#FF9F0A', '#FF453A', '#AF52DE',
  '#FF2D55', '#64D2FF', '#30D158', '#FFD60A', '#5E5CE6',
];

interface SliceData {
  name: string;
  amount: number;
}

interface DashboardScreenProps {
  onOpenTransactions?: () => void;
}

export default function DashboardScreen({ onOpenTransactions }: DashboardScreenProps) {
  const { transactions, fetchTransactions } = useTransactionsStore();
  const { user } = useAuthStore();
  const [refreshing, setRefreshing] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string>(GENERAL_ID);
  const [donutView, setDonutView] = useState<'expense' | 'income'>('expense');
  const [selectedSlice, setSelectedSlice] = useState<SliceData | null>(null);
  const [focusedSliceIndex, setFocusedSliceIndex] = useState(-1);
  const [hideBalances, setHideBalances] = useState(false);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const insets = useSafeAreaInsets();

  const { month, year } = getCurrentMonthRange();

  const loadData = useCallback(async () => {
    fetchTransactions(month, year);
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;

    const { data: recent } = await supabase
      .from('transactions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('user_id', authUser.id)
      .order('date', { ascending: false })
      .limit(10);
    setRecentTransactions(recent ?? []);

    const { data: accountsData } = await supabase
      .from('accounts')
      .select('id, name, type, balance, color, currency, is_active, user_id, created_at')
      .eq('user_id', authUser.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    setAccounts(accountsData ?? []);
    captureCurrentBalanceSnapshot((accountsData ?? []) as Account[]);

    const { data: profile } = await supabase
      .from('profiles')
      .select('name')
      .eq('id', authUser.id)
      .single();

    const name = profile?.name?.trim() || null;
    setProfileName(name);
    setNameDraft(name ?? '');
  }, [month, year, fetchTransactions]);

  const saveProfileName = async () => {
    const name = nameDraft.trim();
    if (!user || !name) return;

    setSavingName(true);
    const { error } = await supabase
      .from('profiles')
      .upsert({ id: user.id, name }, { onConflict: 'id' });
    setSavingName(false);

    if (!error) setProfileName(name);
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const selectedAccountData = accounts.find((a) => a.id === selectedAccount);
  const balance = selectedAccount === GENERAL_ID
    ? accounts.reduce((sum, a) => sum + Number(a.balance), 0)
    : Number(selectedAccountData?.balance ?? 0);

  const filteredTransactions = useMemo(
    () => selectedAccount === GENERAL_ID
      ? transactions
      : transactions.filter((tx) => tx.account_id === selectedAccount),
    [transactions, selectedAccount],
  );

  const monthIncome = useMemo(
    () => filteredTransactions
      .filter((tx) => tx.type === 'income')
      .filter((tx) => selectedAccount !== GENERAL_ID || !isTransferTransaction(tx))
      .reduce((s, tx) => s + Number(tx.amount), 0),
    [filteredTransactions, selectedAccount],
  );
  const monthExpense = useMemo(
    () => filteredTransactions
      .filter((tx) => tx.type === 'expense')
      .filter((tx) => selectedAccount !== GENERAL_ID || !isTransferTransaction(tx))
      .reduce((s, tx) => s + Number(tx.amount), 0),
    [filteredTransactions, selectedAccount],
  );
  const monthSaved = monthIncome - monthExpense;

  const totalMonth = useMemo(
    () => filteredTransactions
      .filter((tx) => tx.type === donutView)
      .filter((tx) => selectedAccount !== GENERAL_ID || !isTransferTransaction(tx))
      .reduce((sum, tx) => sum + Number(tx.amount), 0),
    [filteredTransactions, donutView, selectedAccount],
  );

  const donutData = useMemo(() => {
    const grouped = new Map<string, { name: string; amount: number; color: string }>();
    filteredTransactions
      .filter((tx) => tx.type === donutView)
      .forEach((tx) => {
        const isTransfer = isTransferTransaction(tx);
        if (selectedAccount === GENERAL_ID && isTransfer) return;

        const id = isTransfer ? '__transfer__' : tx.category_id ?? '__none__';
        const current = grouped.get(id);
        grouped.set(id, {
          name: isTransfer ? 'Transferencia' : tx.category?.name ?? 'Sin categoría',
          amount: (current?.amount ?? 0) + Number(tx.amount),
          color: isTransfer ? colors.transfer : tx.category?.color ?? current?.color ?? FALLBACK_COLORS[grouped.size % FALLBACK_COLORS.length],
        });
      });

    return Array.from(grouped.values())
      .filter((s) => s.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .map((s, index) => ({
        value: s.amount,
        color: s.color,
        label: s.name,
        onPress: () => {
          setSelectedSlice({ name: s.name, amount: s.amount });
          setFocusedSliceIndex(index);
        },
      }));
  }, [filteredTransactions, donutView, selectedAccount]);

  useEffect(() => {
    if (donutData.length === 0) { setSelectedSlice(null); setFocusedSliceIndex(-1); return; }
    setFocusedSliceIndex(-1);
    setSelectedSlice(null);
  }, [donutView, selectedAccount, donutData]);

  const accountOptions = [
    { id: GENERAL_ID, name: 'General', color: colors.primary },
    ...accounts.map((a) => ({ id: a.id, name: a.name, color: a.color ?? colors.primary })),
  ];

  const activeSlice = selectedSlice ?? { name: 'Total', amount: totalMonth };
  const prefix = donutView === 'income' ? '+' : '-';
  const fBalance = hideBalances ? '******' : formatCurrency(balance);
  const fSlice = hideBalances ? '******' : `${prefix}${formatCurrency(activeSlice.amount)}`;
  const recentTx = recentTransactions;
  const greeting = profileName ? `Hola, ${profileName}` : 'Hola';
  const openBalanceHistory = () => {
    router.push({
      pathname: '/balance-history' as any,
      params: selectedAccount === GENERAL_ID
        ? { scope: 'general' }
        : { scope: 'account', accountId: selectedAccount },
    });
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />}
    >
      {/* Header */}
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary }}>{greeting}</Text>
            <Text style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary, marginTop: 2 }}>
              Inicio
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <TouchableOpacity onPress={() => setHideBalances((v) => !v)} hitSlop={12}>
              <Ionicons name={hideBalances ? 'eye-off' : 'eye'} size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Account Selector */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: 16 }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
      >
        {accountOptions.map((opt) => {
          const isActive = selectedAccount === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: isActive ? opt.color : colors.surface,
              }}
              onPress={() => { setSelectedAccount(opt.id); setSelectedSlice(null); }}
              activeOpacity={0.7}
            >
              <Text style={{
                fontSize: 13,
                fontFamily: fonts.semibold,
                color: isActive ? '#FFFFFF' : colors.textSecondary,
              }}>
                {opt.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {!profileName && (
        <View style={{ paddingHorizontal: 20, marginTop: 16 }}>
          <Card>
            <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>
              ¿Cómo te llamas?
            </Text>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 4 }}>
              Lo usaremos para saludarte en la pantalla de inicio.
            </Text>
            <View style={{
              flexDirection: 'row', alignItems: 'center', gap: 10,
              backgroundColor: colors.background, borderRadius: 12,
              paddingHorizontal: 12, marginTop: 14,
            }}>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Tu nombre"
                placeholderTextColor={colors.textTertiary}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  fontSize: 15,
                  fontFamily: fonts.regular,
                  color: colors.textPrimary,
                }}
              />
              <TouchableOpacity
                onPress={saveProfileName}
                disabled={!nameDraft.trim() || savingName}
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  opacity: !nameDraft.trim() || savingName ? 0.5 : 1,
                }}
                activeOpacity={0.8}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
                  {savingName ? '...' : 'Guardar'}
                </Text>
              </TouchableOpacity>
            </View>
          </Card>
        </View>
      )}

      {/* Balance Card */}
      <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
        <TouchableOpacity onPress={openBalanceHistory} activeOpacity={0.82}>
        <Card>
          <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 8 }}>
            {selectedAccount === GENERAL_ID ? 'Balance total' : selectedAccountData?.name ?? 'Balance'}
          </Text>
          <Text style={{
            fontSize: 36,
            fontFamily: fonts.bold,
            color: balance >= 0 ? colors.income : colors.expense,
            marginBottom: 4,
          }}>
            {fBalance}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>Este mes</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>EUR</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
            </View>
          </View>
        </Card>
        </TouchableOpacity>
      </View>

      {/* Income / Expense / Savings summary pills */}
      <View style={{ paddingHorizontal: 20, marginTop: 12 }}>
        <Card style={{ flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 10 }}>
          {[
            { label: 'Ingresos', value: `+${formatCurrency(monthIncome)}`, color: colors.income },
            { label: 'Gastos', value: `-${formatCurrency(monthExpense)}`, color: colors.expense },
            {
              label: 'Ahorrado',
              value: `${monthSaved >= 0 ? '+' : ''}${formatCurrency(monthSaved)}`,
              color: monthSaved >= 0 ? colors.income : colors.expense,
            },
          ].map((item, index) => (
            <View
              key={item.label}
              style={{
                flex: 1,
                paddingHorizontal: 6,
                borderLeftWidth: index === 0 ? 0 : 1,
                borderLeftColor: colors.border,
              }}
            >
              <Text
                style={{ fontSize: 11, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 6 }}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              <Text
                style={{ fontSize: 14, fontFamily: fonts.bold, color: item.color }}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {hideBalances ? '******' : item.value}
              </Text>
            </View>
          ))}
        </Card>
      </View>

      {/* Donut Chart Section */}
      <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
        <SectionHeader
          title={donutView === 'income' ? 'Ingresos' : 'Gastos'}
          icon="pricetag"
        />
        <Card>
          {/* Segmented control */}
          <View style={{
            flexDirection: 'row',
            backgroundColor: colors.background,
            borderRadius: 12,
            padding: 3,
            marginBottom: 20,
          }}>
            {(['expense', 'income'] as const).map((view) => {
              const isActive = donutView === view;
              const viewColor = view === 'expense' ? colors.expense : colors.income;
              return (
                <TouchableOpacity
                  key={view}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 10,
                    alignItems: 'center',
                    backgroundColor: isActive ? viewColor : 'transparent',
                  }}
                  onPress={() => { setDonutView(view); setSelectedSlice(null); }}
                  activeOpacity={0.7}
                >
                  <Text style={{
                    fontSize: 14,
                    fontFamily: fonts.semibold,
                    color: isActive ? '#FFFFFF' : viewColor,
                  }}>
                    {view === 'expense' ? 'Gastos' : 'Ingresos'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {donutData.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 48 }}>
              <Ionicons name="pie-chart-outline" size={48} color={colors.textTertiary} />
              <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 12 }}>
                {donutView === 'income' ? 'Sin ingresos este mes' : 'Sin gastos este mes'}
              </Text>
            </View>
          ) : (
            <View style={{ alignItems: 'center' }}>
              <PieChart
                donut
                data={donutData}
                radius={130}
                innerRadius={80}
                innerCircleColor="transparent"
                innerCircleBorderWidth={0}
                backgroundColor="transparent"
                showGradient={false}
                sectionAutoFocus
                focusOnPress
                selectedIndex={focusedSliceIndex}
                setSelectedIndex={setFocusedSliceIndex}
                extraRadius={10}
                inwardExtraLengthForFocused={4}
                isAnimated
                animationDuration={220}
                centerLabelComponent={() => (
                  <View style={{
                    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
                    paddingVertical: 4,
                  }}>
                    <Text
                      style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textPrimary, textAlign: 'center' }}
                      numberOfLines={1}
                    >
                      {activeSlice.name}
                    </Text>
                    <Text style={{
                      fontSize: 22,
                      fontFamily: fonts.bold,
                      color: colors.textPrimary,
                      marginTop: 4,
                    }}>
                      {fSlice}
                    </Text>
                  </View>
                )}
              />
            </View>
          )}

          <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 16 }}>
            Este mes
          </Text>
        </Card>
      </View>

      {/* Recent Transactions */}
      <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
        <SectionHeader
          title="Últimos movimientos"
          icon="receipt"
          onSeeMore={onOpenTransactions}
        />
        <Card noPadding>
          {recentTx.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 32 }}>
              <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary }}>
                Sin movimientos este mes
              </Text>
            </View>
          ) : (
            recentTx.map((tx, i) => {
              const isTransfer = tx.tags?.includes('transfer') || tx.description?.toLowerCase().startsWith('transferencia');
              const detailLabel = isTransfer ? 'Transferencia' : tx.category?.name ?? 'Sin categoría';

              return (
              <View
                key={tx.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  borderBottomWidth: i < recentTx.length - 1 ? 1 : 0,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: tx.type === 'income' ? colors.incomeLight : colors.expenseLight,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                }}>
                  <Ionicons
                    name={(tx.category?.icon as any) ?? (tx.type === 'income' ? 'arrow-down' : 'arrow-up')}
                    size={18}
                    color={tx.type === 'income' ? colors.income : colors.expense}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 14, fontFamily: fonts.medium, color: colors.textPrimary }}
                    numberOfLines={1}
                  >
                    {tx.description ?? tx.category?.name ?? '—'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 3 }}>
                    <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary }}>
                      {detailLabel} · {formatDate(tx.date)}
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', marginLeft: 12 }}>
                  <Text style={{
                    fontSize: 15,
                    fontFamily: fonts.bold,
                    color: tx.type === 'income' ? colors.income : colors.expense,
                  }}>
                    {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount)}
                  </Text>
                  {tx.account && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.background, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, marginTop: 5, maxWidth: 105 }}>
                      <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: tx.account.color ?? colors.primary }} />
                      <Text style={{ fontSize: 10, fontFamily: fonts.medium, color: colors.textSecondary, flexShrink: 1 }} numberOfLines={1}>
                        {tx.account.name}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              );
            })
          )}
        </Card>
      </View>
    </ScrollView>
  );
}
