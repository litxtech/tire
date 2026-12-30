import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '../components/ui';
import { useTabParam } from '../lib/hooks';
import { CallPatternAutoBansPanel } from './CallPatternAutoBans';
import { DeviceAutoBansPanel } from './DeviceAutoBans';

/**
 * Ban Merkezi — otomatik ban vakalarını iki sekmede toplar:
 *   - call:   Arama Kalıbı Banları (yeni hesap aynı yayıncıyı 3 kez aradı) —
 *             yayıncısı askıda olan vakalar en üstte.
 *   - device: Cihaz Banları (aynı cihazda 3+ hesap).
 *
 * Her sekmede hesap satırındaki "İncele" aynı kart içinde dosyayı açar
 * (neden banlandı, zincir, profil, cüzdan, hareketler, cihazlar, risk,
 * bildirimler); Profil / Cüzdan / Neden gönder / Banı aç aynı satırdadır.
 * `?case=<id>` bildirimden gelen vakayı kaydırıp vurgular.
 */

const TABS = ['call', 'device'] as const;

export function BanCenter() {
  const [tab] = useTabParam(TABS, 'call');
  const [searchParams, setSearchParams] = useSearchParams();
  const caseId = searchParams.get('case');

  function changeTab(next: (typeof TABS)[number]) {
    if (next === tab) return;
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.delete('case');
        if (next === TABS[0]) params.delete('tab');
        else params.set('tab', next);
        return params;
      },
      { replace: true },
    );
  }

  return (
    <>
      <PageHeader
        title="Ban Merkezi"
        subtitle="Otomatik ban vakaları: banlanan yayıncılar en üstte, neden banlandığı ve hesap hareketleri aynı dosyada."
      />
      <div className="stack">
        <Tabs
          tabs={[
            { id: 'call', label: 'Arama Kalıbı Banları' },
            { id: 'device', label: 'Cihaz Banları' },
          ]}
          active={tab}
          onChange={changeTab}
        />
        {tab === 'call' ? (
          <CallPatternAutoBansPanel highlightedCaseId={caseId} />
        ) : (
          <DeviceAutoBansPanel highlightedCaseId={caseId} />
        )}
      </div>
    </>
  );
}
