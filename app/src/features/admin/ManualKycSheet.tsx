import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminErrorMessage,
  adminRpc,
  type Paged,
  type UserRow,
} from '@/features/admin/api';
import { shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { kycStatus } from '@/features/admin/labels';
import {
  ActionPill,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  ReasonSheet,
  SearchField,
} from '@/features/admin/ui';

interface ManualKycSheetProps {
  visible: boolean;
  /** Aramadan doğrudan doğrulanacak kullanıcı (ör. KYC arama sonucundan). */
  initialUser?: UserRow | null;
  onClose: () => void;
  onDone: (message: string) => void;
}

/**
 * Manuel kimlik doğrulama: KYC kaydı veya belgesi olmayan kullanıcı da
 * kullanıcı adı/ad/e-posta/ID ile bulunup doğrulanabilir. Sunucudaki
 * admin_review_kyc_verification kaydı oluşturur, profil tikini açar,
 * kullanıcıya bildirim gönderir ve denetim kaydına yazar.
 */
export function ManualKycSheet({
  visible,
  initialUser = null,
  onClose,
  onDone,
}: ManualKycSheetProps) {
  const { has } = useAdmin();
  const canSearch = has('users.view');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserRow | null>(initialUser);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const enabled = visible && canSearch;

  const users = useAdminQuery(
    useCallback(
      () =>
        debounced.trim().length < 2
          ? Promise.resolve({
              rows: [] as UserRow[],
              total: 0,
              limit: 8,
              offset: 0,
            })
          : adminRpc<Paged<UserRow>>('admin_list_users', {
              p_search: debounced.trim(),
              p_limit: 8,
              p_offset: 0,
            }),
      [debounced]
    ),
    enabled
  );

  const resetAndClose = () => {
    if (busy) return;
    setSearch('');
    setSelected(null);
    setReason('');
    setBusy(false);
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_review_kyc_verification', {
        p_user_id: selected.id,
        p_status: 'verified',
        p_reason: reason.trim() || 'Manuel doğrulama',
        p_provider_reference: null,
      });
      setBusy(false);
      const username = selected.username;
      setSearch('');
      setSelected(null);
      setReason('');
      setError(null);
      onDone(`@${username} kimliği manuel olarak doğrulandı.`);
      onClose();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const term = debounced.trim();

  return (
    <ReasonSheet
      visible={visible}
      title="Manuel kimlik doğrulama"
      description="Belge veya kullanıcı bilgisi olmadan kullanıcıyı doğrula."
      reason={reason}
      onChangeReason={setReason}
      reasonLabel="Doğrulama notu (isteğe bağlı)"
      reasonPlaceholder="Örn. Görüşme veya ek kontrol ile doğrulandı…"
      confirmLabel="Kimliği doğrula"
      busy={busy}
      error={error}
      confirmDisabled={!selected}
      infoText="Belge veya kullanıcı bilgisi gerekmez. Kullanıcıya doğrulama bildirimi gider ve işlem denetim kaydına yazılır."
      onCancel={resetAndClose}
      onConfirm={submit}
    >
      {selected ? (
        <View style={{ gap: spacing.sm }}>
          <KeyValueList
            rows={[
              { label: 'Kullanıcı', value: `@${selected.username}` },
              ...(selected.full_name
                ? [{ label: 'Ad soyad', value: selected.full_name }]
                : []),
              ...(selected.email
                ? [{ label: 'E-posta', value: selected.email }]
                : []),
              { label: 'Hesap no', value: selected.public_id ?? shortId(selected.id) },
              {
                label: 'KYC durumu',
                value: kycStatus(selected.kyc_status).label,
              },
            ]}
          />
          <ActionPill
            label="Kullanıcıyı değiştir"
            icon="swap-horizontal"
            tone="neutral"
            onPress={() => {
              if (busy) return;
              setSelected(null);
              setError(null);
            }}
          />
          <AppText variant="caption" color={colors.textSecondary}>
            Cinsiyet, varsa KYC kaydından yoksa profil cinsiyetinden alınır.
          </AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {!canSearch ? (
            <AppText variant="caption" color={colors.textSecondary}>
              Kullanıcı aramak için kullanıcı görüntüleme yetkisi gerekir.
            </AppText>
          ) : (
            <>
              <SearchField
                value={search}
                onChangeText={(value) => {
                  setSearch(value);
                  setError(null);
                }}
                placeholder="Kullanıcı adı, ad, e-posta veya hesap no ara"
              />
              {term.length > 0 && term.length < 2 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Aramak için en az 2 karakter yazın.
                </AppText>
              ) : null}
              {users.loading && !users.data ? <LoadingBlock label="Aranıyor…" /> : null}
              {users.error ? (
                <ErrorBlock message={users.error} onRetry={users.reload} />
              ) : null}
              {users.data?.rows.map((row) => {
                const meta = kycStatus(row.kyc_status);
                const details = [
                  row.full_name,
                  row.public_id ? `No ${row.public_id}` : shortId(row.id),
                  row.email,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <ActionPill
                    key={row.id}
                    label={`@${row.username}${details ? ` · ${details}` : ''}${row.kyc_status ? ` · KYC: ${meta.label}` : ''}`}
                    icon="person-outline"
                    tone="neutral"
                    disabled={row.kyc_status === 'verified'}
                    onPress={() => {
                      setSelected(row);
                      setError(null);
                    }}
                  />
                );
              })}
              {term.length >= 2 &&
              users.data &&
              !users.loading &&
              users.data.rows.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Kullanıcı bulunamadı.
                </AppText>
              ) : null}
            </>
          )}
        </View>
      )}
    </ReasonSheet>
  );
}
