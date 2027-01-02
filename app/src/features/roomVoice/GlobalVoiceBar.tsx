import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing, themedStyles } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { fetchGlobalVoiceRoomId } from './api';
import { RoomVoiceAvatar } from './RoomVoiceAvatar';
import { roomVoiceDisplayName } from './types';
import { useRecentSpeakerOrder } from './useRecentSpeakerOrder';
import { useRoomVoice } from './useRoomVoice';

interface GlobalVoiceBarProps {
  onOpen: (conversationId: string) => void;
}

const AVATAR_SIZE = 54;
const RAIL_LABEL_HEIGHT = 14;
const RAIL_HEIGHT = AVATAR_SIZE + 12 + 4 + RAIL_LABEL_HEIGHT + spacing.xs;
/** Önizleme rayında her zaman görünen avatar sayısı. */
const PREVIEW_COUNT = 5;

/**
 * Önizleme rayı boş kalmasın diye gösterilen yerel örnek avatarlar.
 * Sunucudaki gerçek katılımcı (veya örnek satırı) azsa raya bu avatarlar
 * eklenir; hiçbiri ağ isteği ya da çerçeve/VIP sorgusu başlatmaz.
 */
const PREVIEW_DEMO_AVATARS = [
  {
    id: 'preview-demo-emre',
    name: 'Emre',
    source: require('../../../assets/images/auth-face-emre.jpg'),
  },
  {
    id: 'preview-demo-mina',
    name: 'Mina',
    source: require('../../../assets/images/auth-face-mina.jpg'),
  },
  {
    id: 'preview-demo-zeynep',
    name: 'Zeynep',
    source: require('../../../assets/images/auth-face-zeynep.jpg'),
  },
  {
    id: 'preview-demo-elif',
    name: 'Elif',
    source: require('../../../assets/characters/portraits/female-hoodie.png'),
  },
  {
    id: 'preview-demo-mert',
    name: 'Mert',
    source: require('../../../assets/characters/portraits/male-jacket.png'),
  },
];

/**
 * Ana sayfa / keşfet üzerindeki "Genel Sesli Sohbet" önizleme rayı.
 *
 * Başlığa veya raydaki herhangi bir avatara dokunmak genel sesli sohbet
 * salonunu açar. Mikrofon düğmesi kaldırıldı; ray yalnızca sohbetin önizlemesi
 * ve giriş kapısıdır. Gerçek katılımcılar en son konuşana göre sıralanır,
 * katılan kullanıcının kendi avatarı rayın başında sabit kalır. Gerçek
 * katılımcı beşten azsa eksik slotlar yerel örnek avatarlarla tamamlanır;
 * böylece ray her zaman dolu ve canlı görünür.
 */
