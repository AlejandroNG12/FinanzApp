import { useRef, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/stores/authStore';
import { View, TouchableOpacity, Modal, Text, ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { colors, fonts } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PagerView from 'react-native-pager-view';
import DashboardScreen from './index';
import TransactionsScreen from './transactions';
import SubscriptionsScreen from './subscriptions';
import SettingsScreen from './settings';

const TABS = [
  {
    title: 'Inicio',
    route: '/',
    component: DashboardScreen,
    icon: 'home-outline',
    activeIcon: 'home',
  },
  {
    title: 'Pagos',
    route: '/transactions',
    component: TransactionsScreen,
    icon: 'swap-horizontal-outline',
    activeIcon: 'swap-horizontal',
  },
  {
    title: 'Subs',
    route: '/subscriptions',
    component: SubscriptionsScreen,
    icon: 'refresh-outline',
    activeIcon: 'refresh',
  },
  {
    title: 'Ajustes',
    route: '/settings',
    component: SettingsScreen,
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
] as const;

function AddButton({ onPress, children, ...props }: any) {
  return (
    <View style={[props.style, { alignItems: 'center', justifyContent: 'center' }]}>
      <TouchableOpacity
        style={{
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: -3,
          boxShadow: '0 4px 16px rgba(59, 130, 246, 0.5)',
        }}
        onPress={onPress}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

export default function TabsLayout() {
  const { session, loading } = useAuthStore();
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const insets = useSafeAreaInsets();
  const pagerRef = useRef<PagerView>(null);

  const selectTab = (index: number) => {
    if (index === activeTab) return;

    setActiveTab(index);
    pagerRef.current?.setPage(index);
  };

  const syncRouteFromPager = (index: number) => {
    setActiveTab(index);
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  const handleOption = (type: string) => {
    setActionModalVisible(false);
    setTimeout(() => router.push(`/add-transaction?type=${type}`), 200);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PagerView
        ref={pagerRef}
        style={{ flex: 1 }}
        initialPage={activeTab}
        onPageSelected={(event) => syncRouteFromPager(event.nativeEvent.position)}
      >
        <View key="/" style={{ flex: 1 }}>
          <DashboardScreen onOpenTransactions={() => selectTab(1)} />
        </View>
        {TABS.slice(1).map(({ route, component: Component }) => (
          <View key={route} style={{ flex: 1 }}>
            <Component />
          </View>
        ))}
      </PagerView>

      <View
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          bottom: insets.bottom > 0 ? insets.bottom + 8 : 22,
          height: 70,
          borderRadius: 35,
          backgroundColor: 'transparent',
          overflow: 'hidden',
          boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
        }}
      >
        <View style={StyleSheet.absoluteFill}>
          <View style={{ flex: 1, backgroundColor: 'rgba(28,28,30,0.82)' }}>
            <BlurView
              tint="dark"
              intensity={60}
              style={StyleSheet.absoluteFill}
            />
            <View style={{
              position: 'absolute',
              top: 0, left: 0, right: 0, height: 1,
              backgroundColor: 'rgba(255,255,255,0.08)',
            }} />
          </View>
        </View>

        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 }}>
          {TABS.slice(0, 2).map((tab, index) => {
            const focused = activeTab === index;
            const color = focused ? colors.primary : colors.textTertiary;

            return (
              <TouchableOpacity
                key={tab.route}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
                onPress={() => selectTab(index)}
                activeOpacity={0.75}
              >
                <Ionicons name={focused ? tab.activeIcon : tab.icon} size={22} color={color} />
                <Text style={{ fontSize: 10, fontFamily: fonts.medium, color }}>{tab.title}</Text>
              </TouchableOpacity>
            );
          })}

          <AddButton onPress={() => setActionModalVisible(true)} />

          {TABS.slice(2).map((tab, index) => {
            const tabIndex = index + 2;
            const focused = activeTab === tabIndex;
            const color = focused ? colors.primary : colors.textTertiary;

            return (
              <TouchableOpacity
                key={tab.route}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
                onPress={() => selectTab(tabIndex)}
                activeOpacity={0.75}
              >
                <Ionicons name={focused ? tab.activeIcon : tab.icon} size={22} color={color} />
                <Text style={{ fontSize: 10, fontFamily: fonts.medium, color }}>{tab.title}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

    {/* Bottom sheet modal for new transaction */}
    <Modal
      visible={actionModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setActionModalVisible(false)}
    >
      <Pressable
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }}
        onPress={() => setActionModalVisible(false)}
      >
        <Pressable
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: insets.bottom + 24,
          }}
          onPress={() => {}}
        >
          {/* Handle bar */}
          <View style={{
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.surfaceElevated,
            alignSelf: 'center',
            marginBottom: 20,
          }} />

          <Text style={{
            fontSize: 20,
            fontFamily: fonts.bold,
            color: colors.textPrimary,
            marginBottom: 20,
          }}>
            Nuevo movimiento
          </Text>

          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
              paddingVertical: 16,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
            onPress={() => handleOption('expense')}
            activeOpacity={0.6}
          >
            <View style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: colors.expenseLight,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Ionicons name="arrow-up" size={20} color={colors.expense} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>Gasto</Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>Registrar un gasto</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
              paddingVertical: 16,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
            onPress={() => handleOption('income')}
            activeOpacity={0.6}
          >
            <View style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: colors.incomeLight,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Ionicons name="arrow-down" size={20} color={colors.income} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>Ingreso</Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>Registrar un ingreso</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
              paddingVertical: 16,
            }}
            onPress={() => handleOption('transfer')}
            activeOpacity={0.6}
          >
            <View style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: colors.transferLight,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Ionicons name="swap-horizontal" size={20} color={colors.transfer} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>Transferencia</Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary }}>Entre tus cuentas</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
    </View>
  );
}
