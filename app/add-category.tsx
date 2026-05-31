import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Category } from '@/types/database';
import { colors, fonts } from '@/constants/theme';

type CategoryType = 'expense' | 'income' | 'both';

const TYPES: { label: string; value: CategoryType }[] = [
  { label: 'Gasto', value: 'expense' },
  { label: 'Ingreso', value: 'income' },
  { label: 'Ambas', value: 'both' },
];

const ICONS = [
  'home', 'cart', 'restaurant', 'car', 'bus', 'airplane', 'game-controller', 'fitness',
  'medkit', 'medical', 'shirt', 'school', 'book', 'laptop', 'phone-portrait', 'tv',
  'musical-notes', 'film', 'paw', 'gift', 'hammer', 'shield', 'card', 'cash',
  'wallet', 'business', 'briefcase', 'trending-up', 'return-up-back', 'refresh',
  'cloud', 'sparkles', 'ellipsis-horizontal', 'pricetag', 'bag', 'beer',
];

const PALETTE = [
  '#3B82F6', '#34C759', '#FF9F0A', '#FF453A', '#AF52DE', '#FF2D55',
  '#30D158', '#64D2FF', '#5E5CE6', '#8E8E93', '#636366', '#F97316',
];

export default function AddCategoryScreen() {
  const { id, type: typeParam } = useLocalSearchParams<{ id?: string; type?: string }>();
  const isEditing = !!id;
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(typeParam === 'income' || typeParam === 'both' ? typeParam : 'expense');
  const [parentId, setParentId] = useState<string | null>(null);
  const [icon, setIcon] = useState('pricetag');
  const [color, setColor] = useState('#3B82F6');
  const [customColor, setCustomColor] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);

  useEffect(() => {
    fetchCategories();
    if (isEditing) fetchCategory();
  }, []);

  const fetchCategories = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from('categories').select('*').eq('user_id', user.id).order('name');
    setCategories(data ?? []);
  };

  const fetchCategory = async () => {
    if (!id) return;
    const { data, error } = await supabase.from('categories').select('*').eq('id', id).single();
    if (error) Alert.alert('Error', error.message);
    if (data) {
      setName(data.name);
      setType(data.type);
      setParentId(data.parent_id);
      setIcon(data.icon ?? 'pricetag');
      setColor(data.color ?? '#3B82F6');
      setCustomColor(data.color ?? '');
    }
    setLoading(false);
  };

  const parentOptions = useMemo(() => {
    return categories.filter((cat) => cat.type === type && cat.id !== id && cat.parent_id !== id);
  }, [categories, type, id]);

  const normalizeColor = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return color;
    return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  };

  const handleSave = async () => {
    if (!name.trim()) { Alert.alert('Error', 'Introduce un nombre'); return; }
    const finalColor = normalizeColor(customColor || color);
    if (!/^#[0-9A-Fa-f]{6}$/.test(finalColor)) { Alert.alert('Error', 'Introduce un color HEX válido'); return; }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const payload = {
      user_id: user.id,
      name: name.trim(),
      type,
      parent_id: parentId,
      icon,
      color: finalColor,
    };

    const { error } = isEditing && id
      ? await supabase.from('categories').update(payload).eq('id', id)
      : await supabase.from('categories').insert(payload);

    setSaving(false);
    if (error) { Alert.alert('Error', error.message); return; }
    router.back();
  };

  if (loading) {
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
          <Text style={{ flex: 1, fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary }}>
            {isEditing ? 'Editar categoría' : 'Nueva categoría'}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', paddingVertical: 24 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: color + '26', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon as any} size={32} color={color} />
          </View>
        </View>

        <Label>Nombre</Label>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ej: Supermercado"
          placeholderTextColor={colors.textTertiary}
          style={inputStyle}
        />

        <Label>Tipo</Label>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
          {TYPES.map((item) => {
            const active = type === item.value;
            return (
              <TouchableOpacity key={item.value} onPress={() => { setType(item.value); setParentId(null); }} style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: active ? colors.primary : colors.surface, alignItems: 'center' }}>
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: active ? '#FFFFFF' : colors.textSecondary }}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Label>Categoría padre</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }} contentContainerStyle={{ gap: 8 }}>
          <Chip label="Sin padre" active={!parentId} onPress={() => setParentId(null)} />
          {parentOptions.map((cat) => <Chip key={cat.id} label={cat.name} active={parentId === cat.id} onPress={() => setParentId(cat.id)} />)}
        </ScrollView>

        <Label>Icono</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {ICONS.map((item) => {
            const active = icon === item;
            return (
              <TouchableOpacity key={item} onPress={() => setIcon(item)} style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: active ? color : colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={item as any} size={19} color={active ? '#FFFFFF' : colors.textSecondary} />
              </TouchableOpacity>
            );
          })}
        </View>

        <Label>Color</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          {PALETTE.map((item) => (
            <TouchableOpacity key={item} onPress={() => { setColor(item); setCustomColor(item); }} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: item, borderWidth: color === item ? 3 : 0, borderColor: '#FFFFFF' }} />
          ))}
        </View>
        <TextInput
          value={customColor}
          onChangeText={(value) => { setCustomColor(value); if (/^#?[0-9A-Fa-f]{6}$/.test(value.trim())) setColor(normalizeColor(value)); }}
          placeholder="#3B82F6"
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="characters"
          style={inputStyle}
        />
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 12 }}>
        <TouchableOpacity onPress={handleSave} disabled={saving} activeOpacity={0.8} style={{ backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', opacity: saving ? 0.6 : 1 }}>
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
            {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear categoría'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>{children}</Text>;
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: active ? colors.primary : colors.surface }}>
      <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: active ? '#FFFFFF' : colors.textSecondary }}>{label}</Text>
    </TouchableOpacity>
  );
}

const inputStyle = {
  backgroundColor: colors.surface,
  borderRadius: 12,
  paddingHorizontal: 16,
  paddingVertical: 14,
  fontSize: 15,
  fontFamily: fonts.regular,
  color: colors.textPrimary,
  marginBottom: 20,
};
