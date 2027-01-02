import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { useI18n } from '@/i18n';
import type { FeedPost } from '../types';

interface FeedHideSheetProps {
  visible: boolean;
  post: FeedPost | null;
  onClose: () => void;
  onHidePost: (post: FeedPost) => void;
  onHideUser: (post: FeedPost) => void;
}

/** Akışta uzun basılan gönderiyi kullanıcı tarafında gizleme penceresi. */
export function FeedHideSheet({
  visible,
  post,
  onClose,
  onHidePost,
  onHideUser,
}: FeedHideSheetProps) {
  const { t } = useI18n();
  if (!visible || !post) return null;

  const media = post.media[0];
  const thumb = media ? (media.thumbUrl ?? (media.kind === 'photo' ? media.url : null)) : null;
  const isVideo = media?.kind === 'video';

  return (
    <BottomSheet visible title={t('feedHide.title')} onClose={onClose}>
      <AppText
        variant="caption"
        color={colors.textSecondary}
        style={{ marginBottom: spacing.sm }}
      >
        {t('feedHide.subtitle')}
      </AppText>
      <View style={styles.preview}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.thumb} contentFit="cover" />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Ionicons
              name={isVideo ? 'videocam-outline' : 'image-outline'}
              size={20}
              color={colors.muted}
            />
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
            @{post.username}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
            {post.caption || t('feedAdmin.noCaption')}
          </AppText>
        </View>
      </View>
      <SheetAction
        icon="eye-off-outline"
        label={t('feedHide.hidePost')}
        onPress={() => onHidePost(post)}
      />
      <SheetAction
        icon="layers-outline"
        label={t('feedHide.hideUser')}
        onPress={() => onHideUser(post)}
      />
      <AppText
        variant="small"
        color={colors.muted}
        style={{ paddingHorizontal: spacing.sm, marginTop: 2 }}
      >
        {t('feedHide.actionHint')}
      </AppText>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    marginBottom: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumb: {
    width: 52,
    height: 66,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
