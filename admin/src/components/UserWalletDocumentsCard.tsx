import { useRef, useState, type ChangeEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatDateTime } from '../lib/format';
import { formatBytes } from '../lib/stories';
import {
  MAX_DOCUMENT_BYTES,
  MIME_BY_TYPE,
  WALLET_DOCUMENTS_BUCKET,
  randomId,
  resolveMimeType,
} from '../lib/walletDocuments';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  type BadgeTone,
} from './ui';

/**
 * Cüzdan belgeleri (20270230730000_wallet_documents.sql).
 *
 * Yönetici kullanıcının cüzdanına ödeme dekontu, gönderim belgesi veya resmi
 * belge (görsel/PDF) ekler. Kayıt eklenince sunucu kullanıcıya
 * `wallet_document` finans bildirimi gönderir; bildirime dokunan kullanıcı
 * cüzdandaki Belgeler sekmesinde ilgili belgeyi açık bulur. Bu kart yalnız
 * `users.wallet_documents.manage` yetkisi olanlara görünür.
 */

const KIND_OPTIONS: { value: WalletDocumentKind; label: string; tone: BadgeTone }[] = [
  { value: 'receipt', label: 'Ödeme dekontu', tone: 'green' },
  { value: 'transfer', label: 'Gönderim belgesi', tone: 'blue' },
  { value: 'official', label: 'Resmî belge', tone: 'violet' },
  { value: 'other', label: 'Diğer', tone: 'slate' },
];

type WalletDocumentKind = 'receipt' | 'transfer' | 'official' | 'other';

interface WalletDocumentRow {
  id: string;
  kind: WalletDocumentKind;
  title: string;
  note: string | null;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  original_name: string | null;
  created_at: string;
  uploaded_by: string | null;
  uploader_username: string | null;
}

function kindMeta(kind: string): { label: string; tone: BadgeTone } {
  return KIND_OPTIONS.find((option) => option.value === kind) ?? { label: kind, tone: 'gray' };
}

export function UserWalletDocumentsCard({ userId }: { userId: string }) {
  const { hasPermission } = useAuth();
  if (!hasPermission('users.wallet_documents.manage')) return null;
  return <WalletDocumentsBody userId={userId} />;
}

