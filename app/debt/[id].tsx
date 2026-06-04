import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, TextInput, Modal, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Debt } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/utils/formatters';

const DIRECTION_CONFIG: Record<string, { icon: keyof typeof Ionicons.glyphMap; label: string; color: string; bg: string }> = {
  i_owe: { icon: 'arrow-up', label: 'Le debes', color: colors.expense, bg: colors.expenseLight },
  they_owe: { icon: 'arrow-down', label: 'Te debe', color: colors.income, bg: colors.incomeLight },
};

const STATUS_CONFIG: Record<string, { bg: string; text: string; label: string }> = {
  pending: { bg: colors.transferLight, text: colors.transfer, label: 'Pendiente' },
  partial: { bg: colors.primaryLight, text: colors.primary, label: 'Parcial' },
  settled: { bg: colors.incomeLight, text: colors.income, label: 'Saldada' },
};

export default function DebtDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [debt, setDebt] = useState<Debt | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');

  const fetchDebt = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('debts').select('*').eq('id', id).single();
    setDebt(data);
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => {
    if (id) fetchDebt();
  }, [fetchDebt]));

  if (!debt) return null;

  const dirCfg = DIRECTION_CONFIG[debt.direction];
  const statusCfg = STATUS_CONFIG[debt.status] ?? STATUS_CONFIG.pending;
  const paid = Number(debt.total_amount) - Number(debt.pending_amount);
  const progressPct = Math.min((paid / Number(debt.total_amount)) * 100, 100);

  const handleRegisterPayment = async () => {
    const amount = parseFloat(paymentAmount);
    if (!paymentAmount || isNaN(amount) || amount <= 0) {
      Alert.alert('Error', 'Introduce un importe válido');
      return;
    }
    if (amount > Number(debt.pending_amount)) {
      Alert.alert('Error', 'El pago no puede superar el pendiente');
      return;
    }

    const newPending = Number(debt.pending_amount) - amount;
    let newStatus: string;
    if (newPending <= 0) newStatus = 'settled';
    else if (newPending < Number(debt.total_amount)) newStatus = 'partial';
    else newStatus = 'pending';

    const { error } = await supabase
      .from('debts')
      .update({ pending_amount: newPending, status: newStatus })
      .eq('id', debt.id);

    if (error) { Alert.alert('Error', error.message); return; }

    setShowPaymentModal(false);
    setPaymentAmount('');
    fetchDebt();
  };

  const handleMarkSettled = () => {
    Alert.alert('Marcar saldada', `¿Marcar "${debt.contact_name}" como saldada?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Saldar',
        onPress: async () => {
          await supabase.from('debts').update({ pending_amount: 0, status: 'settled' }).eq('id', debt.id);
          fetchDebt();
        },
      },
    ]);
  };

  const handleDelete = () => {
    Alert.alert('Eliminar', `¿Eliminar la deuda con "${debt.contact_name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('debts').delete().eq('id', debt.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {debt.contact_name}
          </Text>
          <TouchableOpacity onPress={() => router.push(`/add-debt?id=${debt.id}`)} style={{ padding: 4 }} hitSlop={10}>
            <Ionicons name="create-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', paddingVertical: 24 }}>
          <View style={{
            width: 64, height: 64, borderRadius: 32,
            backgroundColor: dirCfg.bg,
            alignItems: 'center', justifyContent: 'center', marginBottom: 12,
          }}>
            <Ionicons name={dirCfg.icon} size={28} color={dirCfg.color} />
          </View>
          <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: dirCfg.color, marginBottom: 8 }}>
            {dirCfg.label}
          </Text>
          <Text style={{ fontSize: 36, fontFamily: fonts.bold, color: dirCfg.color }}>
            {formatCurrency(Number(debt.pending_amount))}
          </Text>
          <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 4 }}>
            pendiente de {formatCurrency(Number(debt.total_amount))}
          </Text>
          <View style={{ marginTop: 12 }}>
            <View style={{
              paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999,
              backgroundColor: statusCfg.bg,
            }}>
              <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: statusCfg.text }}>{statusCfg.label}</Text>
            </View>
          </View>
        </View>

        <View style={{ marginBottom: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>Pagado</Text>
            <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: colors.textSecondary }}>
              {formatCurrency(paid)} ({Math.round(progressPct)}%)
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}>
            <View style={{
              width: `${progressPct}%`, height: '100%',
              backgroundColor: dirCfg.color,
              borderRadius: 3,
            }} />
          </View>
        </View>

        <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 24, gap: 14 }}>
          <InfoRow icon="person-outline" label="Contacto" value={debt.contact_name} />
          <InfoRow icon="trending-up" label="Importe total" value={formatCurrency(Number(debt.total_amount))} />
          <InfoRow icon="hourglass-outline" label="Pendiente" value={formatCurrency(Number(debt.pending_amount))} />
          <InfoRow icon="checkmark-circle-outline" label="Pagado" value={formatCurrency(paid)} />
          {debt.due_date && <InfoRow icon="calendar-outline" label="Vence" value={formatDate(debt.due_date)} />}
          {debt.description && <InfoRow icon="document-text-outline" label="Notas" value={debt.description} />}
        </View>

        {debt.status !== 'settled' && (
          <>
            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                backgroundColor: colors.primary, borderRadius: 14,
                paddingVertical: 16, marginBottom: 12,
              }}
              onPress={() => setShowPaymentModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="cash-outline" size={20} color="#FFFFFF" />
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>Registrar pago</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                backgroundColor: colors.incomeLight, borderRadius: 14,
                paddingVertical: 16, marginBottom: 12,
              }}
              onPress={handleMarkSettled}
              activeOpacity={0.8}
            >
              <Ionicons name="checkmark-done-outline" size={20} color={colors.income} />
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.income }}>Marcar saldada</Text>
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity
          style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
            backgroundColor: colors.expenseLight, borderRadius: 14,
            paddingVertical: 16,
          }}
          onPress={handleDelete}
          activeOpacity={0.8}
        >
          <Ionicons name="trash-outline" size={20} color={colors.expense} />
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.expense }}>Eliminar</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={showPaymentModal} transparent animationType="slide" onRequestClose={() => setShowPaymentModal(false)}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={() => setShowPaymentModal(false)}>
          <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 24 }} onPress={() => {}}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 20 }} />
            <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 20 }}>
              Registrar pago
            </Text>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, marginBottom: 4 }}>
              Pendiente actual: {formatCurrency(Number(debt.pending_amount))}
            </Text>
            <TextInput
              style={{
                backgroundColor: colors.surfaceElevated, borderRadius: 12,
                paddingHorizontal: 16, paddingVertical: 14,
                fontSize: 24, fontFamily: fonts.bold, color: colors.textPrimary, textAlign: 'center',
                marginBottom: 20,
              }}
              placeholder="0"
              value={paymentAmount}
              onChangeText={setPaymentAmount}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textTertiary}
              autoFocus
            />
            <TouchableOpacity
              style={{
                backgroundColor: colors.primary, borderRadius: 14,
                paddingVertical: 16, alignItems: 'center',
              }}
              onPress={handleRegisterPayment}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>Confirmar pago</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ionicons name={icon} size={18} color={colors.textTertiary} />
      <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, width: 80 }}>{label}</Text>
      <Text style={{ flex: 1, fontSize: 15, fontFamily: fonts.medium, color: colors.textPrimary }}>{value}</Text>
    </View>
  );
}
