import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  ErrorBlock,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatusBadge,
} from '@/features/admin/ui';
import { listSellerDirectory } from './team';

const METHOD_LABELS: Record<string, string> = {
  card: 'Kart',
  crypto: 'Kripto',
  bank_transfer: 'Banka transferi',
};

interface SellerMethodAdminRow {
  id: string;
  method: string;
  title: string;
  instructions: string | null;
  details: Record<string, unknown> | null;
  active: boolean;
  sort_order: number;
}

interface SellerDetailAdminPayload {
  seller?: { id?: string | null; display_name?: string | null } | null;
  methods?: SellerMethodAdminRow[] | null;
}

interface WalletSellerMethods {
  sellerId: string;
  sellerName: string;
  methods: SellerMethodAdminRow[];
}

function methodLabel(method: SellerMethodAdminRow): string {
  return METHOD_LABELS[method.method] ?? (method.title.trim() || method.method);
}

async function loadWalletPaymentMethods(): Promise<WalletSellerMethods[]> {
  const sellers = await listSellerDirectory();
  const activeSellers = sellers.filter((seller) => seller.active);
  const settled = await Promise.allSettled(
    activeSellers.map(async (seller): Promise<WalletSellerMethods> => {
      const detail = await adminRpc<SellerDetailAdminPayload | null>('admin_seller_detail', {
        p_seller_id: seller.id,
      });
      const rawMethods = Array.isArray(detail?.methods) ? detail.methods : [];
      return {
        sellerId: seller.id,
        sellerName: detail?.seller?.display_name?.trim() || seller.displayName,
        methods: rawMethods.map((method) => ({
          id: String(method.id),
          method: String(method.method ?? ''),
          title: String(method.title ?? ''),
          instructions: method.instructions ?? null,
          details:
            method.details && typeof method.details === 'object' ? method.details : {},
          active: Boolean(method.active),
          sort_order: Number.isFinite(Number(method.sort_order))
            ? Math.round(Number(method.sort_order))
            : 0,
        })),
      };
    })
  );
  return settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
}

/**
 * Cüzdandaki Fastcoin hızlı satın alma kartında görünen ödeme yöntemlerinin
 * (Kart / Kripto / Banka transferi) açma-kapama kartı. Kaynak
 * `seller_payment_methods.active` sütunudur: kapatılan yöntem cüzdanda ve
 * teklif kartında gösterilmez, yeni siparişte seçilemez.
 */
export function WalletPaymentMethodsAdminSection() {
  const { has } = useAdmin();
  const canView = has('sellers.view') || has('sellers.manage');
  const canManage = has('sellers.manage');
  const query = useAdminQuery(
    useCallback(() => loadWalletPaymentMethods(), []),
    canView
  );

  const [target, setTarget] = useState<{
    sellerId: string;
    sellerName: string;
    method: SellerMethodAdminRow;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canView) return null;

  const openToggle = (
    sellerId: string,
    sellerName: string,
    method: SellerMethodAdminRow
  ) => {
    setTarget({ sellerId, sellerName, method });
    setReason('');
    setError(null);
  };

  const closeSheet = () => {
    if (busy) return;
    setTarget(null);
    setReason('');
    setError(null);
  };

  const save = async () => {
    if (!target || busy) return;
    if (reason.trim().length < 3) {
      setError('İşlem nedeni en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_seller_payment_method_upsert', {
        p_seller_id: target.sellerId,
        p_method_id: target.method.id,
        p_method: null,
        p_title: target.method.title,
        p_instructions: target.method.instructions,
        p_details: target.method.details ?? {},
        p_active: !target.method.active,
        p_sort_order: target.method.sort_order,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const sellers = query.data ?? [];
  const closing = Boolean(target?.method.active);

  return (
    <>
      <SectionTitle>Cüzdan ödeme yöntemleri</SectionTitle>
      <SectionCard
        title="Kart ve kripto ödemesi"
        subtitle="Cüzdandaki Fastcoin kartında ve teklif kartlarında seçilebilen yöntemler. Kapatılan yöntem kullanıcıya gösterilmez ve yeni siparişte seçilemez; açık siparişlerin ödeme bağlantısı etkilenmez."
      >
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && sellers.length === 0 ? (
          <AppText variant="small" color={colors.textSecondary}>
            Aktif yetkili satıcı bulunamadı.
          </AppText>
        ) : null}
        {sellers.map((seller) => (
          <View key={seller.sellerId} style={{ gap: spacing.sm }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              {seller.sellerName}
            </AppText>
            {seller.methods.length === 0 ? (
              <AppText variant="small" color={colors.textSecondary}>
                Bu satıcıda ödeme yöntemi tanımlı değil.
              </AppText>
            ) : (
              seller.methods.map((method) => (
                <View
                  key={method.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 140, gap: 2 }}>
                    <AppText variant="body">{methodLabel(method)}</AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {method.active
                        ? 'Kullanıcıya gösteriliyor'
                        : 'Gizli — yeni siparişte seçilemez'}
                    </AppText>
                  </View>
                  <StatusBadge
                    label={method.active ? 'Açık' : 'Kapalı'}
                    tone={method.active ? 'success' : 'neutral'}
                  />
                  {canManage ? (
                    <ActionPill
                      label={method.active ? 'Kapat' : 'Aç'}
                      icon={method.active ? 'remove-circle-outline' : 'add-circle-outline'}
                      tone={method.active ? 'danger' : 'accent'}
                      onPress={() => openToggle(seller.sellerId, seller.sellerName, method)}
                    />
                  ) : null}
                </View>
              ))
            )}
          </View>
        ))}
        <AppText variant="small" color={colors.textSecondary}>
          Kapatma ve açma işlemleri denetim kaydına yazılır. Cüzdana dönüldüğünde yeni durum
          okunur.
        </AppText>
      </SectionCard>

      <ReasonSheet
        visible={target !== null}
        title={
          target
            ? `${methodLabel(target.method)} yöntemini ${closing ? 'kapat' : 'aç'}`
            : 'Ödeme yöntemi'
        }
        description={
          target
            ? `${target.sellerName} · ${
                closing
                  ? 'Kapatınca kullanıcı bu yöntemi cüzdanda ve teklif kartında göremez, yeni siparişte seçemez.'
                  : 'Açınca kullanıcı bu yöntemi tekrar seçebilir.'
              }`
            : undefined
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={busy ? 'İşleniyor…' : closing ? 'Kapat' : 'Aç'}
        danger={closing}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={closeSheet}
        onConfirm={save}
      >
        {target ? (
          <AppText variant="small" color={colors.textSecondary}>
            {target.method.active
              ? 'Yöntem pasife alınır; mevcut açık siparişlerin ödeme akışı değişmez.'
              : 'Yöntem yeniden aktif olur ve kullanıcıya gösterilir.'}
          </AppText>
        ) : null}
      </ReasonSheet>
    </>
  );
}
