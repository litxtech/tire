import { HeaderGlassButton } from '@/components/ui/HeaderGlassButton';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { useRouter } from 'expo-router';
import { agencyEntryFor } from './entry';
import type { AgencyMe } from './types';

/**
 * Profil kapağının üstündeki ajans düğmesi.
 *
 * Ajansı olan kullanıcı "Ajansım" olarak görünür ve dokununca tanıtım/merkez
 * ekranını atlayıp doğrudan paneline düşer; ajansı olmayan kullanıcı
 * "Ajans Programı" ile merkeze gider. Profildeki eski ajans kartının yerine
 * geçer; kimlik geçiş paneli /agency merkezinde yaşar.
 */
export function AgencyProfileButton({ me }: { me: AgencyMe | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const agencyOn = useFeature('profile.agency');

  if (!agencyOn) return null;

  const entry = agencyEntryFor(me);

  function open() {
    if (entry.agencyId) {
      router.push({ pathname: entry.route, params: { agencyId: entry.agencyId } });
      return;
    }
    router.push(entry.route);
  }

  return (
    <HeaderGlassButton
      icon={entry.mine ? 'briefcase' : 'briefcase-outline'}
      label={t(entry.labelKey)}
      hint={entry.mine ? t('agency.dashboard.title') : t('agency.hub.becomeAgency')}
      unread={Boolean(me && me.unread_notifications > 0)}
      onPress={open}
      iconSize={19}
    />
  );
}
