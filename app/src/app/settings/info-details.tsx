import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { fetchMyInfoDefaults, saveMyInfoDefaults } from '@/features/infoRequests/api';
import { invalidateMyInfoRequests } from '@/features/infoRequests/InfoRequestBanner';
import { useKeyboardReveal } from '@/features/forms/useKeyboardReveal';
import { PartnerBankCards } from '@/features/partnerBanks/PartnerBankCards';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

/**
 * Kullanıcının kendi bilgi defteri (user_info_defaults).
 * Bilgi talepleri bu defterden ön-dolu açılır: adres bir kez yazılır, sonraki
 * talepte hazır bulunur. Kayıtlar yalnız kullanıcının kendisi tarafından
 * görülebilir (RLS: user_id = auth.uid()); kimlik numarası ve IBAN buraya
 * yazılmaz, onlar yalnız talep beyanında durur.
 *
 * Altında Sigo'nun çalıştığı banka önerisi durur: kullanıcı defterini doldururken
 * hangi bankada hesap açacağını ve Sigo kodunu da görür.
 */

interface Row {
  key: string;
  labelKey: TranslationKey;
  multiline?: boolean;
  maxLength?: number;
  uppercase?: boolean;
  placeholder?: string;
}

const ROWS: Row[] = [
  { key: 'full_name', labelKey: 'infoRequests.myInfo.fullName', maxLength: 120 },
  { key: 'email', labelKey: 'infoRequests.myInfo.email', maxLength: 160 },
  { key: 'phone', labelKey: 'infoRequests.myInfo.phone', maxLength: 32, placeholder: '+90 …' },
  { key: 'whatsapp_number', labelKey: 'infoRequests.myInfo.whatsapp', maxLength: 32, placeholder: '+90 …' },
  { key: 'telegram_username', labelKey: 'infoRequests.myInfo.telegram', maxLength: 32, placeholder: 'sigo' },
  {
    key: 'address',
    labelKey: 'infoRequests.myInfo.address',
    multiline: true,
    maxLength: 400,
  },
  { key: 'district', labelKey: 'infoRequests.myInfo.district', maxLength: 120 },
  { key: 'city', labelKey: 'infoRequests.myInfo.city', maxLength: 80 },
  { key: 'postal_code', labelKey: 'infoRequests.myInfo.postalCode', maxLength: 12 },
];

export default function InfoDetailsScreen() {
  return (
    <FeatureGuard feature="settings.info_details" fallback="/settings">
      <InfoDetailsScreenInner />
    </FeatureGuard>
  );
}

function InfoDetailsScreenInner() {
  const { t, language } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [saved, setSaved] = useState(false);
  /** Klavye açılınca yazılan satır görünür kalsın diye alan kapıları izlenir. */
  const keyboard = useKeyboardReveal();
  const rowRefs = useRef<Record<string, ComponentRef<typeof View> | null>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setValues(await fetchMyInfoDefaults());
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
    }, [user, load])
  );

  if (authLoading || loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <BackHeader title={t('infoRequests.myInfo.title')} fallbackHref="/settings" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  function setRow(key: string, value: string) {
    setSaved(false);
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      const next = await saveMyInfoDefaults(values);
      setValues(next);
      setSaved(true);
      invalidateMyInfoRequests();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setSaving(false);
    }
  }

  const country = getCountry(values.country);
  const isRtlScript = language.startsWith('ar') || language.startsWith('fa');

  /** Odaktaki satırı klavyenin üstüne çeker; kap, alanın içinde durduğu View'dır. */
  function revealRow(key: string) {
    keyboard.reveal(rowRefs.current[key] ?? null);
  }

  return (
    <Screen
      scroll
      scrollRef={keyboard.scrollRef}
      onScroll={keyboard.onScroll}
      style={keyboard.contentStyle}
      keyboardDismissMode="none"
    >
      <BackHeader title={t('infoRequests.myInfo.title')} fallbackHref="/settings" />

      <AppText variant="caption" color={colors.textSecondary}>
        {t('infoRequests.myInfo.body')}
      </AppText>

      {error ? <Notice tone="error" message={t(error)} /> : null}
      {saved ? <Notice tone="success" message={t('infoRequests.myInfo.saved')} /> : null}

      <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
        {ROWS.map((row) =>
          row.multiline ? (
            <View
              key={row.key}
              ref={(node) => {
                rowRefs.current[row.key] = node;
              }}
              style={{ gap: spacing.xs }}
            >
              <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                {t(row.labelKey)}
              </AppText>
              <Input
                value={values[row.key] ?? ''}
                onChangeText={(value) => setRow(row.key, value)}
                onFocus={() => revealRow(row.key)}
                multiline
                numberOfLines={5}
                maxLength={row.maxLength}
                placeholder={t('infoRequests.addressPlaceholder')}
                placeholderTextColor={colors.muted}
                textAlignVertical="top"
                style={{
                  minHeight: 116,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  height: undefined,
                  fontSize: 15,
                  lineHeight: 22,
                  textAlign: isRtlScript ? 'right' : 'left',
                }}
              />
              <AppText variant="caption" color={colors.muted}>
                {t('infoRequests.addressLines')} · {(values[row.key] ?? '').length}/{row.maxLength}
              </AppText>
            </View>
          ) : (
            <View
              key={row.key}
              ref={(node) => {
                rowRefs.current[row.key] = node;
              }}
            >
              <Input
                label={t(row.labelKey)}
                value={values[row.key] ?? ''}
                onChangeText={(value) => setRow(row.key, value)}
                onFocus={() => revealRow(row.key)}
                placeholder={row.placeholder}
                maxLength={row.maxLength}
                autoCapitalize={row.uppercase ? 'characters' : 'sentences'}
                autoCorrect={false}
              />
            </View>
          )
        )}

        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
            {t('infoRequests.myInfo.country')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => setCountryOpen(true)}
            style={({ pressed }) => [
              {
                minHeight: 52,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.background,
                paddingHorizontal: spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
              },
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            {country ? (
              <>
                <AppText variant="body" style={{ fontSize: 18 }}>
                  {flagEmoji(country.code)}
                </AppText>
                <AppText variant="body" style={{ flex: 1 }}>
                  {countryName(country, language.startsWith('tr') ? 'tr' : 'en')}
                </AppText>
              </>
            ) : (
              <AppText variant="body" color={colors.muted} style={{ flex: 1 }}>
                {t('infoRequests.pickCountry')}
              </AppText>
            )}
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
          <CountryPicker
            visible={countryOpen}
            selectedCode={values.country ?? null}
            onSelect={(option) => {
              setRow('country', option.code);
              setCountryOpen(false);
            }}
            onClose={() => setCountryOpen(false)}
          />
        </View>

        <Button label={t('common.save')} onPress={handleSave} loading={saving} />
        <AppText variant="caption" color={colors.muted}>
          {t('infoRequests.myInfo.security')}
        </AppText>
      </Card>

      <View style={{ marginTop: spacing.md }}>
        <PartnerBankCards countryCode={values.country} />
      </View>

      <View style={{ marginTop: spacing.md }}>
        <Button
          label={t('infoRequests.title')}
          variant="secondary"
          onPress={() => router.push('/info-requests')}
        />
      </View>
    </Screen>
  );
}
