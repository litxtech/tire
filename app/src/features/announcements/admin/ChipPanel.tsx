import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { ALL_FEATURES, type FlatFeature } from '@/features/featureControls/catalog';
import type { AnnouncementChipKind, AnnouncementTargetKind } from '../types';
import type { ChipDraft } from '../adminApi';
import {
  CHIP_KIND_OPTIONS,
  CHIP_STYLE_OPTIONS,
  TARGET_KIND_OPTIONS,
  isValidIcon,
  isValidMediaUrl,
  isValidTargetKey,
  isPublishableRoute,
} from '../adminApi';
import { nextChipToken } from '../tokens';
import { Field, MultiOptionRow, OptionList, RowActions, TextRow, ToggleRow } from './fields';

/**
 * Metin içi buton (çip) paneli — master plan'ın kullanıcıdan alınan ek Özelliği:
 * yönetici butonu metnin istediği karakterine taşır, kullanıcı dokununca ilgili
 * özellik açılır.
 *
 * İki parça ayrı yerde durur ve panel bunu yöneticiye açık açık gösterir:
 *  - ÇİPİN KİMLİĞİ (etiket/hedef/stil) burada, app_announcement_links satırında.
 *  - ÇİPİN YERİ metnin içindeki ⟦token⟧ yazısıdır; Gövde editörü onu ekler.
 * Bu yüzden panel hem "metinde görünüyor mu" hem "etiketi var mı" uyarısını verir.
 */

const KIND_LABELS: Record<AnnouncementChipKind, string> = {
  inline: 'Metin içi',
  cta: 'Blok butonu',
  link: 'Alt bağlantı',
};

const TARGET_LABELS: Record<AnnouncementTargetKind, string> = {
  route: 'Ekran',
  in_app_web: 'Web sayfası',
  external: 'Dış bağlantı',
};

export interface ChipPanelProps {
  chips: ChipDraft[];
  onChange: (chips: ChipDraft[]) => void;
  /** Metinlerde bulunan token'lar; yönetici çipi silmeyi unutursa burada görünür. */
  textTokens: string[];
  locales: string[];
  sourceLocale: string;
  busy?: boolean;
  onSave: () => void;
  /** Hedefi gerçekten açar (ölçüm YAZMAZ): yönetici butonun doğru ekranı açtığını görsün. */
  onTestTarget?: (chip: ChipDraft) => void;
}

