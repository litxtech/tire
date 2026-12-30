import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

/**
 * Sohbet listesinin başındaki otomatik mesaj hatırlatma kartı.
 *
 * Ayrı bir renk kullanmaz; diğer kartlarla aynı yüzey rengini kullanır.
 * Gövdedeki not, otomatik mesajın yeni üyelere anında gittiğini ve kartın
 * kapatılınca uzun süre (14 gün) bir daha görünmeyeceğini anlatır.
 */
interface AutoMessageNudgeCardProps {
  onOpen: () => void;
  onDismiss: () => void;
}

export function AutoMessageNudgeCard({ onOpen, onDismiss }: AutoMessageNudgeCardProps) {
  const { t } = useI18n();
  return (
    <Card style={{ marginTop: spacing.md, marginBottom: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.full,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="sparkles-outline" size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>
            {t('autoMessage.nudgeTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('autoMessage.nudgeBody')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onDismiss}
          hitSlop={10}
          style={({ pressed }) => ({
            width: 28,
            height: 28,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ionicons name="close" size={18} color={colors.muted} />
        </Pressable>
      </View>
      <Button
        label={t('autoMessage.nudgeCta')}
        onPress={onOpen}
        style={{ marginTop: spacing.md }}
      />
      <AppText
        variant="small"
        color={colors.muted}
        style={{ marginTop: spacing.xs, textAlign: 'center' }}
      >
        {t('autoMessage.nudgeNote')}
      </AppText>
    </Card>
  );
}
