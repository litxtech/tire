import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { withAlpha } from './animations';
import { chipIsActionable, chipIsVisible, openAnnouncementChip } from './targets';
import { splitChipTokens } from './tokens';
import type { AnnouncementBlock, AnnouncementCard, AnnouncementChip } from './types';

/**
 * Duyuru gövdesi: blokları çizer ve metnin İÇİNDEKİ ⟦a1⟧ token'larını gerçek butona
 * çevirir. Çipin etiketi/hedefi sunucudan dil zinciriyle gelir; etiket yoksa ya da
 * hedef bozuksa token DÜZ METNE düşer — kırık buton yerine anlamı kalan cümle.
 */

export interface ChipMap {
  byToken: Map<string, AnnouncementChip>;
  inline: AnnouncementChip[];
  cta: AnnouncementChip[];
  links: AnnouncementChip[];
}

export function chipMapOf(card: AnnouncementCard): ChipMap {
  const links = card.links ?? [];
  return {
    byToken: new Map(links.map((chip) => [chip.token, chip])),
    inline: links.filter((chip) => chip.kind === 'inline'),
    cta: links.filter((chip) => chip.kind === 'cta'),
    links: links.filter((chip) => chip.kind === 'link'),
  };
}

function chipTextStyle(style: AnnouncementChip['style'], active: boolean) {
  const base = {
    borderRadius: radius.full,
    paddingHorizontal: style === 'underline' ? 0 : 8,
    paddingVertical: style === 'underline' ? 0 : 2,
    fontWeight: '600' as const,
    color: active ? colors.onPrimary : colors.muted,
  };
  if (style === 'underline') {
    return { ...base, backgroundColor: 'transparent', textDecorationLine: 'underline' as const, color: active ? colors.accent : colors.muted };
  }
  if (style === 'soft') {
    return { ...base, backgroundColor: active ? colors.accentSoft : colors.surfaceStrong, color: active ? colors.accent : colors.muted };
  }
  return { ...base, backgroundColor: active ? colors.accent : colors.surfaceStrong };
}

function InlineText({
  text,
  chips,
  card,
  locale,
  style,
  color,
}: {
  text: string;
  chips: ChipMap;
  card: AnnouncementCard;
  locale: string | null;
  style?: object;
  color?: string;
}) {
  const segments = useMemo(() => splitChipTokens(text), [text]);
  return (
    <Text style={[style, { color: color ?? colors.text }]}>
      {segments.map((segment, index) => {
        if (segment.kind === 'text') return <Text key={`t-${index}`}>{segment.value}</Text>;
        const chip = chips.byToken.get(segment.token);
        if (!chip || !chipIsVisible(chip)) return null;
        const active = chipIsActionable(chip);
        return (
          <Text
            key={`c-${segment.token}`}
            suppressHighlighting
            style={chipTextStyle(chip.style, active)}
            onPress={active ? () => openAnnouncementChip(card, chip, 'inline', locale) : undefined}
          >
            {` ${chip.label?.trim() ?? ''} `}
          </Text>
        );
      })}
    </Text>
  );
}

/**
 * expo-video 58.0.14 VideoView'da "poster" özelliği YOK (doğrulandı:
 * node_modules/expo-video/build/VideoView.types.d.ts). Kapak resmi bu yüzden
 * üstteki bir katman olarak çizilir: dokunulana kadar video gerçekten
 * başlatılmaz, böylece galerideki her satır decode/pil harcamaz.
 */
