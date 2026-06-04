import { useCallback, useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, KeyboardAvoidingView, Platform, Modal, Image, Pressable } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Account, Transaction, TransactionType, Category, RecurrenceRule } from '@/types/database';
import { DEFAULT_CATEGORIES, colors, fonts } from '@/constants/theme';
import * as ImagePicker from 'expo-image-picker';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, startOfWeek, endOfWeek, isSameMonth, isSameDay, isToday } from 'date-fns';
import { es } from 'date-fns/locale';
import { File } from 'expo-file-system';
import { Card } from '@/components/ui/Card';
import { getBalanceDelta, getReverseBalanceDelta, getTransferGroupId, isTransferTransaction } from '@/utils/transactions';
import { sendBudgetThresholdNotifications } from '@/lib/notifications';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export default function AddTransactionScreen() {
  const { type: typeParam, id: editId } = useLocalSearchParams<{ type?: string; id?: string }>();
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<TransactionType>(
    typeParam === 'expense' || typeParam === 'income' || typeParam === 'transfer' ? typeParam : 'expense'
  );
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destAccountId, setDestAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarViewDate, setCalendarViewDate] = useState(new Date());
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [showReceiptOptions, setShowReceiptOptions] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('monthly');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingTransferPair, setEditingTransferPair] = useState<Transaction[]>([]);

  const filteredCategories = allCategories.filter((c) => c.type === 'both' || c.type === type);
  const selectedCategory = allCategories.find((c) => c.id === categoryId);
  const categoryQuery = categorySearch.trim().toLowerCase();
  const categoryParents = filteredCategories.filter((c) => !c.parent_id);
  const categoryOrphans = filteredCategories.filter((c) => c.parent_id && !allCategories.some((p) => p.id === c.parent_id));
  const matchesCategorySearch = (cat: Category) => !categoryQuery || cat.name.toLowerCase().includes(categoryQuery);
  const selectCategory = (cat: Category) => {
    setCategoryId(cat.id);
    setShowCategoryPicker(false);
    setCategorySearch('');
  };
  const toggleCategoryGroup = (id: string) => {
    setExpandedCategoryIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  useEffect(() => {
    if (!showCategoryPicker || !selectedCategory?.parent_id) return;
    setExpandedCategoryIds((current) => current.includes(selectedCategory.parent_id!) ? current : [...current, selectedCategory.parent_id!]);
  }, [showCategoryPicker, selectedCategory?.parent_id]);

  useEffect(() => {
    Promise.all([fetchAccounts(), fetchCategories()]);
  }, []);

  useEffect(() => {
    if (!editId) return;
    fetchTransactionForEdit(editId);
  }, [editId]);

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [])
  );

  const fetchAccounts = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from('accounts').select('*').eq('user_id', user.id).eq('is_active', true);
    setAccounts(data ?? []);
    if (data && data.length > 0 && !accountId) {
      setAccountId(data[0].id);
      if (data.length > 1) setDestAccountId(data[1].id);
    }
  };

  const fetchCategories = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    let { data } = await supabase.from('categories').select('*').eq('user_id', user.id);
    if (!data || data.length === 0) {
      const defaults = [
        ...DEFAULT_CATEGORIES.expense.map((c) => ({ name: c.name, icon: c.icon, color: c.color, type: 'expense' as const, user_id: user.id })),
        ...DEFAULT_CATEGORIES.income.map((c) => ({ name: c.name, icon: c.icon, color: c.color, type: 'income' as const, user_id: user.id })),
      ];
      const { data: inserted } = await supabase.from('categories').insert(defaults).select();
      data = inserted;
    }
    setAllCategories(data ?? []);
  };

  const findTransferPair = async (tx: Transaction) => {
    const groupId = getTransferGroupId(tx);
    let query = supabase
      .from('transactions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('amount', tx.amount)
      .contains('tags', ['transfer']);

    if (groupId) query = query.contains('tags', [groupId]);
    else query = query.eq('date', tx.date);

    const { data } = await query;
    return (data ?? []) as Transaction[];
  };

  const fetchTransactionForEdit = async (id: string) => {
    const { data, error } = await supabase
      .from('transactions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('id', id)
      .single();

    if (error || !data) {
      Alert.alert('Error', error?.message ?? 'No se ha podido cargar el movimiento');
      router.back();
      return;
    }

    const tx = data as Transaction;
    setEditingTransaction(tx);
    setAmount(String(Number(tx.amount)));
    setDescription(tx.description ?? '');
    setNotes(tx.notes ?? '');
    setSelectedDate(new Date(tx.date));
    setCategoryId(tx.category_id ?? '');

    if (isTransferTransaction(tx)) {
      const pair = await findTransferPair(tx);
      const origin = pair.find((item) => item.type === 'expense') ?? (tx.type === 'expense' ? tx : undefined);
      const destination = pair.find((item) => item.type === 'income') ?? (tx.type === 'income' ? tx : undefined);
      setEditingTransferPair(pair.length > 0 ? pair : [tx]);
      setType('transfer');
      setAccountId(origin?.account_id ?? tx.account_id);
      setDestAccountId(destination?.account_id ?? '');
    } else {
      setEditingTransferPair([]);
      setType(tx.type);
      setAccountId(tx.account_id);
    }
  };

  const updateAccountBalance = async (accountIdToUpdate: string | null, delta: number) => {
    if (!accountIdToUpdate) return;
    const { data } = await supabase.from('accounts').select('balance').eq('id', accountIdToUpdate).single();
    if (!data) return;
    await supabase.from('accounts').update({ balance: Number(data.balance) + delta }).eq('id', accountIdToUpdate);
  };

  const pickFromGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permiso denegado', 'Necesitamos acceso a la galería.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled && result.assets[0]) setReceiptUri(result.assets[0].uri);
    setShowReceiptOptions(false);
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permiso denegado', 'Necesitamos acceso a la cámara.'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled && result.assets[0]) setReceiptUri(result.assets[0].uri);
    setShowReceiptOptions(false);
  };

  const uploadReceipt = async (userId: string): Promise<string | null> => {
    if (!receiptUri) return null;
    setUploading(true);
    const uriParts = receiptUri.split('.');
    const ext = uriParts.pop()?.toLowerCase() ?? 'jpg';
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const path = `${userId}/${Date.now()}.${ext}`;
    try {
      const file = new File(receiptUri);
      const arrayBuffer = await file.arrayBuffer();
      const { error } = await supabase.storage.from('receipts').upload(path, arrayBuffer, {
        contentType: mime,
      });
      if (error) throw error;
      return path;
    } catch (e: any) {
      Alert.alert('Error al subir imagen', e.message);
      return null;
    } finally {
      setUploading(false);
    }
  };

  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(calendarViewDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(calendarViewDate), { weekStartsOn: 1 }),
  });
  const calendarRows: Date[][] = [];
  for (let i = 0; i < calendarDays.length; i += 7) calendarRows.push(calendarDays.slice(i, i + 7));

  const handleSave = async () => {
    const numAmount = parseFloat(amount);
    if (!amount || isNaN(numAmount) || numAmount <= 0) { Alert.alert('Error', 'Introduce un importe válido'); return; }
    if (!accountId) { Alert.alert('Error', 'Selecciona una cuenta'); return; }
    if (type === 'transfer' && !destAccountId) { Alert.alert('Error', 'Selecciona cuenta destino'); return; }
    if (type === 'transfer' && accountId === destAccountId) { Alert.alert('Error', 'Origen y destino no pueden ser iguales'); return; }
    if (type !== 'transfer' && !categoryId) { Alert.alert('Error', 'Selecciona una categoría'); return; }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const uploadedReceiptPath = await uploadReceipt(user.id);
    if (receiptUri && !uploadedReceiptPath) { setSaving(false); return; }
    const receiptPath = uploadedReceiptPath ?? editingTransaction?.receipt_url ?? null;

    if (type === 'transfer') {
      const originAccount = accounts.find((a) => a.id === accountId);
      const destAccount = accounts.find((a) => a.id === destAccountId);
      const transferDate = selectedDate.toISOString();
      const transferNotes = notes.trim() || null;
      const transferDescription = description.trim();
      const existingGroupId = editingTransaction ? getTransferGroupId(editingTransaction) : null;
      const transferGroupId = existingGroupId ?? `transfer:${Date.now()}`;

      if (editingTransaction) {
        const transferRows = editingTransferPair.length > 0 ? editingTransferPair : [editingTransaction];
        for (const tx of transferRows) {
          await updateAccountBalance(tx.account_id, getReverseBalanceDelta(tx));
        }
        const { error: deleteError } = await supabase
          .from('transactions')
          .delete()
          .in('id', transferRows.map((tx) => tx.id));
        if (deleteError) { setSaving(false); Alert.alert('Error', deleteError.message); return; }
      }

      const { error: txError } = await supabase.from('transactions').insert([
        {
          user_id: user.id,
          type: 'expense' as TransactionType,
          amount: numAmount,
          account_id: accountId,
          category_id: null,
          description: transferDescription || `Transferencia a ${destAccount?.name ?? 'otra cuenta'}`,
          notes: transferNotes,
          date: transferDate,
          is_recurring: false,
          recurrence_rule: null,
          tags: ['transfer', transferGroupId],
          receipt_url: receiptPath,
        },
        {
          user_id: user.id,
          type: 'income' as TransactionType,
          amount: numAmount,
          account_id: destAccountId,
          category_id: null,
          description: transferDescription || `Transferencia desde ${originAccount?.name ?? 'otra cuenta'}`,
          notes: transferNotes,
          date: transferDate,
          is_recurring: false,
          recurrence_rule: null,
          tags: ['transfer', transferGroupId],
          receipt_url: receiptPath,
        },
      ]);
      if (txError) { setSaving(false); Alert.alert('Error', txError.message); return; }
      await updateAccountBalance(accountId, -numAmount);
      await updateAccountBalance(destAccountId, numAmount);
    } else {
      const payload = {
        type,
        amount: numAmount,
        account_id: accountId,
        category_id: categoryId,
        description: description.trim() || null,
        notes: notes.trim() || null,
        date: selectedDate.toISOString(),
        is_recurring: isRecurring,
        recurrence_rule: isRecurring ? recurrenceRule : null,
        tags: null,
        receipt_url: receiptPath,
      };

      let insertedTxId: string | null = null;

      if (editingTransaction) {
        const { error: txError } = await supabase.from('transactions').update(payload).eq('id', editingTransaction.id);
        if (txError) { setSaving(false); Alert.alert('Error', txError.message); return; }
        await updateAccountBalance(editingTransaction.account_id, getReverseBalanceDelta(editingTransaction));
        await updateAccountBalance(accountId, getBalanceDelta({ type, amount: numAmount }));
        insertedTxId = editingTransaction.id;
      } else {
        const { data: inserted, error: txError } = await supabase.from('transactions').insert({
          user_id: user.id,
          ...payload,
        }).select('id').single();
        if (txError) { setSaving(false); Alert.alert('Error', txError.message); return; }
        await updateAccountBalance(accountId, getBalanceDelta({ type, amount: numAmount }));
        insertedTxId = inserted?.id ?? null;
      }

      if (isRecurring && insertedTxId) {
        const { data: recurringRecord, error: recurringError } = await supabase.from('recurring_transactions').insert({
          user_id: user.id,
          type,
          amount: numAmount,
          account_id: accountId,
          category_id: categoryId || null,
          description: description.trim() || null,
          notes: notes.trim() || null,
          recurrence_rule: recurrenceRule,
          next_run_date: format(selectedDate, 'yyyy-MM-dd'),
          status: 'active',
        }).select('id').single();

        if (!recurringError && recurringRecord) {
          await supabase.from('transactions').update({ recurring_transaction_id: recurringRecord.id }).eq('id', insertedTxId);
        }
      }
    }

    if (type === 'expense') {
      await sendBudgetThresholdNotifications(user.id, categoryId, selectedDate);
    }

    setSaving(false);
    router.back();
  };

  const typeColor = type === 'income' ? colors.income : type === 'transfer' ? colors.transfer : colors.expense;
  const typeTitle = editingTransaction ? 'Editar movimiento' : type === 'transfer' ? 'Transferencia' : type === 'income' ? 'Ingreso' : 'Gasto';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {/* Header */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {typeTitle}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Hero Amount */}
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 8 }}>Importe</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 42, fontFamily: fonts.bold, color: typeColor }}>€</Text>
            <TextInput
              style={{
                fontSize: 48,
                fontFamily: fonts.bold,
                color: typeColor,
                minWidth: 80,
                textAlign: 'center',
                paddingVertical: 0,
              }}
              placeholder="0"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textTertiary}
            />
          </View>
        </View>

        {/* Account selector */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>
          {type === 'transfer' ? 'Cuenta origen' : 'Cuenta'}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }} contentContainerStyle={{ gap: 8 }}>
          {accounts.map((acc) => {
            const isActive = accountId === acc.id;
            return (
              <TouchableOpacity
                key={acc.id}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 8,
                  paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
                  backgroundColor: isActive ? colors.primary : colors.surface,
                }}
                onPress={() => setAccountId(acc.id)}
                activeOpacity={0.7}
              >
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isActive ? '#FFFFFF' : acc.color ?? colors.primary }} />
                <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: isActive ? '#FFFFFF' : colors.textSecondary }}>
                  {acc.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Dest account for transfer */}
        {type === 'transfer' && (
          <>
            <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Cuenta destino</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }} contentContainerStyle={{ gap: 8 }}>
              {accounts.map((acc) => {
                const isActive = destAccountId === acc.id;
                return (
                  <TouchableOpacity
                    key={acc.id}
                    style={{
                      flexDirection: 'row', alignItems: 'center', gap: 8,
                      paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
                      backgroundColor: isActive ? colors.primary : colors.surface,
                    }}
                    onPress={() => setDestAccountId(acc.id)}
                    activeOpacity={0.7}
                  >
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isActive ? '#FFFFFF' : acc.color ?? colors.primary }} />
                    <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: isActive ? '#FFFFFF' : colors.textSecondary }}>{acc.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* Category grid */}
        {type !== 'transfer' && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary }}>Categoría</Text>
              <TouchableOpacity onPress={() => router.push(`/add-category?type=${type}`)} activeOpacity={0.7}>
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: colors.primary }}>+ Nueva</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 12,
                backgroundColor: colors.surface, borderRadius: 14,
                paddingHorizontal: 14, paddingVertical: 14, marginBottom: 20,
                borderWidth: 1, borderColor: selectedCategory ? (selectedCategory.color ?? colors.primary) + '45' : colors.border,
              }}
              onPress={() => setShowCategoryPicker(true)}
              activeOpacity={0.75}
            >
              <View style={{
                width: 38, height: 38, borderRadius: 19,
                backgroundColor: selectedCategory ? (selectedCategory.color ?? colors.primary) + '26' : colors.surfaceElevated,
                alignItems: 'center', justifyContent: 'center',
              }}>
                <Ionicons name={(selectedCategory?.icon as any) ?? 'pricetag-outline'} size={18} color={selectedCategory?.color ?? colors.textTertiary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: selectedCategory ? colors.textPrimary : colors.textTertiary }}>
                  {selectedCategory?.name ?? 'Seleccionar categoría'}
                </Text>
                <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
                  Toca para elegir por grupo
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          </>
        )}

        {/* Date */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Fecha</Text>
        <TouchableOpacity
          style={{
            flexDirection: 'row', alignItems: 'center',
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 14, paddingVertical: 14, marginBottom: 20,
          }}
          onPress={() => { setCalendarViewDate(selectedDate); setShowCalendar(true); }}
          activeOpacity={0.7}
        >
          <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} style={{ marginRight: 10 }} />
          <Text style={{ fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary }}>
            {format(selectedDate, "d 'de' MMMM 'de' yyyy", { locale: es })}
          </Text>
        </TouchableOpacity>

        {/* Description */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Descripción</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary, marginBottom: 20,
          }}
          placeholder={type === 'transfer' ? 'Ej: Transferencia a ahorros' : 'Ej: Compra en supermercado'}
          value={description} onChangeText={setDescription} placeholderTextColor={colors.textTertiary}
        />

        {/* Notes */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Notas</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary,
            marginBottom: 20, minHeight: 60, textAlignVertical: 'top',
          }}
          placeholder="Opcional" value={notes} onChangeText={setNotes}
          multiline numberOfLines={3} placeholderTextColor={colors.textTertiary}
        />

        {/* Recurring */}
        {type !== 'transfer' && (
          <>
            <View style={{
              flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
              backgroundColor: colors.surface, borderRadius: 12,
              paddingHorizontal: 14, paddingVertical: 12, marginBottom: isRecurring ? 12 : 20,
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="repeat-outline" size={20} color={colors.textSecondary} />
                <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: colors.textPrimary }}>
                  Movimiento recurrente
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsRecurring(!isRecurring)}
                style={{
                  width: 50, height: 28, borderRadius: 14,
                  backgroundColor: isRecurring ? colors.primary : colors.surfaceElevated,
                  padding: 2, justifyContent: 'center',
                }}
                activeOpacity={0.7}
              >
                <View style={{
                  width: 24, height: 24, borderRadius: 12,
                  backgroundColor: '#FFFFFF',
                  alignSelf: isRecurring ? 'flex-end' : 'flex-start',
                }} />
              </TouchableOpacity>
            </View>
            {isRecurring && (
              <View style={{ marginBottom: 20 }}>
                <Text style={{ fontSize: 12, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Frecuencia</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['weekly', 'monthly', 'yearly'] as RecurrenceRule[]).map((r) => {
                    const isActive = recurrenceRule === r;
                    const labels: Record<string, string> = { weekly: 'Semanal', monthly: 'Mensual', yearly: 'Anual' };
                    return (
                      <TouchableOpacity
                        key={r}
                        style={{
                          flex: 1, paddingVertical: 10, borderRadius: 10,
                          backgroundColor: isActive ? colors.primary : colors.surfaceElevated,
                          alignItems: 'center',
                        }}
                        onPress={() => setRecurrenceRule(r)}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: isActive ? '#FFFFFF' : colors.textSecondary }}>
                          {labels[r]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </>
        )}

        {/* Receipt */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Ticket</Text>
        {receiptUri ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <View style={{ width: 56, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface }}>
              <Image source={{ uri: receiptUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            </View>
            <Text style={{ flex: 1, fontSize: 13, fontFamily: fonts.regular, color: colors.textSecondary }} numberOfLines={1}>
              {receiptUri.split('/').pop()}
            </Text>
            <TouchableOpacity onPress={() => setReceiptUri(null)} hitSlop={10}>
              <Ionicons name="close-circle" size={22} color={colors.expense} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={{
              flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
              backgroundColor: colors.surface, borderRadius: 12,
              paddingVertical: 14, marginBottom: 20,
              borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed',
            }}
            onPress={() => setShowReceiptOptions(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="camera-outline" size={18} color={colors.textSecondary} />
            <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textSecondary }}>Añadir ticket / recibo</Text>
          </TouchableOpacity>
        )}

        {/* Receipt options modal */}
        <Modal visible={showReceiptOptions} transparent animationType="fade" onRequestClose={() => setShowReceiptOptions(false)}>
          <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={() => setShowReceiptOptions(false)}>
            <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 24 }} onPress={() => {}}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 20 }} />
              <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 20 }}>Adjuntar ticket</Text>
              <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border }} onPress={takePhoto} activeOpacity={0.6}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="camera" size={20} color={colors.primary} />
                </View>
                <Text style={{ fontSize: 16, fontFamily: fonts.medium, color: colors.textPrimary }}>Hacer foto</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16 }} onPress={pickFromGallery} activeOpacity={0.6}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.incomeLight, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="images" size={20} color={colors.income} />
                </View>
                <Text style={{ fontSize: 16, fontFamily: fonts.medium, color: colors.textPrimary }}>Elegir de galería</Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </Modal>
      </ScrollView>

      {/* Save button */}
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 12 }}>
        <TouchableOpacity
          style={{
            backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16,
            alignItems: 'center', opacity: saving || uploading ? 0.6 : 1,
          }}
          onPress={handleSave} disabled={saving || uploading} activeOpacity={0.8}
        >
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
            {uploading ? 'Subiendo imagen...' : saving ? 'Guardando...' : editingTransaction ? 'Guardar cambios' : 'Guardar movimiento'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Category picker */}
      <Modal visible={showCategoryPicker} transparent animationType="fade" onRequestClose={() => setShowCategoryPicker(false)}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' }} onPress={() => setShowCategoryPicker(false)}>
          <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 20, maxHeight: '82%' }} onPress={() => {}}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 18 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ flex: 1, fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary }}>Selecciona categoría</Text>
              <TouchableOpacity onPress={() => { setShowCategoryPicker(false); router.push(`/add-category?type=${type}`); }} activeOpacity={0.7}>
                <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: colors.primary }}>+ Nueva</Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 12, paddingHorizontal: 12, marginBottom: 14 }}>
              <Ionicons name="search-outline" size={18} color={colors.textTertiary} />
              <TextInput
                value={categorySearch}
                onChangeText={setCategorySearch}
                placeholder="Buscar categoría..."
                placeholderTextColor={colors.textTertiary}
                style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary }}
              />
              {categorySearch.length > 0 && (
                <TouchableOpacity onPress={() => setCategorySearch('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {categoryParents.map((parent) => {
                const children = filteredCategories.filter((cat) => cat.parent_id === parent.id);
                const visibleChildren = children.filter(matchesCategorySearch);
                const showParent = matchesCategorySearch(parent) || visibleChildren.length > 0;
                const expanded = categoryQuery.length > 0 || expandedCategoryIds.includes(parent.id);
                if (!showParent) return null;
                return (
                  <View key={parent.id} style={{ marginBottom: 10 }}>
                    <CategoryPickerRow
                      category={parent}
                      selected={categoryId === parent.id}
                      onPress={() => toggleCategoryGroup(parent.id)}
                      rightIcon={expanded ? 'chevron-down' : 'chevron-forward'}
                      subtitle={`${children.length} subcategorías`}
                    />
                    {expanded && (
                      <View style={{ marginLeft: 18, marginTop: 4, borderLeftWidth: 1, borderLeftColor: colors.border }}>
                        <CategoryPickerRow
                          category={parent}
                          selected={categoryId === parent.id}
                          child
                          label={`Usar ${parent.name}`}
                          onPress={() => selectCategory(parent)}
                        />
                        {visibleChildren.map((child) => (
                          <CategoryPickerRow key={child.id} category={child} selected={categoryId === child.id} child onPress={() => selectCategory(child)} />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
              {categoryOrphans.filter(matchesCategorySearch).length > 0 && (
                <View style={{ marginTop: 8 }}>
                  <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: colors.textTertiary, marginBottom: 6 }}>Sin grupo</Text>
                  {categoryOrphans.filter(matchesCategorySearch).map((cat) => (
                    <CategoryPickerRow key={cat.id} category={cat} selected={categoryId === cat.id} onPress={() => selectCategory(cat)} />
                  ))}
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Calendar modal */}
      <Modal visible={showCalendar} transparent animationType="fade" onRequestClose={() => setShowCalendar(false)}>
        <Pressable style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={() => setShowCalendar(false)}>
          <Pressable style={{ backgroundColor: colors.surface, borderRadius: 20, padding: 20, width: 320 }} onPress={() => {}}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <TouchableOpacity style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}
                onPress={() => setCalendarViewDate(new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1))}>
                <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              </TouchableOpacity>
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary, textTransform: 'capitalize' }}>
                {format(calendarViewDate, 'MMMM yyyy', { locale: es })}
              </Text>
              <TouchableOpacity style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}
                onPress={() => setCalendarViewDate(new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1))}>
                <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', marginBottom: 8 }}>
              {WEEKDAYS.map((d) => (
                <View key={d} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                  <Text style={{ fontSize: 11, fontFamily: fonts.semibold, color: colors.textTertiary }}>{d}</Text>
                </View>
              ))}
            </View>
            {calendarRows.map((week, wi) => (
              <View key={wi} style={{ flexDirection: 'row' }}>
                {week.map((day) => {
                  const isSel = isSameDay(day, selectedDate);
                  const isCurMonth = isSameMonth(day, calendarViewDate);
                  const today = isToday(day);
                  return (
                    <TouchableOpacity key={day.toISOString()} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }} onPress={() => setSelectedDate(day)}>
                      <View style={{
                        width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: isSel ? colors.primary : 'transparent',
                        borderWidth: today && !isSel && isCurMonth ? 1 : 0,
                        borderColor: colors.primary,
                      }}>
                        <Text style={{
                          fontSize: 14, fontFamily: isSel ? fonts.semibold : fonts.regular,
                          color: isSel ? '#FFFFFF' : isCurMonth ? colors.textPrimary : colors.textTertiary,
                        }}>
                          {format(day, 'd')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
              <TouchableOpacity style={{ paddingHorizontal: 16, paddingVertical: 10 }} onPress={() => setShowCalendar(false)}>
                <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: colors.textSecondary }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 }} onPress={() => setShowCalendar(false)}>
                <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: '#FFFFFF' }}>Confirmar</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function CategoryPickerRow({
  category,
  selected,
  child = false,
  label,
  subtitle,
  rightIcon,
  onPress,
}: {
  category: Category;
  selected: boolean;
  child?: boolean;
  label?: string;
  subtitle?: string;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const color = category.color ?? colors.primary;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: selected ? color + '24' : child ? 'transparent' : colors.background,
        borderRadius: 14,
        paddingHorizontal: child ? 12 : 14,
        paddingVertical: child ? 10 : 12,
        marginLeft: child ? 10 : 0,
        marginBottom: 6,
        borderWidth: selected ? 1 : 0,
        borderColor: color + '55',
      }}
    >
      <View style={{
        width: child ? 34 : 40,
        height: child ? 34 : 40,
        borderRadius: child ? 17 : 20,
        backgroundColor: color + '26',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <Ionicons name={(category.icon as any) ?? 'pricetag'} size={child ? 16 : 18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: child ? 14 : 15, fontFamily: child ? fonts.medium : fonts.semibold, color: colors.textPrimary }}>
          {label ?? category.name}
        </Text>
        {(subtitle || !child) && (
          <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 1 }}>
            {subtitle ?? 'Grupo'}
          </Text>
        )}
      </View>
      {selected && <Ionicons name="checkmark-circle" size={20} color={color} />}
      {!selected && rightIcon && <Ionicons name={rightIcon} size={18} color={colors.textTertiary} />}
    </TouchableOpacity>
  );
}
