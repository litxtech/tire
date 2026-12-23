import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import {
  acceptLegalPolicies,
  fetchPendingLegalConsents,
  fetchPublicLegalPolicy,
  type PendingLegalConsent,
  type PublicLegalPolicy,
} from './api';
import { MarkdownView } from './MarkdownView';

/**
 * Güncellenen politikalar için yeniden onay kapısı. Oturum açık kullanıcının
 * kabul etmediği zorunlu politika varsa tam ekran kapatılamaz bir katman
 * gösterir; kullanıcı politikaları burada okuyup kabul edebilir.
 * RPC erişilemezse uygulama akışı bloke edilmez (eski sunucu uyumluluğu).
 */
export function PolicyConsentGate() {
  const { session } = useAuth();
  const { t, language } = useI18n();
  const userId = session?.user?.id ?? null;
  const [pending, setPending] = useState<PendingLegalConsent[] | null>(null);
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [policies, setPolicies] = useState<Record<string, PublicLegalPolicy | null>>({});
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (!userId) {
      setPending(null);
      return;
    }
    try {
      const rows = await fetchPendingLegalConsents();
      setPending(rows);
    } catch {
      setPending([]);
    }
  }, [userId]);

  useEffect(() => {
    setExpandedSlug(null);
    setPolicies({});
    setError(null);
    void check();
  }, [check]);

  const toggleRead = async (slug: string) => {
    setError(null);
    if (expandedSlug === slug) {
      setExpandedSlug(null);
      return;
    }
    setExpandedSlug(slug);
    if (slug in policies) return;
    setLoadingSlug(slug);
    try {
      const policy = await fetchPublicLegalPolicy(slug, language);
      setPolicies((prev) => ({ ...prev, [slug]: policy }));
    } catch {
      setPolicies((prev) => ({ ...prev, [slug]: null }));
    } finally {
      setLoadingSlug((current) => (current === slug ? null : current));
    }
  };

  const accept = async () => {
    if (!pending || pending.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await acceptLegalPolicies(pending.map((item) => item.slug));
      setPending([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('legal.consentGateError'));
    } finally {
      setBusy(false);
    }
  };

  const visible = Boolean(userId) && pending !== null && pending.length > 0;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => undefined}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <AppText variant="title">{t('legal.consentGateTitle')}</AppText>
          <AppText variant="body" color={colors.textSecondary}>
            {t('legal.consentGateBody')}
          </AppText>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          {(pending ?? []).map((item) => {
            const open = expandedSlug === item.slug;
            const policy = policies[item.slug];
            return (
              <View
                key={item.slug}
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.md,
                  gap: spacing.sm,
                }}
              >
                <AppText variant="body" style={{ fontWeight: '600' }}>
                  {item.title}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  disabled={busy}
                  onPress={() => void toggleRead(item.slug)}
                >
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                    {open ? t('legal.consentGateHide') : t('legal.consentGateRead')}
                  </AppText>
                </Pressable>
                {open ? (
                  loadingSlug === item.slug ? (
                    <ActivityIndicator color={colors.accent} />
                  ) : policy ? (
                    <MarkdownView markdown={policy.body_md} />
                  ) : (
                    <AppText variant="caption" color={colors.muted}>
                      {t('legal.loadError')}
                    </AppText>
                  )
                ) : null}
              </View>
            );
          })}
          <Button
            label={busy ? t('legal.consentGateAccepting') : t('legal.consentGateAccept')}
            loading={busy}
            disabled={busy}
            onPress={() => void accept()}
          />
          <AppText variant="small" color={colors.muted}>
            {t('legal.note')}
          </AppText>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
