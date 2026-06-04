import { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Alert,
  KeyboardAvoidingView, Platform, Modal, Pressable,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Account, BillingCycle } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { scheduleReminder, cancelReminder } from '@/lib/notifications';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, startOfWeek, endOfWeek, isSameMonth, isSameDay, isToday } from 'date-fns';
import { es } from 'date-fns/locale';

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
const CYCLES: { label: string; value: BillingCycle }[] = [
  { label: 'Semanal', value: 'weekly' },
  { label: 'Mensual', value: 'monthly' },
  { label: 'Anual', value: 'yearly' },
];

export default function AddSubscriptionScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = !!id;
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [accountId, setAccountId] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarViewDate, setCalendarViewDate] = useState(new Date());
  const [notifyDaysBefore, setNotifyDaysBefore] = useState<number | null>(null);
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(isEditing);

  useEffect(() => {
    fetchAccounts();
    if (isEditing) fetchSubscription();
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

  const fetchSubscription = async () => {
    if (!id) return;
    const { data } = await supabase.from('subscriptions').select('*').eq('id', id).single();
    if (data) {
      setName(data.name);
      setAmount(data.amount.toString());
      setCycle(data.billing_cycle);
      setAccountId(data.account_id ?? '');
      setNotifyDaysBefore(data.notify_days_before);
      const [y, m, d] = data.next_renewal_date.split('-').map(Number);
      setSelectedDate(new Date(y, m - 1, d));
    }
    setLoadingEdit(false);
  };

  const fetchOrCreateCategory = async (userId: string): Promise<string> => {
    const { data: existing } = await supabase
      .from('categories')
      .select('id')
      .eq('user_id', userId)
      .eq('name', 'Suscripciones')
      .single();

    if (existing) return existing.id;

    const { data: inserted } = await supabase
      .from('categories')
      .insert({ user_id: userId, name: 'Suscripciones', icon: 'refresh', color: '#FF2D55', type: 'expense' })
      .select('id')
      .single();

    return inserted?.id ?? '';
  };

  const handleSave = async () => {
    const numAmount = parseFloat(amount);
    if (!name.trim()) { Alert.alert('Error', 'Introduce un nombre'); return; }
    if (!amount || isNaN(numAmount) || numAmount <= 0) { Alert.alert('Error', 'Introduce un importe válido'); return; }
    if (!accountId) { Alert.alert('Error', 'Selecciona una cuenta'); return; }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const categoryId = await fetchOrCreateCategory(user.id);

    const payload = {
      user_id: user.id,
      name: name.trim(),
      amount: numAmount,
      billing_cycle: cycle,
      account_id: accountId,
      category_id: categoryId,
      next_renewal_date: format(selectedDate, 'yyyy-MM-dd'),
      notify_days_before: notifyDaysBefore,
    };

    let subId = id;

    if (isEditing && subId) {
      await cancelReminder(subId);
      const { error } = await supabase.from('subscriptions').update(payload).eq('id', subId);
      if (error) { Alert.alert('Error', error.message); setSaving(false); return; }
    } else {
      const { data: inserted, error } = await supabase
        .from('subscriptions')
        .insert({ ...payload, status: 'active' })
        .select('id')
        .single();
      if (error) { Alert.alert('Error', error.message); setSaving(false); return; }
      subId = inserted?.id;
    }

    if (subId) {
      if (notifyDaysBefore !== null) {
        const notifId = await scheduleReminder(
          subId,
          name.trim(),
          numAmount,
          format(selectedDate, 'yyyy-MM-dd'),
          cycle,
          notifyDaysBefore,
        );
        if (notifId) {
          await supabase.from('subscriptions').update({ notification_id: notifId }).eq('id', subId);
        }
      } else {
        await supabase.from('subscriptions').update({ notification_id: null }).eq('id', subId);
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
          <Text style={{ fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {isEditing ? 'Editar suscripción' : 'Nueva suscripción'}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Hero Amount */}
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 8 }}>Importe</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 42, fontFamily: fonts.bold, color: colors.primary }}>€</Text>
            <TextInput
              style={{
                fontSize: 48,
                fontFamily: fonts.bold,
                color: colors.primary,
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

        {/* Name */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Nombre</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary, marginBottom: 20,
          }}
          placeholder="Ej: Netflix"
          value={name}
          onChangeText={setName}
          placeholderTextColor={colors.textTertiary}
        />

        {/* Billing cycle */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Ciclo</Text>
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

        {/* Date */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Próxima renovación</Text>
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
      </ScrollView>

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
            {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Añadir suscripción'}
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
    </KeyboardAvoidingView>
  );
}