export function GlobalVoiceBar({ onOpen }: GlobalVoiceBarProps) {
  const { t } = useI18n();
  const focused = useIsFocused();
  const motion = useDecorativeMotion();
  const featureMasterOn = useFeature('chat.room_voice');
  const featureHomeOn = useFeature('chat.room_voice_home');
  const featureOn = featureMasterOn && featureHomeOn;
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomResolved, setRoomResolved] = useState(false);

  useEffect(() => {
    if (!featureOn) return undefined;
    let cancelled = false;
    void fetchGlobalVoiceRoomId()
      .then((id) => {
        if (cancelled) return;
        if (id) setRoomId(id);
        setRoomResolved(true);
      })
      .catch(() => {
        if (!cancelled) setRoomResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [featureOn]);

  const { participants, loading, available } = useRoomVoice(
    roomId,
    featureOn && Boolean(roomId) && focused
  );

  const speakingUserIds = useMemo(
    () => participants.filter((participant) => participant.speaking).map((p) => p.user_id),
    [participants]
  );
  const recentParticipants = useRecentSpeakerOrder(participants, speakingUserIds);
  // Kullanıcının kendi avatarı katıldıktan sonra rayın başında sabit kalır.
  const selfIndex = recentParticipants.findIndex((participant) => participant.is_me);
  const orderedParticipants =
    selfIndex > 0
      ? [
          recentParticipants[selfIndex],
          ...recentParticipants.filter((_, index) => index !== selfIndex),
        ]
      : recentParticipants;
  const demoAvatars = PREVIEW_DEMO_AVATARS.slice(
    0,
    Math.max(0, PREVIEW_COUNT - orderedParticipants.length)
  );
  const count = participants.filter((participant) => !participant.is_sample).length;
  const subtitle =
    count > 0 ? t('roomVoice.listening', { count }) : t('roomVoice.emptyHint');

  const openRoom = useCallback(() => {
    if (roomId) onOpen(roomId);
  }, [onOpen, roomId]);

  if (!featureOn || !focused) return null;
  // Oda yoksa ya da kullanıcı için kapalıysa ray hiç gösterilmez.
  if (roomResolved && !roomId) return null;
  if (roomId && !loading && !available) return null;
  // Oda kimliği/listesi henüz çözülmedi: rayın kaplayacağı yüksekliği şimdiden
  // ayır; veri gelince altındaki ülke çipleri ve ızgara aşağı kaymasın.
  if (!roomId || loading || !available) return <VoiceBarSkeleton />;

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('roomVoice.globalOpen')}
        onPress={openRoom}
        style={({ pressed }) => [styles.head, pressed ? styles.headPressed : null]}
      >
        <AppText variant="caption" style={styles.title} numberOfLines={1}>
          {t('roomVoice.globalTitle')}
        </AppText>
        <AppText
          variant="small"
          color={colors.muted}
          numberOfLines={1}
          style={styles.subtitle}
        >
          {subtitle}
        </AppText>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
        style={styles.rail}
        contentContainerStyle={styles.railContent}
      >
        {orderedParticipants.map((participant) => (
          <Pressable
            key={participant.user_id}
            accessibilityRole="button"
            accessibilityLabel={`${roomVoiceDisplayName(participant)} · ${t('roomVoice.globalOpen')}`}
            onPress={openRoom}
            style={({ pressed }) => [styles.item, pressed ? styles.itemPressed : null]}
          >
            <RoomVoiceAvatar
              participant={participant}
              size={AVATAR_SIZE}
              speaking={participant.speaking || participant.on_floor}
              motion={motion}
              gapColor={colors.background}
              showMuteBadge={false}
              showSampleBadge={false}
              showQueueBadge={false}
              showSpeakingBadge={false}
              plain
            />
            <AppText
              variant="small"
              color={colors.textSecondary}
              numberOfLines={1}
              style={styles.itemLabel}
            >
              {participant.is_me
                ? `${roomVoiceDisplayName(participant)} (${t('roomVoice.you')})`
                : roomVoiceDisplayName(participant)}
            </AppText>
          </Pressable>
        ))}

        {demoAvatars.map((demo) => (
          <Pressable
            key={demo.id}
            accessibilityRole="button"
            accessibilityLabel={`${demo.name} · ${t('roomVoice.globalOpen')}`}
            onPress={openRoom}
            style={({ pressed }) => [styles.item, pressed ? styles.itemPressed : null]}
          >
            <View style={styles.demoAvatar}>
              <Image
                source={demo.source}
                style={styles.demoAvatarImage}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={0}
              />
            </View>
            <AppText
              variant="small"
              color={colors.textSecondary}
              numberOfLines={1}
              style={styles.itemLabel}
            >
              {demo.name}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Oda kimliği ve katılımcı listesi yüklenirken rayın kaplayacağı yüksekliği
 * ayıran iskelet. Dış ölçüler gerçek rayla birebir aynı tutulur ki ilk veri
 * geldiğinde sayfa içeriği düşeyde sıçramasın.
 */
function VoiceBarSkeleton() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden>
      <View style={styles.head}>
        <View style={[styles.skeletonBar, { width: 150, height: 16 }]} />
        <View style={[styles.skeletonBar, { width: 200, height: 13, opacity: 0.55 }]} />
      </View>
      <View style={styles.rail}>
        <View style={[styles.railContent, styles.skeletonRailContent]}>
          {Array.from({ length: PREVIEW_COUNT }).map((_, index) => (
            <View
              key={index}
              style={[styles.skeletonCircle, { opacity: index === 0 ? 1 : Math.max(0.35, 1 - index * 0.12) }]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      marginTop: spacing.xs,
    },
    skeletonBar: {
      borderRadius: 7,
      backgroundColor: colors.surfaceStrong,
    },
    skeletonCircle: {
      width: AVATAR_SIZE + 12,
      height: AVATAR_SIZE + 12,
      borderRadius: (AVATAR_SIZE + 12) / 2,
      backgroundColor: colors.surfaceStrong,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: 2,
      marginBottom: spacing.xs,
    },
    headPressed: {
      opacity: 0.7,
    },
    title: {
      fontWeight: '700',
      flexShrink: 1,
    },
    subtitle: {
      flexShrink: 1,
    },
    rail: {
      flexGrow: 0,
      height: RAIL_HEIGHT,
      marginHorizontal: -spacing.md,
    },
    railContent: {
      height: RAIL_HEIGHT,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      paddingLeft: spacing.md,
      paddingRight: spacing.md,
      paddingBottom: spacing.xs,
    },
    skeletonRailContent: {
      paddingRight: spacing.md,
    },
    item: {
      width: 72,
      alignItems: 'center',
      gap: 4,
    },
    itemPressed: {
      opacity: 0.82,
    },
    itemLabel: {
      maxWidth: 74,
      height: RAIL_LABEL_HEIGHT,
      lineHeight: RAIL_LABEL_HEIGHT,
      textAlign: 'center',
      fontSize: 11,
    },
    demoAvatar: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      margin: 6,
      borderRadius: AVATAR_SIZE / 2,
      borderWidth: 2,
      borderColor: colors.border,
      backgroundColor: colors.surfaceStrong,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    demoAvatarImage: {
      width: AVATAR_SIZE - 4,
      height: AVATAR_SIZE - 4,
      borderRadius: (AVATAR_SIZE - 4) / 2,
      backgroundColor: colors.surfaceStrong,
    },
  })
);
