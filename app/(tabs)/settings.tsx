import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '@/stores/authStore';
import { colors, fonts } from '@/constants/theme';
import { transactionsToCSV, getCurrentMonthRange } from '@/utils/formatters';
import { supabase } from '@/lib/supabase';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

interface MenuItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  trailing?: React.ReactNode;
}

function MenuItem({ icon, label, onPress, destructive = false, trailing }: MenuItemProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 14,
      }}
      activeOpacity={0.6}
    >
      <View style={{
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: destructive ? colors.expenseLight : colors.surfaceElevated,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <Ionicons name={icon} size={17} color={destructive ? colors.expense : colors.textSecondary} />
      </View>
      <Text style={{
        flex: 1,
        fontSize: 15,
        fontFamily: fonts.regular,
        color: destructive ? colors.expense : colors.textPrimary,
      }}>
        {label}
      </Text>
      {trailing ?? <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}
    </TouchableOpacity>
  );
}

function MenuSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 24 }}>
      <Text style={{
        fontSize: 12,
        fontFamily: fonts.semibold,
        color: colors.textTertiary,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 8,
        marginLeft: 4,
      }}>
        {title}
      </Text>
      <View style={{
        backgroundColor: colors.surface,
        borderRadius: 16,
        overflow: 'hidden',
      }}>
        {children}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { user, signOut } = useAuthStore();
  const insets = useSafeAreaInsets();

  const handleExportCSV = async () => {
    try {
      const { month, year, from, to } = getCurrentMonthRange();
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) { Alert.alert('Error', 'No hay sesión activa'); return; }

      const { data: txs } = await supabase
        .from('transactions')
        .select('*, account:accounts(*), category:categories(*)')
        .eq('user_id', authUser.id)
        .gte('date', from)
        .lte('date', to)
        .order('date', { ascending: true });

      const csv = transactionsToCSV(txs ?? []);
      const fileName = `finanzapp-${year}-${String(month).padStart(2, '0')}.csv`;
      const fileUri = FileSystem.documentDirectory + fileName;
      await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(fileUri, { mimeType: 'text/csv', dialogTitle: 'Exportar CSV' });
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo exportar el CSV');
    }
  };

  const handleSignOut = () => {
    Alert.alert('Cerrar sesión', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: signOut },
    ]);
  };

  const initial = user?.email?.[0]?.toUpperCase() ?? '?';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 8 }}>
        <Text style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
          Ajustes
        </Text>
      </View>

      {/* Profile Card */}
      <View style={{ paddingHorizontal: 20, marginBottom: 28, marginTop: 8 }}>
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: 16,
          padding: 16,
          gap: 14,
        }}>
          <View style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: colors.primaryLight,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.primary }}>
              {initial}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>
              {user?.email}
            </Text>
            <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
              Cuenta personal
            </Text>
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20 }}>
        {/* Datos */}
        <MenuSection title="Datos">
          <MenuItem icon="download-outline" label="Exportar CSV del mes" onPress={handleExportCSV} />
          <View style={{ height: 1, backgroundColor: colors.border, marginHorizontal: 16 }} />
          <MenuItem icon="time-outline" label="Histórico de reportes" onPress={() => router.push('/reports')} />
        </MenuSection>

        {/* Configuración */}
        <MenuSection title="Configuración">
          <MenuItem icon="wallet-outline" label="Billeteras" onPress={() => router.push('/accounts')} />
          <View style={{ height: 1, backgroundColor: colors.border, marginHorizontal: 16 }} />
          <MenuItem icon="pie-chart-outline" label="Presupuesto" onPress={() => router.push('/budget')} />
          <View style={{ height: 1, backgroundColor: colors.border, marginHorizontal: 16 }} />
          <MenuItem icon="pricetag-outline" label="Categorías" onPress={() => router.push('/categories')} />
          <View style={{ height: 1, backgroundColor: colors.border, marginHorizontal: 16 }} />
          <MenuItem icon="notifications-outline" label="Notificaciones" onPress={() => router.push('/notifications')} />
          <View style={{ height: 1, backgroundColor: colors.border, marginHorizontal: 16 }} />
          <MenuItem icon="git-compare-outline" label="Deudas y préstamos" onPress={() => router.push('/debts')} />
        </MenuSection>

        {/* Sesión */}
        <MenuSection title="Sesión">
          <MenuItem icon="log-out-outline" label="Cerrar sesión" onPress={handleSignOut} destructive />
        </MenuSection>

        <Text style={{
          fontSize: 12,
          fontFamily: fonts.regular,
          color: colors.textTertiary,
          textAlign: 'center',
          marginTop: 8,
        }}>
          FinanzApp v1.0.0
        </Text>
      </View>
    </ScrollView>
  );
}
