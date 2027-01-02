import { Redirect, useLocalSearchParams } from 'expo-router';
import { FeatureGuard } from '@/features/featureControls';

/**
 * Eski ajans başvuru bağlantıları (`/agency/join-requests`) yeni
 * "Ajans Başvuruları" ekranına yönlenir. Eski bildirim kayıtlarındaki
 * bağlantılar kırık kalmasın diye köprü rota korunur.
 */
export default function AgencyJoinRequestsRedirect() {
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const agencyId = typeof params.agencyId === 'string' && params.agencyId ? params.agencyId : undefined;
  return (
    <FeatureGuard feature="agency.applications" fallback="/agency">
      <Redirect href={{ pathname: '/agency/applications', params: agencyId ? { agencyId } : {} }} />
    </FeatureGuard>
  );
}
