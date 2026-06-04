import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, Alert, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/constants/theme';
import { isExpoGo, registerPushToken, requestNotificationPermission, syncScheduledNotifications } from '@/lib/notifications';
import { DEFAULT_NOTIFICATION_PREFERENCES, getOrCreateNotificationPreferences } from '@/lib/notificationPreferences';
import { NotificationPreferences } from '@/types/database';

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<string>('undetermined');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    setLoading(true);
    try {
      if (!isExpoGo) {
        const permissions = await Notifications.getPermissionsAsync();
        setPermissionStatus(permissions.status);
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const data = await getOrCreateNotificationPreferences(user.id);
      setPreferences(data);
      await registerPushToken(user.id);
      if (data) await syncScheduledNotifications(data);
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se pudieron cargar las preferencias');
    } finally {
      setLoading(false);
    }
  };

  const requestPermission = async () => {
    const granted = await requestNotificationPermission();
    setPermissionStatus(granted ? 'granted' : 'denied');
    if (granted && preferences) {
      await registerPushToken(preferences.user_id);
      await syncScheduledNotifications(preferences);
    }
    Alert.alert(granted ? 'Notificaciones activadas' : 'Permiso denegado', granted ? 'Ya puedes recibir recordatorios.' : 'Activa las notificaciones desde los ajustes del sistema.');
  };

  const updatePreferences = async (changes: Partial<NotificationPreferences>) => {
    if (!preferences) return;
    const next = { ...preferences, ...changes, updated_at: new Date().toISOString() };
    setPreferences(next);
    setSaving(true);

    const { error } = await supabase
      .from('notification_preferences')
      .update({ ...changes, updated_at: next.updated_at })
      .eq('user_id', preferences.user_id);

    setSaving(false);
    if (error) {
      setPreferences(preferences);
      Alert.alert('Error', error.message);
      return;
    }

    await syncScheduledNotifications(next);
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  const statusLabel = isExpoGo ? 'No disponible en Expo Go' : permissionStatus === 'granted' ? 'Activadas' : permissionStatus === 'denied' ? 'Denegadas' : 'Sin configurar';
  const statusColor = permissionStatus === 'granted' ? colors.income : permissionStatus === 'denied' ? colors.expense : colors.transfer;
  const prefs = preferences ?? { user_id: '', updated_at: '', ...DEFAULT_NOTIFICATION_PREFERENCES };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Notificaciones
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 80 }} showsVerticalScrollIndicator={false}>
        <View style={{ backgroundColor: colors.surface, borderRadius: 18, padding: 18, marginTop: 12, marginBottom: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: statusColor + '26', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="notifications-outline" size={22} color={statusColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary }}>{statusLabel}</Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
                Preferencias sincronizadas con Supabase
              </Text>
            </View>
          </View>
          {!isExpoGo && permissionStatus !== 'granted' && (
            <TouchableOpacity onPress={requestPermission} activeOpacity={0.8} style={{ marginTop: 16, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 13, alignItems: 'center' }}>
              <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: '#FFFFFF' }}>Activar permisos</Text>
            </TouchableOpacity>
          )}
          {isExpoGo && (
            <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 14, lineHeight: 18 }}>
              Expo Go no permite programar estas notificaciones. Funcionarán en un development build o build instalada.
            </Text>
          )}
        </View>

        <Section title="Alertas">
          <ToggleRow label="Resumen semanal" description="Domingo por la mañana" value={prefs.weekly_summary} onValueChange={(value) => updatePreferences({ weekly_summary: value })} />
          <Divider />
          <ToggleRow label="Presupuesto al 80%" description="Aviso preventivo por categoría" value={prefs.budget_80_alert} onValueChange={(value) => updatePreferences({ budget_80_alert: value })} />
          <Divider />
          <ToggleRow label="Presupuesto al 100%" description="Aviso al alcanzar el límite" value={prefs.budget_100_alert} onValueChange={(value) => updatePreferences({ budget_100_alert: value })} />
          <Divider />
          <ToggleRow label="Reporte mensual" description="CSV automático del mes cerrado" value={prefs.monthly_summary} onValueChange={(value) => updatePreferences({ monthly_summary: value })} />
        </Section>

        {saving && <Text style={{ textAlign: 'center', color: colors.textTertiary, fontSize: 12, fontFamily: fonts.regular }}>Guardando...</Text>}
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={{ fontSize: 12, fontFamily: fonts.semibold, color: colors.textTertiary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, marginLeft: 4 }}>{title}</Text>
      <View style={{ backgroundColor: colors.surface, borderRadius: 18, padding: 16 }}>{children}</View>
    </View>
  );
}

function ToggleRow({ label, description, value, onValueChange }: { label: string; description: string; value: boolean; onValueChange: (value: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 2 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: colors.textPrimary }}>{label}</Text>
        <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>{description}</Text>
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ false: colors.surfaceElevated, true: colors.primaryLight }} thumbColor={value ? colors.primary : colors.textTertiary} />
    </View>
  );
}

function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 12 }} />;
}
