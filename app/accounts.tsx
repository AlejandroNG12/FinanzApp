import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Account } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency } from '@/utils/formatters';
import { EmptyState } from '@/components/ui/EmptyState';
import { AccountPreviewCard } from '@/components/accounts/AccountPreviewCard';

export default function AccountsScreen() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [hideBalances, setHideBalances] = useState(false);
  const insets = useSafeAreaInsets();

  const fetchAccounts = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('accounts')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    setAccounts(data ?? []);
    setLoading(false);
  };

  const deleteAccount = (account: Account) => {
    Alert.alert('Eliminar billetera', `¿Eliminar "${account.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('accounts').delete().eq('id', account.id);
          fetchAccounts();
        },
      },
    ]);
  };

  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);

  useEffect(() => { fetchAccounts(); }, []);

  const renderBalance = (amount: number) => hideBalances ? '******' : formatCurrency(amount);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View style={{
        backgroundColor: colors.surface,
        paddingTop: insets.top + 8,
        paddingBottom: 20,
        paddingHorizontal: 20,
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Billeteras
          </Text>
          <TouchableOpacity
            onPress={() => setHideBalances(!hideBalances)}
            style={{ marginRight: 16, padding: 4 }}
            hitSlop={10}
          >
            <Ionicons name={hideBalances ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={{ marginRight: 16, padding: 4 }} hitSlop={10}>
            <Ionicons name="swap-vertical-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              width: 36, height: 36, borderRadius: 18,
              backgroundColor: colors.primary,
              alignItems: 'center', justifyContent: 'center',
            }}
            onPress={() => router.push('/add-account')}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textSecondary, marginLeft: 40 }}>
          Balance: {renderBalance(totalBalance)}
        </Text>
      </View>

      {accounts.length === 0 && !loading ? (
        <EmptyState
          icon="wallet-outline"
          message="Sin billeteras"
          actionLabel="Crear primera billetera"
          onAction={() => router.push('/add-account')}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchAccounts} tintColor={colors.textSecondary} />}
        >
          <View style={{ paddingHorizontal: 12, marginTop: 16 }}>
            {accounts.map((item, index) => {
              const color = item.color ?? colors.primary;

              return (
                <View
                  key={item.id}
                  style={{
                    marginTop: index === 0 ? 0 : -10,
                    zIndex: accounts.length - index,
                  }}
                >
                  <AccountPreviewCard
                    name={item.name}
                    type={item.type}
                    balance={Number(item.balance)}
                    color={color}
                    currency={item.currency}
                    hideBalance={hideBalances}
                    onLongPress={() => deleteAccount(item)}
                    onPress={() => router.push(`/add-account?id=${item.id}`)}
                  />
                </View>
              );
            })}

            {/* Añadir billetera */}
            <View
              style={{
                marginTop: accounts.length > 0 ? -10 : 0,
                zIndex: 0,
              }}
            >
              {/* Sombra 3D trasera */}
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  left: 0,
                  right: 0,
                  bottom: -6,
                  borderRadius: 24,
                  backgroundColor: colors.primary,
                  borderWidth: 1,
                  borderColor: colors.primary,
                }}
              />
              <TouchableOpacity
                style={{
                  borderRadius: 24,
                  overflow: 'hidden',
                  backgroundColor: colors.primary,
                  borderWidth: 1,
                  borderColor: colors.primary + '25',
                  boxShadow: '0 12px 28px rgba(0,0,0,0.42)',
                }}
                activeOpacity={0.8}
                onPress={() => router.push('/add-account')}
              >
                <View style={{ backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 }}>
                  <View style={{
                    width: 48, height: 48, borderRadius: 24,
                    backgroundColor: colors.primaryLight,
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Ionicons name="add" size={24} color={colors.primary} />
                  </View>
                  <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.primary }}>
                    Añadir billetera
                  </Text>
                </View>
                <View style={{ height: 4 }} />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}
