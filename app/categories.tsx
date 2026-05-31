import { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Modal, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Category } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { EmptyState } from '@/components/ui/EmptyState';

type CategoryType = 'expense' | 'income' | 'both';

const TABS: { label: string; value: CategoryType }[] = [
  { label: 'Gastos', value: 'expense' },
  { label: 'Ingresos', value: 'income' },
  { label: 'Ambas', value: 'both' },
];

const TAB_LABELS: Record<CategoryType, string> = {
  expense: 'gasto',
  income: 'ingreso',
  both: 'ambas',
};

export default function CategoriesScreen() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<CategoryType>('expense');
  const [replaceTarget, setReplaceTarget] = useState<Category | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => { fetchCategories(); }, []);

  const fetchCategories = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('user_id', user.id)
      .order('name', { ascending: true });

    if (error) Alert.alert('Error', error.message);
    setCategories(data ?? []);
    setLoading(false);
  };

  const visibleCategories = categories.filter((cat) => cat.type === activeTab);
  const parents = visibleCategories.filter((cat) => !cat.parent_id);
  const orphans = visibleCategories.filter((cat) => cat.parent_id && !categories.some((parent) => parent.id === cat.parent_id));

  const replacementCandidates = useMemo(() => {
    if (!replaceTarget) return [];
    const directChildren = categories.filter((cat) => cat.parent_id === replaceTarget.id).map((cat) => cat.id);
    return categories.filter((cat) => cat.id !== replaceTarget.id && !directChildren.includes(cat.id));
  }, [categories, replaceTarget]);

  const getUsageCounts = async (category: Category) => {
    const [transactions, subscriptions, budgets, children] = await Promise.all([
      supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', category.id),
      supabase.from('subscriptions').select('id', { count: 'exact', head: true }).eq('category_id', category.id),
      supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('category_id', category.id),
      supabase.from('categories').select('id', { count: 'exact', head: true }).eq('parent_id', category.id),
    ]);

    return {
      transactions: transactions.count ?? 0,
      subscriptions: subscriptions.count ?? 0,
      budgets: budgets.count ?? 0,
      children: children.count ?? 0,
    };
  };

  const askDeleteCategory = async (category: Category) => {
    const usage = await getUsageCounts(category);
    const hasUsage = usage.transactions + usage.subscriptions + usage.budgets + usage.children > 0;

    if (!hasUsage) {
      Alert.alert('Eliminar categoría', `¿Eliminar "${category.name}"?`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => deleteCategory(category, null) },
      ]);
      return;
    }

    const budgetWarning = usage.budgets > 0 ? '\nLos presupuestos asociados se eliminarán si desvinculas.' : '';
    Alert.alert(
      'Categoría en uso',
      `"${category.name}" está usada en ${usage.transactions} movimientos, ${usage.subscriptions} suscripciones, ${usage.budgets} presupuestos y ${usage.children} subcategorías.${budgetWarning}`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sustituir por otra', onPress: () => setReplaceTarget(category) },
        { text: 'Eliminar y desvincular', style: 'destructive', onPress: () => deleteCategory(category, null) },
      ],
    );
  };

  const deleteCategory = async (category: Category, replacementId: string | null) => {
    setLoading(true);

    if (replacementId) {
      await Promise.all([
        supabase.from('transactions').update({ category_id: replacementId }).eq('category_id', category.id),
        supabase.from('subscriptions').update({ category_id: replacementId }).eq('category_id', category.id),
        supabase.from('budgets').update({ category_id: replacementId }).eq('category_id', category.id),
        supabase.from('categories').update({ parent_id: replacementId }).eq('parent_id', category.id),
      ]);
    } else {
      await Promise.all([
        supabase.from('transactions').update({ category_id: null }).eq('category_id', category.id),
        supabase.from('subscriptions').update({ category_id: null }).eq('category_id', category.id),
        supabase.from('budgets').delete().eq('category_id', category.id),
        supabase.from('categories').update({ parent_id: null }).eq('parent_id', category.id),
      ]);
    }

    const { error } = await supabase.from('categories').delete().eq('id', category.id);
    if (error) Alert.alert('Error', error.message);
    setReplaceTarget(null);
    await fetchCategories();
  };

  const renderCategoryRow = (cat: Category, isChild = false) => (
    <TouchableOpacity
      key={cat.id}
      onPress={() => router.push(`/add-category?id=${cat.id}`)}
      onLongPress={() => askDeleteCategory(cat)}
      activeOpacity={0.75}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: isChild ? 10 : 14,
        paddingHorizontal: isChild ? 12 : 16,
        gap: 12,
      }}
    >
      <View style={{
        width: isChild ? 34 : 42,
        height: isChild ? 34 : 42,
        borderRadius: isChild ? 17 : 21,
        backgroundColor: (cat.color ?? colors.primary) + '26',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <Ionicons name={(cat.icon as any) ?? 'pricetag'} size={isChild ? 16 : 19} color={cat.color ?? colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: isChild ? 14 : 16, fontFamily: isChild ? fonts.medium : fonts.semibold, color: colors.textPrimary }}>
          {cat.name}
        </Text>
        {!isChild && (
          <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
            {categories.filter((child) => child.parent_id === cat.id).length} subcategorías
          </Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.textTertiary} />
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Categorías
          </Text>
          <TouchableOpacity
            onPress={() => router.push(`/add-category?type=${activeTab}`)}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}
            activeOpacity={0.75}
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ flexDirection: 'row', paddingHorizontal: 20, gap: 8, marginBottom: 12 }}>
        {TABS.map((tab) => {
          const active = activeTab === tab.value;
          return (
            <TouchableOpacity
              key={tab.value}
              onPress={() => setActiveTab(tab.value)}
              activeOpacity={0.75}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 999, backgroundColor: active ? colors.primary : colors.surface, alignItems: 'center' }}
            >
              <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: active ? '#FFFFFF' : colors.textSecondary }}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : visibleCategories.length === 0 ? (
        <EmptyState
          icon="pricetag-outline"
          message={`Sin categorías de ${TAB_LABELS[activeTab]}`}
          actionLabel="Añadir categoría"
          onAction={() => router.push(`/add-category?type=${activeTab}`)}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 80 }} showsVerticalScrollIndicator={false}>
          {parents.map((parent) => {
            const children = visibleCategories.filter((cat) => cat.parent_id === parent.id);
            return (
              <View key={parent.id} style={{ backgroundColor: colors.surface, borderRadius: 18, marginBottom: 12, overflow: 'hidden' }}>
                {renderCategoryRow(parent)}
                {children.length > 0 && <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 70 }} />}
                {children.map((child, index) => (
                  <View key={child.id}>
                    {renderCategoryRow(child, true)}
                    {index < children.length - 1 && <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 58 }} />}
                  </View>
                ))}
              </View>
            );
          })}

          {orphans.length > 0 && (
            <View style={{ backgroundColor: colors.surface, borderRadius: 18, marginBottom: 12, overflow: 'hidden' }}>
              <Text style={{ padding: 16, paddingBottom: 4, fontSize: 13, fontFamily: fonts.semibold, color: colors.textTertiary }}>
                Sin grupo
              </Text>
              {orphans.map((cat) => renderCategoryRow(cat, true))}
            </View>
          )}
        </ScrollView>
      )}

      <Modal visible={!!replaceTarget} transparent animationType="fade" onRequestClose={() => setReplaceTarget(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }} onPress={() => setReplaceTarget(null)}>
          <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 24 }} onPress={() => {}}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceElevated, alignSelf: 'center', marginBottom: 18 }} />
            <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary, marginBottom: 6 }}>
              Sustituir categoría
            </Text>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textTertiary, marginBottom: 16 }}>
              Elige una categoría destino para mover sus datos antes de eliminarla.
            </Text>
            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
              {replacementCandidates.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => replaceTarget && deleteCategory(replaceTarget, cat.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: (cat.color ?? colors.primary) + '26', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={(cat.icon as any) ?? 'pricetag'} size={16} color={cat.color ?? colors.primary} />
                  </View>
                  <Text style={{ flex: 1, fontSize: 15, fontFamily: fonts.medium, color: colors.textPrimary }}>{cat.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
