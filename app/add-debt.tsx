import { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { DebtDirection } from '@/types/database';
import { colors, fonts } from '@/constants/theme';

export default function AddDebtScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = !!id;
  const insets = useSafeAreaInsets();

  const [direction, setDirection] = useState<DebtDirection>('i_owe');
  const [contactName, setContactName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [pendingAmount, setPendingAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(isEditing);
  const [userEditedPending, setUserEditedPending] = useState(false);

  useEffect(() => {
    if (isEditing) fetchDebt();
  }, []);

  useEffect(() => {
    if (!isEditing && totalAmount && !userEditedPending) {
      setPendingAmount(totalAmount);
    }
  }, [totalAmount, isEditing]);

  const fetchDebt = async () => {
    if (!id) return;
    const { data } = await supabase.from('debts').select('*').eq('id', id).single();
    if (data) {
      setDirection(data.direction);
      setContactName(data.contact_name);
      setTotalAmount(String(Number(data.total_amount)));
      setPendingAmount(String(Number(data.pending_amount)));
      setDueDate(data.due_date ?? '');
      setDescription(data.description ?? '');
    }
    setLoadingEdit(false);
  };

  const handleSave = async () => {
    if (!contactName.trim()) { Alert.alert('Error', 'Introduce un nombre o entidad'); return; }
    const total = parseFloat(totalAmount);
    if (!totalAmount || isNaN(total) || total <= 0) { Alert.alert('Error', 'Introduce un importe total válido'); return; }
    const pending = parseFloat(pendingAmount);
    if (!pendingAmount || isNaN(pending) || pending < 0) { Alert.alert('Error', 'Introduce un importe pendiente válido'); return; }

    let status: string;
    if (pending <= 0) status = 'settled';
    else if (pending < total) status = 'partial';
    else status = 'pending';

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const payload = {
      direction,
      contact_name: contactName.trim(),
      total_amount: total,
      pending_amount: pending,
      due_date: dueDate || null,
      description: description.trim() || null,
      status,
    };

    if (isEditing) {
      const { error } = await supabase.from('debts').update(payload).eq('id', id);
      if (error) { Alert.alert('Error', error.message); setSaving(false); return; }
    } else {
      const { error } = await supabase.from('debts').insert({ ...payload, user_id: user.id });
      if (error) { Alert.alert('Error', error.message); setSaving(false); return; }
    }

    setSaving(false);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {isEditing ? 'Editar deuda' : 'Nueva deuda'}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 10 }}>Tipo</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 24 }}>
          {([
            { value: 'i_owe' as DebtDirection, label: 'Le debo', icon: 'arrow-up' },
            { value: 'they_owe' as DebtDirection, label: 'Me debe', icon: 'arrow-down' },
          ]).map((opt) => {
            const active = direction === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={{
                  flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                  paddingVertical: 14, borderRadius: 12,
                  backgroundColor: active ? (opt.value === 'i_owe' ? colors.expenseLight : colors.incomeLight) : colors.surface,
                  borderWidth: 1,
                  borderColor: active ? (opt.value === 'i_owe' ? colors.expense : colors.income) : colors.border,
                }}
                onPress={() => setDirection(opt.value)}
                activeOpacity={0.7}
              >
                <Ionicons name={opt.icon as any} size={18} color={active ? (opt.value === 'i_owe' ? colors.expense : colors.income) : colors.textTertiary} />
                <Text style={{
                  fontSize: 14, fontFamily: fonts.semibold,
                  color: active ? (opt.value === 'i_owe' ? colors.expense : colors.income) : colors.textSecondary,
                }}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Persona o entidad</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary, marginBottom: 20,
          }}
          placeholder="Ej: Juan, Banco, Casero..."
          value={contactName}
          onChangeText={setContactName}
          placeholderTextColor={colors.textTertiary}
        />

        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 20 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Importe total</Text>
            <TextInput
              style={{
                backgroundColor: colors.surface, borderRadius: 12,
                paddingHorizontal: 16, paddingVertical: 14,
                fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary,
              }}
              placeholder="0"
              value={totalAmount}
              onChangeText={setTotalAmount}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textTertiary}
              editable={!isEditing}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Pendiente</Text>
            <TextInput
              style={{
                backgroundColor: colors.surface, borderRadius: 12,
                paddingHorizontal: 16, paddingVertical: 14,
                fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary,
              }}
              placeholder="0"
              value={pendingAmount}
              onChangeText={(text) => { setUserEditedPending(true); setPendingAmount(text); }}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textTertiary}
            />
          </View>
        </View>

        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Fecha límite (opcional)</Text>
        <View style={{
          flexDirection: 'row', alignItems: 'center',
          backgroundColor: colors.surface, borderRadius: 12,
          paddingHorizontal: 16, paddingVertical: 14, marginBottom: 20,
        }}>
          <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} style={{ marginRight: 10 }} />
          <TextInput
            style={{ flex: 1, fontSize: 15, fontFamily: fonts.regular, color: dueDate ? colors.textPrimary : colors.textTertiary, padding: 0 }}
            placeholder="AAAA-MM-DD"
            value={dueDate}
            onChangeText={setDueDate}
            placeholderTextColor={colors.textTertiary}
          />
        </View>

        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>Notas (opcional)</Text>
        <TextInput
          style={{
            backgroundColor: colors.surface, borderRadius: 12,
            paddingHorizontal: 16, paddingVertical: 14,
            fontSize: 15, fontFamily: fonts.regular, color: colors.textPrimary,
            marginBottom: 20, minHeight: 80, textAlignVertical: 'top',
          }}
          placeholder="Descripción adicional"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          placeholderTextColor={colors.textTertiary}
        />

        <TouchableOpacity
          style={{
            backgroundColor: colors.primary, borderRadius: 14,
            paddingVertical: 16, alignItems: 'center',
            opacity: saving ? 0.6 : 1,
          }}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.8}
        >
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
            {saving ? 'Guardando...' : (isEditing ? 'Guardar cambios' : 'Añadir deuda')}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
