import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { colors, radius, spacing } from '@/constants/theme';
import { SUPPORT_WHATSAPP_DISPLAY, openWhatsAppSupport } from '@/features/support/whatsapp';
import { useI18n } from '@/i18n';
import {
  bankInitials,
  bankNote,
  codeForBank,
  fetchPartnerBanks,
  readPartnerBankCache,
  type PartnerBank,
  type PartnerBankFeed,
} from './api';

/**
 * Sigo'nun çalıştığı banka önerisi.
 *
 * Yönetici panelden eklediği bankayı burada canlı görür: kullanıcı karta dokunup
 * bankanın kendi kayıt ekranına gider, Sigo kodunu kopyalar, sonra formu doldurur.
 * Sıra ve içerik yöneticide (sort_order); yeni banka için sürüm yayınlamak gerekmez.
 */

const EMPTY: PartnerBankFeed = { banks: [], myCode: null };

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

export function PartnerBankCards({
  countryCode,
  onUseCode,
}: {
  /** Talepteki ülke alanı; boşsa tüm ülkelere açık genel liste gelir. */
  countryCode?: string | null;
  /** Verilirse (banka talebi formu) kod doğrudan Sigo Kodu alanına yazılır. */
  onUseCode?: (code: string) => void;
}) {
  const { t, language } = useI18n();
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

      {feed.banks.map((bank) => {
        const code = codeForBank(bank, myCode);
        const note = bankNote(bank, language);
        return (
          <Card
            key={bank.id || bank.name}
            style={{ gap: spacing.sm, borderWidth: 1, borderColor: colors.accentSoft }}
          >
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

            {code ? (
              <View style={{ gap: spacing.xs }}>
                <CodeRow
                  label={t('partnerBanks.code')}
                  value={code}
                  copied={copied === code}
                  onCopy={() => void copy(code)}
                />
                {onUseCode ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onUseCode(code)}
                    style={({ pressed }) => [
                      {
                        minHeight: 40,
                        justifyContent: 'center',
                        alignItems: 'center',
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: colors.accent,
                        backgroundColor: colors.accentSoft,
                      },
                      pressed ? { opacity: 0.75 } : null,
                    ]}
                  >
                    <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                      {t('partnerBanks.applyCode')}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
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
                    t('partnerBanks.whatsappMessage', { bank: bank.name, code: code ?? '—' })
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
        {t('partnerBanks.whatsappLine', { number: SUPPORT_WHATSAPP_DISPLAY })}
      </AppText>
    </View>
  );
}
