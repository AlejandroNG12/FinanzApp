import { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, KeyboardAvoidingView, Platform, ActivityIndicator, Modal, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Budget, Category } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { getCurrentMonthRange, formatMonth } from '@/utils/formatters';

export default function AddBudgetScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = !!id;
  const insets = useSafeAreaInsets();
  const { month, year } = getCurrentMonthRange();

  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);

  const selectedCategory = categories.find((cat) => cat.id === categoryId);
  const categoryQuery = categorySearch.trim().toLowerCase();
  const categoryParents = categories.filter((cat) => !cat.parent_id);
  const categoryOrphans = categories.filter((cat) => cat.parent_id && !categories.some((parent) => parent.id === cat.parent_id));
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
    loadData();
  }, [id]);

  useEffect(() => {
    if (!showCategoryPicker || !selectedCategory?.parent_id) return;
    setExpandedCategoryIds((current) => current.includes(selectedCategory.parent_id!) ? current : [...current, selectedCategory.parent_id!]);
  }, [showCategoryPicker, selectedCategory?.parent_id]);

  const loadData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const [{ data: categoryData }, { data: budgetData }] = await Promise.all([
      supabase.from('categories').select('*').eq('user_id', user.id).in('type', ['expense', 'both']).order('name'),
      isEditing && id ? supabase.from('budgets').select('*, category:categories(*)').eq('id', id).single() : Promise.resolve({ data: null }),
    ]);

    setCategories(categoryData ?? []);
    if (budgetData) {
      const budget = budgetData as Budget;
      setAmount(String(budget.amount));
      setCategoryId(budget.category_id);
    } else if (categoryData && categoryData.length > 0) {
      setCategoryId(categoryData[0].id);
    }
    setLoading(false);
  };

  const handleSave = async () => {
    const numAmount = parseFloat(amount);
    if (!categoryId) { Alert.alert('Error', 'Selecciona una categoría'); return; }
    if (!amount || isNaN(numAmount) || numAmount <= 0) { Alert.alert('Error', 'Introduce un importe válido'); return; }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const payload = {
      user_id: user.id,
      category_id: categoryId,
      amount: numAmount,
      month,
      year,
    };

    const { error } = isEditing && id
      ? await supabase.from('budgets').update(payload).eq('id', id)
      : await supabase.from('budgets').upsert(payload, { onConflict: 'user_id,category_id,month,year' });

    setSaving(false);
    if (error) { Alert.alert('Error', error.message); return; }
    router.back();
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={colors.primary} size="large" />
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
            {isEditing ? 'Editar presupuesto' : 'Nuevo presupuesto'}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', paddingVertical: 30 }}>
          <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textTertiary, marginBottom: 8, textTransform: 'capitalize' }}>{formatMonth(month, year)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 42, fontFamily: fonts.bold, color: colors.primary }}>€</Text>
            <TextInput
              style={{ fontSize: 48, fontFamily: fonts.bold, color: colors.primary, minWidth: 90, textAlign: 'center', paddingVertical: 0 }}
              placeholder="0"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textTertiary}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary }}>Categoría</Text>
          <TouchableOpacity onPress={() => router.push('/add-category?type=expense')} activeOpacity={0.7}>
            <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: colors.primary }}>+ Nueva</Text>
          </TouchableOpacity>
        </View>
        {categories.length === 0 ? (
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 18, alignItems: 'center' }}>
            <Ionicons name="pricetag-outline" size={28} color={colors.textTertiary} />
            <Text style={{ color: colors.textTertiary, fontFamily: fonts.regular, fontSize: 14, marginTop: 8, textAlign: 'center' }}>Crea primero una categoría de gasto.</Text>
            <TouchableOpacity onPress={() => router.push('/add-category?type=expense')} style={{ marginTop: 14, backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
              <Text style={{ color: '#FFFFFF', fontFamily: fonts.semibold, fontSize: 13 }}>Crear categoría</Text>
            </TouchableOpacity>
          </View>
        ) : (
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
        )}
      </ScrollView>

      <Modal visible={showCategoryPicker} transparent animationType="fade" onRequestClose={() => setShowCategoryPicker(false)}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' }} onPress={() => setShowCategoryPicker(false)}>
          <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 20, maxHeight: '82%' }} onPress={() => {}}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 18 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ flex: 1, fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary }}>Selecciona categoría</Text>
              <TouchableOpacity onPress={() => { setShowCategoryPicker(false); router.push('/add-category?type=expense'); }} activeOpacity={0.7}>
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
                const children = categories.filter((cat) => cat.parent_id === parent.id);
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

      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 12 }}>
        <TouchableOpacity onPress={handleSave} disabled={saving || categories.length === 0} activeOpacity={0.8} style={{ backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', opacity: saving || categories.length === 0 ? 0.6 : 1 }}>
          <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
            {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear presupuesto'}
          </Text>
        </TouchableOpacity>
      </View>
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
