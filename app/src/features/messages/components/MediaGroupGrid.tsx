import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { MessageAttachment } from '../types';
import { formatMediaDuration } from '../utils';
import { VideoFrame } from './VideoFrame';

interface MediaGroupGridProps {
  attachments: MessageAttachment[];
  onOpen: (index: number) => void;
  /** Kareye basılı tutunca mesajın uzun basma işlemi (sil, yanıtla, seç) tetiklenir. */
  onLongPress?: () => void;
}

const GRID_WIDTH = 220;
const GAP = 3;
const MAX_TILES = 9;

function MediaTile({
  attachment,
  width,
  height,
  remaining,
  onPress,
  onLongPress,
}: {
  attachment: MessageAttachment;
  width: number;
  height: number;
  remaining?: number;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        attachment.kind === 'video' ? t('messages.playVideo') : t('messages.previewPhoto')
      }
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={280}
      style={{
        width,
        height,
        borderRadius: radius.sm,
        overflow: 'hidden',
        backgroundColor: colors.surfaceStrong,
      }}
    >
      {attachment.kind === 'video' ? (
        <VideoFrame
          url={attachment.url}
          width={width}
          height={height}
          accessibilityLabel={t('messages.previewVideo')}
        />
      ) : (
        <Image
          source={{ uri: attachment.url }}
          style={{ width, height }}
          contentFit="cover"
          transition={100}
          accessibilityLabel={t('messages.previewPhoto')}
        />
      )}

      {attachment.kind === 'video' ? (
        <>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: (width - 30) / 2,
              top: (height - 30) / 2,
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: 'rgba(0,0,0,0.34)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="play" size={15} color="#fff" style={{ marginLeft: 2 }} />
          </View>
          {attachment.durationMs ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 4,
                bottom: 4,
                borderRadius: radius.full,
                paddingHorizontal: 5,
                paddingVertical: 1,
                backgroundColor: 'rgba(0,0,0,0.55)',
              }}
            >
              <AppText variant="small" color="#fff" style={{ fontSize: 9 }}>
                {formatMediaDuration(attachment.durationMs)}
              </AppText>
            </View>
          ) : null}
        </>
      ) : null}

      {remaining ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.48)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="title" color="#fff" style={{ fontWeight: '700' }}>
            +{remaining}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Sohbette birden fazla fotoğraf/videonun modern galeri düzeni. 2, 3, 4 ve
 * 9+ öğe için farklı yerleşimler kullanır; fazlası "+N" ile özetlenir.
 */
export function MediaGroupGrid({ attachments, onOpen, onLongPress }: MediaGroupGridProps) {
  const media = attachments.filter(
    (attachment) => attachment.kind === 'image' || attachment.kind === 'video'
  );
  if (media.length < 2) return null;

  const count = media.length;
  const shown = media.slice(0, MAX_TILES);

  if (count === 3) {
    const rowTile = (GRID_WIDTH - GAP) / 2;
    return (
      <View style={{ width: GRID_WIDTH, gap: GAP }}>
        <MediaTile
          attachment={shown[0]}
          width={GRID_WIDTH}
          height={118}
          onPress={() => onOpen(0)}
          onLongPress={onLongPress}
        />
        <View style={{ flexDirection: 'row', gap: GAP }}>
          <MediaTile
            attachment={shown[1]}
            width={rowTile}
            height={72}
            onPress={() => onOpen(1)}
            onLongPress={onLongPress}
          />
          <MediaTile
            attachment={shown[2]}
            width={rowTile}
            height={72}
            onPress={() => onOpen(2)}
            onLongPress={onLongPress}
          />
        </View>
      </View>
    );
  }

  const columns = count === 2 || count === 4 ? 2 : 3;
  const tileWidth = (GRID_WIDTH - GAP * (columns - 1)) / columns;
  const tileHeight = count === 2 ? 132 : tileWidth;

  return (
    <View style={{ width: GRID_WIDTH, flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {shown.map((attachment, index) => (
        <MediaTile
          key={attachment.id}
          attachment={attachment}
          width={tileWidth}
          height={tileHeight}
          remaining={index === MAX_TILES - 1 && count > MAX_TILES ? count - MAX_TILES : undefined}
          onPress={() => onOpen(index)}
          onLongPress={onLongPress}
        />
      ))}
    </View>
  );
}
