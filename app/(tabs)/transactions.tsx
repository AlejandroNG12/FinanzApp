import { useCallback, useState, useMemo } from 'react';
import { View, Text, FlatList, TouchableOpacity, TextInput, Pressable, Modal, Alert, Image, ActivityIndicator } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTransactionsStore } from '@/stores/transactionsStore';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate, getCurrentMonthRange } from '@/utils/formatters';
import { TransactionType, Transaction } from '@/types/database';
import { getReverseBalanceDelta, getTransferGroupId, isTransferTransaction } from '@/utils/transactions';
import {
  format, isToday, isYesterday, startOfDay, endOfDay,
  startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isSameDay,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { EmptyState } from '@/components/ui/EmptyState';

const TYPE_FILTERS: { label: string; value: 'all' | TransactionType }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Gastos', value: 'expense' },
  { label: 'Ingresos', value: 'income' },
];

type GroupedItem = { type: 'header'; title: string } | { type: 'tx'; data: Transaction };

function groupByDate(transactions: Transaction[]): GroupedItem[] {
  const result: GroupedItem[] = [];
  let lastDate = '';
  for (const tx of transactions) {
    const d = new Date(tx.date);
    const key = format(d, 'yyyy-MM-dd');
    if (key !== lastDate) {
      lastDate = key;
      let title: string;
      if (isToday(d)) title = 'Hoy';
      else if (isYesterday(d)) title = 'Ayer';
      else title = format(d, "d 'de' MMMM", { locale: es });
      result.push({ type: 'header', title });
    }
    result.push({ type: 'tx', data: tx });
  }
  return result;
}

