import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { AnnouncementBody } from '../AnnouncementContent';
import { AnnouncementMotionPreview } from '../AnnouncementBanner';
import { ANIMATION_STYLE_LABELS, resolveBannerMotion } from '../animations';
import { stripChipTokens } from '../tokens';
import type {
  AnnouncementBlock,
  AnnouncementCard,
  AnnouncementCategory,
  AnnouncementChip,
  AnnouncementMedia,
  AnnouncementPresentation,
  AnnouncementUrgency,
} from '../types';
import type { AdminAnnouncementRecord, ChipDraft, LocaleCoverage, MediaDraft, PublishCheck } from '../adminApi';
import { PublishCheckList } from './PublishChecks';
import { RowActions } from './fields';

/**
 * 7. adım — önizleme.
 *
 * A: kullanıcının Keşfet ekranında göreceği şeridin BİREBİR aynısı (aynı
 * resolveBannerMotion çıktısı, aynı 52 px satır). B: detay ekranının gövde
 * katmanı (AnnouncementBody) — metin içi butonlar burada gerçek stiliyle çizilir.
 *
 * Önizlemedeki çipler clickable:false ile gelir: yönetim panelinden yapılan
 * dokunuşlar kullanıcı ölçümüne (app_announcement_events) YAZILMAZ. Butonun
 * hedefini denemek isteyen 4. adımdaki “Hedefi test et” düğmesini kullanır.
 */

const CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  general: 'Genel',
  feature: 'Yeni Özellik',
  campaign: 'Kampanya',
  important: 'Önemli',
  security: 'Güvenlik',
  maintenance: 'Bakım',
  event: 'Etkinlik',
  coin_vip: 'Coin & VIP',
};

export interface PreviewModel {
  id: string;
  code: string;
  category: AnnouncementCategory;
  urgency: AnnouncementUrgency;
  weight: number;
  sourceLocale: string;
  showInBanner: boolean;
  showInCenter: boolean;
  startsAt: string;
  endsAt: string | null;
  coverUrl: string | null;
  coverKind: string | null;
  videoUrl: string | null;
  /** FAZ 6: null = küresel varsayılan; önizleme devralmayı burada çözer. */
  bannerTheme: string | null;
  bannerAccent: string | null;
  bannerIcon: string | null;
  source: { title: string; excerpt: string; blocks: AnnouncementBlock[] };
  coverage: Record<string, LocaleCoverage>;
  chips: ChipDraft[];
  media: MediaDraft[];
  presentation: AnnouncementPresentation | null;
  checks: PublishCheck[];
  blocking: number;
}

export function fromRecord(record: AdminAnnouncementRecord, overrides: Partial<PreviewModel> = {}): PreviewModel {
  return {
    id: record.id,
    code: record.code,
    category: record.category,
    urgency: record.urgency,
    weight: record.weight,
    sourceLocale: record.source_locale,
    showInBanner: record.show_in_banner,
    showInCenter: record.show_in_center,
    startsAt: record.starts_at,
    endsAt: record.ends_at,
    coverUrl: record.cover_url,
    coverKind: record.cover_kind,
    videoUrl: record.video_url,
    bannerTheme: record.banner_theme ?? null,
    bannerAccent: record.banner_accent ?? null,
    bannerIcon: record.banner_icon ?? null,
    source: {
      title: record.title,
      excerpt: record.excerpt ?? '',
      blocks: record.blocks ?? [],
    },
    coverage: record.coverage ?? {},
    chips: record.links.map((link) => ({
      token: link.token,
      kind: link.kind,
      target_kind: link.target_kind,
      target_key: link.target_key,
      target_route: link.target_route,
      url: link.url,
      labels: link.labels ?? {},
      style: link.style,
      icon: link.icon,
      enabled: link.enabled,
    })),
    media: record.media.map((row) => ({
      kind: row.kind,
      url: row.url,
      poster_url: row.poster_url,
      alt: row.alt,
    })),
    presentation: null,
    checks: record.checks ?? [],
    blocking: record.blocking ?? 0,
    ...overrides,
  };
}

