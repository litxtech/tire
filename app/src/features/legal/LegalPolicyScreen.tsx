import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { type PublicLegalPolicy, fetchPublicLegalPolicy } from './api';
import { MarkdownView } from './MarkdownView';

interface LegalPolicyScreenProps {
  /** CMS slug: privacy | terms | child-safety */
  slug: string;
  titleKey: TranslationKey;
  /** CMS'e ulaşılamazsa gösterilen uygulama içi özet (çevrimdışı yedek). */
  fallbackSections: TranslationKey[];
  /** İçerikten önce gösterilen uygulamaya özgü uyarı. */
  banner?: ReactNode;
  /** İçerikten sonra gösterilen ek (diğer politikalar vb.). */
  footer?: ReactNode;
}

interface LoadedResult {
  key: string;
  policy: PublicLegalPolicy | null;
}

/**
 * Mobil politika ekranı; web sitesiyle (litxtech.com) aynı CMS içeriğini
 * get_public_legal_policy üzerinden çeker. CMS erişilemezse yerel özet gösterilir.
 */
export function LegalPolicyScreen({
  slug,
  titleKey,
  fallbackSections,
  banner,
  footer,
}: LegalPolicyScreenProps) {
  const { t, language, formatDate } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadedResult | null>(null);
  const requestRef = useRef(0);

  const requestKey = `${slug}:${language}:${attempt}`;

  useEffect(() => {
    const requestId = ++requestRef.current;
    let cancelled = false;
    fetchPublicLegalPolicy(slug, language)
      .then((policy) => {
        if (cancelled || requestId !== requestRef.current) return;
        setLoaded({ key: requestKey, policy });
      })
      .catch(() => {
        if (cancelled || requestId !== requestRef.current) return;
        setLoaded({ key: requestKey, policy: null });
      });
    return () => {
      cancelled = true;
    };
  }, [slug, language, requestKey]);

  const current = loaded?.key === requestKey ? loaded : null;
  const status: 'loading' | 'ready' | 'error' = !current
    ? 'loading'
    : current.policy
      ? 'ready'
      : 'error';
  const policy = status === 'ready' ? current?.policy ?? null : null;
  const title = policy?.title ?? t(titleKey);
  const fallbackNotice = status === 'ready' && policy?.fallback && language !== 'en';

  return (
    <AuthScaffold title={title}>
      {status === 'ready' && policy ? (
        <View style={{ gap: spacing.sm }}>
          {policy.updated_at ? (
            <AppText variant="caption" color={colors.muted}>
              {t('legal.updatedOn', { date: formatDate(policy.updated_at) })}
            </AppText>
          ) : null}
          {fallbackNotice ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: radius.sm,
                padding: spacing.md,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <AppText variant="caption" color={colors.muted}>
                {t('legal.fallbackNotice')}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {banner}

      {status === 'ready' && policy ? (
        <MarkdownView markdown={policy.body_md} />
      ) : status === 'loading' ? (
        <View
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: spacing.xxl,
            gap: spacing.sm,
          }}
        >
          <ActivityIndicator color={colors.accent} />
          <AppText variant="caption" color={colors.muted}>
            {t('common.loading')}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.sm,
              padding: spacing.md,
              borderWidth: 1,
              borderColor: colors.border,
              gap: spacing.sm,
            }}
          >
            <AppText variant="caption" color={colors.muted}>
              {t('legal.loadError')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.retry')}
              hitSlop={8}
              onPress={() => setAttempt((value) => value + 1)}
            >
              <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                {t('common.retry')}
              </AppText>
            </Pressable>
          </View>

          <AppText variant="caption" color={colors.muted}>
            {t('legal.updated')}
          </AppText>
          {fallbackSections.map((key) => (
            <AppText key={key} variant="body" color={colors.textSecondary}>
              {t(key)}
            </AppText>
          ))}
          <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.lg }}>
            {t('legal.note')}
          </AppText>
        </View>
      )}

      {footer}
    </AuthScaffold>
  );
}
