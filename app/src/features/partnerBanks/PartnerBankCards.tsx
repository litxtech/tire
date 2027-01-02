import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { colors, radius, spacing } from '@/constants/theme';
import { useSupportChannels } from '@/features/support/SupportChannelsProvider';
import { openWhatsAppSupport } from '@/features/support/whatsapp';
import { useI18n } from '@/i18n';
import {
  bankInitials,
  bankNote,
  bankReferral,
  codeForBank,
  fetchPartnerBanks,
  readPartnerBankCache,
  type PartnerBank,
  type PartnerBankFeed,
} from './api';

/**
 * Sigo'nun çalıştığı banka önerisi.
 *
 * Yönetici panelden eklediği bankayı burada canlı görür: kapak görseli, kayıt
 * bağlantısı, Sigo kodu ve — yönetici istersen — kopyalanabilir davet mesajı.
 * "request" varyantı banka bilgi formunun başına üç adımlık akışı koyar:
 * önce hesap aç, kodu ver, bilgileri sonra gönder. Sıra ve içerik yöneticide
 * (sort_order); yeni banka veya mesaj değişikliği sürüm gerektirmez.
 */

const EMPTY: PartnerBankFeed = { banks: [], myCode: null };
const COVER_HEIGHT = 108;

function openExternal(url: string): void {
  void Linking.openURL(url).catch(() => undefined);
}

function Logo({ bank }: { bank: PartnerBank }) {
  const [broken, setBroken] = useState(false);

  if (bank.logo_url && !broken) {
    return (
      <Image
        source={{ uri: bank.logo_url }}
        onError={() => setBroken(true)}
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceStrong,
        }}
        resizeMode="contain"
      />
    );
  }

  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.sm,
        backgroundColor: colors.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '800', fontSize: 13 }}>
        {bankInitials(bank.name)}
      </AppText>
    </View>
  );
}

/** Kampanya kapağı; yönetici adresi yanlışsa blok sessizce kaybolur. */
function Cover({ bank }: { bank: PartnerBank }) {
  const [broken, setBroken] = useState(false);
  if (!bank.cover_url || broken) return null;

  return (
    <View
      style={{
        marginTop: -spacing.lg,
        marginHorizontal: -spacing.lg,
        marginBottom: spacing.xs,
        height: COVER_HEIGHT,
        borderTopLeftRadius: radius.lg,
        borderTopRightRadius: radius.lg,
        overflow: 'hidden',
        backgroundColor: colors.surfaceStrong,
      }}
    >
      <Image
        source={{ uri: bank.cover_url }}
        onError={() => setBroken(true)}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
      />
    </View>
  );
}

function CodeRow(props: { label: string; value: string; copied: boolean; onCopy: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
      }}
    >
      <AppText variant="small" color={colors.muted} style={{ flexShrink: 0 }}>
        {props.label}
      </AppText>
      <AppText variant="body" style={{ flex: 1, fontWeight: '700', letterSpacing: 0.6 }} numberOfLines={1}>
        {props.value}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.label}
        hitSlop={8}
        onPress={props.onCopy}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: 2 })}
      >
        <Ionicons
          name={props.copied ? 'checkmark' : 'copy-outline'}
          size={16}
          color={props.copied ? colors.success : colors.accent}
        />
      </Pressable>
    </View>
  );
}

/**
 * Yöneticinin davet mesajı (bağlantı/kampanya kodu içinde serbest metin) ve
 * yanında tek dokunuşla kopyalama. Mesajı yönetici panelden anında gizleyebilir.
 */
function ReferralRow(props: { label: string; copyLabel: string; value: string; copied: boolean; onCopy: () => void }) {
  return (
    <View
      style={{
        gap: spacing.xs,
        backgroundColor: colors.surfaceStrong,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.accentSoft,
        padding: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Ionicons name="megaphone-outline" size={14} color={colors.accent} />
        <AppText variant="small" color={colors.accent} style={{ flex: 1, fontWeight: '800' }}>
          {props.label}
        </AppText>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={props.onCopy}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
            borderRadius: radius.full,
            backgroundColor: props.copied ? colors.success : colors.accent,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Ionicons name={props.copied ? 'checkmark' : 'copy-outline'} size={13} color={colors.onPrimary} />
          <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '700' }}>
            {props.copyLabel}
          </AppText>
        </Pressable>
      </View>
      <AppText variant="small" selectable style={{ lineHeight: 19 }}>
        {props.value}
      </AppText>
    </View>
  );
}

