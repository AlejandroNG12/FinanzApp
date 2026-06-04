import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { RecurringTransaction } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { Card } from '@/components/ui/Card';
import { getBalanceDelta } from '@/utils/transactions';
import { scheduleRecurringTransactionReminder, cancelRecurringTransactionReminder } from '@/lib/notifications';

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'mensual',
  yearly: 'anual',
  weekly: 'semanal',
};

const TYPE_LABELS: Record<string, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
};

export default function RecurringTransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [rt, setRt] = useState<RecurringTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchRecurring = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('recurring_transactions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('id', id)
      .single();
    setRt(data);
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => {
    if (id) fetchRecurring();
  }, [fetchRecurring]));

  const handleEdit = () => {
    router.push(`/add-recurring-transaction?id=${id}`);
  };

  const handleTogglePause = async () => {
    if (!rt) return;
    const newStatus = rt.status === 'paused' ? 'active' : 'paused';
    setActionLoading('pause');
    if (newStatus === 'paused') {
      await cancelRecurringTransactionReminder(rt.id);
    }
    const { error } = await supabase.from('recurring_transactions').update({ status: newStatus, notification_id: newStatus === 'paused' ? null : rt.notification_id }).eq('id', rt.id);
    if (error) { Alert.alert('Error', error.message); setActionLoading(null); return; }
    if (newStatus === 'active') {
      const notifId = await scheduleRecurringTransactionReminder(rt.id, rt.description ?? 'Movimiento recurrente', rt.amount, rt.next_run_date, rt.recurrence_rule, rt.notify_days_before);
      if (notifId) await supabase.from('recurring_transactions').update({ notification_id: notifId }).eq('id', rt.id);
    }
    setActionLoading(null);
    fetchRecurring();
  };

  const handleCancel = async () => {
    if (!rt) return;
    Alert.alert(
      'Cancelar recurrencia',
      `¿Cancelar "${rt.description}"? Se mantendrá el registro pero no se ejecutará más.`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Cancelar', style: 'destructive',
          onPress: async () => {
            setActionLoading('cancel');
            await cancelRecurringTransactionReminder(rt.id);
            await supabase.from('recurring_transactions').update({ status: 'cancelled', notification_id: null }).eq('id', rt.id);
            setActionLoading(null);
            fetchRecurring();
          },
        },
      ],
    );
  };

  const handleDelete = async () => {
    if (!rt) return;
    Alert.alert(
      'Eliminar movimiento recurrente',
      `¿Eliminar "${rt.description}"? Esta acción no se puede deshacer.`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Eliminar', style: 'destructive',
          onPress: async () => {
            setActionLoading('delete');
            await cancelRecurringTransactionReminder(rt.id);
            await supabase.from('recurring_transactions').delete().eq('id', rt.id);
            setActionLoading(null);
            router.back();
          },
        },
      ],
    );
  };

  const updateAccountBalance = async (accountIdToUpdate: string | null, delta: number) => {
    if (!accountIdToUpdate) return;
    const { data } = await supabase.from('accounts').select('balance').eq('id', accountIdToUpdate).single();
    if (!data) return;
    await supabase.from('accounts').update({ balance: Number(data.balance) + delta }).eq('id', accountIdToUpdate);
  };

  const handleRegisterNow = async () => {
    if (!rt) return;
    if (!rt.account_id) {
      Alert.alert('Error', 'Este movimiento no tiene cuenta asociada. Edítalo para asignar una.');
      return;
    }

    setActionLoading('payment');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setActionLoading(null); return; }

    const { error: txError } = await supabase.from('transactions').insert({
      user_id: user.id,
      type: rt.type,
      amount: rt.amount,
      account_id: rt.account_id,
      category_id: rt.category_id,
      description: rt.description,
      notes: rt.notes ? `${rt.notes} (generado automáticamente)` : 'Generado automáticamente',
      date: new Date().toISOString(),
      is_recurring: true,
      recurrence_rule: rt.recurrence_rule,
      recurring_transaction_id: rt.id,
    });
    if (txError) { Alert.alert('Error', txError.message); setActionLoading(null); return; }

    const delta = getBalanceDelta({ type: rt.type, amount: rt.amount });
    await updateAccountBalance(rt.account_id, delta);

    setActionLoading(null);
    Alert.alert('Transacción registrada', `Se ha registrado el ${rt.description} de ${formatCurrency(rt.amount)}.`);
    fetchRecurring();
  };

  if (loading || !rt) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
        {loading ? (
          <ActivityIndicator color={colors.primary} size="large" />
        ) : (
          <Text style={{ color: colors.textTertiary, fontSize: 15 }}>No encontrado</Text>
        )}
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: colors.primary, fontSize: 15, fontFamily: fonts.semibold }}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const typeColor = rt.type === 'expense' ? colors.expense : colors.income;
  const statusColor = rt.status === 'active' ? colors.income : rt.status === 'paused' ? colors.transfer : colors.expense;
  const statusLabel = rt.status === 'active' ? 'Activa' : rt.status === 'paused' ? 'Pausada' : 'Cancelada';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }} numberOfLines={1}>
            {rt.description ?? 'Movimiento recurrente'}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}>
        {/* Hero */}
        <Card style={{ alignItems: 'center', paddingVertical: 24, marginTop: 8 }}>
          <Text style={{ fontSize: 40, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {formatCurrency(rt.amount)}
          </Text>
          <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 4 }}>
            /{CYCLE_LABELS[rt.recurrence_rule] ?? rt.recurrence_rule}
          </Text>
          <View style={{
            marginTop: 8,
            backgroundColor: typeColor + '26',
            paddingHorizontal: 16,
            paddingVertical: 4,
            borderRadius: 999,
          }}>
            <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: typeColor }}>
              {TYPE_LABELS[rt.type]}
            </Text>
          </View>
          <View style={{
            marginTop: 8,
            backgroundColor: statusColor + '26',
            paddingHorizontal: 16,
            paddingVertical: 4,
            borderRadius: 999,
          }}>
            <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: statusColor }}>{statusLabel}</Text>
          </View>
        </Card>

        {/* Details */}
        <Card style={{ marginTop: 16 }}>
          <Row label="Descripción" value={rt.description ?? '—'} />
          <Row label="Próxima ejecución" value={formatDate(rt.next_run_date)} />
          <Row label="Cuenta" value={rt.account?.name ?? '—'} />
          <Row label="Categoría" value={rt.category?.name ?? '—'} />
          <Row label="Recordatorio" value={rt.notify_days_before === null ? 'Sin recordatorio' : rt.notify_days_before === 0 ? 'El mismo día' : `${rt.notify_days_before} días antes`} last />
        </Card>

        {/* Actions */}
        <View style={{ marginTop: 24, gap: 10 }}>
          {rt.status !== 'cancelled' && (
            <ActionButton
              icon="cash-outline"
              label="Registrar ahora"
              color={colors.income}
              loading={actionLoading === 'payment'}
              onPress={handleRegisterNow}
            />
          )}
          <ActionButton
            icon="create-outline"
            label="Editar"
            color={colors.primary}
            loading={actionLoading === 'edit'}
            onPress={handleEdit}
          />
          {rt.status !== 'cancelled' && (
            <ActionButton
              icon={rt.status === 'paused' ? 'play-outline' : 'pause-outline'}
              label={rt.status === 'paused' ? 'Reactivar' : 'Pausar'}
              color={colors.transfer}
              loading={actionLoading === 'pause'}
              onPress={handleTogglePause}
            />
          )}
          {rt.status === 'active' && (
            <ActionButton
              icon="close-outline"
              label="Cancelar recurrencia"
              color={colors.expense}
              loading={actionLoading === 'cancel'}
              onPress={handleCancel}
            />
          )}
          <ActionButton
            icon="trash-outline"
            label="Eliminar"
            color={colors.expense}
            dim
            loading={actionLoading === 'delete'}
            onPress={handleDelete}
          />
        </View>
      </ScrollView>
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={{
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: last ? 0 : 1,
      borderBottomColor: colors.border,
    }}>
      <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textSecondary }}>{label}</Text>
      <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: colors.textPrimary }}>{value}</Text>
    </View>
  );
}

function ActionButton({
  icon, label, color, onPress, loading, dim,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
  loading?: boolean;
  dim?: boolean;
}) {
  return (
    <TouchableOpacity
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: dim ? colors.surface : colors.surface,
        borderRadius: 14,
        padding: 16,
        opacity: loading ? 0.5 : 1,
      }}
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.7}
    >
      <View style={{
        width: 44, height: 44, borderRadius: 12,
        backgroundColor: color + '26',
        alignItems: 'center', justifyContent: 'center',
      }}>
        {loading ? (
          <ActivityIndicator size="small" color={color} />
        ) : (
          <Ionicons name={icon} size={20} color={color} />
        )}
      </View>
      <Text style={{ fontSize: 16, fontFamily: fonts.medium, color: dim ? colors.textTertiary : colors.textPrimary }}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
