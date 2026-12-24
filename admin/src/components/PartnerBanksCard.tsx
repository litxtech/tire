import { useMemo, useState } from 'react';
import { rpc } from '../lib/rpc';
import { friendlyError } from '../lib/rpc';
import { useAsync } from '../lib/hooks';
import { formatDateTime } from '../lib/format';
import {
  Badge,
  Card,
  ErrorBox,
  Field,
  Loading,
  Modal,
  ReasonModal,
} from './ui';

/**
 * Sigo'nun çalıştığı bankalar (partner_banks, 20270228784000_partner_banks.sql +
 * 20270228785000_partner_bank_referrals.sql).
 *
 * Kullanıcı banka hesabını burada tanımlanan bankada, burada yazılan Sigo koduyla
 * ve yöneticinin davet mesajıyla açar; mobil uygulamadaki öneri kartı bu satırları
 * okur. Davet mesajı ve kapak görseli anında değişir/gizlenir, sürüm gerekmez.
 * Kayıt silmek yerine kapatmak yeterlidir (kullanıcı beyanları eski bankaya
 * referans verebilir).
 */

interface PartnerBankRow {
  id: string;
  name: string;
  country_code: string | null;
  logo_url: string | null;
  cover_url: string | null;
  website_url: string;
  signup_url: string | null;
  campaign_code: string | null;
  note_tr: string | null;
  note_en: string | null;
  referral_tr: string | null;
  referral_en: string | null;
  referral_visible: boolean;
  sort_order: number;
  active: boolean;
  created_by_username: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface PartnerBankList {
  rows: PartnerBankRow[];
  total_count: number;
  active_count: number;
  referral_count: number;
}

interface Draft {
  id: string | null;
  name: string;
  country_code: string;
  logo_url: string;
  cover_url: string;
  website_url: string;
  signup_url: string;
  campaign_code: string;
  note_tr: string;
  note_en: string;
  referral_tr: string;
  referral_en: string;
  referral_visible: boolean;
  sort_order: string;
  active: boolean;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  name: '',
  country_code: '',
  logo_url: '',
  cover_url: '',
  website_url: '',
  signup_url: '',
  campaign_code: '',
  note_tr: '',
  note_en: '',
  referral_tr: '',
  referral_en: '',
  referral_visible: true,
  sort_order: '100',
  active: true,
};

function draftFrom(row: PartnerBankRow): Draft {
  return {
    id: row.id,
    name: row.name,
    country_code: row.country_code ?? '',
    logo_url: row.logo_url ?? '',
    cover_url: row.cover_url ?? '',
    website_url: row.website_url,
    signup_url: row.signup_url ?? '',
    campaign_code: row.campaign_code ?? '',
    note_tr: row.note_tr ?? '',
    note_en: row.note_en ?? '',
    referral_tr: row.referral_tr ?? '',
    referral_en: row.referral_en ?? '',
    referral_visible: row.referral_visible,
    sort_order: String(row.sort_order),
    active: row.active,
  };
}

/** Sunucudaki kalıpların aynısı; yanlış değeri göndermeden önce burada yakalanır. */
function validate(draft: Draft): string | null {
  const name = draft.name.trim();
  if (name.length < 2 || name.length > 80) return 'Banka adı 2-80 karakter olmalıdır.';
  const website = draft.website_url.trim();
  if (!/^https:\/\/.{5,490}$/i.test(website)) {
    return 'Web sitesi adresi https:// ile başlamalı ve 500 karakteri aşmamalıdır.';
  }
  const country = draft.country_code.trim();
  if (country && !/^[A-Za-z]{2}$/.test(country)) {
    return 'Ülke kodu iki harfli olmalıdır (ör. TR). Boş bırakılırsa tüm ülkelere gösterilir.';
  }
  const signup = draft.signup_url.trim();
  if (signup && !/^https:\/\//i.test(signup)) {
    return 'Kayıt bağlantısı https:// ile başlamalıdır.';
  }
  const logo = draft.logo_url.trim();
  if (logo && !/^https:\/\//i.test(logo)) {
    return 'Logo adresi https:// ile başlamalıdır.';
  }
  const cover = draft.cover_url.trim();
  if (cover && !/^https:\/\//i.test(cover)) {
    return 'Kapak görseli adresi https:// ile başlamalıdır.';
  }
  const code = draft.campaign_code.trim().toUpperCase();
  if (code && !/^[A-Z0-9_-]{3,24}$/.test(code)) {
    return 'Kampanya kodu 3-24 karakter; büyük harf, rakam, tire ve alt çizgi olabilir.';
  }
  if (draft.note_tr.length > 240 || draft.note_en.length > 240) {
    return 'Notlar en fazla 240 karakter olabilir.';
  }
  if (draft.referral_tr.length > 900 || draft.referral_en.length > 900) {
    return 'Davet mesajı en fazla 900 karakter olabilir.';
  }
  const sort = Number(draft.sort_order);
  if (!Number.isInteger(sort) || sort < 0 || sort > 9999) {
    return 'Sıra 0-9999 arasında tam sayı olmalıdır.';
  }
  return null;
}

export function PartnerBanksCard({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<PartnerBankList>(
    () => rpc<PartnerBankList>('admin_list_partner_banks'),
    []
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PartnerBankRow | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const rows = useMemo(() => data?.rows ?? [], [data]);

  function patch(next: Partial<Draft>) {
    setDraft((previous) => (previous ? { ...previous, ...next } : previous));
  }

  async function save() {
    if (!draft || busy) return;
    const invalid = validate(draft);
    if (invalid) {
      setFormError(invalid);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_upsert_partner_bank', {
        p_id: draft.id,
        p_name: draft.name.trim(),
        p_website_url: draft.website_url.trim(),
        p_country_code: draft.country_code.trim().toUpperCase() || null,
        p_logo_url: draft.logo_url.trim() || null,
        p_cover_url: draft.cover_url.trim() || null,
        p_signup_url: draft.signup_url.trim() || null,
        p_campaign_code: draft.campaign_code.trim().toUpperCase() || null,
        p_note_tr: draft.note_tr.trim() || null,
        p_note_en: draft.note_en.trim() || null,
        p_referral_tr: draft.referral_tr.trim() || null,
        p_referral_en: draft.referral_en.trim() || null,
        p_referral_visible: draft.referral_visible,
        p_sort_order: Number(draft.sort_order),
        p_active: draft.active,
      });
      setDraft(null);
      setNotice('Banka kaydedildi; kullanıcı tarafı öneri kartı anında güncellenir.');
      reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: PartnerBankRow) {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_set_partner_bank_active', { p_id: row.id, p_active: !row.active });
      setNotice(`«${row.name}» ${row.active ? 'kapatıldı' : 'açıldı'}.`);
      reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(reason: string) {
    if (!removing || busy) return;
    setBusy(true);
    setRemoveError(null);
    try {
      await rpc('admin_delete_partner_bank', { p_id: removing.id, p_reason: reason });
      setRemoving(null);
      setNotice(`«${removing.name}» silindi.`);
      reload();
    } catch (caught) {
      setRemoveError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Sigo’nun çalıştığı bankalar"
      subtitle="Kullanıcı hesabını bu bankalarda Sigo koduyla ve davet mesajınla açar; mobil öneri kartı bu listeden beslenir, mesajı gizlediğin an kalkar."
      actions={
        canManage ? (
          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              setFormError(null);
              setDraft({ ...EMPTY_DRAFT });
            }}
          >
            Yeni banka
          </button>
        ) : undefined
      }
    >
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}

      {data && (
        <>
          <p className="muted small">
            {data.active_count} aktif / {data.total_count} kayıt · {data.referral_count} banka
            davet mesajı açık. Ülke boş bırakılan banka tüm kullanıcılara görünür; sırası küçük
            olan önce listelenir.
            {data.rows[0]?.updated_at
              ? ` Son güncelleme: ${formatDateTime(data.rows[0].updated_at)}`
              : ''}
          </p>

          {formError && <div className="alert error">{formError}</div>}
          {notice && <div className="alert success">{notice}</div>}

          {!rows.length ? (
            <p className="muted">
              Henüz öneri banka yok. Bir banka eklediğinde kullanıcı formda tek dokunuşla kayıt
              bağlantısına gider ve Sigo kodunu kopyalar.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Sıra</th>
                    <th>Banka</th>
                    <th>Ülke</th>
                    <th>Sigo kodu</th>
                    <th>Davet mesajı</th>
                    <th>Kayıt bağlantısı</th>
                    <th>Durum</th>
                    {canManage && <th>İşlem</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.sort_order}</td>
                      <td>
                        <strong>{row.name}</strong>
                        {row.created_by_username ? (
                          <small className="muted"> · {row.created_by_username}</small>
                        ) : null}
                        {row.note_tr || row.note_en ? (
                          <small className="muted"> · {(row.note_tr ?? row.note_en ?? '').slice(0, 70)}</small>
                        ) : null}
                      </td>
                      <td>{row.country_code ?? <span className="muted">tümü</span>}</td>
                      <td>{row.campaign_code ?? <span className="muted">—</span>}</td>
                      <td>
                        {row.referral_tr || row.referral_en ? (
                          <div className="row gap wrap">
                            <Badge tone={row.referral_visible ? 'green' : 'amber'}>
                              {row.referral_visible ? 'görünür' : 'gizli'}
                            </Badge>
                            <small className="muted">
                              {(row.referral_tr ?? row.referral_en ?? '').length} karakter
                              {row.cover_url ? ' · kapak' : ''}
                            </small>
                          </div>
                        ) : (
                          <span className="muted">yok</span>
                        )}
                      </td>
                      <td>
                        <a
                          href={row.signup_url ?? row.website_url}
                          target="_blank"
                          rel="noreferrer"
                          className="link-button"
                        >
                          aç
                        </a>
                      </td>
                      <td>
                        <Badge tone={row.active ? 'green' : 'gray'}>
                          {row.active ? 'aktif' : 'kapalı'}
                        </Badge>
                      </td>
                      {canManage && (
                        <td>
                          <div className="row gap">
                            <button
                              type="button"
                              className="btn small"
                              disabled={busy}
                              onClick={() => {
                                setFormError(null);
                                setDraft(draftFrom(row));
                              }}
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              className="btn small"
                              disabled={busy}
                              onClick={() => toggle(row)}
                            >
                              {row.active ? 'Kapat' : 'Aç'}
                            </button>
                            <button
                              type="button"
                              className="btn small danger"
                              disabled={busy}
                              onClick={() => {
                                setRemoveError(null);
                                setRemoving(row);
                              }}
                            >
                              Sil
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(draft)}
        title={draft?.id ? 'Bankayı düzenle' : 'Yeni öneri banka'}
        subtitle="Kullanıcı kartında kapak görseli, logo, kayıt bağlantısı, kampanya kodu, not ve davet mesajı görünür; mesajı dilediğin an gizleyebilirsin."
        wide
        onClose={() => {
          if (!busy) setDraft(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setDraft(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {draft && (
          <div className="form-grid">
            <Field label="Banka adı" required hint="Özel ad olduğu gibi yazılır (TEB, QNB Finansbank).">
              <input
                value={draft.name}
                onChange={(event) => patch({ name: event.target.value })}
                placeholder="Deney Bankası"
                maxLength={80}
              />
            </Field>
            <Field
              label="Ülke kodu"
              hint="İki harf (TR). Boş bırakılırsa bankayı tüm ülkelerdeki kullanıcılar görür."
            >
              <input
                value={draft.country_code}
                onChange={(event) => patch({ country_code: event.target.value })}
                placeholder="TR"
                maxLength={2}
              />
            </Field>
            <Field label="Web sitesi" required hint="https:// ile başlamalıdır.">
              <input
                value={draft.website_url}
                onChange={(event) => patch({ website_url: event.target.value })}
                placeholder="https://banka.example.com"
              />
            </Field>
            <Field
              label="Kayıt olunan alan"
              hint="Doğrudan hesap açma sayfası; boşsa web sitesi kullanılır."
            >
              <input
                value={draft.signup_url}
                onChange={(event) => patch({ signup_url: event.target.value })}
                placeholder="https://banka.example.com/basvuru/sigo"
              />
            </Field>
            <Field label="Logo adresi" hint="https SVG/PNG. Adres yoksa bankanın baş harfleri gösterilir.">
              <input
                value={draft.logo_url}
                onChange={(event) => patch({ logo_url: event.target.value })}
                placeholder="https://cdn.example.com/banka.svg"
              />
            </Field>
            <Field
              label="Kapak görseli"
              hint="Kartın üstündeki kampanya bandı (https). Geniş/yeleğin görseller daha iyi durur; boşsa kapak gösterilmez."
            >
              <input
                value={draft.cover_url}
                onChange={(event) => patch({ cover_url: event.target.value })}
                placeholder="https://cdn.example.com/banka-kapak.jpg"
              />
            </Field>
            <Field
              label="Sigo kampanya kodu"
              hint="Bankada hesaba girilecek sabit kod (3-24; büyük harf, rakam, tire). Boşsa kullanıcının davet kodu önerilir."
            >
              <input
                value={draft.campaign_code}
                onChange={(event) => patch({ campaign_code: event.target.value.toUpperCase() })}
                placeholder="SIGO-2026"
                maxLength={24}
              />
            </Field>
            <Field label="Not (Türkçe)" hint="Kartın altında gösterilir; en fazla 240 karakter.">
              <textarea
                rows={2}
                value={draft.note_tr}
                onChange={(event) => patch({ note_tr: event.target.value })}
                placeholder="Bankaya kayıt olun, gecikmelerin önüne geçin."
              />
            </Field>
            <Field label="Not (İngilizce)" hint="Kullanıcının dili İngilizceyse bu metin gösterilir.">
              <textarea
                rows={2}
                value={draft.note_en}
                onChange={(event) => patch({ note_en: event.target.value })}
                placeholder="Register with the bank to avoid delays."
              />
            </Field>
            <Field label="Sıra" hint="Küçük önce listelenir (0-9999).">
              <input
                type="number"
                value={draft.sort_order}
                onChange={(event) => patch({ sort_order: event.target.value })}
                min={0}
                max={9999}
              />
            </Field>
            <div>
              <Field
                label="Davet mesajı (Türkçe)"
                hint="Kullanıcı kopyala düğmesine basıp bankanın kayıt akışında kullanır. Davet bağlantısı/kodu serbest metin içinde yazılır; en fazla 900 karakter."
              >
                <textarea
                  rows={4}
                  value={draft.referral_tr}
                  onChange={(event) => patch({ referral_tr: event.target.value })}
                  placeholder={
                    'Ör. Kazançlarımı WorldFirst ile topluyorum, kur oranları iyi ve transfer hızlı. Lütfen şu davet bağlantısıyla üye ol, 50 GBP hediyeli başla: https://s.worldfirst.com/…'
                  }
                />
              </Field>
              <Field
                label="Davet mesajı (İngilizce)"
                hint="Kullanıcının dili İngilizceyse bu metin kopyalanır. Boşsa Türkçe metin gösterilir."
              >
                <textarea
                  rows={4}
                  value={draft.referral_en}
                  onChange={(event) => patch({ referral_en: event.target.value })}
                  placeholder="Hi! I collect my earnings with … Sign up through my referral link and get £50 cashback: https://…"
                />
              </Field>
              <p className="muted small">
                Mesajı istediğin an kapatabilirsin: kullanıcı kartından kalkar, yazdığın metin
                saklı kalır ve tekrar açtığında anında geri gelir. Banka kaydını silmene gerek yok.
              </p>
            </div>
            <label className="check-row">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(event) => patch({ active: event.target.checked })}
              />
              <span>Kullanıcıya görünür</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={draft.referral_visible}
                onChange={(event) => patch({ referral_visible: event.target.checked })}
              />
              <span>Davet mesajı görünür</span>
            </label>
          </div>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(removing)}
        title="Öneri bankayı sil"
        description={
          removing
            ? `«${removing.name}» kalıcı olarak silinir. Kullanıcı yalnızca bilgilerini görmek için kapatmayı tercih edebilir.`
            : undefined
        }
        confirmLabel="Sil"
        danger
        minReasonLength={4}
        busy={busy}
        error={removeError}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </Card>
  );
}