/** Banka bilgisi istenirken gösterilen "önce hesap aç" akışı. */
function FlowSteps() {
  const { t } = useI18n();
  const steps = [
    { icon: 'business-outline', label: t('partnerBanks.stepSignup') },
    { icon: 'copy-outline', label: t('partnerBanks.stepCode') },
    { icon: 'document-text-outline', label: t('partnerBanks.stepSend') },
  ] as const;

  return (
    <View
      style={{
        gap: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.accentSoft,
        backgroundColor: colors.surface,
        padding: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Ionicons name="git-branch-outline" size={15} color={colors.accent} />
        <AppText variant="small" style={{ fontWeight: '800' }}>
          {t('partnerBanks.flowTitle')}
        </AppText>
      </View>
      {steps.map((step, index) => (
        <View key={step.label} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '800', fontSize: 11 }}>
              {index + 1}
            </AppText>
          </View>
          <Ionicons name={step.icon} size={14} color={colors.textSecondary} />
          <AppText variant="small" style={{ flex: 1 }}>
            {step.label}
          </AppText>
        </View>
      ))}
      <AppText variant="small" color={colors.muted}>
        {t('partnerBanks.flowBody')}
      </AppText>
    </View>
  );
}

export function PartnerBankCards({
  countryCode,
  variant = 'notebook',
}: {
  /** Talepteki ülke alanı; boşsa tüm ülkelere açık genel liste gelir. */
  countryCode?: string | null;
  /** "request": banka bilgi formundaki talep; "notebook": kullanıcının kendi ekranı. */
  variant?: 'request' | 'notebook';
}) {
  const { t, language } = useI18n();
  const { whatsappNumber, whatsappDisplay } = useSupportChannels();
  const country = (countryCode ?? '').toUpperCase().trim();
  /**
   * Ülke değişebildiği için önbellek anahtarı durumla birlikte tutulur; böylece
   * render sırasında okunan değer her zaman görünen ülkeye aittir.
   */
  const [loaded, setLoaded] = useState<{ key: string; feed: PartnerBankFeed } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const feed = loaded?.key === country ? loaded.feed : readPartnerBankCache(country) ?? EMPTY;

  useEffect(() => {
    let alive = true;
    void fetchPartnerBanks(country).then(
      (next) => {
        if (alive) setLoaded({ key: country, feed: next });
      },
      // Öneri şeridi dekoratiftir; hata sessiz kalır, form zaten kendi yükünü gösterir.
      () => undefined
    );
    return () => {
      alive = false;
    };
  }, [country]);

  async function copy(value: string): Promise<void> {
    await Clipboard.setStringAsync(value);
    setCopied(value);
  }

  if (!feed.banks.length && !feed.myCode) return null;

  const myCode = feed.myCode;

  return (
    <View style={{ gap: spacing.sm }}>
      {feed.banks.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="sparkles" size={15} color={colors.accent} />
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {t('partnerBanks.title')}
          </AppText>
        </View>
      ) : null}

      {variant === 'request' && feed.banks.length ? <FlowSteps /> : null}

      {feed.banks.map((bank) => {
        const code = codeForBank(bank, myCode);
        const note = bankNote(bank, language);
        const referral = bankReferral(bank, language);
        return (
          <Card
            key={bank.id || bank.name}
            style={{ gap: spacing.sm, borderWidth: 1, borderColor: colors.accentSoft }}
          >
            <Cover bank={bank} />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Logo bank={bank} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {bank.name}
                </AppText>
                {bank.country_code ? (
                  <AppText variant="small" color={colors.muted}>
                    {bank.country_code}
                  </AppText>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => openExternal(bank.signup_url)}
                style={({ pressed }) => [
                  {
                    minHeight: 38,
                    justifyContent: 'center',
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.full,
                    backgroundColor: colors.accent,
                  },
                  pressed ? { opacity: 0.8 } : null,
                ]}
              >
                <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
                  {t('partnerBanks.signup')}
                </AppText>
              </Pressable>
            </View>

            <AppText variant="caption" color={colors.textSecondary}>
              {note ?? t('partnerBanks.body')}
            </AppText>

            {referral ? (
              <ReferralRow
                label={t('partnerBanks.referral')}
                copyLabel={t('partnerBanks.copy')}
                value={referral}
                copied={copied === referral}
                onCopy={() => void copy(referral)}
              />
            ) : null}

            {code ? (
              <CodeRow
                label={t('partnerBanks.code')}
                value={code}
                copied={copied === code}
                onCopy={() => void copy(code)}
              />
            ) : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <Pressable
                accessibilityRole="link"
                onPress={() => openExternal(bank.website_url)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Ionicons name="globe-outline" size={14} color={colors.textSecondary} />
                <AppText variant="small" color={colors.textSecondary}>
                  {t('partnerBanks.website')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  openWhatsAppSupport(
                    t('partnerBanks.whatsappMessage', { bank: bank.name, code: code ?? '—' }),
                    whatsappNumber
                  )
                }
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Ionicons name="logo-whatsapp" size={14} color={colors.success} />
                <AppText variant="small" color={colors.textSecondary}>
                  {t('partnerBanks.whatsapp')}
                </AppText>
              </Pressable>
            </View>
          </Card>
        );
      })}

      {myCode ? (
        <CodeRow
          label={t('partnerBanks.myCode')}
          value={myCode}
          copied={copied === myCode}
          onCopy={() => void copy(myCode)}
        />
      ) : null}

      <AppText variant="small" color={colors.muted}>
        {t('partnerBanks.whatsappLine', { number: whatsappDisplay })}
      </AppText>
    </View>
  );
}
