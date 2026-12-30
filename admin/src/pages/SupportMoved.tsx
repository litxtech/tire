import { Link, useSearchParams } from 'react-router-dom';
import { Card, InfoBanner, PageHeader } from '../components/ui';

/**
 * Destek gelen kutusu (@sigo sohbetleri + destek talepleri) yönetim panelinden
 * kaldırıldı; artık Sigo uygulamasında Mesajlar sekmesindeki "Destek"
 * düğmesiyle açılan kutuya taşındı. Eski yer imleri ve bildirim bağlantıları
 * bu sayfaya düşer; kutu burada açılmaz.
 */
export function SupportMoved() {
  const [params] = useSearchParams();
  const ticket = params.get('ticket');
  const conversation = params.get('conversation');

  return (
    <>
      <PageHeader
        title="Destek"
        subtitle="Destek kutusu yönetim panelinden kaldırıldı; artık Sigo uygulamasının içinde."
      />
      <Card title="Destek artık Sigo uygulamasında">
        <p>
          <strong>@sigo</strong> hesabına gelen mesajlar ve destek talepleri artık bu panelde
          açılmıyor. Sigo uygulamasını açıp <strong>Mesajlar</strong> sekmesindeki{' '}
          <strong>Destek</strong> düğmesine dokunun:
        </p>
        <ul>
          <li>
            <strong>Destek</strong> unvanlı kanal: destek talepleri; durum, kategori ve atama orada
            yönetilir.
          </li>
          <li>
            <strong>Sohbetler</strong> kanalı: kullanıcıların @sigo hesabına yazdığı normal mesajlar.
          </li>
        </ul>
        {ticket || conversation ? (
          <InfoBanner tone="info" title="Bağlantıdaki kayıt uygulamada açılıyor">
            Bu bağlantıdaki sohbet ya da talep panelde açılmaz. Sigo uygulamasında Mesajlar &gt;
            Destek kutusundan ilgili kaydı açın.
          </InfoBanner>
        ) : null}
        <p className="muted small">
          Toplu mesaj gönderimi <Link to="/official">Sigo Hesabı</Link> sayfasında kalmaya devam
          ediyor.
        </p>
      </Card>
    </>
  );
}
