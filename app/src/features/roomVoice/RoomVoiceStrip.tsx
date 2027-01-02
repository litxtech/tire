import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { colors, radius, spacing } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n } from '@/i18n';
import { RoomVoiceAvatar } from './RoomVoiceAvatar';
import { roomVoiceDisplayName, type RoomVoiceParticipant } from './types';
import { useRoomVoice } from './useRoomVoice';

interface RoomVoiceStripProps {
  conversationId: string;
  onOpen: () => void;
  onPressParticipant?: (participant: RoomVoiceParticipant) => void;
}

const AVATAR_SIZE = 26;
const ITEM_WIDTH = 58;

/**
 * Grup sohbeti ekranının üstündeki sesli sohbet şeridi.
 *
 * Solda canlı nabız + başlık/katılımcı sayısı, ortada avatarlar, sağda
 * katılmadan önce "Katıl" düğmesi bulunur. Kullanıcı katıldıktan sonra
 * düğme kaldırılır; yalnızca avatarlar görünür ve kendi avatarına ya da
 * başlığa dokunarak salon açılabilir. Kullanıcı kendi avatarını HER ZAMAN görür:
 * henüz katılmadıysa "+" rozetli kendi avatarı en başta durur ve dokununca
 * salonu açar; katıldığında avatarı sıraya girer. O an konuşan/söz sahibi
 * kişinin avatarı listenin başına kayar (sıra değişimi tek seferlik yumuşak
 * yerleşim animasyonuyla yapılır). Sırada bekleyenler kum saati rozeti taşır.
 */
export function RoomVoiceStrip({ conversationId, onOpen, onPressParticipant }: RoomVoiceStripProps) {
  const { t } = useI18n();
  const focused = useIsFocused();
  const motion = useDecorativeMotion();
  const { participants, me, viewer, loading, available } = useRoomVoice(conversationId, focused);
  const [avatarsOpen, setAvatarsOpen] = useState(true);

  if (!focused || !available || loading) return null;

  const count = participants.length;
  const onlySamples = count > 0 && participants.every((p) => p.is_sample);
  const subtitle =
    count > 0
      ? onlySamples
        ? `${t('roomVoice.listening', { count })} · ${t('roomVoice.demo')}`
        : t('roomVoice.listening', { count })
      : t('roomVoice.emptyHint');

  // Katılmadan önce kendi avatarımızı göstermek için payload'daki profil özeti.
  const viewerParticipant: RoomVoiceParticipant | null = viewer
    ? {
        user_id: viewer.user_id,
        username: viewer.username,
        first_name: viewer.first_name,
        last_name: viewer.last_name,
        avatar_url: viewer.avatar_url,
        avatar_character: viewer.avatar_character,
        muted: false,
        muted_by_admin: false,
        is_sample: false,
        is_me: true,
        joined_at: '',
        speaking: false,
        on_floor: false,
        seat_index: null,
        queued_at: null,
      }
    : null;

  const joinedMe =
    me ??
    (viewer ? (participants.find((p) => p.user_id === viewer.user_id) ?? null) : null);
  const isJoined = Boolean(joinedMe);
  const activeSpeaker =
    participants.find((p) => !p.is_sample && (p.on_floor || p.speaking)) ?? null;

  const ordered: RoomVoiceParticipant[] = [];
  // Katıldıktan sonra kullanıcının kendi avatarı şeridin başında sabit kalır.
  if (joinedMe) ordered.push(joinedMe);
  if (activeSpeaker && activeSpeaker !== joinedMe) ordered.push(activeSpeaker);
  if (!joinedMe && viewerParticipant) ordered.push(viewerParticipant);
  for (const participant of participants) {
    if (participant === activeSpeaker || participant === joinedMe) continue;
    ordered.push(participant);
  }

  return (
    <View
      style={{
        marginHorizontal: spacing.md,
        marginTop: spacing.xs,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingLeft: spacing.sm,
          paddingRight: spacing.sm,
          paddingVertical: 3,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomVoice.open')}
          onPress={onOpen}
          hitSlop={6}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 }}
        >
          <View
            style={{
              width: 23,
              height: 23,
              borderRadius: 11.5,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            {count > 0 ? (
              <PulseDot size={7} color={colors.lobbyLive} />
            ) : (
              <Ionicons name="mic-outline" size={12} color={colors.muted} />
            )}
          </View>
          <View style={{ minWidth: 0 }}>
            <AppText variant="caption" style={{ fontWeight: '800', fontSize: 11.5 }} numberOfLines={1}>
              {t('roomVoice.title')}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ fontSize: 9.5 }}>
              {subtitle}
            </AppText>
          </View>
        </Pressable>

        {avatarsOpen ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flex: 1 }}
            contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 2 }}
          >
            {ordered.map((participant) => {
              const isPlaceholder = !joinedMe && participant === viewerParticipant;
              const active = !isPlaceholder && (participant.speaking || participant.on_floor);
              const name = roomVoiceDisplayName(participant);
              const statusLabel = isPlaceholder
                ? t('friends.activeNow')
                : t('discover.inCall');
              return (
                <View
                  key={participant.user_id}
                  style={{ width: ITEM_WIDTH, alignItems: 'center', gap: 1 }}
                >
                  <RoomVoiceAvatar
                    participant={participant}
                    size={AVATAR_SIZE}
                    gapColor={colors.surface}
                    speaking={active}
                    motion={motion}
                    showMuteBadge={!isPlaceholder}
                    showQueueBadge={!isPlaceholder}
                    showJoinBadge={isPlaceholder}
                    plain
                    onPress={
                      participant.is_me
                        ? onOpen
                        : onPressParticipant
                          ? () => onPressParticipant(participant)
                          : undefined
                    }
                  />
                  <AppText
                    variant="small"
                    color={colors.text}
                    numberOfLines={1}
                    style={{ fontSize: 9.5, fontWeight: '700', maxWidth: ITEM_WIDTH }}
                  >
                    {name}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <View
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: 2.5,
                        backgroundColor: isPlaceholder ? colors.muted : colors.success,
                      }}
                    />
                    <AppText
                      variant="small"
                      color={isPlaceholder ? colors.muted : colors.success}
                      numberOfLines={1}
                      style={{ fontSize: 8.5, fontWeight: '700' }}
                    >
                      {statusLabel}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }} />
        )}

        {!isJoined ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('roomVoice.join')}
            onPress={onOpen}
            hitSlop={6}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, flexShrink: 0 })}
          >
            <LinearGradient
              colors={[colors.lobbyGlow, colors.lobbyGlowAlt]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
              }}
            >
              <Ionicons name="mic-outline" size={11} color={colors.lobbyText} />
              <AppText variant="small" color={colors.lobbyText} style={{ fontWeight: '700', fontSize: 10.5 }}>
                {t('roomVoice.join')}
              </AppText>
            </LinearGradient>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(
            avatarsOpen ? 'rooms.publisherSuggestionsCollapse' : 'rooms.publisherSuggestionsExpand'
          )}
          accessibilityState={{ expanded: avatarsOpen }}
          onPress={() => setAvatarsOpen((open) => !open)}
          hitSlop={6}
          style={({ pressed }) => ({
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed ? 0.75 : 1,
            flexShrink: 0,
          })}
        >
          <Ionicons
            name={avatarsOpen ? 'chevron-up' : 'chevron-down'}
            size={13}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>
    </View>
  );
}
