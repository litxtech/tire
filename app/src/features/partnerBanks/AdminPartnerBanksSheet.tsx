import { useCallback, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminRpc } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';
import { fmtDateTime } from '@/features/admin/format';

/**
 * Mobil yönetici panelinde "Sigo'nun çalıştığı bankalar" editörü.
 *
 * Web paneldeki PartnerBanksCard'ın aynısı: admin_list_partner_banks ile okur,
 * admin_upsert_partner_bank / admin_set_partner_bank_active / admin_delete_partner_bank
 * ile yazar. Banka eklemek sürüm gerektirmez; kullanıcı tarafı öneri kartı bu
 * satırları anında okur. Kapak görseli ve davet mesajı da buradan yönetilir:
 * mesajı kapatmak metni silmez, kullanıcı kartından anında çeker.
 * Silme gerekçesi sunucuda zorunludur (en az 4 karakter).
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

/** Sunucudaki kalıpların aynısı; yanlış değer yola çıkmadan burada yakalanır. */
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
  if (signup && !/^https:\/\//i.test(signup)) return 'Kayıt bağlantısı https:// ile başlamalıdır.';
  const logo = draft.logo_url.trim();
  if (logo && !/^https:\/\//i.test(logo)) return 'Logo adresi https:// ile başlamalıdır.';
  const cover = draft.cover_url.trim();
  if (cover && !/^https:\/\//i.test(cover)) return 'Kapak görseli adresi https:// ile başlamalıdır.';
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

const field = {
  minHeight: 46,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  paddingHorizontal: spacing.md,
  paddingVertical: 12,
  fontSize: 15,
  color: colors.text,
} as const;

function Label(props: { text: string; hint?: string }) {
  return (
    <View style={{ gap: 2, marginTop: spacing.sm }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
        {props.text}
      </AppText>
      {props.hint ? (
        <AppText variant="caption" color={colors.muted}>
          {props.hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function PartnerBanksSheet({
  visible,
  onClose,
  onChanged,
}: {
  visible: boolean;
  onClose: () => void;
  /** Kayıt sonrası ana ekranın özetini tazelemek için. */
  onChanged?: () => void;
}) {
  const query = useAdminQuery(
    useCallback(() => adminRpc<PartnerBankList>('admin_list_partner_banks'), []),
    visible
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<PartnerBankRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function finish(message: string) {
    setNotice(message);
    query.reload();
    onChanged?.();
  }

  function patch(next: Partial<Draft>) {
    setDraft((previous) => (previous ? { ...previous, ...next } : previous));
  }

  async function save() {
    if (!draft || busy) return;
    const invalid = validate(draft);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_partner_bank', {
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
      finish('Banka kaydedildi; kullanıcı tarafı öneri kartı anında güncellenir.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: PartnerBankRow) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_partner_bank_active', { p_id: row.id, p_active: !row.active });
      finish(`«${row.name}» ${row.active ? 'kapatıldı' : 'açıldı'}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!removing || busy || reason.trim().length < 4) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_delete_partner_bank', { p_id: removing.id, p_reason: reason.trim() });
      setRemoving(null);
      setReason('');
      finish(`«${removing.name}» silindi.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      title="Sigo’nun çalıştığı bankalar"
      subtitle="Kullanıcı hesabını bu bankalarda Sigo koduyla açar; mobil öneri kartı bu listeden beslenir."
      onClose={() => {
        if (busy) return;
        setDraft(null);
        setRemoving(null);
        setError(null);
        onClose();
      }}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          {removing ? (
            <>
              <AppText variant="small" color={colors.textSecondary}>
                «{removing.name}» kalıcı olarak silinir. Yalnızca bilgileri görmek istiyorsan
                kapatman yeterli.
              </AppText>
              <Label text="Gerekçe" hint="Denetim kaydına yazılır; en az 4 karakter." />
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder="Neden siliniyor?"
                placeholderTextColor={colors.muted}
                style={field}
              />
              <Button
                label={busy ? 'İşleniyor…' : 'Sil'}
                variant="danger"
                loading={busy}
                disabled={reason.trim().length < 4}
                onPress={() => void remove()}
              />
              <Button
                label="Vazgeç"
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setRemoving(null);
                  setReason('');
                  setError(null);
                }}
              />
            </>
          ) : draft ? (
            <>
              <Button label={busy ? 'Kaydediliyor…' : 'Kaydet'} loading={busy} onPress={() => void save()} />
              <Button
                label="Vazgeç"
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setDraft(null);
                  setError(null);
                }}
              />
            </>
          ) : (
            <>
              <ActionPill
                label="Yeni banka"
                icon="add"
                disabled={busy}
                onPress={() => {
                  setError(null);
                  setNotice(null);
                  setDraft({ ...EMPTY_DRAFT });
                }}
              />
              <Button label="Kapat" variant="secondary" disabled={busy} onPress={onClose} />
            </>
          )}
        </View>
      }
    >
      {query.loading && !query.data ? <LoadingBlock label="Bankalar yükleniyor…" /> : null}
      {query.error && !query.data ? (
        <ErrorBlock message={query.error} onRetry={query.reload} />
      ) : null}
      {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}

      {draft ? (
        <View>
          <Label text="Banka adı" hint="Özel ad olduğu gibi yazılır (TEB, QNB Finansbank)." />
          <TextInput
            value={draft.name}
            onChangeText={(value) => patch({ name: value })}
            placeholder="Deney Bankası"
            placeholderTextColor={colors.muted}
            maxLength={80}
            style={field}
          />
          <Label text="Ülke kodu" hint="İki harf (TR). Boşsa bankayı tüm ülkelerdeki kullanıcılar görür." />
          <TextInput
            value={draft.country_code}
            onChangeText={(value) => patch({ country_code: value })}
            placeholder="TR"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            maxLength={2}
            style={field}
          />
          <Label text="Web sitesi" hint="https:// ile başlamalıdır." />
          <TextInput
            value={draft.website_url}
            onChangeText={(value) => patch({ website_url: value })}
            placeholder="https://banka.example.com"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="url"
            style={field}
          />
          <Label text="Kayıt olunan alan" hint="Doğrudan hesap açma sayfası; boşsa web sitesi kullanılır." />
          <TextInput
            value={draft.signup_url}
            onChangeText={(value) => patch({ signup_url: value })}
            placeholder="https://banka.example.com/basvuru/sigo"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="url"
            style={field}
          />
          <Label text="Logo adresi" hint="https SVG/PNG. Adres yoksa bankanın baş harfleri gösterilir." />
          <TextInput
            value={draft.logo_url}
            onChangeText={(value) => patch({ logo_url: value })}
            placeholder="https://cdn.example.com/banka.svg"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="url"
            style={field}
          />
          <Label
            text="Kapak görseli"
            hint="Kartın üstündeki kampanya bandı (https). Geniş/yeleğin görseller daha iyi durur; boşsa kapak gösterilmez."
          />
          <TextInput
            value={draft.cover_url}
            onChangeText={(value) => patch({ cover_url: value })}
            placeholder="https://cdn.example.com/banka-kapak.jpg"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="url"
            style={field}
          />
          <Label
            text="Sigo kampanya kodu"
            hint="Bankada hesaba girilecek sabit kod (3-24). Boşsa kullanıcının davet kodu önerilir."
          />
          <TextInput
            value={draft.campaign_code}
            onChangeText={(value) => patch({ campaign_code: value.toUpperCase() })}
            placeholder="SIGO-2026"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            maxLength={24}
            style={field}
          />
          <Label text="Not (Türkçe)" hint="Kartın altında gösterilir; en fazla 240 karakter." />
          <TextInput
            value={draft.note_tr}
            onChangeText={(value) => patch({ note_tr: value })}
            placeholder="Bankaya kayıt olun, gecikmelerin önüne geçin."
            placeholderTextColor={colors.muted}
            multiline
            style={[field, { minHeight: 78, paddingTop: 10 }]}
          />
          <Label text="Not (İngilizce)" hint="Kullanıcının dili İngilizceyse bu metin gösterilir." />
          <TextInput
            value={draft.note_en}
            onChangeText={(value) => patch({ note_en: value })}
            placeholder="Register with the bank to avoid delays."
            placeholderTextColor={colors.muted}
            multiline
            style={[field, { minHeight: 78, paddingTop: 10 }]}
          />
          <Label
            text="Davet mesajı (Türkçe)"
            hint="Kullanıcı kopyala düğmesine basıp bankanın kayıt akışında kullanır; davet bağlantısı metnin içinde serbest. En fazla 900 karakter."
          />
          <TextInput
            value={draft.referral_tr}
            onChangeText={(value) => patch({ referral_tr: value })}
            placeholder="Kazançlarımı X ile topluyorum, kur oranları iyi. Lütfen şu davet bağlantısıyla üye ol: https://…"
            placeholderTextColor={colors.muted}
            multiline
            style={[field, { minHeight: 110, paddingTop: 10 }]}
          />
          <Label
            text="Davet mesajı (İngilizce)"
            hint="Kullanıcının dili İngilizceyse bu metin kopyalanır. Boşsa Türkçe metin gösterilir."
          />
          <TextInput
            value={draft.referral_en}
            onChangeText={(value) => patch({ referral_en: value })}
            placeholder="Hi! I collect my earnings with … Sign up through my referral link and get £50 cashback: https://…"
            placeholderTextColor={colors.muted}
            multiline
            style={[field, { minHeight: 110, paddingTop: 10 }]}
          />
          <AppText variant="caption" color={colors.muted}>
            Mesajı istediğin an kapatabilirsin: kullanıcı kartından kalkar, metnin saklı kalır ve
            tekrar açtığında anında geri gelir. Banka kaydını silmene gerek yok.
          </AppText>
          <Label text="Sıra" hint="Küçük önce listelenir (0-9999)." />
          <TextInput
            value={draft.sort_order}
            onChangeText={(value) => patch({ sort_order: value })}
            placeholder="100"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            style={field}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md }}>
            <Switch
              value={draft.active}
              onValueChange={(value) => patch({ active: value })}
              trackColor={{ true: colors.accent }}
            />
            <AppText variant="small">Kullanıcıya görünür</AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Switch
              value={draft.referral_visible}
              onValueChange={(value) => patch({ referral_visible: value })}
              trackColor={{ true: colors.accent }}
            />
            <AppText variant="small">Davet mesajı görünür</AppText>
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {query.data ? (
            <AppText variant="caption" color={colors.muted}>
              {query.data.active_count} aktif / {query.data.total_count} kayıt ·{' '}
              {query.data.referral_count} banka davet mesajı açık. Ülke boşsa banka tüm
              kullanıcılara görünür.
            </AppText>
          ) : null}
          {query.data && !query.data.rows.length ? (
            <EmptyBlock
              title="Henüz öneri banka yok"
              hint="Bir banka eklediğinde kullanıcı formda tek dokunuşla kayıt bağlantısına gider."
            />
          ) : null}
          {(query.data?.rows ?? []).map((row) => (
            <View
              key={row.id}
              style={{
                gap: 4,
                padding: spacing.md,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                  {row.sort_order}. {row.name}
                </AppText>
                <StatusBadge label={row.active ? 'aktif' : 'kapalı'} tone={row.active ? 'success' : 'neutral'} />
                {row.referral_tr || row.referral_en ? (
                  <StatusBadge
                    label={row.referral_visible ? 'davet açık' : 'davet gizli'}
                    tone={row.referral_visible ? 'accent' : 'warning'}
                  />
                ) : null}
              </View>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                {row.country_code ?? 'tüm ülkeler'} · {row.campaign_code ?? 'kod yok'} ·{' '}
                {row.signup_url ?? row.website_url}
              </AppText>
              {row.updated_at ? (
                <AppText variant="caption" color={colors.muted}>
                  {fmtDateTime(row.updated_at)}
                  {row.created_by_username ? ` · @${row.created_by_username}` : ''}
                </AppText>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 }}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setError(null);
                    setDraft(draftFrom(row));
                  }}
                  style={{ opacity: busy ? 0.5 : 1 }}
                >
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                    Düzenle
                  </AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void toggle(row)}
                  style={{ opacity: busy ? 0.5 : 1 }}
                >
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                    {row.active ? 'Kapat' : 'Aç'}
                  </AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setError(null);
                    setNotice(null);
                    setReason('');
                    setRemoving(row);
                  }}
                  style={{ opacity: busy ? 0.5 : 1 }}
                >
                  <AppText variant="caption" color={colors.danger} style={{ fontWeight: '700' }}>
                    Sil
                  </AppText>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** Ayarlar ekranındaki özet: kaç banka aktif, ilki hangisi. */
export function usePartnerBanks(enabled: boolean) {
  return useAdminQuery(
    useCallback(() => adminRpc<PartnerBankList>('admin_list_partner_banks'), []),
    enabled
  );
}

export type { PartnerBankList, PartnerBankRow };
