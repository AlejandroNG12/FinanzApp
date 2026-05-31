import { View, ViewStyle } from 'react-native';
import { colors, radius } from '@/constants/theme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
  noPadding?: boolean;
}

export function Card({ children, style, elevated = false, noPadding = false }: CardProps) {
  return (
    <View
      style={{
        backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
        borderRadius: radius.lg,
        ...(noPadding ? {} : { padding: 20 }),
        ...style,
      }}
    >
      {children}
    </View>
  );
}
