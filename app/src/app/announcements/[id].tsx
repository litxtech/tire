import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  AnnouncementBody,
  announcementHref,
  fetchAnnouncementArchiveDetail,
  fetchAnnouncementDetail,
  markAnnouncementRead,
  noteAnnouncementEvent,
  stripChipTokens,
  type AnnouncementArchiveCard,
  type AnnouncementCard,
  type AnnouncementReadSource,
  type AnnouncementRelated,
} from '@/features/announcements';
import { useI18n } from '@/i18n';

/**
 * Duyuru detayı. Önce CANLI kaynak denenir; oradan boş gelirse arşiv RPC'si denenir
 * (kullanıcının okumuş veya zil kutusunda görmüş olması koşuluyla). İkisi de boşsa
 * "artık yayında değil" ekranı çizilir — sessiz boş sayfa değil.
 */

function dateLabel(value: string | null, locale: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export default function AnnouncementDetailScreen() {
  const router = useRouter();
  const { t, language, locale } = useI18n();
  const params = useLocalSearchParams<{ id?: string; from?: string }>();
  const id = String(params.id ?? '');
  const from = String(params.from ?? '');
  const readSource: AnnouncementReadSource = from === 'push' ? 'push' : 'detail';

  const [card, setCard] = useState<AnnouncementCard | null>(null);
  // id yoksa beklenecek bir şey de yok: yükleme ekranı hiç açılmaz, doğrudan
  // “kaldırıldı” ekranı çizilir.
  const [loading, setLoading] = useState(() => Boolean(id));
  const runId = useRef(0);

  /**
   * Zincir useAdminQuery ile aynı biçimde: setState yalnızca promise geri çağrılarında
   * (effect gövdesinde değil) ve runId ile bayat yanıtlar atılır — dil ya da id
   * değişirse eski yanıt yenisinin üstüne yazmaz.
   */
  const load = useCallback(() => {
    if (!id) return;
    const run = runId.current + 1;
    runId.current = run;
    const stale = () => runId.current !== run;
    fetchAnnouncementDetail(id, language)
      .then<AnnouncementCard | null>((live) => (live ? live : fetchAnnouncementArchiveDetail(id, language)))
      .then((found) => {
        if (stale()) return;
        setCard(found);
        if (!found) return;
        noteAnnouncementEvent(found, from === 'push' ? 'push_opened' : 'detail_viewed', { locale: language });
        void markAnnouncementRead([id], readSource, language);
      })
      .catch(() => {
        if (stale()) return;
        setCard(null);
      })
      .finally(() => {
        if (stale()) return;
        setLoading(false);
      });
  }, [id, language, from, readSource]);

  useEffect(() => {
    load();
    return () => {
      runId.current += 1;
    };
  }, [load]);

  const archived = Boolean((card as AnnouncementArchiveCard | null)?.archived);
  const stamp = useMemo(
    () => dateLabel(card?.ends_at ?? card?.published_at ?? card?.starts_at ?? null, locale),
    [card, locale]
  );

  if (loading) {
    return (
      <Screen edges={['top']}>
        <BackHeader title={t('announcements.title')} fallbackHref="/announcements" />
        <View style={{ height: 220, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong }} />
      </Screen>
    );
  }

  if (!card) {
    return (
      <Screen edges={['top']}>
        <BackHeader title={t('announcements.title')} fallbackHref="/announcements" />
        <View style={{ gap: spacing.md, paddingTop: spacing.xl }}>
          <Notice tone="info" message={t('announcements.removed.body')} />
          <AppText variant="display">{t('announcements.removed.title')}</AppText>
          <Button label={t('announcements.removed.action')} variant="secondary" onPress={() => router.replace('/announcements')} />
        </View>
      </Screen>
    );
  }

  const related = ((card as { related?: AnnouncementRelated[] }).related ?? []).filter(
    (item) => item && item.id !== card.id
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <BackHeader title={t('announcements.title')} fallbackHref="/announcements" />

      {archived ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="info" message={t('announcements.archive.notice')} />
        </View>
      ) : null}

      {card.cover_url ? (
        <Image
          source={{ uri: card.cover_url }}
          style={{ width: '100%', height: 180, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong }}
          contentFit="cover"
          transition={200}
        />
      ) : null}

      <View style={{ gap: spacing.sm, paddingTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          <View style={pillStyle}>
            <AppText variant="small" color={colors.accent}>
              {t(`announcements.category.${card.category}`)}
            </AppText>
          </View>
          {card.urgency !== 'normal' ? (
            <View style={[pillStyle, { backgroundColor: card.urgency === 'urgent' ? colors.dangerSoft : colors.warningSoft }]}>
              <AppText variant="small" color={card.urgency === 'urgent' ? colors.danger : colors.warning}>
                {card.urgency === 'urgent' ? t('announcements.badge.urgent') : t('announcements.badge.important')}
              </AppText>
            </View>
          ) : null}
          {stamp ? (
            <AppText variant="small" color={colors.muted}>
              {stamp}
            </AppText>
          ) : null}
        </View>

        <AppText variant="display">{stripChipTokens(card.title) || t('announcements.fallbackTitle')}</AppText>

        {card.fallback ? (
          <AppText variant="caption" color={colors.muted}>
            {t('announcements.language.fallback')}
          </AppText>
        ) : null}

        <View style={{ height: spacing.xs }} />
        <AnnouncementBody card={card} locale={language} />
      </View>

      {related.length > 0 ? (
        <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
          <AppText variant="heading">{t('announcements.related')}</AppText>
          {related.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => router.push(announcementHref(item.id))}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: pressed ? colors.surfaceStrong : colors.surface,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="body" numberOfLines={2}>
                  {stripChipTokens(item.title)}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t(`announcements.category.${item.category}`)}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}

const pillStyle = {
  borderRadius: radius.full,
  paddingHorizontal: spacing.sm,
  paddingVertical: 2,
  backgroundColor: colors.accentSoft,
};
