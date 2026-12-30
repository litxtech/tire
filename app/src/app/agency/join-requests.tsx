import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Eski ajans başvuru bağlantıları (`/agency/join-requests`) yeni
 * "Ajans Başvuruları" ekranına yönlenir. Eski bildirim kayıtlarındaki
 * bağlantılar kırık kalmasın diye köprü rota korunur.
 */
export default function AgencyJoinRequestsRedirect() {
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const agencyId = typeof params.agencyId === 'string' && params.agencyId ? params.agencyId : undefined;
  return <Redirect href={{ pathname: '/agency/applications', params: agencyId ? { agencyId } : {} }} />;
}
