import { View, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '@/constants/theme';

interface HeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightActions?: React.ReactNode;
}

export function Header({ title, subtitle, showBack = false, rightActions }: HeaderProps) {
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          {showBack && (
            <TouchableOpacity
              onPress={() => router.back()}
              style={{ marginRight: 8, padding: 4 }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            <Text
              style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}
              numberOfLines={1}
            >
              {title}
            </Text>
            {subtitle && (
              <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.textSecondary, marginTop: 2 }}>
                {subtitle}
              </Text>
            )}
          </View>
        </View>
        {rightActions && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {rightActions}
          </View>
        )}
      </View>
    </View>
  );
}
