import { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/constants/theme';
import { AccountType } from '@/types/database';
import { AccountPreviewCard } from '@/components/accounts/AccountPreviewCard';

const ACCOUNT_TYPES: { key: AccountType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'bank', label: 'Banco', icon: 'business-outline' },
  { key: 'card', label: 'Tarjeta', icon: 'card-outline' },
  { key: 'cash', label: 'Efectivo', icon: 'cash-outline' },
  { key: 'investment', label: 'Inversión', icon: 'trending-up-outline' },
];

const COLOR_OPTIONS = [
  '#3B82F6', '#34C759', '#FF453A', '#FF9F0A',
  '#AF52DE', '#FF2D55', '#30D158', '#5E5CE6',
  '#64D2FF', '#FFD60A', '#0A84FF', '#8E8E93',
];

export default function AddAccountScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = !!id;
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [balance, setBalance] = useState('');
  const [color, setColor] = useState(COLOR_OPTIONS[0]);
  const [saving, setSaving] = useState(false);
  const previewBalance = parseFloat(balance) || 0;

  useEffect(() => {
    if (id) loadAccount();
  }, [id]);

  const loadAccount = async () => {
    const { data } = await supabase.from('accounts').select('*').eq('id', id).single();
    if (data) {
      setName(data.name);
      setType(data.type);
      setBalance(String(data.balance));
      setColor(data.color ?? COLOR_OPTIONS[0]);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'El nombre es obligatorio');
      return;
    }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const payload = {
      name: name.trim(),
      type,
      balance: parseFloat(balance) || 0,
      color,
      currency: 'EUR',
    };

    const { error } = isEditing
      ? await supabase.from('accounts').update(payload).eq('id', id)
      : await supabase.from('accounts').insert({ ...payload, user_id: user.id });

    setSaving(false);
    if (error) {
      Alert.alert('Error', error.message);
    } else {
      router.back();
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Header */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {isEditing ? 'Editar billetera' : 'Nueva billetera'}
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ marginTop: 16, marginBottom: 26 }}>
          <AccountPreviewCard
            name={name.trim() || 'Nombre de billetera'}
            type={type}
            balance={previewBalance}
            color={color}
            currency="EUR"
          />
        </View>

        {/* Name */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>
          Nombre
        </Text>
        <TextInput
          style={{
            backgroundColor: colors.surface,
            borderRadius: 12,
            paddingHorizontal: 16,
            paddingVertical: 14,
            fontSize: 15,
            fontFamily: fonts.regular,
            color: colors.textPrimary,
            marginBottom: 20,
          }}
          placeholder="Ej: Santander, N26, Efectivo"
          value={name}
          onChangeText={setName}
          placeholderTextColor={colors.textTertiary}
        />

        {/* Type */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>
          Tipo
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
          {ACCOUNT_TYPES.map((t) => {
            const isActive = type === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 14,
                  borderRadius: 12,
                  backgroundColor: isActive ? colors.primary : colors.surface,
                }}
                onPress={() => setType(t.key)}
                activeOpacity={0.7}
              >
                <Ionicons name={t.icon} size={20} color={isActive ? '#FFFFFF' : colors.textSecondary} />
                <Text style={{
                  fontSize: 11,
                  fontFamily: fonts.medium,
                  color: isActive ? '#FFFFFF' : colors.textSecondary,
                  marginTop: 4,
                }}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Balance */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>
          {isEditing ? 'Saldo actual' : 'Saldo inicial'}
        </Text>
        <TextInput
          style={{
            backgroundColor: colors.surface,
            borderRadius: 12,
            paddingHorizontal: 16,
            paddingVertical: 14,
            fontSize: 15,
            fontFamily: fonts.regular,
            color: colors.textPrimary,
            marginBottom: 20,
          }}
          placeholder="0.00"
          value={balance}
          onChangeText={setBalance}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.textTertiary}
        />

        {/* Color */}
        <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 12 }}>
          Color
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 32 }}>
          {COLOR_OPTIONS.map((c) => (
            <TouchableOpacity
              key={c}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: c,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: color === c ? 3 : 0,
                borderColor: '#FFFFFF',
              }}
              onPress={() => setColor(c)}
            >
              {color === c && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Save button */}
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 12 }}>
        <TouchableOpacity
          style={{
            backgroundColor: colors.primary,
            borderRadius: 14,
            paddingVertical: 16,
            alignItems: 'center',
            opacity: saving ? 0.6 : 1,
          }}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.8}
        >
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
            {saving ? 'Guardando...' : isEditing ? 'Actualizar billetera' : 'Crear billetera'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