export function PreviewPanel({ model, locales }: { model: PreviewModel; locales: string[] }) {
  const options = [model.sourceLocale, ...locales.filter((code) => code !== model.sourceLocale)];
  const [locale, setLocale] = useState(model.sourceLocale);
  const [paused, setPaused] = useState(false);
  const [runKey, setRunKey] = useState(0);

  const motion = useMemo(() => resolveBannerMotion(model.presentation, previewTheme(model)), [model]);
  const card = useMemo(() => previewCard(model, locale), [model, locale]);
  const fallback = locale !== model.sourceLocale && card.locale_used === model.sourceLocale;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Görüntülenecek dil
        </AppText>
        <RowActions>
          {options.map((code) => {
            const active = code === locale;
            const state = code === model.sourceLocale ? 'kaynak' : model.coverage[code]?.status ?? 'missing';
            return (
              <Button
                key={code}
                label={`${code} · ${stateLabel(state)}`}
                variant={active ? 'primary' : 'secondary'}
                onPress={() => setLocale(code)}
              />
            );
          })}
        </RowActions>
        {fallback ? (
          <AppText variant="small" color={colors.warning}>
            Bu dilde onaylı çeviri yok; kullanıcı bir üst halkayı (hesap → cihaz → İngilizce)
            görür. Zincire İngilizce de dahil değilse duyuru o kullanıcıya HİÇ görünmez.
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" style={{ fontWeight: '700' }}>
          A — Keşfet bannerı ({motion.dwellMs / 1000} sn duruş · {ANIMATION_STYLE_LABELS[motion.style]})
        </AppText>
        {!model.showInBanner ? (
          <AppText variant="small" color={colors.warning}>
            “Bannerda göster” kapalı — kullanıcı bu şeridi görmez.
          </AppText>
        ) : null}
        {/* runKey ile yeniden kurma: “Tekrar oynat” döngüyü sıfırdan başlatır. */}
        <AnnouncementMotionPreview
          key={`${motion.style}-${motion.theme}-${runKey}`}
          motion={motion}
          paused={paused}
          icon={model.bannerIcon}
        >
          <View
            style={{
              borderRadius: radius.full,
              paddingHorizontal: 8,
              paddingVertical: 2,
              backgroundColor:
                model.urgency === 'urgent' || model.urgency === 'important'
                  ? motion.skin.badge
                  : 'transparent',
              borderWidth:
                model.urgency === 'urgent' || model.urgency === 'important' ? 0 : 1,
              borderColor: motion.skin.hairline,
            }}
          >
            <AppText variant="small" color={motion.ink} numberOfLines={1}>
              {model.urgency === 'urgent'
                ? 'ACİL'
                : model.urgency === 'important'
                  ? 'ÖNEMLİ'
                  : CATEGORY_LABELS[model.category]}
            </AppText>
          </View>
          <AppText variant="body" color={motion.ink} numberOfLines={1} style={{ flex: 1, fontWeight: '600' }}>
            {stripChipTokens(card.title) || 'Başlık boş'}
          </AppText>
        </AnnouncementMotionPreview>
        <RowActions>
          <Button
            label={paused ? 'Oynat' : 'Durdur'}
            variant="secondary"
            onPress={() => setPaused((value) => !value)}
          />
          <Button label="Tekrar oynat" variant="ghost" onPress={() => setRunKey((value) => value + 1)} />
        </RowActions>
      </View>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" style={{ fontWeight: '700' }}>
          B — Duyuru detayı
        </AppText>
        {!model.showInCenter ? (
          <AppText variant="small" color={colors.warning}>
            “Duyuru merkezinde göster” kapalı — kullanıcı detaya yalnızca banner üzerinden ulaşır.
          </AppText>
        ) : null}
        <View
          style={{
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            padding: spacing.md,
            gap: spacing.md,
          }}
        >
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {CATEGORY_LABELS[model.category]} · {card.locale_used}
            </AppText>
            <AppText variant="title">{stripChipTokens(card.title) || 'Başlık boş'}</AppText>
            {card.excerpt ? (
              <AppText variant="body" color={colors.textSecondary}>
                {stripChipTokens(card.excerpt)}
              </AppText>
            ) : null}
          </View>
          <AnnouncementBody card={card} locale={card.locale_used} />
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" style={{ fontWeight: '700' }}>
          Yayın kontrol listesi
        </AppText>
        <PublishCheckList checks={model.checks} blocking={model.blocking} />
      </View>
    </View>
  );
}

/**
 * Devralmayı istemcide çözer: sunucu kartı zaten çözülmüş gönderir, ama panelde
 * taslak henüz kaydedilmemiş olabilir — o durumda küresel varsayılana bakılır.
 */
function previewTheme(model: PreviewModel) {
  return {
    banner_theme: model.bannerTheme ?? model.presentation?.banner_theme ?? 'brand',
    banner_accent: model.bannerAccent ?? model.presentation?.banner_accent ?? null,
  };
}

function stateLabel(status: string): string {
  if (status === 'completed') return 'onaylı';
  if (status === 'machine') return 'makine';
  if (status === 'draft') return 'taslak';
  return 'eksik';
}

/**
 * Önizleme kartı: AdminAnnouncementRecord + seçili dilin coverage satırından,
 * kullanıcının göreceği AnnouncementCard’ı üretir. Etiket dil zinciri burada
 * KABA tahmindir (etiket yoksa kaynak dil etiketi); gerçek zincir RPC’dedir.
 */
function previewCard(model: PreviewModel, locale: string): AnnouncementCard {
  const sourceLocale = model.sourceLocale;
  const row = locale === sourceLocale ? null : model.coverage[locale];
  const approved = locale === sourceLocale || (row && row.status === 'completed');
  const using = approved && row ? row : null;
  const localeUsed = using ? locale : sourceLocale;
  const text = using
    ? {
        title: using.title || model.source.title,
        excerpt: using.excerpt || model.source.excerpt,
        blocks: using.blocks?.length ? using.blocks : model.source.blocks,
      }
    : {
        title: model.source.title,
        excerpt: model.source.excerpt,
        blocks: model.source.blocks,
      };

  const chips: AnnouncementChip[] = model.chips.map((chip, index) => ({
    id: `${chip.token}-preview`,
    token: chip.token,
    kind: chip.kind,
    target_kind: chip.target_kind,
    target_key: chip.target_key,
    target_route: chip.target_route,
    url: chip.url,
    label: chip.labels[localeUsed] ?? chip.labels[sourceLocale] ?? '',
    label_locale: chip.labels[localeUsed] ? localeUsed : sourceLocale,
    style: chip.style,
    icon: chip.icon,
    position: index + 1,
    // Panelde dokunuş ölçümü YAZILMASIN diye hedef bilinçli olarak pasif.
    clickable: false,
    enabled: chip.enabled,
  }));

  const media: AnnouncementMedia[] = model.media
    .filter((item) => Boolean(item.url))
    .map((item, index) => ({
      id: `media-${index}`,
      kind: item.kind,
      url: item.url,
      poster_url: item.poster_url ?? null,
      alt: item.alt ?? null,
      position: index + 1,
    }));

  return {
    id: model.id,
    code: model.code,
    category: model.category,
    urgency: model.urgency,
    weight: model.weight,
    locale_used: localeUsed,
    fallback: localeUsed !== locale,
    title: text.title,
    excerpt: text.excerpt,
    blocks: text.blocks,
    show_in_banner: model.showInBanner,
    show_in_center: model.showInCenter,
    cover_url: model.coverUrl,
    cover_kind: model.coverKind,
    video_url: model.videoUrl,
    banner_theme: previewTheme(model).banner_theme,
    banner_accent: previewTheme(model).banner_accent,
    banner_icon: model.bannerIcon,
    starts_at: model.startsAt,
    ends_at: model.endsAt,
    published_at: null,
    media,
    links: chips,
    is_read: false,
    read_at: null,
  };
}
