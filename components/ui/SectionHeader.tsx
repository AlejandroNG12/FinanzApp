import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '@/constants/theme';

interface SectionHeaderProps {
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onSeeMore?: () => void;
}

export function SectionHeader({ title, icon, onSeeMore }: SectionHeaderProps) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingHorizontal: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon && <Ionicons name={icon} size={22} color={colors.textSecondary} />}
        <Text style={{ fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary }}>
          {title}
        </Text>
      </View>
      {onSeeMore && (
        <TouchableOpacity
          onPress={onSeeMore}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: colors.textTertiary }}>
            Ver más
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </TouchableOpacity>
      )}
    </View>
  );
}
