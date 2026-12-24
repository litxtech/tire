import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import type { AnnouncementBlock } from '../types';
import type { LocaleCoverage, TranslationStatus } from '../adminApi';
import { tokensOfBlocks } from '../adminApi';
import { BlocksEditor, type ChipTokenOption } from './BlocksEditor';
import { Field, RowActions, TextRow } from './fields';

/**
 * 2. adım — diller ve çeviriler.
 *
 * Dil zinciri (uygulama → hesap → cihaz → İngilizce) ve "İngilizce yoksa
 * gösterme" kuralı SUNUCUDA çözülür; panel yalnızca durumları gösterir ve
 * onayı yazar. Makine çevirisi yönetici onaylamadan `completed` olamaz
 * (admin_upsert_app_announcement_translation bunu machine_needs_review ile reddeder).
 */

const STATUS_META: Record<TranslationStatus, { label: string; color: string; tone: string }> = {
  completed: { label: 'Onaylı', color: colors.success, tone: 'checkmark-circle' },
  draft: { label: 'Taslak', color: colors.warning, tone: 'create-outline' },
  machine: { label: 'Makine çevirisi', color: colors.accent, tone: 'sparkles-outline' },
  missing: { label: 'Eksik', color: colors.muted, tone: 'help-circle-outline' },
};

const EDIT_STATUSES: TranslationStatus[] = ['draft', 'machine', 'completed'];

const STATUS_LABELS: Record<TranslationStatus, string> = {
  completed: 'Onaylı — kullanıcıya gösterilir',
  draft: 'Taslak — yayınlanmaz',
  machine: 'Makine çevirisi — onay bekliyor',
  missing: 'Eksik',
};

export interface TranslationDraft {
  locale: string;
  title: string;
  excerpt: string;
  blocks: AnnouncementBlock[];
  status: TranslationStatus;
  machine: boolean;
}

