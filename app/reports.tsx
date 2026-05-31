import { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/lib/supabase';
import { MonthlyReport } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatDate, formatMonth } from '@/utils/formatters';
import { EmptyState } from '@/components/ui/EmptyState';

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data, error } = await supabase
      .from('monthly_reports')
      .select('*')
      .eq('user_id', user.id)
      .order('year', { ascending: false })
      .order('month', { ascending: false });

    if (error) Alert.alert('Error', error.message);
    setReports(data ?? []);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [fetchReports])
  );

  const shareReport = async (report: MonthlyReport) => {
    try {
      setDownloadingId(report.id);
      const { data, error } = await supabase.storage.from('reports').createSignedUrl(report.file_url, 60);
      if (error || !data?.signedUrl) throw error ?? new Error('No se pudo generar el enlace');

      const fileName = `finanzapp-${report.year}-${String(report.month).padStart(2, '0')}.csv`;
      const localUri = FileSystem.documentDirectory + fileName;
      await FileSystem.downloadAsync(data.signedUrl, localUri);
      await Sharing.shareAsync(localUri, { mimeType: 'text/csv', dialogTitle: 'Compartir reporte' });
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se pudo descargar el reporte');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={{ flex: 1, fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Reportes
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : reports.length === 0 ? (
        <EmptyState icon="document-text-outline" message="Aún no hay reportes mensuales" />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 80, paddingTop: 12 }} showsVerticalScrollIndicator={false}>
          {reports.map((report) => (
            <TouchableOpacity
              key={report.id}
              onPress={() => shareReport(report)}
              disabled={!!downloadingId}
              activeOpacity={0.75}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                backgroundColor: colors.surface,
                borderRadius: 18,
                padding: 16,
                marginBottom: 12,
                opacity: downloadingId && downloadingId !== report.id ? 0.6 : 1,
              }}
            >
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="document-text-outline" size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: colors.textPrimary, textTransform: 'capitalize' }}>
                  {formatMonth(report.month, report.year)}
                </Text>
                <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.textTertiary, marginTop: 2 }}>
                  Generado el {formatDate(report.generated_at)}
                </Text>
              </View>
              {downloadingId === report.id ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="share-outline" size={20} color={colors.textTertiary} />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
