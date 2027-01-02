import { memo, type ReactNode } from 'react';
import { View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import type { TypographyVariant } from '@/constants/theme';
import { useNameBadges } from '../cache';
import type { NameBadgeDef, NameBadgeSurface } from '../types';
import { NameBadgeView, type NameBadgeSize } from './NameBadgeView';

interface UserNameProps {
  name: string;
  /** Rozetleri taşıyan kullanıcı kimliği; yoksa yalnız isim çizilir. */
  userId?: string | null;
  /** Yerleşim kuralının uygulanacağı yüzey (profil / akış / liste). */
  surface?: NameBadgeSurface;
  badgeSize?: NameBadgeSize;
  variant?: TypographyVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** Mevcut yerleşik rozetler (doğrulama tiki, VIP, yayıncı, zengin...). */
  trailing?: ReactNode;
  rowStyle?: StyleProp<ViewStyle>;
  gap?: number;
  textProps?: Omit<TextProps, 'style' | 'children'>;
}

interface SplitBadges {
  before: NameBadgeDef[];
  early: NameBadgeDef[];
  late: NameBadgeDef[];
}

function splitBadges(badges: NameBadgeDef[], surface: NameBadgeSurface): SplitBadges {
  const before: NameBadgeDef[] = [];
  const early: NameBadgeDef[] = [];
  const late: NameBadgeDef[] = [];
  for (const badge of badges) {
    // Yönetici bu rozeti bu yüzeyde gizlediyse hiç çizilmez.
    if (badge.visibility[surface] === false) continue;
    if (badge.placement[surface] === 'before') {
      before.push(badge);
      continue;
    }
    // İsimden sonra duran rozet: yerleşik tiklerin önünde mi arkasında mı?
    if (badge.tickOrder === 'before') early.push(badge);
    else late.push(badge);
  }
  return { before, early, late };
}

/**
 * İsim + yönetici tanımlı rozetler satırı.
 *
 * Rozetler kullanıcıya göre toplu önbellekten gelir; her rozetin yüzey başına
 * ismin önünde/arkasında durma kuralı ve yerleşik tiklerin (doğrulama, VIP,
 * yayıncı...) önünde mi arkasında mı duracağı sunucudaki tanımdan okunur.
 *
 * Yerleşik rozetler `trailing` olarak verilir: ismin hemen ardından, "tiklerin
 * önü" rozetlerinden sonra ve "tiklerin arkası" rozetlerinden önce çizilir.
 */
export const UserName = memo(function UserName({
  name,
  userId,
  surface = 'list',
  badgeSize = 'xs',
  variant,
  color,
  style,
  numberOfLines,
  trailing,
  rowStyle,
  gap = 4,
  textProps,
}: UserNameProps) {
  const badges = useNameBadges(userId);
  const { before, early, late } = splitBadges(badges, surface);

  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, rowStyle]}>
      {before.map((badge) => (
        <NameBadgeView key={badge.id} badge={badge} size={badgeSize} />
      ))}
      <AppText
        variant={variant}
        color={color}
        numberOfLines={numberOfLines}
        style={style}
        {...textProps}
      >
        {name}
      </AppText>
      {early.map((badge) => (
        <NameBadgeView key={badge.id} badge={badge} size={badgeSize} />
      ))}
      {trailing}
      {late.map((badge) => (
        <NameBadgeView key={badge.id} badge={badge} size={badgeSize} />
      ))}
    </View>
  );
});