export function ChipPanel({
  chips,
  onChange,
  textTokens,
  locales,
  sourceLocale,
  busy,
  onSave,
  onTestTarget,
}: ChipPanelProps) {
  const [openToken, setOpenToken] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);

  const tokens = chips.map((chip) => chip.token);
  const missingInText = chips.filter(
    (chip) => chip.kind !== 'cta' && !textTokens.includes(chip.token)
  );
  const orphaned = textTokens.filter((token) => !tokens.includes(token));

  const update = (token: string, patch: Partial<ChipDraft>) => {
    onChange(chips.map((chip) => (chip.token === token ? { ...chip, ...patch } : chip)));
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= chips.length) return;
    const copy = chips.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  };

  const add = () => {
    const token = nextChipToken(tokens);
    if (!token) return;
    const draft: ChipDraft = {
      token,
      kind: 'inline',
      target_kind: 'route',
      target_key: null,
      target_route: null,
      url: null,
      labels: { [sourceLocale]: '' },
      style: 'pill',
      icon: 'sparkles',
      enabled: true,
    };
    onChange([...chips, draft]);
    setOpenToken(token);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ borderRadius: radius.sm, backgroundColor: colors.accentSoft, padding: spacing.md }}>
        <AppText variant="small" color={colors.accent}>
          Çipi buradan tanımla, ardından 1. adımdaki metnin içinde imleci istediğin
          karaktere koyup “▸ Buton ekle” ile yerleştir. Metni başka dile çevirirken
          token’ı da taşırsan buton o dilde de aynı cümlenin içinde çıkar.
        </AppText>
      </View>

      {chips.length === 0 ? (
        <AppText variant="caption" color={colors.muted}>
          Henüz buton yok. En fazla 12 çip (metin içi + blok butonu birlikte).
        </AppText>
      ) : null}

      {chips.map((chip, index) => {
        const open = openToken === chip.token;
        const inText = textTokens.includes(chip.token) || chip.kind === 'cta';
        const label = chip.labels[sourceLocale] ?? '';
        const problems = chipProblems(chip, locales);
        return (
          <View
            key={chip.token}
            style={{
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: open ? colors.accent : colors.border,
              backgroundColor: colors.surface,
              padding: spacing.md,
              gap: spacing.sm,
            }}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpenToken(open ? null : chip.token)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <Ionicons
                name={chip.target_kind === 'route' ? 'phone-portrait-outline' : 'globe-outline'}
                size={17}
                color={chip.enabled ? colors.accent : colors.muted}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
                  {chip.token} · {label || 'etiket yok'}
                </AppText>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {KIND_LABELS[chip.kind]} · {TARGET_LABELS[chip.target_kind]} ·{' '}
                  {chip.target_route ?? chip.url ?? 'hedef yok'}
                </AppText>
              </View>
              {!inText ? (
                <AppText variant="small" color={colors.warning}>
                  metinde yok
                </AppText>
              ) : null}
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
            </Pressable>

            {open ? (
              <View style={{ gap: spacing.md }}>
                <Field label="Tür" hint="Metin içi: cümlenin içinde akar. Blok butonu: ayrı satırda tam genişlik. Alt bağlantı: detayın altında liste.">
                  <OptionList
                    value={chip.kind}
                    onChange={(kind) => update(chip.token, { kind: kind as AnnouncementChipKind })}
                    options={CHIP_KIND_OPTIONS.map((option) => ({
                      value: option.value,
                      label: option.label,
                      hint: option.hint,
                    }))}
                  />
                </Field>

                <Field label="Hedef türü">
                  <OptionList
                    value={chip.target_kind}
                    onChange={(targetKind) => {
                      const next = targetKind as AnnouncementTargetKind;
                      update(chip.token, {
                        target_kind: next,
                        // Sunucu ikisini birden dolu kabul etmiyor: route → url null,
                        // web/dış → target_route null.
                        ...(next === 'route' ? { url: null } : { target_route: null }),
                      });
                    }}
                    options={TARGET_KIND_OPTIONS.map((option) => ({
                      value: option.value,
                      label: option.label,
                      hint: option.hint,
                    }))}
                  />
                </Field>

                {chip.target_kind === 'route' ? (
                  <Field
                    label="Uygulama ekranı"
                    hint="Kılavuzdan seç; özellik yönetiminde kapalıysa kullanıcı butonu pasif görür."
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPicking(chip.token)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        borderRadius: radius.sm,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceStrong,
                        padding: spacing.md,
                        minHeight: 46,
                      }}
                    >
                      <Ionicons name="navigate-outline" size={17} color={colors.accent} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="caption">{chip.target_route || 'Ekran seçilmedi'}</AppText>
                        <AppText variant="small" color={colors.muted}>
                          {ALL_FEATURES.filter((feature) => typeof feature.route === 'string').length} ekran
                        </AppText>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                    </Pressable>
                  </Field>
                ) : (
                  <TextRow
                    label={chip.target_kind === 'in_app_web' ? 'Uygulama içi web adresi' : 'Dış bağlantı adresi'}
                    value={chip.url ?? ''}
                    onChange={(url) => update(chip.token, { url: url || null })}
                    placeholder="https://…"
                    autoCapitalize="none"
                    hint={
                      chip.target_kind === 'in_app_web'
                        ? 'Adres ekranın altından yükselen sayfada açılır, tarayıcıya gitmez.'
                        : 'Sistem tarayıcısında açılır.'
                    }
                  />
                )}

                <Field label="Etiketler" hint="Kaynak dil etiketi zorunlu; çeviriler etiket dilinde yazılsın. 40 karakter sınırı var.">
                  <View style={{ gap: spacing.sm }}>
                    {locales.map((locale) => (
                      <TextRow
                        key={locale}
                        label={locale === sourceLocale ? `${locale} (kaynak)` : locale}
                        value={chip.labels[locale] ?? ''}
                        onChange={(value) =>
                          update(chip.token, { labels: { ...chip.labels, [locale]: value.slice(0, 40) } })
                        }
                        maxLength={40}
                        placeholder={locale === sourceLocale ? 'Örn: Yeni özelliği dene' : 'Çevirisi (boşsa kaynak dil kullanılır)'}
                      />
                    ))}
                  </View>
                </Field>

                <Field label="Görünüm">
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    {CHIP_STYLE_OPTIONS.map((option) => {
                      const active = chip.style === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          onPress={() => update(chip.token, { style: option.value })}
                          style={{
                            borderRadius: radius.full,
                            borderWidth: 1,
                            borderColor: active ? colors.accent : colors.border,
                            backgroundColor: active ? colors.accentSoft : colors.surface,
                            paddingHorizontal: spacing.lg,
                            minHeight: 40,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <AppText variant="caption">{option.label}</AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </Field>

                <TextRow
                  label="Simge"
                  value={chip.icon ?? ''}
                  onChange={(icon) => update(chip.token, { icon: icon || null })}
                  placeholder="sparkles"
                  autoCapitalize="none"
                  hint="Ionicons adı, küçük harf: sparkles, rocket-outline, gift-outline, volume-high-outline"
                />

                <ToggleRow
                  label="Buton aktif"
                  hint="Kapatırsan kullanıcı metinde yalnızca düz yazı görür; token kaybolmaz."
                  value={chip.enabled}
                  onChange={(enabled) => update(chip.token, { enabled })}
                />

                {problems.length ? (
                  <View style={{ gap: 2 }}>
                    {problems.map((problem) => (
                      <AppText key={problem} variant="small" color={colors.danger}>
                        • {problem}
                      </AppText>
                    ))}
                  </View>
                ) : null}

                <RowActions>
                  <Button label="Kaydet ve kapat" variant="secondary" onPress={() => setOpenToken(null)} />
                  {onTestTarget && (chip.target_route || chip.url) ? (
                    <Button label="Hedefi test et" variant="ghost" onPress={() => onTestTarget(chip)} />
                  ) : null}
                  <Button
                    label="Çipi sil"
                    variant="danger"
                    onPress={() => {
                      onChange(chips.filter((item) => item.token !== chip.token));
                      setOpenToken(null);
                    }}
                  />
                </RowActions>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <MiniTap icon="chevron-up" label="Yukarı" disabled={index === 0} onPress={() => move(index, -1)} />
              <MiniTap
                icon="chevron-down"
                label="Aşağı"
                disabled={index === chips.length - 1}
                onPress={() => move(index, 1)}
              />
              <AppText variant="small" color={colors.muted}>
                Sıra: {index + 1}
              </AppText>
            </View>
          </View>
        );
      })}

      {missingInText.length ? (
        <AppText variant="small" color={colors.warning}>
          Bu çipler hiçbir metinde görünmüyor: {missingInText.map((chip) => chip.token).join(', ')}.
          Yayınlanırsa kullanıcı butonu göremez.
        </AppText>
      ) : null}
      {orphaned.length ? (
        <AppText variant="small" color={colors.danger}>
          Metinde {orphaned.join(', ')} token’ları var ama böyle bir çip tanımlı değil. O yer düz
          metne dönüşür; ya çipi ekleyin ya metinden token’ı silin.
        </AppText>
      ) : null}

      <RowActions>
        <Button
          label="Buton ekle"
          variant="secondary"
          disabled={chips.length >= 12}
          onPress={add}
        />
        <Button label="Butonları kaydet" onPress={onSave} loading={busy} />
      </RowActions>

      {picking ? (
        <FeaturePicker
          onClose={() => setPicking(null)}
          onPick={(feature) => {
            update(picking, {
              target_kind: 'route',
              target_key: feature.key,
              target_route: feature.route ?? null,
              url: null,
            });
            setPicking(null);
          }}
        />
      ) : null}
    </View>
  );
}

function chipProblems(chip: ChipDraft, locales: string[]): string[] {
  const problems: string[] = [];
  if (!chip.target_route && chip.target_kind === 'route') problems.push('Uygulama ekranı seçilmedi.');
  if (chip.target_kind === 'route' && !isValidTargetKey(chip.target_key)) {
    problems.push('Hedef anahtarı eksik (küçük harf, rakam, nokta).');
  }
  if (chip.target_kind === 'route' && chip.target_route && !isPublishableRoute(chip.target_route)) {
    problems.push('Ekran adresi geçersiz (mutlak yol olmalı, dinamik segment olmamalı).');
  }
  if (chip.target_kind !== 'route') {
    if (!chip.url) problems.push('Adres boş.');
    else if (!isValidMediaUrl(chip.url)) problems.push('Adres https:// ile başlamalı ve 500 karakteri geçmemeli.');
  }
  if (!isValidIcon(chip.icon)) problems.push('Simge adı geçersiz (küçük harf, rakam, - _).');
  const labels = Object.entries(chip.labels).filter(([locale]) => locales.includes(locale));
  if (!labels.length) problems.push('Hiç etiket yazılmamış.');
  return problems;
}

function MiniTap({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={{ opacity: disabled ? 0.3 : 1, paddingHorizontal: 4 }}
    >
      <Ionicons name={icon} size={16} color={colors.textSecondary} />
    </Pressable>
  );
}

/**
 * Özellik seçici: featureControls kataloğundaki ekranlar. Dinamik segmentli
 * rotalar ([] gibi) listelenmez — istemcide açılamazlar, yayınlanırsa ölü buton olur.
 */
function FeaturePicker({ onPick, onClose }: { onPick: (feature: FlatFeature) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const options = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr-TR');
    return ALL_FEATURES.filter(
      (feature) =>
        typeof feature.route === 'string' &&
        isPublishableRoute(feature.route) &&
        (!needle ||
          feature.label.toLocaleLowerCase('tr-TR').includes(needle) ||
          feature.route.toLocaleLowerCase('tr-TR').includes(needle) ||
          feature.key.toLocaleLowerCase('tr-TR').includes(needle))
    );
  }, [query]);

  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <TextRow
          label="Ekran ara"
          value={query}
          onChange={setQuery}
          placeholder="Örn: cüzdan, STAR, dünya saati"
        />
      </View>
      <ScrollView style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.xs }}>
          {options.length === 0 ? (
            <AppText variant="caption" color={colors.muted}>
              Eşleşen ekran yok.
            </AppText>
          ) : null}
          {options.map((feature) => (
            <MultiOptionRow
              key={`${feature.key}-${feature.route}`}
              label={feature.label}
              hint={`${feature.groupTitle} · ${feature.route}`}
              selected={false}
              onToggle={() => onPick(feature)}
              icon="navigate-outline"
            />
          ))}
        </View>
      </ScrollView>
      <View style={{ padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Button label="Vazgeç" variant="secondary" onPress={onClose} />
      </View>
    </View>
  );
}
