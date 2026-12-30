import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { personSubtitle } from './usePersonSearch';
import type { SuggestRow } from '@/features/admin/command/types';

/**
 * Kullanıcı arama satırı. Admin panelinde kullanıcı önerisi çıkan her yerde
 * (üst arama kutusu, coin gönderme sheet'i) aynı satır kullanılır.
 */

export type PersonLike = Pick<
  SuggestRow,
  'user_id' | 'name' | 'username' | 'avatar' | 'public_id' | 'country' | 'coins' | 'risk' | 'deleted' | 'status_label'
>;

interface PersonRowProps {
  row: PersonLike;
  onPress: () => void;
  /** Verilirse satırın sağına tek dokunuşluk "coin gönder" düğmesi gelir. */
  onSendCoins?: () => void;
  /** Silinmiş arşiv satırında kişi dosyasına gitmek yerine yalnızca okunur. */
  muted?: boolean;
}

export function PersonRow({ row, onPress, onSendCoins, muted = false }: PersonRowProps) {
  const title = row.name ?? row.username ?? 'Adsız hesap';
  const subtitle = personSubtitle(row as SuggestRow);
  const risky = !row.deleted && (row.risk ?? 0) >= 60;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} kişi dosyasını aç`}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          minHeight: 58,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          paddingVertical: spacing.sm,
          paddingLeft: spacing.md,
          paddingRight: spacing.sm,
        },
        pressed ? { opacity: 0.75 } : null,
      ]}
    >
      <Avatar uri={row.avatar} name={title} userId={row.user_id} size={38} />
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
          {title}
        </AppText>
        <AppText variant="small" color={row.deleted ? colors.danger : colors.textSecondary} numberOfLines={1}>
          {subtitle || (row.status_label ?? '—')}
        </AppText>
      </View>
      {risky ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Ionicons name="alert-circle" size={14} color={colors.danger} />
          <AppText variant="small" color={colors.danger} style={{ fontWeight: '700' }}>
            {row.risk}
          </AppText>
        </View>
      ) : null}
      {onSendCoins && !muted ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title} hesabına coin gönder`}
          hitSlop={6}
          onPress={onSendCoins}
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.sm,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="add-circle-outline" size={21} color={colors.accent} />
        </Pressable>
      ) : null}
      <Ionicons name="chevron-forward" size={17} color={colors.muted} />
    </Pressable>
  );
}
