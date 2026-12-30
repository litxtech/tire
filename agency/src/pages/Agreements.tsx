import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  ErrorBlock,
  Loading,
  PageHeader,
} from '../components/ui';
import { acceptAgencyAgreement, fetchAgencyAgreements } from '../lib/api';
import { dateLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError } from '../lib/rpc';
import type { AgencyAgreementDoc } from '../lib/types';

export default function Agreements() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;

  const query = useAsync(() => fetchAgencyAgreements(agencyId), [agencyId]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accept = async (kind: 'agency' | 'creator', doc: AgencyAgreementDoc) => {
    if (!window.confirm(`${doc.title} (v${doc.version}) sözleşmesini kabul ediyor musunuz? Bu işlem kayıt altına alınır.`)) return;
    setBusy(doc.version_id);
    setNotice(null);
    setError(null);
    try {
      await acceptAgencyAgreement(agencyId, kind);
      setNotice(`${doc.title} kabul edildi.`);
      query.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  if (!capabilities.viewAgreements) {
    return (
      <div className="stack">
        <PageHeader title="Sözleşmeler" subtitle="Ajans ve üretici sözleşmesi metinleri." />
        <Alert kind="warning">Sözleşmeleri görüntüleme yetkiniz yok.</Alert>
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title="Sözleşmeler"
        subtitle="Ajans programı ve içerik üreticisi sözleşmesi metinleri; kabul işlemleri sunucuda kayıt altına alınır."
        actions={
          <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
            Yenile
          </Button>
        }
      />

      {notice && (
        <Alert kind="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert kind="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {query.data && (
        <>
          {!query.data.agency_agreement && !query.data.creator_agreement && (
            <Card>
              <Empty
                icon="file"
                title="Henüz yayımlanmış sözleşme yok."
                body="Sigo ekibi sözleşme metnini yayımladığında burada görünür."
              />
            </Card>
          )}

          {query.data.agency_agreement && (
            <AgreementCard
              kind="agency"
              doc={query.data.agency_agreement}
              busy={busy === query.data.agency_agreement.version_id}
              onAccept={accept}
            />
          )}

          {query.data.creator_agreement && (
            <AgreementCard
              kind="creator"
              doc={query.data.creator_agreement}
              busy={busy === query.data.creator_agreement.version_id}
              onAccept={accept}
            />
          )}

          <Alert kind="info">
            Sözleşme kabulü sürüm bazlıdır; yeni sürüm yayımlandığında yeniden kabul etmeniz istenir. Kabul kayıtları
            değiştirilemez denetim kaydına yazılır.
          </Alert>
        </>
      )}
    </div>
  );
}

function AgreementCard({
  kind,
  doc,
  busy,
  onAccept,
}: {
  kind: 'agency' | 'creator';
  doc: AgencyAgreementDoc;
  busy: boolean;
  onAccept: (kind: 'agency' | 'creator', doc: AgencyAgreementDoc) => void;
}) {
  return (
    <Card
      title={doc.title}
      subtitle={`${kind === 'agency' ? 'Ajans sözleşmesi' : 'İçerik üreticisi sözleşmesi'} · Sürüm ${doc.version}`}
      actions={
        doc.accepted ? (
          <Badge tone="success">Kabul edildi</Badge>
        ) : (
          <Button size="sm" icon="check" loading={busy} onClick={() => onAccept(kind, doc)}>
            Kabul ediyorum
          </Button>
        )
      }
    >
      <div className="kv-grid">
        <div className="kv">
          <span className="kv-label">Sürüm</span>
          <span className="kv-value">v{doc.version}</span>
        </div>
        <div className="kv">
          <span className="kv-label">Yürürlük tarihi</span>
          <span className="kv-value">{doc.effective_from ? dateLabel(doc.effective_from) : '—'}</span>
        </div>
        <div className="kv">
          <span className="kv-label">Kabul durumu</span>
          <span className="kv-value">{doc.accepted ? 'Kabul edildi' : 'Kabul bekliyor'}</span>
        </div>
        <div className="kv">
          <span className="kv-label">Metin özeti (hash)</span>
          <span className="kv-value mono">{doc.terms_hash ? `${doc.terms_hash.slice(0, 16)}…` : '—'}</span>
        </div>
      </div>
      <div className="doc-body">{doc.body_md}</div>
    </Card>
  );
}
