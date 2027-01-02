import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFeature } from '@/features/featureControls';
import { useI18n, type TranslationKey } from '@/i18n';
import { respondAgencySuccession, fetchAgencySuccessionMe } from './command';
import { dateLabel } from './format';
import { colors, spacing } from './palette';
import { AppText, Avatar, Badge, Button, Card } from './shell';
import { useAgencyResource } from './hooks';
import { DataError } from '@/services/dataErrors';

/**
 * Ajans sahibi hesabını silince sunucu (account_deletions tetikleyicisi) açık
 * bir devralma vakası açar ve ekip üyelerine "Ajansı almak ister misin?"
 * teklifini bildirimle iletir. Bu panel teklifi alan kişiye kabul/ret düğmesini,
 * talipli olana bekleme bilgisini, yöneticiye de aday sayfasının girişini
 * portal hub'ında ve panel ana sayfasında gösterir.
 */
export function SuccessionPanel() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const successionOn = useFeature('agency.succession');
  const loader = useCallback(() => fetchAgencySuccessionMe(), []);
  const { data, loading, error, reload } = useAgencyResource(loader);
  const [busyCase, setBusyCase] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const respond = async (caseId: string, accept: boolean) => {
    if (busyCase) return;
    setBusyCase(caseId);
    setFailure(null);
    setNotice(null);
    try {
      await respondAgencySuccession(caseId, accept);
      setNotice(t(accept ? 'agency.command.successionOfferSent' : 'agency.command.successionDeclined'));
      await reload();
    } catch (caught) {
      setFailure(
        t(
          caught instanceof DataError
            ? (caught.messageKey as TranslationKey)
            : 'agency.command.errors.generic'
        )
      );
    } finally {
      setBusyCase(null);
    }
  };

  if (!successionOn) return null;
  const openCases = (data ?? []).filter((item) => item.status === 'open');
  if (openCases.length === 0 && !loading) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      {error && !data ? (
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.command.successionTitle')}
          </AppText>
          <Button label={t('agency.command.refresh')} variant="secondary" onPress={() => void reload()} />
        </Card>
      ) : null}

      {openCases.map((item) => {
        const offered = item.my_status === 'offered';
        const candidate = item.my_status === 'candidate';
        return (
          <Card
            key={item.case_id}
            style={{
              gap: spacing.sm,
              borderColor: 'rgba(255,162,58,0.36)',
              backgroundColor: colors.warningSoft,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: 'rgba(255,162,58,0.18)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="ribbon" size={20} color={colors.warning} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading" numberOfLines={2}>
                  {offered ? t('agency.command.successionOfferTitle') : t('agency.command.successionTitle')}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {item.agency_name}
                  {item.opened_at ? ` · ${dateLabel(item.opened_at, locale)}` : ''}
                </AppText>
              </View>
              <Avatar uri={item.agency_logo_url} name={item.agency_name} size={36} />
            </View>

            {offered ? (
              <>
                <AppText variant="caption" color={colors.text} style={{ lineHeight: 19 }}>
                  {t('agency.command.successionOfferBody', { agency: item.agency_name })}
                </AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label={t('agency.command.successionAccept')}
                    onPress={() => void respond(item.case_id, true)}
                    loading={busyCase === item.case_id}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('agency.command.successionDecline')}
                    variant="secondary"
                    disabled={busyCase !== null}
                    onPress={() => void respond(item.case_id, false)}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : null}

            {candidate ? (
              <>
                <AppText variant="caption" color={colors.text} style={{ lineHeight: 19 }}>
                  {t('agency.command.successionCandidate')}
                </AppText>
                <Badge tone="success" label={t('agency.command.successionCandidateBadge')} />
              </>
            ) : null}

            {!offered && !candidate && item.can_view_candidates ? (
              <View style={{ gap: spacing.sm }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.command.successionAdminNote')}
                </AppText>
                <Button
                  label={`${t('agency.command.successionCandidatesTitle')} · ${item.candidate_count}`}
                  variant="secondary"
                  onPress={() => router.push('/agency/succession')}
                />
              </View>
            ) : null}
          </Card>
        );
      })}

      {notice ? (
        <AppText variant="caption" color={colors.success}>
          {notice}
        </AppText>
      ) : null}
      {failure ? (
        <AppText variant="caption" color={colors.danger}>
          {failure}
        </AppText>
      ) : null}
    </View>
  );
}
