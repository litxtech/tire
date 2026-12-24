import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage } from '@/features/admin/api';
import { InfoBanner, SectionCard, SegmentedControl } from '@/features/admin/ui';
import { AnnouncementMotionPreview } from '../AnnouncementBanner';
import { ANIMATION_PRESETS, resolveBannerMotion } from '../animations';
import { setAnnouncementSettings } from '../adminApi';
import type { AdminSettingsRow } from '../adminApi';
import { toPresentation } from './presentation';
import { useReducedMotion } from '../useReducedMotion';
import { Field, NumberRow, ToggleRow } from './fields';
import { ThemePanel } from './ThemePanel';

/**
 * Platform ayarları + animasyon simülasyonu (master plan 7. bölüm).
 *
 * Simülasyon GERÇEK banner bileşenini kullanır ve aynı resolveBannerMotion
 * çıktısını alır: yani kaydırıcıyı oynatınca gördüğün hareket, Keşfet ekranındaki
 * şeridin hareketidir. “Farklı bir demo” değil, aynı kodun ikinci çağrısıdır.
 */

const STYLE_IDS = ANIMATION_PRESETS.map((preset) => preset.id);

export function SettingsPanel({
  initial,
  onSaved,
}: {
  initial: AdminSettingsRow;
  onSaved: (row: AdminSettingsRow) => void;
}) {
  const [draft, setDraft] = useState<AdminSettingsRow>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const reduced = useReducedMotion();

  // Taslak `initial` ile AÇILIŞTA bir kez dolar; sunucu satırı gerçekten değiştiğinde
  // (updated_at) üst bileşen key'i değiştirir ve panel yeniden kurulur. Bu, arka plandaki
  // eş kimlikli refetch'lerin kaydedilmemiş düzenlemeleri silmemesini sağlar.
  const motion = useMemo(() => resolveBannerMotion(toPresentation(draft)), [draft]);
  const dirty = useMemo(() => diff(initial, draft), [initial, draft]);

  const save = async () => {
    if (!Object.keys(dirty).length) return;
    setBusy(true);
    setError(null);
    try {
      const row = await setAnnouncementSettings(dirty);
      setDraft(row);
      onSaved(row);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <SectionCard title="Simülasyon" subtitle="Ayarlar kaydedilmeden önce burada canlı denenir.">
        <View style={{ gap: spacing.sm }}>
          <AnnouncementMotionPreview
            key={`${motion.style}-${motion.theme}-${runKey}`}
            motion={motion}
            paused={paused}
            icon={draft.banner_icon}
          >
            <AppText variant="body" color={motion.ink} numberOfLines={1} style={{ flex: 1, fontWeight: '600' }}>
              Yeni özellik: dünya saati ve STAR yarışması yayında
            </AppText>
          </AnnouncementMotionPreview>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Button
              label={paused ? 'Oynat' : 'Durdur'}
              variant="secondary"
              onPress={() => setPaused((value) => !value)}
            />
            <Button label="Tekrar oynat" variant="ghost" onPress={() => setRunKey((value) => value + 1)} />
          </View>
          <AppText variant="small" color={colors.muted}>
            Cihazda “hareketi azalt” açık ise ({reduced ? 'şu an AÇIK' : 'şu an kapalı'}) kullanıcı şeridi
            durağan görür; panel durdurduğunda da aynı duraş kareyi görürsün.
          </AppText>
          <AppText variant="small" color={colors.muted}>
            Dönüş: {motion.transition} · geçiş {motion.transition === 'fade' ? motion.fadeMs : motion.slideMs} ms ·
            akış {Math.round(motion.cycleMs / 100) / 10} sn · parlaklık {Math.round(motion.glowOpacity * 100)}% ·
            kenar {Math.round(motion.edgeAlpha * 100)}%
          </AppText>
          <AppText variant="small" color={colors.muted}>
            Palet: {motion.skin.label}
            {motion.skin.accent ? ` · vurgu ${motion.skin.accent}` : ''} · metin{' '}
            {motion.skin.onLight ? 'koyu' : 'beyaz'}
            {draft.banner_icon ? ` · rozet ${draft.banner_icon}` : ''}
          </AppText>
        </View>
      </SectionCard>

      <SectionCard title="Görünürlük">
        <View style={{ gap: spacing.sm }}>
          <ToggleRow
            label="Duyuru merkezi açık"
            hint="Kapatırsan zil ve /announcements ekranı kapanır; banner yine çalışır."
            value={draft.center_enabled}
            onChange={(center_enabled) => setDraft({ ...draft, center_enabled })}
          />
          <ToggleRow
            label="Keşfet bannerı açık"
            hint="Kapatırsan ana ekranda şerit hiç çizilmez, yer kaplamaz."
            value={draft.banner_enabled}
            onChange={(banner_enabled) => setDraft({ ...draft, banner_enabled })}
          />
          <ToggleRow
            label="Okunmadı rozeti"
            hint="Zilde ve şeritte sayı gösterilir."
            value={draft.unread_badge_enabled}
            onChange={(unread_badge_enabled) => setDraft({ ...draft, unread_badge_enabled })}
          />
          <ToggleRow
            label="Yeni duyuruda push varsayılanı açık"
            hint="Yeni kayıt formunda push düğmesi açık gelir; her duyuruda ayrıca onaylanır."
            value={draft.push_default_enabled}
            onChange={(push_default_enabled) => setDraft({ ...draft, push_default_enabled })}
          />
          <ToggleRow
            label="Çeviri yoksa kaynak dile düş"
            hint="Kapalıysa eksik dilden kullanıcıya hiç gösterilmez."
            value={draft.fallback_to_source}
            onChange={(fallback_to_source) => setDraft({ ...draft, fallback_to_source })}
          />
          <NumberRow
            label="Bannerda en fazla duyuru"
            value={draft.max_banner_items}
            onChange={(max_banner_items) => setDraft({ ...draft, max_banner_items })}
            min={1}
            max={8}
            hint="Şerit tek satır döner; sıra weight ve yayın tarihine göre sunucuda belirlenir."
          />
        </View>
      </SectionCard>

      <SectionCard
        title="Şerit teması"
        subtitle="Duyuru kendi paletini seçmediyse Keşfet şeridi bu renkleri kullanır."
      >
        <ThemePanel
          allowDefault={false}
          value={{ theme: draft.banner_theme, accent: draft.banner_accent, icon: draft.banner_icon }}
          onChange={({ theme, accent, icon }) =>
            setDraft({ ...draft, banner_theme: theme ?? 'brand', banner_accent: accent, banner_icon: icon })
          }
          presentation={toPresentation(draft)}
          showPreview={false}
        />
      </SectionCard>

      <SectionCard title="Animasyon stili" subtitle="Beş hazır stil; seçim gerçek şeride uygulanır.">
        <View style={{ gap: spacing.sm }}>
          {ANIMATION_PRESETS.map((preset) => {
            const active = draft.animation_style === preset.id;
            return (
              <View
                key={preset.id}
                style={{
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                  padding: spacing.md,
                  gap: spacing.sm,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View style={{ flexDirection: 'row', gap: 3 }}>
                    {preset.swatches.map((swatch, index) => (
                      <View
                        key={`${preset.id}-${index}`}
                        style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: swatch }}
                      />
                    ))}
                  </View>
                  <AppText variant="caption" style={{ flex: 1, fontWeight: active ? '700' : '500' }}>
                    {preset.label}
                  </AppText>
                  <Button
                    label={active ? 'Seçili' : 'Seç'}
                    variant={active ? 'primary' : 'secondary'}
                    onPress={() => setDraft({ ...draft, animation_style: preset.id })}
                  />
                </View>
                <AppText variant="small" color={colors.textSecondary}>
                  {preset.description}
                </AppText>
              </View>
            );
          })}
          {!STYLE_IDS.includes(draft.animation_style as never) ? (
            <AppText variant="small" color={colors.warning}>
              Kayıtlı stil tanınmadı; ilk kayıtta Soft Glow’a düşer.
            </AppText>
          ) : null}
        </View>
      </SectionCard>

      <SectionCard title="Hareket derinliği">
        <View style={{ gap: spacing.md }}>
          <NumberRow
            label="Parlama şiddeti"
            value={draft.glow_intensity}
            onChange={(glow_intensity) => setDraft({ ...draft, glow_intensity })}
            min={0}
            max={100}
            step={5}
            suffix="%"
            hint="Üst katmanın tepe opaklığı. 0 = duraş renk, 100 = en belirgin parlama."
          />
          <NumberRow
            label="Kenar ışığı"
            value={draft.edge_glow}
            onChange={(edge_glow) => setDraft({ ...draft, edge_glow })}
            min={0}
            max={100}
            step={5}
            suffix="%"
            hint="Şeridin çerçeve çizgisinin görünürlüğü."
          />
          <NumberRow
            label="Duruş süresi"
            value={draft.rotate_seconds}
            onChange={(rotate_seconds) => setDraft({ ...draft, rotate_seconds })}
            min={4}
            max={60}
            suffix="sn"
            hint="Bir duyurunun şeritte kaç saniye kalacağı ve akış periyodunun temeli."
          />
          <NumberRow
            label="Kayma süresi"
            value={draft.slide_ms}
            onChange={(slide_ms) => setDraft({ ...draft, slide_ms })}
            min={120}
            max={1200}
            step={20}
            suffix="ms"
          />
          <NumberRow
            label="Solma süresi"
            value={draft.fade_ms}
            onChange={(fade_ms) => setDraft({ ...draft, fade_ms })}
            min={120}
            max={1200}
            step={20}
            suffix="ms"
          />
          <Field label="Geçiş türü">
            <SegmentedControl
              options={[
                { value: 'slide', label: 'Kayarak' },
                { value: 'fade', label: 'Solarak' },
              ]}
              value={draft.transition}
              onChange={(transition) => setDraft({ ...draft, transition: transition as 'slide' | 'fade' })}
            />
          </Field>
        </View>
      </SectionCard>

      {error ? (
        <AppText variant="small" color={colors.danger}>
          {error}
        </AppText>
      ) : null}

      <InfoBanner>
        Kaydet yalnızca değişen alanları gönderir; sunucu alan adlarını, türleri ve
        aralıkları denetler. Her yazma denetim kaydına işlenir.
      </InfoBanner>

      <Button
        label={Object.keys(dirty).length ? `Ayarları kaydet (${Object.keys(dirty).length})` : 'Kaydedilmiş'}
        disabled={!Object.keys(dirty).length}
        loading={busy}
        onPress={() => void save()}
      />
    </View>
  );
}

/** Yalnızca değişen alanlar gider: boş patch sunucuda invalid_settings_payload üretir. */
function diff(initial: AdminSettingsRow, draft: AdminSettingsRow): Partial<AdminSettingsRow> {
  const keys = Object.keys(draft) as (keyof AdminSettingsRow)[];
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key === 'id' || key === 'updated_at' || key === 'updated_by') continue;
    if (draft[key] !== initial[key]) out[key] = draft[key];
  }
  return out as Partial<AdminSettingsRow>;
}