export default function TransactionsScreen() {
  const { transactions, fetchTransactions, loading } = useTransactionsStore();
  const [filter, setFilter] = useState<'all' | TransactionType>('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [receiptPreviewLoading, setReceiptPreviewLoading] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'start' | 'end' | null>(null);
  const [calendarViewDate, setCalendarViewDate] = useState(new Date());
  const { month, year } = getCurrentMonthRange();
  const [selMonth, setSelMonth] = useState(month);
  const [selYear, setSelYear] = useState(year);
  const insets = useSafeAreaInsets();

  const isFilterByDate = !!startDate && !!endDate;

  const fetchData = useCallback(() => {
    if (startDate && endDate) {
      fetchTransactions();
    } else {
      fetchTransactions(selMonth, selYear);
    }
  }, [fetchTransactions, selMonth, selYear, startDate, endDate]);

  useFocusEffect(useCallback(() => {
    fetchData();
  }, [fetchData]));

  const goToPrevMonth = () => {
    if (selMonth === 1) {
      setSelMonth(12);
      setSelYear(selYear - 1);
    } else {
      setSelMonth(selMonth - 1);
    }
  };

  const goToNextMonth = () => {
    if (selMonth === 12) {
      setSelMonth(1);
      setSelYear(selYear + 1);
    } else {
      setSelMonth(selMonth + 1);
    }
  };

  const hasActiveFilter = filter !== 'all' || startDate || endDate;

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      const matchesFilter = filter === 'all' || t.type === filter;
      const matchesSearch = !search ||
        (t.description ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (t.category?.name ?? '').toLowerCase().includes(search.toLowerCase());
      const txDate = new Date(t.date);
      const matchesDate =
        (!startDate || txDate >= startOfDay(startDate)) &&
        (!endDate || txDate <= endOfDay(endDate));
      return matchesFilter && matchesSearch && matchesDate;
    });
  }, [transactions, filter, search, startDate, endDate]);

  const grouped = useMemo(() => groupByDate(filtered), [filtered]);

  const hasDateFilter = startDate || endDate;
  const emptyMessage = hasDateFilter ? 'Sin movimientos con estos filtros' : `Sin movimientos en ${format(new Date(selYear, selMonth - 1), "MMMM ''yy", { locale: es })}`;

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(calendarViewDate);
    const monthEnd = endOfMonth(calendarViewDate);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: calStart, end: calEnd });
  }, [calendarViewDate]);

  const openDatePicker = (target: 'start' | 'end') => {
    const refDate = target === 'start' ? startDate : endDate;
    if (refDate) setCalendarViewDate(refDate);
    setDatePickerTarget(target);
  };

  const selectCalendarDay = (day: Date) => {
    if (datePickerTarget === 'start') setStartDate(day);
    else if (datePickerTarget === 'end') setEndDate(day);
    setDatePickerTarget(null);
  };

  const formatPickerLabel = (d: Date | null) => d ? format(d, 'd MMM', { locale: es }) : '—';

  const clearFilters = () => {
    setFilter('all');
    setStartDate(null);
    setEndDate(null);
  };

  const activeFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (filter !== 'all') {
      parts.push(TYPE_FILTERS.find(f => f.value === filter)?.label ?? filter);
    }
    if (startDate) parts.push(`desde ${format(startDate, 'd MMM', { locale: es })}`);
    if (endDate) parts.push(`hasta ${format(endDate, 'd MMM', { locale: es })}`);
    return parts.join(', ');
  }, [filter, startDate, endDate]);

  const updateAccountBalance = async (accountId: string | null, delta: number) => {
    if (!accountId) return;
    const { data } = await supabase.from('accounts').select('balance').eq('id', accountId).single();
    if (!data) return;
    await supabase.from('accounts').update({ balance: Number(data.balance) + delta }).eq('id', accountId);
  };

  const getTransactionsToDelete = async (tx: Transaction) => {
    if (!isTransferTransaction(tx)) return [tx];

    const groupId = getTransferGroupId(tx);
    if (groupId) {
      const { data } = await supabase
        .from('transactions')
        .select('*, account:accounts(*), category:categories(*)')
        .contains('tags', [groupId]);
      return ((data ?? []) as Transaction[]).length > 0 ? (data as Transaction[]) : [tx];
    }

    const paired = transactions.filter((item) =>
      item.id === tx.id ||
      (
        isTransferTransaction(item) &&
        Number(item.amount) === Number(tx.amount) &&
        item.date === tx.date &&
        item.type !== tx.type
      ),
    );

    return paired.length > 0 ? paired : [tx];
  };

  const deleteTransactionRows = async (tx: Transaction) => {
    setDeleting(true);
    try {
      const rows = await getTransactionsToDelete(tx);
      for (const row of rows) {
        await updateAccountBalance(row.account_id, getReverseBalanceDelta(row));
      }

      const { error } = await supabase
        .from('transactions')
        .delete()
        .in('id', rows.map((row) => row.id));
      if (error) throw error;

      setSelectedTransaction(null);
      await fetchData();
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se ha podido eliminar el movimiento');
    } finally {
      setDeleting(false);
    }
  };

  const openReceipt = async (tx: Transaction) => {
    if (!tx.receipt_url) return;
    setReceiptPreviewLoading(true);
    setReceiptPreviewUrl(null);
    const { data, error } = await supabase.storage.from('receipts').createSignedUrl(tx.receipt_url, 300);
    if (error || !data) {
      Alert.alert('Error', error?.message ?? 'No se pudo abrir el ticket');
      setReceiptPreviewLoading(false);
      return;
    }
    setReceiptPreviewUrl(data.signedUrl);
    setReceiptPreviewLoading(false);
  };

  const confirmDeleteTransaction = (tx: Transaction) => {
    const isTransfer = isTransferTransaction(tx);
    Alert.alert(
      isTransfer ? 'Eliminar transferencia' : 'Eliminar movimiento',
      isTransfer
        ? 'Se eliminarán los dos movimientos de la transferencia y se ajustarán los balances.'
        : 'Se eliminará el movimiento y se ajustará el balance de la cuenta.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => deleteTransactionRows(tx) },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Movimientos
          </Text>
          {!isFilterByDate && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity onPress={goToPrevMonth} hitSlop={12} style={{ padding: 4 }}>
                <Ionicons name="chevron-back" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
              <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.textSecondary, minWidth: 90, textAlign: 'center' }}>
                {format(new Date(selYear, selMonth - 1), "MMMM ''yy", { locale: es })}
              </Text>
              <TouchableOpacity onPress={goToNextMonth} hitSlop={12} style={{ padding: 4 }}>
                <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {/* Search + Filter button */}
      <View style={{
        flexDirection: 'row',
        marginHorizontal: 20,
        gap: 8,
        marginBottom: 12,
      }}>
        <View style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: 12,
          paddingHorizontal: 14,
        }}>
          <Ionicons name="search-outline" size={18} color={colors.textTertiary} />
          <TextInput
            style={{
              flex: 1,
              paddingVertical: 12,
              paddingHorizontal: 10,
              fontSize: 15,
              fontFamily: fonts.regular,
              color: colors.textPrimary,
            }}
            placeholder="Buscar movimiento..."
            value={search}
            onChangeText={setSearch}
            placeholderTextColor={colors.textTertiary}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={10}>
              <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={{
            width: 46,
            height: 46,
            borderRadius: 12,
            backgroundColor: hasActiveFilter ? colors.primary : colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onPress={() => setFilterModalVisible(true)}
          activeOpacity={0.7}
        >
          <Ionicons
            name="options"
            size={20}
            color={hasActiveFilter ? '#FFFFFF' : colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* Active filter chip */}
      {hasActiveFilter && (
        <View style={{ flexDirection: 'row', paddingHorizontal: 20, marginBottom: 8 }}>
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: colors.primary + '20',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
            }}
            onPress={() => setFilterModalVisible(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="funnel" size={14} color={colors.primary} />
            <Text style={{
              fontSize: 12,
              fontFamily: fonts.medium,
              color: colors.primary,
            }}>
              {activeFilterLabel}
            </Text>
            <TouchableOpacity onPress={clearFilters} hitSlop={10} style={{ marginLeft: 4 }}>
              <Ionicons name="close-circle" size={16} color={colors.primary} />
            </TouchableOpacity>
          </TouchableOpacity>
        </View>
      )}

      {/* List */}
      <FlatList
        data={grouped}
        keyExtractor={(item, i) => item.type === 'header' ? `h-${i}` : item.data.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
        refreshing={loading}
        onRefresh={fetchData}
        ListEmptyComponent={
          <EmptyState
            icon="receipt-outline"
            message={emptyMessage}
          />
        }
        renderItem={({ item }) => {
          if (item.type === 'header') {
            return (
              <Text style={{
                fontSize: 13,
                fontFamily: fonts.semibold,
                color: colors.textTertiary,
                marginTop: 20,
                marginBottom: 8,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}>
                {item.title}
              </Text>
            );
          }

          const tx = item.data;
          const isTransfer = isTransferTransaction(tx);
          const detailLabel = isTransfer ? 'Transferencia' : tx.category?.name ?? 'Sin categoría';
          return (
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: colors.surface,
                borderRadius: 14,
                padding: 14,
                marginBottom: 6,
              }}
              onPress={() => setSelectedTransaction(tx)}
              activeOpacity={0.7}
            >
              <View style={{
                width: 42,
                height: 42,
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text
                    style={{ fontSize: 15, fontFamily: fonts.medium, color: colors.textPrimary, flexShrink: 1 }}
                    numberOfLines={1}
                  >
                    {tx.description ?? '—'}
                  </Text>
                  {tx.receipt_url && <Ionicons name="receipt-outline" size={12} color={colors.textTertiary} />}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                  <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>
                    {detailLabel}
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.background, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginTop: 5, maxWidth: 120 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tx.account.color ?? colors.primary }} />
                    <Text style={{ fontSize: 11, fontFamily: fonts.medium, color: colors.textSecondary, flexShrink: 1 }} numberOfLines={1}>
                      {tx.account.name}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Filter modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <Pressable
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }}
          onPress={() => setFilterModalVisible(false)}
        >
          <Pressable
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 24,
              paddingBottom: insets.bottom + 24,
            }}
            onPress={() => {}}
          >
            {/* Header */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary }}>
                Filtrar
              </Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Type filter */}
            <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: colors.textTertiary, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Tipo
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>
              {TYPE_FILTERS.map((f) => {
                const isActive = filter === f.value;
                return (
                  <TouchableOpacity
                    key={f.value}
                    style={{
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      borderRadius: 999,
                      backgroundColor: isActive ? colors.primary : colors.surfaceElevated,
                    }}
                    onPress={() => setFilter(f.value)}
                    activeOpacity={0.7}
                  >
                    <Text style={{
                      fontSize: 14,
                      fontFamily: fonts.semibold,
                      color: isActive ? '#FFFFFF' : colors.textSecondary,
                    }}>
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Date filter */}
            <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: colors.textTertiary, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Fecha
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: colors.surfaceElevated,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  borderRadius: 12,
                }}
                onPress={() => openDatePicker('start')}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: startDate ? colors.textPrimary : colors.textTertiary }}>
                  {startDate ? formatPickerLabel(startDate) : 'Desde'}
                </Text>
                <Ionicons name="calendar-outline" size={18} color={colors.textTertiary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: colors.surfaceElevated,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  borderRadius: 12,
                }}
                onPress={() => openDatePicker('end')}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: endDate ? colors.textPrimary : colors.textTertiary }}>
                  {endDate ? formatPickerLabel(endDate) : 'Hasta'}
                </Text>
                <Ionicons name="calendar-outline" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            </View>

            {/* Actions */}
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 14,
                  borderRadius: 12,
                  backgroundColor: colors.surfaceElevated,
                  alignItems: 'center',
                }}
                onPress={() => {
                  clearFilters();
                  setFilterModalVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.textSecondary }}>
                  Limpiar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 14,
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                }}
                onPress={() => setFilterModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
                  Aplicar
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Transaction actions */}
      <Modal
        visible={selectedTransaction !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTransaction(null)}
      >
        <Pressable
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }}
          onPress={() => setSelectedTransaction(null)}
        >
          <Pressable
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              paddingHorizontal: 24,
              paddingTop: 12,
              paddingBottom: insets.bottom + 24,
            }}
            onPress={() => {}}
          >
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 20 }} />
            <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 4 }}>
              Movimiento
            </Text>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, marginBottom: 18 }} numberOfLines={1}>
              {selectedTransaction?.description ?? selectedTransaction?.category?.name ?? 'Sin descripción'}
            </Text>

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}
              onPress={() => {
                const id = selectedTransaction?.id;
                setSelectedTransaction(null);
                if (id) router.push(`/add-transaction?id=${id}`);
              }}
              activeOpacity={0.6}
            >
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="create-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>Editar</Text>
                <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>
                  {selectedTransaction && isTransferTransaction(selectedTransaction) ? 'Editar los dos movimientos de la transferencia' : 'Modificar este movimiento'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </TouchableOpacity>

            {selectedTransaction?.receipt_url && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}
                onPress={() => { const tx = selectedTransaction; setSelectedTransaction(null); openReceipt(tx!); }}
                activeOpacity={0.6}
              >
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="receipt-outline" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>Ver ticket</Text>
                  <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>
                    Foto adjunta del movimiento
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, opacity: deleting ? 0.6 : 1 }}
              disabled={!selectedTransaction || deleting}
              onPress={() => selectedTransaction && confirmDeleteTransaction(selectedTransaction)}
              activeOpacity={0.6}
            >
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.expenseLight, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="trash-outline" size={20} color={colors.expense} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.expense }}>Eliminar</Text>
                <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>
                  {selectedTransaction && isTransferTransaction(selectedTransaction) ? 'Borrar también el movimiento asociado' : 'Revertir el balance de la cuenta'}
                </Text>
              </View>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Receipt preview modal */}
      <Modal
        visible={receiptPreviewUrl !== null || receiptPreviewLoading}
        transparent
        animationType="fade"
        onRequestClose={() => { setReceiptPreviewUrl(null); setReceiptPreviewLoading(false); }}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' }}
          onPress={() => { setReceiptPreviewUrl(null); setReceiptPreviewLoading(false); }}
        >
          <Pressable style={{ width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }} onPress={() => {}}>
            {receiptPreviewLoading ? (
              <ActivityIndicator color={colors.primary} size="large" />
            ) : receiptPreviewUrl ? (
              <Image
                source={{ uri: receiptPreviewUrl }}
                style={{ width: '100%', height: '85%' }}
                resizeMode="contain"
              />
            ) : null}

            <TouchableOpacity
              style={{
                position: 'absolute',
                top: 60,
                right: 20,
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: 'rgba(255,255,255,0.15)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={() => { setReceiptPreviewUrl(null); setReceiptPreviewLoading(false); }}
              hitSlop={12}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Calendar modal (sub-modal for date picking) */}
      <Modal
        visible={datePickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePickerTarget(null)}
      >
        <Pressable
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)' }}
          onPress={() => setDatePickerTarget(null)}
        >
          <Pressable
            style={{
              backgroundColor: colors.surface,
              borderRadius: 20,
              padding: 20,
              width: 320,
            }}
            onPress={() => {}}
          >
            {/* Month navigation */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <TouchableOpacity
                onPress={() => setCalendarViewDate(new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1))}
                hitSlop={10}
              >
                <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>
                {format(calendarViewDate, 'MMMM yyyy', { locale: es })}
              </Text>
              <TouchableOpacity
                onPress={() => setCalendarViewDate(new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1))}
                hitSlop={10}
              >
                <Ionicons name="chevron-forward" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Day headers */}
            <View style={{ flexDirection: 'row' }}>
              {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
                <View key={d} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                  <Text style={{ fontSize: 12, fontFamily: fonts.medium, color: colors.textTertiary }}>{d}</Text>
                </View>
              ))}
            </View>

            {/* Days grid */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {calendarDays.map((day) => {
                const isSel = isSameDay(day, datePickerTarget === 'start' ? startDate! : endDate!);
                const isCurMonth = isSameMonth(day, calendarViewDate);
                return (
                  <TouchableOpacity
                    key={day.toISOString()}
                    style={{ flex: 1, minWidth: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }}
                    onPress={() => selectCalendarDay(day)}
                  >
                    <View style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSel ? colors.primary : 'transparent',
                    }}>
                      <Text style={{
                        fontSize: 14,
                        fontFamily: fonts.regular,
                        color: isSel ? '#FFFFFF' : isCurMonth ? colors.textPrimary : colors.textTertiary,
                      }}>
                        {format(day, 'd')}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Actions */}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
              <TouchableOpacity style={{ paddingHorizontal: 16, paddingVertical: 10 }} onPress={() => setDatePickerTarget(null)}>
                <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: colors.textSecondary }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 }}
                onPress={() => {
                  if (datePickerTarget === 'start' && !startDate) setStartDate(new Date());
                  if (datePickerTarget === 'end' && !endDate) setEndDate(new Date());
                  setDatePickerTarget(null);
                }}
              >
                <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: '#FFFFFF' }}>Aceptar</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
