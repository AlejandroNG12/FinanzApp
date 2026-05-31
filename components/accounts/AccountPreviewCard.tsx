import { Text, TouchableOpacity, View } from 'react-native';
import { AccountType } from '@/types/database';
import { colors, fonts } from '@/constants/theme';
import { formatCurrency } from '@/utils/formatters';

const TYPE_LABELS: Record<AccountType, string> = {
  bank: 'Débito',
  card: 'Crédito',
  cash: 'Efectivo',
  investment: 'Inversión',
};

interface AccountPreviewCardProps {
  name: string;
  type: AccountType;
  balance: number;
  color?: string | null;
  currency?: string;
  hideBalance?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
}

export function AccountPreviewCard({
  name,
  type,
  balance,
  color = colors.primary,
  currency = 'EUR',
  hideBalance = false,
  onPress,
  onLongPress,
}: AccountPreviewCardProps) {
  const cardColor = color ?? colors.primary;
  const content = (
    <>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 22, paddingVertical: 30 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 22, fontFamily: fonts.semibold, color: colors.textPrimary }} numberOfLines={1}>
            {name}
          </Text>
          <Text style={{ fontSize: 30, fontFamily: fonts.bold, color: colors.textPrimary }} numberOfLines={1} adjustsFontSizeToFit>
            {hideBalance ? '******' : formatCurrency(balance)}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textTertiary }}>
            🇪🇺 {currency}
          </Text>
          <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: cardColor }}>
            {TYPE_LABELS[type] ?? type}
          </Text>
        </View>
      </View>
      <View style={{ height: 4 }} />
    </>
  );

  return (
    <View>
      <View
        style={{
          position: 'absolute',
          top: 6,
          left: 0,
          right: 0,
          bottom: -6,
          borderRadius: 24,
          backgroundColor: cardColor,
          borderWidth: 1,
          borderColor: cardColor,
        }}
      />
      {onPress || onLongPress ? (
        <TouchableOpacity
          style={{
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: cardColor,
            borderWidth: 1,
            borderColor: cardColor + '25',
            boxShadow: '0 12px 28px rgba(0,0,0,0.42)',
          }}
          activeOpacity={0.8}
          onPress={onPress}
          onLongPress={onLongPress}
        >
          {content}
        </TouchableOpacity>
      ) : (
        <View
          style={{
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: cardColor,
            borderWidth: 1,
            borderColor: cardColor + '25',
            boxShadow: '0 12px 28px rgba(0,0,0,0.42)',
          }}
        >
          {content}
        </View>
      )}
    </View>
  );
}

export { TYPE_LABELS as ACCOUNT_TYPE_LABELS };
