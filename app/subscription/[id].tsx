import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Subscription } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { Card } from '@/components/ui/Card';
import { scheduleReminder, cancelReminder, computeNextRenewalDate, MONTHLY_CYCLE_MULTIPLIER } from '@/lib/notifications';

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'mensual',
  yearly: 'anual',
  weekly: 'semanal',
};

export default function SubscriptionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchSubscription = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('subscriptions')
      .select('*, account:accounts(*), category:categories(*)')
      .eq('id', id)
      .single();
    setSub(data);
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => {
    if (id) fetchSubscription();
  }, [fetchSubscription]));

  const handleEdit = () => {
    router.push(`/add-subscription?id=${id}`);
  };

  const handleTogglePause = async () => {
    if (!sub) return;
    const newStatus = sub.status === 'paused' ? 'active' : 'paused';
    setActionLoading('pause');
    const { error } = await supabase.from('subscriptions').update({ status: newStatus }).eq('id', sub.id);
    if (error) { Alert.alert('Error', error.message); setActionLoading(null); return; }
    if (newStatus === 'paused') {
      await cancelReminder(sub.id);
      await supabase.from('subscriptions').update({ notification_id: null }).eq('id', sub.id);
    } else {
      const notifId = await scheduleReminder(sub.id, sub.name, sub.amount, sub.next_renewal_date, sub.billing_cycle, sub.notify_days_before);
      if (notifId) await supabase.from('subscriptions').update({ notification_id: notifId }).eq('id', sub.id);
    }
    setActionLoading(null);
    fetchSubscription();
  };

  const handleCancel = async () => {
    if (!sub) return;
    Alert.alert(
      'Cancelar suscripción',
      `¿Cancelar "${sub.name}"? Se mantendrá el registro pero no se renovará.`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Cancelar suscripción',
          style: 'destructive',
          onPress: async () => {
            setActionLoading('cancel');
            await cancelReminder(sub.id);
            await supabase.from('subscriptions').update({ status: 'cancelled', notification_id: null }).eq('id', sub.id);
            setActionLoading(null);
            fetchSubscription();
          },
        },
      ],
    );
  };

  const handleDelete = async () => {
    if (!sub) return;
    Alert.alert(
      'Eliminar suscripción',
      `¿Eliminar "${sub.name}"? Esta acción no se puede deshacer.`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setActionLoading('delete');
            await cancelReminder(sub.id);
            await supabase.from('subscriptions').delete().eq('id', sub.id);
            setActionLoading(null);
            router.back();
          },
        },
      ],
    );
  };

  const handleRegisterPayment = async () => {
    if (!sub) return;
    if (!sub.account_id) {
      Alert.alert('Error', 'Esta suscripción no tiene cuenta asociada. Edítala para asignar una.');
      return;
    }

    setActionLoading('payment');

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setActionLoading(null); return; }

    const { data: catData } = await supabase
      .from('categories')
      .select('id')
      .eq('user_id', user.id)
      .eq('name', 'Suscripciones')
      .single();
    const categoryId = catData?.id;

    const paymentMonthStart = new Date();
    paymentMonthStart.setDate(1);
    paymentMonthStart.setHours(0, 0, 0, 0);
    const paymentMonthEnd = new Date(paymentMonthStart.getFullYear(), paymentMonthStart.getMonth() + 1, 0, 23, 59, 59, 999);

    const { count: existingPaymentCount, error: existingPaymentError } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('type', 'expense')
      .eq('account_id', sub.account_id)
      .eq('amount', sub.amount)
      .eq('description', sub.name)
      .eq('is_recurring', true)
      .gte('date', paymentMonthStart.toISOString())
      .lte('date', paymentMonthEnd.toISOString());

    if (existingPaymentError) { Alert.alert('Error', existingPaymentError.message); setActionLoading(null); return; }
    if ((existingPaymentCount ?? 0) > 0) {
      setActionLoading(null);
      Alert.alert('Pago ya registrado', 'Ya registraste el pago de esta suscripción este mes.');
      return;
    }

    const { error: txError } = await supabase.from('transactions').insert({
      user_id: user.id,
      type: 'expense',
      amount: sub.amount,
      account_id: sub.account_id,
      category_id: categoryId ?? null,
      description: sub.name,
      notes: `Pago automático de suscripción`,
      date: new Date().toISOString(),
      is_recurring: true,
    });
    if (txError) { Alert.alert('Error', txError.message); setActionLoading(null); return; }

    const { data: acc } = await supabase.from('accounts').select('balance').eq('id', sub.account_id).single();
    if (acc) {
      await supabase.from('accounts').update({ balance: Number(acc.balance) - sub.amount }).eq('id', sub.account_id);
    }

    const newDate = computeNextRenewalDate(sub.next_renewal_date, sub.billing_cycle);
    await cancelReminder(sub.id);
    const notifId = await scheduleReminder(sub.id, sub.name, sub.amount, newDate, sub.billing_cycle, sub.notify_days_before);

    await supabase.from('subscriptions').update({
      next_renewal_date: newDate,
      notification_id: notifId ?? null,
    }).eq('id', sub.id);

    setActionLoading(null);
    Alert.alert('Pago registrado', `Se ha registrado el pago de ${formatCurrency(sub.amount)} y la próxima renovación se ha movido al ${formatDate(newDate)}.`);
    fetchSubscription();
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!sub) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: colors.textTertiary, fontSize: 15 }}>Suscripción no encontrada</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: colors.primary, fontSize: 15, fontFamily: fonts.semibold }}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const monthlyCost = sub.amount * MONTHLY_CYCLE_MULTIPLIER[sub.billing_cycle];
  const statusColor = sub.status === 'active' ? colors.income : sub.status === 'paused' ? colors.transfer : colors.expense;
  const statusLabel = sub.status === 'active' ? 'Activa' : sub.status === 'paused' ? 'Pausada' : 'Cancelada';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }} numberOfLines={1}>
            {sub.name}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}>
        {/* Hero */}
        <Card style={{ alignItems: 'center', paddingVertical: 24, marginTop: 8 }}>
          <Text style={{ fontSize: 40, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {formatCurrency(sub.amount)}
          </Text>
          <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 4 }}>
            /{CYCLE_LABELS[sub.billing_cycle] ?? sub.billing_cycle}
          </Text>
          {sub.billing_cycle !== 'monthly' && (
            <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginTop: 8 }}>
              {formatCurrency(monthlyCost)}/mes equivalentes
            </Text>
          )}
          <View style={{
            marginTop: 12,
            backgroundColor: statusColor + '26',
            paddingHorizontal: 16,
            paddingVertical: 5,
            borderRadius: 999,
          }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: statusColor }}>{statusLabel}</Text>
          </View>
        </Card>

        {/* Details */}
        <Card style={{ marginTop: 16 }}>
          <Row label="Próxima renovación" value={formatDate(sub.next_renewal_date)} />
          <Row label="Cuenta" value={sub.account?.name ?? '—'} />
          <Row label="Recordatorio" value={sub.notify_days_before === null ? 'Sin recordatorio' : sub.notify_days_before === 0 ? 'El mismo día' : `${sub.notify_days_before} días antes`} last />
        </Card>

        {/* Monthly/Yearly impact */}
        <Card style={{ marginTop: 16, backgroundColor: colors.surfaceSecondary }}>
          <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.textPrimary, marginBottom: 12 }}>
            Impacto mensual
          </Text>
          <Row label="Este mes" value={formatCurrency(monthlyCost)} />
          <Row label="Este año" value={formatCurrency(monthlyCost * 12)} last />
        </Card>

        {/* Actions */}
        <View style={{ marginTop: 24, gap: 10 }}>
          {sub.status !== 'cancelled' && (
            <ActionButton
              icon="cash-outline"
              label="Registrar pago"
              color={colors.income}
              loading={actionLoading === 'payment'}
              onPress={handleRegisterPayment}
            />
          )}
          <ActionButton
            icon="create-outline"
            label="Editar"
            color={colors.primary}
            loading={actionLoading === 'edit'}
            onPress={handleEdit}
          />
          {sub.status !== 'cancelled' && (
            <ActionButton
              icon={sub.status === 'paused' ? 'play-outline' : 'pause-outline'}
              label={sub.status === 'paused' ? 'Reactivar' : 'Pausar'}
              color={colors.transfer}
              loading={actionLoading === 'pause'}
              onPress={handleTogglePause}
            />
          )}
          {sub.status === 'active' && (
            <ActionButton
              icon="close-outline"
              label="Cancelar suscripción"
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
