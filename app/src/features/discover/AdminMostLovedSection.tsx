import { useCallback, useState } from 'react';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  ChipBar,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatusBadge,
} from '@/features/admin/ui';

type MostLovedMode = 'most_searched' | 'top_earners' | 'most_minutes';
type MostLovedGender = 'all' | 'female' | 'male';

interface MostLovedSettings {
  mode: MostLovedMode;
  gender: MostLovedGender;
  enabled: boolean;
  updated_at: string | null;
}

const MODE_LABELS: Record<MostLovedMode, string> = {
  most_searched: 'En çok arananlar',
  top_earners: 'En çok coin kazananlar',
  most_minutes: 'En çok dakika konuşanlar',
};

const GENDER_LABELS: Record<MostLovedGender, string> = {
  all: 'Tümü (kadın + erkek)',
  female: 'Yalnız kadınlar',
  male: 'Yalnız erkekler',
};

const MODE_OPTIONS = [
  { value: 'most_searched', label: 'En çok aranan' },
  { value: 'top_earners', label: 'En çok coin kazanan' },
  { value: 'most_minutes', label: 'En çok dakika' },
];

const GENDER_OPTIONS = [
  { value: 'all', label: 'Tümü' },
  { value: 'female', label: 'Kadın' },
  { value: 'male', label: 'Erkek' },
];

const VISIBILITY_OPTIONS = [
  { value: 'on', label: 'Açık' },
  { value: 'off', label: 'Gizli' },
];

function normalizeMode(value: string | null | undefined): MostLovedMode {
  return value === 'top_earners' || value === 'most_minutes' ? value : 'most_searched';
}

function normalizeGender(value: string | null | undefined): MostLovedGender {
  return value === 'all' || value === 'male' ? value : 'female';
}

/**
 * "En Sevilenler" rayı yönetici kartı: görünürlük, cinsiyet filtresi ve
 * sıralama kaynağı (aranma / coin kazancı / dakika) tek RPC ile kaydedilir.
 * Görünürlük feature_controls.discover.most_searched anahtarıyla ortaktır.
 */
export function MostLovedAdminSection() {
  const { has } = useAdmin();
  const canManage = has('settings.manage');
  const query = useAdminQuery(
    useCallback(() => adminRpc<MostLovedSettings>('admin_get_most_loved_settings'), [])
  );

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{
    enabled: boolean;
    mode: MostLovedMode;
    gender: MostLovedGender;
  }>({ enabled: true, mode: 'most_searched', gender: 'female' });
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = query.data;
  const currentMode = normalizeMode(data?.mode);
  const currentGender = normalizeGender(data?.gender);

  const openSheet = () => {
    setForm({
      enabled: data?.enabled ?? true,
      mode: currentMode,
      gender: currentGender,
    });
    setReason('');
    setError(null);
    setOpen(true);
  };

  const closeSheet = () => {
    if (busy) return;
    setOpen(false);
    setReason('');
    setError(null);
  };

  const save = async () => {
    if (busy) return;
    if (reason.trim().length < 3) {
      setError('İşlem nedeni en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_most_loved_settings', {
        p_mode: form.mode,
        p_gender: form.gender,
        p_enabled: form.enabled,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setOpen(false);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <>
      <SectionTitle
        right={
          canManage && data ? (
            <ActionPill label="Düzenle" icon="create" onPress={openSheet} />
          ) : null
        }
      >
        En Sevilenler rayı
      </SectionTitle>
      <SectionCard
        title="Kişiler sayfası üst rayı"
        subtitle="Rayda kimlerin görüneceğini ve hangi ölçüte göre sıralanacağını belirler. Gizliyken ray uygulamada çizilmez."
      >
        {query.loading && !data ? <LoadingBlock /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {data ? (
          <KeyValueList
            rows={[
              {
                label: 'Görünürlük',
                value: (
                  <StatusBadge
                    label={data.enabled ? 'Açık' : 'Gizli'}
                    tone={data.enabled ? 'success' : 'neutral'}
                  />
                ),
              },
              { label: 'Sıralama', value: MODE_LABELS[currentMode] },
              { label: 'Cinsiyet', value: GENDER_LABELS[currentGender] },
              { label: 'Son güncelleme', value: fmtRelative(data.updated_at) },
            ]}
          />
        ) : null}
      </SectionCard>

      <ReasonSheet
        visible={open}
        title="En Sevilenler rayını düzenle"
        description="Görünürlük, sıralama kaynağı ve cinsiyet filtresi birlikte kaydedilir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={closeSheet}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Görünürlük
        </AppText>
        <ChipBar
          options={VISIBILITY_OPTIONS}
          value={form.enabled ? 'on' : 'off'}
          scroll={false}
          onChange={(value) => setForm((prev) => ({ ...prev, enabled: value === 'on' }))}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Sıralama kaynağı
        </AppText>
        <ChipBar
          options={MODE_OPTIONS}
          value={form.mode}
          scroll={false}
          onChange={(value) => setForm((prev) => ({ ...prev, mode: normalizeMode(value) }))}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Cinsiyet filtresi
        </AppText>
        <ChipBar
          options={GENDER_OPTIONS}
          value={form.gender}
          scroll={false}
          onChange={(value) => setForm((prev) => ({ ...prev, gender: normalizeGender(value) }))}
        />
        <AppText variant="small" color={colors.textSecondary}>
          Fotoğraflı hesaplar başta, fotoğrafsızlar ardından gelir. Sıralama kaynağı tüm
          zamanların toplamından hesaplanır; sıfırlanmaz. Varsayılan cinsiyet filtresi kadındır;
          trans kadın/erkek kimlik cinsiyetiyle sayılır.
        </AppText>
      </ReasonSheet>
    </>
  );
}