export function TranslationPanel({
  locales,
  sourceLocale,
  coverage,
  source,
  chips,
  busy,
  onSave,
}: {
  locales: string[];
  sourceLocale: string;
  coverage: Record<string, LocaleCoverage>;
  source: { title: string; excerpt: string | null; blocks: AnnouncementBlock[] };
  chips: ChipTokenOption[];
  busy?: boolean;
  onSave: (draft: TranslationDraft) => Promise<void>;
}) {
  const [openLocale, setOpenLocale] = useState<string | null>(null);
  const [draft, setDraft] = useState<TranslationDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const english = coverage.en;
  const englishMissing = sourceLocale !== 'en' && (!english || english.status === 'missing');

  const start = (locale: string) => {
    const row = coverage[locale];
    setError(null);
    setOpenLocale(locale);
    setDraft({
      locale,
      title: row?.title ?? source.title,
      excerpt: row?.excerpt ?? source.excerpt ?? '',
      blocks: row?.blocks?.length ? row.blocks : source.blocks,
      status: row && row.status !== 'missing' ? row.status : 'draft',
      machine: row?.machine ?? false,
    });
  };

  const order = [sourceLocale, ...locales.filter((code) => code !== sourceLocale)];

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ borderRadius: radius.sm, backgroundColor: colors.surface, padding: spacing.md, gap: spacing.xs }}>
        <AppText variant="caption" style={{ fontWeight: '600' }}>
          Kaynak dil: {sourceLocale}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          Kaynak metni 1. adımda düzenlenir. Buradaki tablo diğer dillerin durumunu gösterir;
          dil zinciri sunucuda çözülür — çevirisi olmayan kullanıcı bir üst halkaya düşer.
        </AppText>
        {englishMissing ? (
          <AppText variant="small" color={colors.danger}>
            İngilizce hazır değil: İngilizce’ye düşen hiçbir kullanıcı bu duyuruyu göremez.
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: spacing.xs }}>
        {order.map((locale) => {
          const row = coverage[locale];
          const status: TranslationStatus = locale === sourceLocale ? 'completed' : row?.status ?? 'missing';
          const meta = STATUS_META[status];
          const isSource = locale === sourceLocale;
          return (
            <Pressable
              key={locale}
              accessibilityRole="button"
              onPress={() => (isSource ? undefined : start(locale))}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                borderRadius: radius.sm,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                padding: spacing.md,
                minHeight: 56,
              }}
            >
              <Ionicons name={meta.tone as keyof typeof Ionicons.glyphMap} size={18} color={meta.color} />
              <View style={{ flex: 1 }}>
                <AppText variant="caption" style={{ fontWeight: '600' }}>
                  {locale}
                  {isSource ? ' · kaynak' : ''}
                </AppText>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {isSource ? source.title : row?.title || '—'}
                </AppText>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <AppText variant="small" color={meta.color}>
                  {meta.label}
                </AppText>
                {!isSource && row?.tokens?.length ? (
                  <AppText variant="small" color={colors.muted}>
                    {row.tokens.join(', ')}
                  </AppText>
                ) : null}
              </View>
              <Ionicons
                name={isSource ? 'lock-closed-outline' : 'chevron-forward'}
                size={16}
                color={colors.muted}
              />
            </Pressable>
          );
        })}
      </View>

      {openLocale && draft ? (
        <View
          style={{
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: colors.accent,
            backgroundColor: colors.surface,
            padding: spacing.md,
            gap: spacing.md,
          }}
        >
          <AppText variant="caption" style={{ fontWeight: '700' }}>
            {openLocale} çevirisi
          </AppText>

          <TextRow
            label="Başlık"
            value={draft.title}
            onChange={(title) => setDraft({ ...draft, title: title.slice(0, 90) })}
            maxLength={90}
            hint="Boş bırakılamaz; 2–90 karakter."
          />
          <TextRow
            label="Özet"
            value={draft.excerpt}
            onChange={(excerpt) => setDraft({ ...draft, excerpt: excerpt.slice(0, 180) })}
            multiline
            maxLength={180}
            hint="Banner ve liste satırında gösterilir. Buton yazısını buraya koyma, düz metin kalır."
          />

          <Field
            label="Gövde"
            hint="Kaynak metindeki ⟦a1⟧ gibi token’ları çeviride de aynı cümlenin içine bırak; bırakmazsan o dilde buton görünmez."
          >
            <BlocksEditor
              blocks={draft.blocks}
              chips={chips}
              locale={openLocale}
              onChange={(blocks) => setDraft({ ...draft, blocks })}
            />
          </Field>

          <AppText variant="small" color={colors.textSecondary}>
            Bu metindeki butonlar: {tokensOfBlocks(draft.blocks).join(', ') || 'yok'}
          </AppText>

          <Field label="Durum">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {EDIT_STATUSES.map((status) => {
                const active = draft.status === status;
                return (
                  <Pressable
                    key={status}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setDraft({ ...draft, status, machine: status === 'machine' })}
                    style={{
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: active ? STATUS_META[status].color : colors.border,
                      backgroundColor: active ? `${STATUS_META[status].color}22` : colors.surfaceStrong,
                      paddingHorizontal: spacing.lg,
                      minHeight: 40,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText variant="caption">{STATUS_LABELS[status]}</AppText>
                  </Pressable>
                );
              })}
            </View>
          </Field>

          {error ? (
            <AppText variant="small" color={colors.danger}>
              {error}
            </AppText>
          ) : null}

          <RowActions>
            <Button
              label="Çeviriyi kaydet"
              loading={busy}
              onPress={async () => {
                setError(null);
                try {
                  await onSave(draft);
                  setOpenLocale(null);
                } catch (caught) {
                  setError(caught instanceof Error ? caught.message : 'Kaydedilemedi.');
                }
              }}
            />
            <Button label="Vazgeç" variant="secondary" onPress={() => setOpenLocale(null)} />
          </RowActions>
        </View>
      ) : null}
    </View>
  );
}
