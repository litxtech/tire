import { useMemo } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime } from '../lib/format';
import { PERMISSION_LABELS } from '../lib/types';
import {
  fetchCatalog,
  KIND_LABELS,
  STATUS_LABELS,
  valueText,
  type InfoCatalog,
  type InfoField,
  type InfoKind,
  type InfoStatus,
  type InfoValue,
} from '../lib/infoRequests';
import {
  Badge,
  Card,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  type BadgeTone,
} from './ui';

/**
 * Sorumlu temsilcinin "talep açmadan" okuduğu ekran (admin_user_info_declarations,
 * 20270228784000_partner_banks.sql).
 *
 * İki bölüm var: kullanıcının kendi tuttuğu bilgi defteri (user_info_defaults) ve
 * her bilgi talebi için gönderdiği son beyan. Ham değer yalnız
 * users.info_requests.manage yetkisinde döner; diğerinde sunucu maskeler, bu kart
 * da maskeli olduğunu açıkça yazar. Böylece yeni bir talep açmadan "bu kullanıcı
 * zaten ne bildirdi" sorusu cevaplanır, mükerrer talep açılmaz.
 */

interface DeclarationUser {
  id: string;
  username: string | null;
  display_name: string | null;
  country_code: string | null;
  kyc_status: string | null;
}

interface Declaration {
  request_id: string;
  kind: InfoKind;
  status: InfoStatus;
  revision: number | null;
  submitted_at: string | null;
  values: Record<string, InfoValue> | null;
  raw: boolean;
}

interface DeclarationsData {
  user: DeclarationUser | null;
  defaults: Record<string, string | null> | null;
  declarations: Declaration[];
  masked: boolean;
  can_manage: boolean;
}

/** Bilgi defteri anahtarları katalogda yoksa burada Türkçe karşılığı denenir. */
const NOTEBOOK_LABELS: Record<string, string> = {
  full_name: 'Ad Soyad',
  first_name: 'Ad',
  last_name: 'Soyad',
  email: 'E-posta',
  phone: 'Telefon',
  whatsapp_number: 'WhatsApp numarası',
  telegram_username: 'Telegram kullanıcı adı',
  address: 'Adres',
  district: 'İlçe',
  city: 'Şehir',
  postal_code: 'Posta kodu',
  country: 'Ülke',
  birth_date: 'Doğum tarihi',
  identity_number: 'Kimlik numarası',
  bank_name: 'Banka',
  iban: 'IBAN',
  account_number: 'Hesap numarası',
  branch: 'Şube',
  account_type: 'Hesap türü',
  tax_id: 'Vergi numarası',
  tax_office: 'Vergi dairesesi',
};

const KYC_LABELS: Record<string, { label: string; tone: BadgeTone }> = {
  approved: { label: 'Onaylı', tone: 'green' },
  pending: { label: 'İncelemede', tone: 'amber' },
  rejected: { label: 'Reddedildi', tone: 'red' },
};

function kycBadge(status: string | null | undefined): { label: string; tone: BadgeTone } {
  return KYC_LABELS[status ?? ''] ?? { label: 'Kayıt yok', tone: 'gray' };
}

/** Kart içinde alt blok ayracı; panelde ayrıca bir sınıf tanımlı değil. */
const BLOCK_STYLE = {
  borderTop: '1px solid var(--line)',
  paddingTop: 10,
  display: 'grid',
  gap: 6,
} as const;