function WalletDocumentsBody({ userId }: { userId: string }) {
  const { data, loading, error, reload } = useAsync<{ items: WalletDocumentRow[] }>(
    () => rpc<{ items: WalletDocumentRow[] }>('admin_list_wallet_documents', { p_user_id: userId }),
    [userId]
  );
  const [addOpen, setAddOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const items = data?.items ?? [];

  async function openDocument(row: WalletDocumentRow) {
    if (openingId) return;
    setOpeningId(row.id);
    setActionError(null);
    try {
      const { data: signed, error: signError } = await supabase.storage
        .from(WALLET_DOCUMENTS_BUCKET)
        .createSignedUrl(row.storage_path, 600);
      if (signError || !signed?.signedUrl) {
        throw new Error(signError?.message || 'Belge bağlantısı oluşturulamadı.');
      }
      window.open(signed.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setOpeningId(null);
    }
  }

  async function deleteDocument(row: WalletDocumentRow) {
    if (deletingId) return;
    const ok = window.confirm(
      `“${row.title}” belgesi kullanıcının cüzdanından kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`
    );
    if (!ok) return;
    setDeletingId(row.id);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_delete_wallet_document', { p_document_id: row.id });
      setNotice(`“${row.title}” belgesi silindi.`);
      reload();
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card
      title="Cüzdan belgeleri"
      subtitle="Ödeme dekontu, gönderim belgesi veya resmî belge ekleyin; kullanıcıya bildirim gider."
      actions={
        <>
          <button className="btn tiny subtle" onClick={reload} disabled={loading}>
            Yenile
          </button>
          <button className="btn tiny primary" onClick={() => setAddOpen(true)}>
            Belge ekle
          </button>
        </>
      }
    >
      <InfoBanner tone="info">
        Belge eklendiğinde kullanıcının cüzdanına bir bildirim düşer. Kullanıcı bildirime dokununca
        cüzdandaki <strong>Belgeler</strong> sekmesi açılır ve belge mobilde görüntülenir. Belge
        kullanıcıya anında görünür; silinince cüzdandan da kalkar. Kabul edilen türler: PDF, JPEG,
        PNG, WebP (en fazla 10 MB).
      </InfoBanner>

      {notice && (
        <div className="alert success" style={{ marginTop: 10 }}>
          {notice}
        </div>
      )}
      {actionError && (
        <div className="alert warn" style={{ marginTop: 10 }}>
          {actionError}
        </div>
      )}

      {loading && !data && <Loading label="Belgeler yükleniyor…" />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}

      {data && (
        <div className="sub-block">
          {items.length === 0 ? (
            <Empty
              title="Henüz belge eklenmedi"
              hint="Bu kullanıcının cüzdanında hiç belge yok. Yukarıdaki “Belge ekle” ile ilk belgeyi ekleyebilirsiniz."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Belge</th>
                    <th>Tür</th>
                    <th>Dosya</th>
                    <th>Ekleyen</th>
                    <th>Eklenme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => {
                    const kind = kindMeta(row.kind);
                    const busy = openingId === row.id || deletingId === row.id;
                    return (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.title}</strong>
                          {row.note ? (
                            <>
                              <br />
                              <small className="muted">{row.note}</small>
                            </>
                          ) : null}
                        </td>
                        <td>
                          <Badge tone={kind.tone}>{kind.label}</Badge>
                        </td>
                        <td>
                          {formatBytes(row.size_bytes)}
                          <br />
                          <small className="mono">{row.original_name ?? row.mime_type}</small>
                        </td>
                        <td>
                          {row.uploader_username ? `@${row.uploader_username}` : '—'}
                        </td>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td>
                          <div className="row gap">
                            <button
                              className="btn tiny subtle"
                              onClick={() => void openDocument(row)}
                              disabled={busy}
                            >
                              {openingId === row.id ? 'Açılıyor…' : 'Görüntüle'}
                            </button>
                            <button
                              className="btn tiny danger"
                              onClick={() => void deleteDocument(row)}
                              disabled={busy}
                            >
                              {deletingId === row.id ? 'Siliniyor…' : 'Sil'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {addOpen && (
        <WalletDocumentUploadModal
          userId={userId}
          onClose={() => setAddOpen(false)}
          onUploaded={(title) => {
            setAddOpen(false);
            setActionError(null);
            setNotice(`“${title}” belgesi eklendi ve kullanıcıya bildirim gönderildi.`);
            reload();
          }}
        />
      )}
    </Card>
  );
}

function WalletDocumentUploadModal({
  userId,
  onClose,
  onUploaded,
}: {
  userId: string;
  onClose: () => void;
  onUploaded: (title: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [kind, setKind] = useState<WalletDocumentKind>('receipt');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const trimmedNote = note.trim();
  const titleValid = trimmedTitle.length >= 2 && trimmedTitle.length <= 120;
  const noteValid = trimmedNote.length <= 500;

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!picked) {
      setFile(null);
      return;
    }
    const mime = resolveMimeType(picked);
    if (!mime) {
      setFile(null);
      setError('Yalnızca PDF, JPEG, PNG veya WebP dosyaları yüklenebilir.');
      return;
    }
    if (picked.size < 1 || picked.size > MAX_DOCUMENT_BYTES) {
      setFile(null);
      setError('Dosya boyutu en fazla 10 MB olabilir.');
      return;
    }
    setError(null);
    setFile(picked);
  }

  async function submit() {
    if (busy) return;
    if (!titleValid) {
      setError('Belge başlığı 2 ile 120 karakter arasında olmalıdır.');
      return;
    }
    if (!noteValid) {
      setError('Not en fazla 500 karakter olabilir.');
      return;
    }
    if (!file) {
      setError('Lütfen bir dosya seçin.');
      return;
    }
    const mime = resolveMimeType(file);
    if (!mime) {
      setError('Yalnızca PDF, JPEG, PNG veya WebP dosyaları yüklenebilir.');
      return;
    }
    const extension = MIME_BY_TYPE[mime];
    const storagePath = `${userId}/${randomId()}.${extension}`;
    setBusy(true);
    setError(null);
    try {
      const upload = await supabase.storage
        .from(WALLET_DOCUMENTS_BUCKET)
        .upload(storagePath, file, { contentType: mime, upsert: false });
      if (upload.error) throw upload.error;
      try {
        await rpc('admin_add_wallet_document', {
          p_user_id: userId,
          p_kind: kind,
          p_title: trimmedTitle,
          p_note: trimmedNote || null,
          p_storage_path: storagePath,
          p_mime_type: mime,
          p_size_bytes: file.size,
          p_original_name: (file.name || `belge.${extension}`).slice(0, 160),
        });
      } catch (rpcError) {
        // Kayıt açılamazsa kovaya yüklenen sahipsiz dosyayı geri temizle.
        await supabase.storage.from(WALLET_DOCUMENTS_BUCKET).remove([storagePath]);
        throw rpcError;
      }
      onUploaded(trimmedTitle);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Cüzdana belge ekle"
      subtitle="Belge kullanıcının Belgeler sekmesine düşer ve kendisine bildirim gider."
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button className="btn primary" onClick={() => void submit()} disabled={busy}>
            {busy ? 'Yükleniyor…' : 'Belgeyi ekle ve bildir'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ display: 'grid', gap: 12 }}>
        <InfoBanner tone="warning">
          Resmî veya finansal belge yükleniyor. Başlık ve not kullanıcıya olduğu gibi görünür;
          kişisel veri veya iç not yazmayın.
        </InfoBanner>

        <Field label="Belge türü" required>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as WalletDocumentKind)}
            disabled={busy}
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Belge başlığı"
          required
          hint={`${trimmedTitle.length}/120 karakter — kullanıcı cüzdanında bu başlığı görür.`}
        >
          <input
            type="text"
            value={title}
            maxLength={120}
            placeholder="Örn. Mart 2026 kazanç ödemesi dekontu"
            onChange={(event) => setTitle(event.target.value)}
            disabled={busy}
          />
        </Field>

        <Field label="Not (isteğe bağlı)" hint={`${trimmedNote.length}/500 karakter`}>
          <textarea
            rows={3}
            value={note}
            maxLength={500}
            placeholder="Kullanıcıya gösterilecek kısa açıklama"
            onChange={(event) => setNote(event.target.value)}
            disabled={busy}
          />
        </Field>

        <Field
          label="Dosya"
          required
          hint="PDF, JPEG, PNG veya WebP. En fazla 10 MB. Görseller mobilde tam ekran açılır; PDF cihazın tarayıcısında açılır."
        >
          <div className="row gap wrap">
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
              style={{ display: 'none' }}
              onChange={pickFile}
            />
            <button
              type="button"
              className="btn small"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              {file ? 'Dosyayı değiştir' : 'Dosya seç'}
            </button>
            {file ? (
              <span className="small">
                {file.name} · {formatBytes(file.size)}
              </span>
            ) : (
              <span className="muted small">Henüz dosya seçilmedi.</span>
            )}
          </div>
        </Field>

        {error && <ErrorBox error={error} />}
      </div>
    </Modal>
  );
}