function VideoBlock({ uri, poster }: { uri: string; poster?: string | null }) {
  const { t } = useI18n();
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
    instance.muted = false;
    instance.pause();
  });
  const [started, setStarted] = useState(false);

  return (
    <View style={styles.video}>
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls />
      {!started && poster ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('announcements.media.play')}
          onPress={() => {
            setStarted(true);
            player.play();
          }}
          style={styles.fill}
        >
          <Image source={{ uri: poster }} style={styles.fill} contentFit="cover" transition={180} />
          <View pointerEvents="none" style={styles.playBadge}>
            <Ionicons name="play" size={20} color={colors.onPrimary} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AnnouncementBody({
  card,
  locale,
}: {
  card: AnnouncementCard;
  locale: string | null;
}) {
  const { t, isRTL } = useI18n();
  const chips = useMemo(() => chipMapOf(card), [card]);
  const blocks = (card.blocks ?? []).filter((block): block is AnnouncementBlock => Boolean(block && typeof block === 'object'));
  const [fullImage, setFullImage] = useState<string | null>(null);

  return (
    <View style={{ gap: spacing.md }}>
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case 'heading':
            return (
              <InlineText
                key={key}
                text={block.text}
                chips={chips}
                card={card}
                locale={locale}
                style={typography.title}
              />
            );
          case 'quote':
            return (
              <View key={key} style={styles.quote}>
                <InlineText text={block.text} chips={chips} card={card} locale={locale} style={typography.body} color={colors.textSecondary} />
              </View>
            );
          case 'image':
            return block.url ? (
              <Pressable key={key} onPress={() => setFullImage(block.url)}>
                <Image source={{ uri: block.url }} style={styles.image} contentFit="cover" transition={180} />
                {block.caption ? (
                  <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 4 }}>
                    {block.caption}
                  </AppText>
                ) : null}
              </Pressable>
            ) : null;
          case 'video':
            return block.url ? <VideoBlock key={key} uri={block.url} poster={block.poster_url} /> : null;
          case 'list':
            return (
              <View key={key} style={{ gap: 6 }}>
                {(block.items ?? []).map((item, itemIndex) => (
                  <View key={`${key}-${itemIndex}`} style={styles.listRow}>
                    <View style={styles.bullet} />
                    <InlineText
                      text={item}
                      chips={chips}
                      card={card}
                      locale={locale}
                      style={typography.body}
                    />
                  </View>
                ))}
              </View>
            );
          case 'cta': {
            const chip = chips.byToken.get(block.token);
            if (!chip || !chipIsVisible(chip)) return null;
            const active = chipIsActionable(chip);
            return (
              <Pressable
                key={key}
                onPress={active ? () => openAnnouncementChip(card, chip, 'cta', locale) : undefined}
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }, !active && styles.ctaIdle]}
              >
                <AppText variant="heading" color={active ? colors.onPrimary : colors.muted} style={{ textAlign: 'center' }}>
                  {chip.label?.trim() ?? ''}
                </AppText>
              </Pressable>
            );
          }
          case 'divider':
            return <View key={key} style={styles.divider} />;
          default:
            return (
              <InlineText
                key={key}
                text={(block as { text?: string }).text ?? ''}
                chips={chips}
                card={card}
                locale={locale}
                style={typography.body}
              />
            );
        }
      })}

      {chips.links.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="small" color={colors.textSecondary}>
            {t('announcements.links.title')}
          </AppText>
          {chips.links.map((chip) => {
            const active = chipIsActionable(chip);
            return (
              <Pressable
                key={chip.id}
                onPress={active ? () => openAnnouncementChip(card, chip, 'link', locale) : undefined}
                style={styles.linkRow}
              >
                <AppText variant="body" color={active ? colors.accent : colors.muted} style={{ flex: 1 }}>
                  {chip.label?.trim() ?? ''}
                </AppText>
                <Text style={{ color: active ? colors.accent : colors.muted, fontSize: 15 }}>{isRTL ? '‹' : '›'}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {card.media.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: 0 }}
        >
          {card.media.map((media) =>
            media.kind === 'video' ? (
              <View key={media.id} style={{ width: 240 }}>
                <VideoBlock uri={media.url} poster={media.poster_url} />
              </View>
            ) : (
              <Pressable key={media.id} onPress={() => setFullImage(media.url)}>
                <Image
                  source={{ uri: media.url }}
                  style={styles.galleryItem}
                  contentFit="cover"
                  transition={180}
                  accessibilityLabel={media.alt ?? t('announcements.media.alt')}
                />
              </Pressable>
            )
          )}
        </ScrollView>
      ) : null}

      <FullscreenImageModal visible={Boolean(fullImage)} uri={fullImage ?? ''} onClose={() => setFullImage(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: withAlpha(colors.lobbyGlowWarm, 0.6),
    paddingLeft: spacing.md,
    paddingVertical: spacing.xs,
  },
  image: {
    width: '100%',
    height: 210,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
  },
  video: {
    width: '100%',
    height: 220,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  playBadge: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -24,
    marginTop: -24,
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha('#000000', 0.45),
    borderWidth: 1,
    borderColor: withAlpha('#FFFFFF', 0.7),
    paddingLeft: 2,
  },
  galleryItem: {
    width: 160,
    height: 160,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
    marginTop: 8,
  },
  cta: {
    borderRadius: radius.md,
    paddingVertical: 13,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.primary,
  },
  ctaIdle: {
    backgroundColor: colors.surfaceStrong,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