export function UserInfoDeclarationsCard({ userId }: { userId: string }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('users.info_requests.manage');

  const { data, loading, error, reload } = useAsync<{ state: DeclarationsData; catalog: InfoCatalog }>(
    async () => {
      const [state, catalog] = await Promise.all([
        rpc<DeclarationsData>('admin_user_info_declarations', { p_user_id: userId }),
        fetchCatalog().catch(() => ({ identity: [], bank: [], crypto: [], whatsapp: [] }) as InfoCatalog),
      ]);
      return { state, catalog };
    },
    [userId, canManage]
  );

  /** Alan anahtarı → Türkçe etiket; canlı katalog yerleşik listeyi ezer. */
  const labels = useMemo(() => {
    const map: Record<string, string> = { ...NOTEBOOK_LABELS };
    if (!data) return map;
    for (const kind of ['identity', 'bank', 'crypto', 'whatsapp'] as InfoKind[]) {
      for (const field of (data.catalog[kind] ?? []) as InfoField[]) {
        map[field.key] = field.label_tr || field.label_en || field.key;
      }
    }
    return map;
  }, [data]);

  function label(key: string): string {
    return labels[key] ?? key.replace(/_/g, ' ');
  }

  return (
    <Card
      title="Bilgi defteri ve mevcut beyanlar"
      subtitle="Kullanıcının daha önce bildirdikleri; yeni talep açmadan okunur."
      actions={
        <button className="btn tiny subtle" onClick={reload} disabled={loading}>
          Yenile
        </button>
      }
    >
      {loading && !data && <Loading label="Beyanlar yükleniyor…" />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}

      {data && (
        <>
          {data.state.user ? (
            <KeyValue
              rows={[
                [
                  'Kullanıcı',
                  data.state.user.display_name || data.state.user.username || '—',
                ],
                ['Ülke', data.state.user.country_code ?? '—'],
                [
                  'KYC',
                  <Badge tone={kycBadge(data.state.user.kyc_status).tone}>
                    {kycBadge(data.state.user.kyc_status).label}
                  </Badge>,
                ],
              ]}
            />
          ) : null}

          <InfoBanner tone={data.state.masked ? 'info' : 'warning'}>
            {data.state.masked ? (
              <>
                Değerler maskeli gösteriliyor. Ham kimlik numarası ve IBAN’ı görmek için{' '}
                <strong>{PERMISSION_LABELS['users.info_requests.manage']}</strong> yetkisi gerekir.
                Beyanı istenen alan zaten burada duruyorsa yeni talep açmayın; kullanıcıya
                “bilgilerim güncel” dedirtin veya yalnız eksik alanı isteyin.
              </>
            ) : (
              <>
                Ham beyan gösteriliyor. Bu ekran kişisel veri içerir: ekran görüntüsü almayın,
                değeri talebe veya görüşme kaydına kopyalamayın.
              </>
            )}
          </InfoBanner>

          <DeclarationsSection
            title="Kendi bilgi defteri"
            note="Kullanıcının ayarlar ekranında doldurduğu, taleplere ön-dolu giden değerler."
            values={data.state.defaults}
            label={label}
          />

          {data.state.declarations.length ? (
            data.state.declarations.map((declaration) => {
              const status = STATUS_LABELS[declaration.status] ?? {
                label: declaration.status,
                tone: 'gray' as const,
              };
              return (
                <div key={declaration.request_id} style={BLOCK_STYLE}>
                  <div className="row gap wrap">
                    <strong>{KIND_LABELS[declaration.kind] ?? declaration.kind}</strong>
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <span className="muted small">
                      Revizyon {declaration.revision ?? 1} ·{' '}
                      {declaration.submitted_at ? formatDateTime(declaration.submitted_at) : 'gönderilmemiş'}
                    </span>
                    {!declaration.raw ? <Badge tone="slate">maskeli</Badge> : null}
                  </div>
                  <DeclarationsValues values={declaration.values} label={label} />
                </div>
              );
            })
          ) : (
            <p className="muted">
              Bu kullanıcı henüz hiçbir bilgi talebi göndermemiş. Aşağıdaki defter kendi yazdığı
              değerlerdir; talebe gönderilmiş beyan değildir.
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function DeclarationsSection(props: {
  title: string;
  note: string;
  values: Record<string, string | null> | null;
  label: (key: string) => string;
}) {
  return (
    <div style={BLOCK_STYLE}>
      <div className="row gap wrap">
        <strong>{props.title}</strong>
      </div>
      <p className="muted small">{props.note}</p>
      <DeclarationsValues values={props.values} label={props.label} empty="Defter boş; kullanıcı henüz doldurmamış." />
    </div>
  );
}

/**
 * Alan anahtarı → değer listesi. Boş anahtarlar gösterilmez; görsel alanları
 * depo yolu değil "n görsel" olarak görünür (maskeleme görsel dizilerine
 * uygulanmadığı için yolu buraya taşımıyoruz).
 */
function DeclarationsValues(props: {
  values: Record<string, InfoValue> | null | undefined;
  label: (key: string) => string;
  empty?: string;
}) {
  const entries = Object.entries(props.values ?? {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== '' && (!Array.isArray(value) || value.length > 0)
  );

  if (!entries.length) {
    return <p className="muted small">{props.empty ?? 'Bu talebe henüz değer gönderilmemiş.'}</p>;
  }

  return (
    <KeyValue rows={entries.map(([key, value]) => [props.label(key), valueText(value)] as [string, string])} />
  );
}
