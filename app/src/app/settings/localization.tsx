import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  getPreferredCountryCode,
  readPreferredCountryCode,
  savePreferredCountryCode,
  subscribePreferredCountryCode,
} from '@/features/localization/countryPreference';
import { TimeZonePicker } from '@/features/localization/TimeZonePicker';
import { fetchMyProfile, updateCountry } from '@/features/profile/api';
import { useI18n } from '@/i18n';
import { formatTimeZoneLabel } from '@/i18n/formatting';

const FORMAT_SAMPLE = '2026-12-10T18:30:00.000Z';

export default function LocalizationSettingsScreen() {
  const {
    t,
    language,
    locale,
    isRTL,
    region,
    deviceRegion,
    timeZone,
    dateFormat,
    timeFormat,
    currencyDisplay,
  } = useI18n();
  const {
    setRegion,
    setTimeZone,
    setDateFormat,
    setTimeFormat,
    setCurrencyDisplay,
    formatDate,
    formatTime,
    formatNumber,
  } = useI18n();
  const { user } = useAuth();
  const [countryCode, setCountryCode] = useState<string | null>(() => getPreferredCountryCode());
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);

  // Otomatik konum algılaması veya hesap senkronu ülkeyi güncellerse ekran
  // anında yansıtır; kullanıcının açık seçimi zaten tercih deposuna yazılır.
  useEffect(() => {
    return subscribePreferredCountryCode(() => {
      const next = getPreferredCountryCode();
      if (next) setCountryCode(next);
    });
  }, []);
  const [regionPickerOpen, setRegionPickerOpen] = useState(false);
  const [timeZonePickerOpen, setTimeZonePickerOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          if (user) {
            const profile = await fetchMyProfile();
            if (active && profile.countryCode) setCountryCode(profile.countryCode);
          } else {
            const preferred = await readPreferredCountryCode();
            if (active) setCountryCode(preferred);
          }
        } catch {
          // Ülke okunamazsa mevcut seçim korunur.
        }
      })();
      return () => {
        active = false;
      };
    }, [user])
  );

  const deviceTimeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return undefined;
    }
  }, []);
  const country = getCountry(countryCode);
  const regionCountry = getCountry(region);
  const deviceCountry = getCountry(deviceRegion);

  async function selectCountry(code: string) {
    setCountryCode(code);
    setCountryPickerOpen(false);
    setError(null);
    setNotice(null);
    try {
      await savePreferredCountryCode(code);
      if (user) {
        await updateCountry(user.id, code);
        setNotice(t('localization.countrySaved'));
      } else {
        setNotice(t('localization.signInToSaveCountry'));
      }
    } catch {
      setError(t('errors.saveFailed'));
    }
  }

  return (
    <Screen scroll>
      <BackHeader title={t('localization.title')} />
      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('localization.subtitle')}
      </AppText>

      {notice ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="info" message={notice} />
        </View>
      ) : null}
      {error ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="error" message={error} />
        </View>
      ) : null}

      <Section title={t('localization.countryTitle')} body={t('localization.countryBody')}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setCountryPickerOpen(true)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingVertical: spacing.sm,
          }}
        >
          <AppText style={{ fontSize: 22 }}>{country ? flagEmoji(country.code) : '🌐'}</AppText>
          <View style={{ flex: 1 }}>
            <AppText variant="body">
              {country ? countryName(country, language) : t('country.notSelected')}
            </AppText>
            {country ? (
              <AppText variant="small" color={colors.muted}>
                {country.alpha3} · {country.dialCode || '—'} · {country.currency || '—'}
              </AppText>
            ) : null}
          </View>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.muted} />
        </Pressable>
      </Section>

      <Section title={t('localization.regionTitle')} body={t('localization.regionBody')}>
        <OptionRow
          label={t('localization.regionAuto')}
          detail={deviceCountry ? countryName(deviceCountry, language) : t('localization.noRegion')}
          selected={region === null}
          onPress={() => setRegion(null)}
        />
        <OptionRow
          label={regionCountry ? countryName(regionCountry, language) : t('localization.regionAuto')}
          detail={regionCountry ? regionCountry.code : undefined}
          selected={region !== null}
          onPress={() => setRegionPickerOpen(true)}
          rightChevron
        />
      </Section>

      <Section title={t('localization.currencyTitle')} body={t('localization.currencyBody')}>
        <OptionRow
          label={t('localization.currencyAuto')}
          selected={currencyDisplay === 'auto'}
          onPress={() => setCurrencyDisplay('auto')}
        />
        <OptionRow
          label={t('localization.currencyUsd')}
          selected={currencyDisplay === 'usd'}
          onPress={() => setCurrencyDisplay('usd')}
        />
        <OptionRow
          label={t('localization.currencyLocal')}
          selected={currencyDisplay === 'local'}
          onPress={() => setCurrencyDisplay('local')}
        />
      </Section>

      <Section title={t('localization.timezoneTitle')} body={t('localization.timezoneBody')}>
        <OptionRow
          label={t('localization.timezoneAuto')}
          detail={deviceTimeZone}
          selected={timeZone === null}
          onPress={() => setTimeZone(null)}
        />
        <OptionRow
          label={timeZone ? timeZone.replace(/_/g, ' ') : t('localization.timezoneAuto')}
          detail={timeZone ? formatTimeZoneLabel(timeZone) : undefined}
          selected={timeZone !== null}
          onPress={() => setTimeZonePickerOpen(true)}
          rightChevron
        />
      </Section>

      <Section title={t('localization.dateFormatTitle')} body={t('localization.dateFormatBody')}>
        <OptionRow label={t('common.auto')} selected={dateFormat === 'auto'} onPress={() => setDateFormat('auto')} />
        <OptionRow label={t('localization.dateDmy')} selected={dateFormat === 'dmy'} onPress={() => setDateFormat('dmy')} />
        <OptionRow label={t('localization.dateMdy')} selected={dateFormat === 'mdy'} onPress={() => setDateFormat('mdy')} />
        <OptionRow label={t('localization.dateYmd')} selected={dateFormat === 'ymd'} onPress={() => setDateFormat('ymd')} />
      </Section>

      <Section title={t('localization.timeFormatTitle')} body={t('localization.timeFormatBody')}>
        <OptionRow label={t('common.auto')} selected={timeFormat === 'auto'} onPress={() => setTimeFormat('auto')} />
        <OptionRow label={t('localization.time12')} selected={timeFormat === '12h'} onPress={() => setTimeFormat('12h')} />
        <OptionRow label={t('localization.time24')} selected={timeFormat === '24h'} onPress={() => setTimeFormat('24h')} />
      </Section>

      <Card style={{ marginTop: spacing.xl, gap: spacing.xs, backgroundColor: colors.surface }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('localization.formatPreview')}
        </AppText>
        <AppText variant="body">{formatDate(FORMAT_SAMPLE)}</AppText>
        <AppText variant="body">
          {formatTime(FORMAT_SAMPLE)} · {formatNumber(1234567.89)}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          {locale}
        </AppText>
      </Card>

      <View style={{ height: spacing.xxl }} />

      <CountryPicker
        visible={countryPickerOpen}
        selectedCode={countryCode}
        onSelect={(item) => void selectCountry(item.code)}
        onClose={() => setCountryPickerOpen(false)}
      />
      <CountryPicker
        visible={regionPickerOpen}
        selectedCode={region}
        onSelect={(item) => {
          setRegion(item.code);
          setRegionPickerOpen(false);
        }}
        onClose={() => setRegionPickerOpen(false)}
      />
      <TimeZonePicker
        visible={timeZonePickerOpen}
        selected={timeZone}
        onSelect={setTimeZone}
        onClose={() => setTimeZonePickerOpen(false)}
      />
    </Screen>
  );
}

function Section({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <View style={{ marginTop: spacing.xl }}>
      <AppText variant="heading">{title}</AppText>
      <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2, marginBottom: spacing.sm }}>
        {body}
      </AppText>
      <Card style={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.md, gap: 0 }}>
        {children}
      </Card>
    </View>
  );
}

function OptionRow({
  label,
  detail,
  selected,
  onPress,
  rightChevron = false,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  rightChevron?: boolean;
}) {
  const { isRTL } = useI18n();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.md,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="body">{label}</AppText>
        {detail ? (
          <AppText variant="small" color={colors.muted}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {rightChevron && !selected ? (
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.muted} />
      ) : null}
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: radius.full,
          borderWidth: 2,
          borderColor: selected ? colors.accent : colors.borderStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
      </View>
    </Pressable>
  );
}
