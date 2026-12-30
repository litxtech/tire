import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { openStory } from '../routes';

/**
 * Sohbet balonundaki "hikâyeden yanıt" şeridi.
 *
 * Medyanın kendisi zaten çerçevesiz çizildiği için balona dokunmak gerekmez;
 * bu küçük etiket mesajın nereden geldiğini söyler ve tek dokunuşla ilgili
 * hikâyeyi açar. Hikâye süresi dolduğunda izleyici "bulunamadı" durumunu
 * kendi yönetir, bu yüzden burada ayrıca bir ön koşul kontrolü yoktur.
 */

interface StoryReplyBadgeProps {
  storyId: string;
  authorId?: string | null;
  isOwn: boolean;
}

export function StoryReplyBadge({ storyId, authorId = null, isOwn }: StoryReplyBadgeProps) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('messages.storyReplyBadge')}
      onPress={() => openStory(storyId, authorId)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
        borderRadius: radius.full,
        backgroundColor: isOwn ? 'rgba(255,255,255,0.16)' : colors.surfaceStrong,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name="film-outline" size={13} color={isOwn ? colors.onPrimary : colors.accent} />
      <AppText variant="small" color={isOwn ? colors.onPrimary : colors.accent} numberOfLines={1}>
        {t('messages.storyReplyBadge')}
      </AppText>
    </Pressable>
  );
}
