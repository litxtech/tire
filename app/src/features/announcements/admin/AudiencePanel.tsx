import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { ChipBar } from '@/features/admin/ui';
import { activeCountries, countryName, flagEmoji } from '@/features/countries/helpers';
import type { AppLanguage } from '@/i18n/languages';
import type { AnnouncementAudience } from '../adminApi';
import { SEGMENT_OPTIONS, hasAudienceFilter } from '../adminApi';
import { Field, MultiOptionRow, RowActions, TextRow } from './fields';

/**
 * 5. adım — hedef kitle.
 *
 * Sunucu sözünü (app_announcement_audience_match) olduğu gibi yansıtıyoruz:
 * boş/eksik liste = sınırsız. Filtre yazmak DARALTIR, silmek GENİŞLETİR;
 * bu yüzden panelde "temizle" butonları dolaşımın parçasıdır.
 * Filtreler kendi arasında VE ile birleşir (ülke VE dil VE segment VE kullanıcı).
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MODES = [
  { value: 'all', label: 'Tüm kullanıcılar' },
  { value: 'filter', label: 'Seçili kitle' },
];

export function AudiencePanel({
  audience,
  onChange,
  locales,
  language,
}: {
  audience: AnnouncementAudience;
  onChange: (audience: AnnouncementAudience) => void;
  locales: string[];
  language: AppLanguage;
}) {
  const [countryQuery, setCountryQuery] = useState('');
  const selected = audience.countries ?? [];
  const filtered = activeCountries().filter((country) => {
    const needle = countryQuery.trim().toLocaleLowerCase('tr-TR');
    if (!needle) return selected.includes(country.code.toLowerCase());
    return (
      country.nameTr.toLocaleLowerCase('tr-TR').includes(needle) ||
      country.nameEn.toLocaleLowerCase('en-US').includes(needle) ||
      country.code.toLowerCase().includes(needle)
    );
  });

  const invalidIds = (audience.user_ids ?? []).filter((id) => !UUID_PATTERN.test(id.trim()));

  return (
    <View style={{ gap: spacing.md }}>
      <ChipBar
        options={MODES}
        value={hasAudienceFilter(audience) ? 'filter' : 'all'}
        onChange={(value) => onChange(value === 'all' ? {} : { countries: [], locales: [] })}
      />

      {!hasAudienceFilter(audience) ? (
        <AppText variant="small" color={colors.muted}>
          Filtre yok: duyuru yayınlandığında dili çözülen tüm kullanıcılara görünür.
          Sadece dil zinciri (uygulama → hesap → cihaz → İngilizce) devreye girer.
        </AppText>
      ) : (
        <View style={{ gap: 12 }}>
          <Field
            label="Ülkeler"
            hint="Kullanıcının kayıt ülkesi. Boş liste = tüm ülkeler."
            right={
              selected.length ? (
                <AppText
                  variant="small"
                  color={colors.danger}
                  onPress={() => onChange({ ...audience, countries: [] })}
                >
                  temizle ({selected.length})
                </AppText>
              ) : null
            }
          >
            <TextRow
              label="Ülke ara"
              value={countryQuery}
              onChange={setCountryQuery}
              placeholder="Örn: Türkiye, DE, Almanya"
            />
            <View style={{ gap: 4 }}>
              {filtered.slice(0, 12).map((country) => {
                const code = country.code.toLowerCase();
                const on = selected.includes(code);
                return (
                  <MultiOptionRow
                    key={country.code}
                    label={`${flagEmoji(country.code)} ${countryName(country, language)}`}
                    hint={`${country.code} · ${country.language}`}
                    selected={on}
                    icon="flag-outline"
                    onToggle={() =>
                      onChange({
                        ...audience,
                        countries: on ? selected.filter((item) => item !== code) : [...selected, code],
                      })
                    }
                  />
                );
              })}
              {filtered.length === 0 ? (
                <AppText variant="small" color={colors.muted}>
                  Eşleşen ülke yok.
                </AppText>
              ) : null}
              {filtered.length > 12 ? (
                <AppText variant="small" color={colors.muted}>
                  {filtered.length} sonuç — ilk 12 listeleniyor, aramayı daralt.
                </AppText>
              ) : null}
            </View>
          </Field>

          <Field label="Diller" hint="Kullanıcının hesap dili. Boş = tüm diller.">
            <View style={{ gap: 4 }}>
              {locales.map((locale) => {
                const list = audience.locales ?? [];
                const on = list.includes(locale);
                return (
                  <MultiOptionRow
                    key={locale}
                    label={locale}
                    selected={on}
                    icon="language-outline"
                    onToggle={() =>
                      onChange({
                        ...audience,
                        locales: on ? list.filter((item) => item !== locale) : [...list, locale],
                      })
                    }
                  />
                );
              })}
            </View>
          </Field>

          <Field label="Segmentler" hint="Birden fazla segment VE ile birleşir; birlikte yazmak kitleyi daraltır.">
            <View style={{ gap: 4 }}>
              {SEGMENT_OPTIONS.map((option) => {
                const list = audience.segments ?? [];
                const on = list.includes(option.value);
                return (
                  <MultiOptionRow
                    key={option.value}
                    label={option.label}
                    hint={option.hint}
                    selected={on}
                    icon="people-outline"
                    onToggle={() =>
                      onChange({
                        ...audience,
                        segments: on ? list.filter((item) => item !== option.value) : [...list, option.value],
                      })
                    }
                  />
                );
              })}
            </View>
          </Field>

          <TextRow
            label="Kullanıcı kimlikleri"
            value={(audience.user_ids ?? []).join('\n')}
            onChange={(value) =>
              onChange({ ...audience, user_ids: value.split('\n').map((line) => line.trim()).filter(Boolean) })
            }
            multiline
            placeholder={'Her satıra bir uuid\nÖrn: 0f1c… test cihazları için'}
            hint="Beta/test duyuruları. Geçersiz uuid’ler sunucuda sessizce elenir."
          />
          {invalidIds.length ? (
            <AppText variant="small" color={colors.danger}>
              {invalidIds.length} satır uuid biçiminde değil: {invalidIds.slice(0, 2).join(', ')}
            </AppText>
          ) : null}

          <RowActions>
            <AppText variant="small" color={colors.muted}>
              {selected.length} ülke · {(audience.locales ?? []).length} dil ·{' '}
              {(audience.segments ?? []).length} segment · {(audience.user_ids ?? []).length} kullanıcı
            </AppText>
          </RowActions>
        </View>
      )}
    </View>
  );
}
