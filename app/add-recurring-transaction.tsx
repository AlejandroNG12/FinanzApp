import { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Alert,
  KeyboardAvoidingView, Platform, Modal, Pressable,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Account, Category, RecurrenceRule } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, startOfWeek, endOfWeek, isSameMonth, isSameDay, isToday } from 'date-fns';
import { es } from 'date-fns/locale';
import { scheduleRecurringTransactionReminder, cancelRecurringTransactionReminder } from '@/lib/notifications';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const REMINDER_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Sin recordatorio', value: null },
  { label: 'El mismo día', value: 0 },
  { label: '1 día antes', value: 1 },
  { label: '3 días antes', value: 3 },
  { label: '5 días antes', value: 5 },
  { label: '7 días antes', value: 7 },
  { label: '14 días antes', value: 14 },
];
const CYCLES: { label: string; value: RecurrenceRule }[] = [
  { label: 'Semanal', value: 'weekly' },
  { label: 'Mensual', value: 'monthly' },
  { label: 'Anual', value: 'yearly' },
];

const TYPE_OPTIONS: { label: string; value: 'expense' | 'income' }[] = [
  { label: 'Gasto', value: 'expense' },
  { label: 'Ingreso', value: 'income' },
];

export default function AddRecurringTransactionScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = !!id;
  const insets = useSafeAreaInsets();

  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [cycle, setCycle] = useState<RecurrenceRule>('monthly');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [notes, setNotes] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarViewDate, setCalendarViewDate] = useState(new Date());
  const [notifyDaysBefore, setNotifyDaysBefore] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(isEditing);
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);

  useEffect(() => {
    fetchAccounts();
    fetchCategories();
    if (isEditing) fetchRecurring();
  }, []);

  const fetchAccounts = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from('accounts').select('*').eq('user_id', user.id).eq('is_active', true);
    setAccounts(data ?? []);
    if (data && data.length > 0 && !accountId) {
      setAccountId(data[0].id);
    }
  };

  const fetchCategories = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from('categories').select('*').eq('user_id', user.id);
    setCategories(data ?? []);
  };

  const fetchRecurring = async () => {
    if (!id) return;
    const { data } = await supabase.from('recurring_transactions').select('*').eq('id', id).single();
    if (data) {
      setType(data.type);
      setAmount(data.amount.toString());
      setDescription(data.description ?? '');
      setCycle(data.recurrence_rule);
      setAccountId(data.account_id ?? '');
      setCategoryId(data.category_id);
      setNotes(data.notes ?? '');
      setNotifyDaysBefore(data.notify_days_before);
      const [y, m, d] = data.next_run_date.split('-').map(Number);
      setSelectedDate(new Date(y, m - 1, d));
    }
    setLoadingEdit(false);
  };

  const handleSave = async () => {
    const numAmount = parseFloat(amount);
    if (!amount || isNaN(numAmount) || numAmount <= 0) { Alert.alert('Error', 'Introduce un importe válido'); return; }
    if (!accountId) { Alert.alert('Error', 'Selecciona una cuenta'); return; }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const payload = {
      user_id: user.id,
      type,
      amount: numAmount,
      account_id: accountId,
      category_id: categoryId,
      description: description.trim() || null,
      notes: notes.trim() || null,
      recurrence_rule: cycle,
      next_run_date: format(selectedDate, 'yyyy-MM-dd'),
      notify_days_before: notifyDaysBefore,
    };

    let recurringId = id ?? null;

    if (isEditing && id) {
      await cancelRecurringTransactionReminder(id);
      const { error } = await supabase.from('recurring_transactions').update(payload).eq('id', id);
      if (error) { Alert.alert('Error', error.message); setSaving(false); return; }
    } else {
      const { data: inserted, error } = await supabase.from('recurring_transactions').insert({ ...payload, status: 'active' }).select('id').single();
      if (error) { Alert.alert('Error', error.message); setSaving(false); return; }
      recurringId = inserted?.id ?? null;
    }

    if (recurringId) {
      if (notifyDaysBefore !== null) {
        const notifId = await scheduleRecurringTransactionReminder(
          recurringId,
          description.trim() || 'Movimiento recurrente',
          numAmount,
          format(selectedDate, 'yyyy-MM-dd'),
          cycle,
          notifyDaysBefore,
        );
        if (notifId) {
          await supabase.from('recurring_transactions').update({ notification_id: notifId }).eq('id', recurringId);
        }
      } else {
        await supabase.from('recurring_transactions').update({ notification_id: null }).eq('id', recurringId);
      }
    }

    setSaving(false);
    router.back();
  };

  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(calendarViewDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(calendarViewDate), { weekStartsOn: 1 }),
  });
  const calendarRows: Date[][] = [];
  for (let i = 0; i < calendarDays.length; i += 7) calendarRows.push(calendarDays.slice(i, i + 7));

  const filteredCategories = categories.filter((c) => c.type === type || c.type === 'both');
  const selectedCategory = categories.find((c) => c.id === categoryId);
  const categoryQuery = categorySearch.trim().toLowerCase();
  const categoryParents = filteredCategories.filter((c) => !c.parent_id);
  const categoryOrphans = filteredCategories.filter((c) => c.parent_id && !categories.some((p) => p.id === c.parent_id));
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

  if (loadingEdit) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: colors.textTertiary }}>Cargando...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }} numberOfLines={1}>
            {isEditing ? 'Editar movimiento recurrente' : 'Nuevo movimiento recurrente'}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Type selector */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Tipo</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
          {TYPE_OPTIONS.map((opt) => {
            const isActive = type === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  backgroundColor: isActive ? (opt.value === 'expense' ? colors.expense : colors.income) : colors.surface,
                  alignItems: 'center',
                }}
                onPress={() => setType(opt.value)}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: isActive ? '#FFFFFF' : colors.textSecondary }}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Amount */}
        <View style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 8 }}>Importe</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 42, fontFamily: fonts.bold, color: type === 'expense' ? colors.expense : colors.income }}>€</Text>
            <TextInput
              style={{
                fontSize: 48,
                fontFamily: fonts.bold,
                color: type === 'expense' ? colors.expense : colors.income,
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

        {/* Description */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Descripción</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary, marginBottom: 20,
          }}
          placeholder="Ej: Alquiler"
          value={description}
          onChangeText={setDescription}
          placeholderTextColor={colors.textTertiary}
        />

        {/* Recurrence cycle */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Frecuencia</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
          {CYCLES.map((c) => {
            const isActive = cycle === c.value;
            return (
              <TouchableOpacity
                key={c.value}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  backgroundColor: isActive ? colors.primary : colors.surface,
                  alignItems: 'center',
                }}
                onPress={() => setCycle(c.value)}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: isActive ? '#FFFFFF' : colors.textSecondary }}>
                  {c.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Reminder */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Recordatorio</Text>
        <TouchableOpacity
          style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 14, paddingVertical: 14, marginBottom: 20,
          }}
          onPress={() => setShowReminderPicker(true)}
          activeOpacity={0.7}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="alarm-outline" size={20} color={colors.textSecondary} />
            <Text style={{ fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary }}>
              {notifyDaysBefore === null ? 'Sin recordatorio' : notifyDaysBefore === 0 ? 'El mismo día' : `${notifyDaysBefore} días antes`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </TouchableOpacity>

        {/* Account */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Cuenta</Text>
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

        {/* Category */}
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

        {/* Next run date */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Próxima ejecución</Text>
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

        {/* Notes */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Notas (opcional)</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary, marginBottom: 20,
            minHeight: 80, textAlignVertical: 'top',
          }}
          placeholder="Notas adicionales..."
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholderTextColor={colors.textTertiary}
        />
      </ScrollView>

      {/* Save */}
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 12 }}>
        <TouchableOpacity
          style={{
            backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16,
            alignItems: 'center', opacity: saving ? 0.6 : 1,
          }}
          onPress={handleSave} disabled={saving} activeOpacity={0.8}
        >
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
            {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear movimiento recurrente'}
          </Text>
        </TouchableOpacity>
      </View>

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

      {/* Reminder picker */}
      <Modal visible={showReminderPicker} transparent animationType="fade" onRequestClose={() => setShowReminderPicker(false)}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={() => setShowReminderPicker(false)}>
          <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 24 }} onPress={() => {}}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 20 }} />
            <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 20 }}>Recordatorio</Text>
            {REMINDER_OPTIONS.map((option, i) => (
              <TouchableOpacity
                key={i}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 14,
                  paddingVertical: 16, borderBottomWidth: i < REMINDER_OPTIONS.length - 1 ? 1 : 0,
                  borderBottomColor: colors.border,
                }}
                onPress={() => { setNotifyDaysBefore(option.value); setShowReminderPicker(false); }}
                activeOpacity={0.6}
              >
                <View style={{
                  width: 24, height: 24, borderRadius: 12, borderWidth: 2,
                  borderColor: notifyDaysBefore === option.value ? colors.primary : colors.textTertiary,
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  {notifyDaysBefore === option.value && (
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.primary }} />
                  )}
                </View>
                <Text style={{ fontSize: 16, fontFamily: fonts.medium, color: colors.textPrimary }}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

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
