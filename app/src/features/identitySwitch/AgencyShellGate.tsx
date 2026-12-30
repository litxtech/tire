import { useFeature } from '@/features/featureControls';
import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { AgencyModeControl } from './AgencyModeControl';
import { isPersonSurface, useAccountMode } from './mode';

/**
 * Ajans oturumunu kişisel kabuktan ayıran yönlendirme kapısı + kök mod düğmesi.
 *
 * Ajans kimliğiyle açılan oturum akış/mesajlar/profil sekmelerinde karşılanmaz;
 * doğrudan ajans paneline alınır. Böylece ajans tarafı kendi tasarımı ve kendi
 * işlemleriyle ayrı bir yüzey olur; e-posta+şifre ile giriş (/agency/login) ve
 * profilden tek dokunuşlu geçiş aynı kapıdan geçer.
 *
 * Kişisel tarafta geçiş girişi yalnızca profil ekranındaki karttır; kök kapsül
 * ajans oturumunda dönüş yollarını sunar. Yönlendirme de yalnızca kişisel sekme
 * kabuğunda yapılır: çağrı ekranı ve gönderi izleyici gibi kök modaller bölünmez,
 * ajans ekranları zaten ajans yüzeyindedir.
 */
export function AgencyShellGate() {
  const router = useRouter();
  const segments = useSegments() as string[];
  const agencyOn = useFeature('profile.agency');
  const { mode, ready } = useAccountMode();

  useEffect(() => {
    if (!agencyOn || mode !== 'agency') return;
    if (!isPersonSurface(segments)) return;
    router.replace('/agency');
  }, [agencyOn, mode, ready, router, segments]);

  return <AgencyModeControl />;
}
