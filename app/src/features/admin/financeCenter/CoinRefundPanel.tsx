import { useCallback, useEffect, useState } from 'react';
import { TextInput } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { fcRpc, logFinanceAction, type Rec } from './api';
import { fDate, fMin, fNum, fText } from './common';
import {
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
} from '@/features/admin/ui';

interface CoinRefundPanelProps {
  payment: Rec;
  /** İade başarıyla uygulandığında listeyi tazelemek için çağrılır. */
  onDone: () => void;
}

function fieldStyle(multiline: boolean) {
  return {
    minHeight: multiline ? 74 : 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: multiline ? spacing.sm : 0,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top' as const,
  };
}

export function CoinRefundPanel({ payment, onDone }: CoinRefundPanelProps) {
  const { has, isSuper } = useAdmin();
  const canRefund = isSuper || has('finance.adjust');
  const paymentId = String(payment.payment_id ?? '');
  const status = String(payment.payment_status ?? '');
  const currency = fText(payment.currency ?? 'USD');
  const isPaid = status === 'paid';
  const isRefunded = status === 'refunded';

  const [preview, setPreview] = useState<Rec | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [clawbacks, setClawbacks] = useState<Rec[] | null>(null);
  const [clawbackError, setClawbackError] = useState<string | null>(null);
  const [providerRef, setProviderRef] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Rec | null>(null);

  const loadPreview = useCallback(async () => {
    if (!paymentId) return;
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      const data = await fcRpc<Rec>('admin_preview_coin_refund', { p_payment_id: paymentId });
      setPreview(data);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'İade önizlemesi alınamadı.');
    } finally {
      setPreviewBusy(false);
    }
  }, [paymentId]);

  const loadClawbacks = useCallback(async () => {
    if (!paymentId) return;
    setClawbackError(null);
    try {
      const data = await fcRpc<Rec>('admin_payment_refund_clawbacks', { p_payment_id: paymentId });
      setClawbacks((data?.rows ?? []) as Rec[]);
    } catch (err) {
      setClawbackError(err instanceof Error ? err.message : 'Geri alma kayıtları alınamadı.');
    }
  }, [paymentId]);

  useEffect(() => {
    if (!canRefund) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (isPaid) void loadPreview();
      else if (isRefunded) void loadClawbacks();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canRefund, isPaid, isRefunded, loadPreview, loadClawbacks]);

  const submit = async () => {
    const ref = providerRef.trim();
    if (!ref) {
      setError('Sağlayıcı iade kimliği zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await fcRpc<Rec>('admin_refund_coin_payment', {
        p_payment_id: paymentId,
        p_provider_refund_id: ref,
        p_reason: reason.trim() || null,
      });
      setResult(data);
      setPreview(null);
      setClawbacks(null);
      logFinanceAction('coin_payment_refund', 'payment', paymentId, {
        provider_refund_id: ref,
        wallet_deducted: data?.wallet_deducted ?? null,
        unspent_deducted: data?.unspent_deducted ?? null,
        buyer_debt_coins: data?.buyer_debt_coins ?? null,
        balance_after: data?.balance_after ?? null,
        clawed_coins: data?.clawed_coins ?? 0,
        clawed_minor: data?.clawed_minor ?? 0,
        buyer_absorbed_minor: data?.buyer_absorbed_minor ?? 0,
        receivable_minor: data?.receivable_minor ?? 0,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İade uygulanamadı.');
    } finally {
      setBusy(false);
    }
  };

  if (!canRefund) {
    return (
      <InfoBanner tone="warning">
        Coin iadesi başlatmak için finance.adjust yetkisi gerekir.
      </InfoBanner>
    );
  }

  if (result) {
    const deducted = (result.wallet_deducted ?? {}) as Rec;
    const unspent = (result.unspent_deducted ?? {}) as Rec;
    const debt = (result.buyer_debt_coins ?? {}) as Rec;
    const after = (result.balance_after ?? {}) as Rec;
    const earners = (result.earners ?? []) as Rec[];
    return (
      <SectionCard title="İade uygulandı">
        {result.already_refunded ? (
          <InfoBanner>{`Bu iade daha önce işlenmişti (iade kaydı: ${fText(result.refund_id)}).`}</InfoBanner>
        ) : null}
        <KeyValueList
          rows={[
            { label: 'Cüzdandan düşülen', value: `${fNum(deducted.purchased)} temel + ${fNum(deducted.bonus)} bonus coin` },
            { label: 'Harcanmamış kısım', value: `${fNum(unspent.purchased)} temel + ${fNum(unspent.bonus)} bonus coin` },
            { label: 'İade borcu (alıcıya yazılan)', value: `${fNum(debt.purchased)} temel + ${fNum(debt.bonus)} bonus coin` },
            { label: 'Kullanıcı bakiyesi (sonra)', value: `${fNum(after.purchased)} temel + ${fNum(after.bonus)} bonus coin` },
            { label: 'Kazandan geri alınan', value: `${fNum(result.clawed_coins)} coin · ${fMin(result.clawed_minor, currency)}` },
            { label: 'Kazandan tahsil edilemeyen', value: fMin(result.buyer_absorbed_minor, currency) },
          ]}
        />
        {earners.length > 0 ? (
          earners.map((e) => (
            <InfoBanner key={`${String(e.earner_id)}-done`}>
              {`Kazanan ${String(e.earner_id).slice(0, 8)}… · kazandan ${fNum(e.coins)} coin · ${fMin(e.minor, currency)} geri alındı (bekleyen ${fMin(e.pending, currency)}, çekilebilir ${fMin(e.available, currency)}, borç ${fMin(e.receivable, currency)})${Number(e.buyer_absorbed_minor ?? 0) > 0 ? ` · ${fMin(e.buyer_absorbed_minor, currency)} tahsil edilemedi, alıcıya yazıldı` : ''}`}
            </InfoBanner>
          ))
        ) : (
          <AppText variant="caption" color={colors.textSecondary}>
            Bu paketten kazanca dönüşmüş harcanmış coin olmadığı için kazanç geri alımı yapılmadı.
          </AppText>
        )}
      </SectionCard>
    );
  }

  if (isRefunded) {
    return (
      <SectionCard title="İade ve kazanç geri alma kayıtları">
        {clawbackError ? <ErrorBlock message={clawbackError} onRetry={() => void loadClawbacks()} /> : null}
        {clawbacks === null && !clawbackError ? <LoadingBlock label="Kayıtlar yükleniyor…" /> : null}
        {clawbacks !== null && clawbacks.length === 0 ? (
          <EmptyBlock title="Geri alınan kazanç yok" hint="Bu iade sırasında kazanandan geri alma yapılmadı." />
        ) : null}
        {(clawbacks ?? []).map((c, i) => (
          <InfoBanner key={`${String(c.earner_id)}-${i}`}>
            {`@${fText(c.username)} · kazandan ${fNum(c.recovered_coins)} coin · ${fMin(c.minor_clawed, currency)} geri alındı (bekleyen ${fMin(c.applied_pending, currency)}, çekilebilir ${fMin(c.applied_available, currency)}, borç ${fMin(c.applied_receivable, currency)}) · alıcıya yazılan ${fNum(c.buyer_absorbed_coins)} coin${Number(c.applied_buyer_minor ?? 0) > 0 ? ` (${fMin(c.applied_buyer_minor, currency)} tahsil edilemedi)` : ''} · ${fDate(c.created_at)}`}
          </InfoBanner>
        ))}
      </SectionCard>
    );
  }

  if (!isPaid) {
    return null;
  }

  const earners = (preview?.earners ?? []) as Rec[];

  return (
    <SectionCard title="Coin iadesi (tam iade)">
      <InfoBanner tone="warning">
        İade geri alınamaz. Paketin harcanmamış coinleri cüzdandan düşülür. Harcanmış coinler için önce kazananın
        bekleyen/çekilebilir kazancı geri alınır; kazandan tahsil edilemeyen kısım ve komisyon payı alıcının bakiyesinden
        düşülür. Bakiye yetmezse alıcının bakiyesi negatife düşer; sonradan coin yüklendiğinde borç otomatik mahsup edilir.
        Gerçek para iadesini önce sağlayıcı panelinden (App Store Connect / Play Console) yapın, ardından sağlayıcının iade
        kimliğini buraya girin.
      </InfoBanner>

      {previewBusy ? <LoadingBlock label="İade önizlemesi hazırlanıyor…" /> : null}
      {previewError ? <ErrorBlock message={previewError} onRetry={() => void loadPreview()} /> : null}
      {preview ? (
        <KeyValueList
          rows={[
            { label: 'Ödeme tutarı', value: fMin(preview.amount_minor, fText(preview.currency ?? currency)) },
            {
              label: 'Cüzdandan düşülecek',
              value: `${fNum(preview.recoverable_purchased_coins)} temel + ${fNum(preview.recoverable_bonus_coins)} bonus coin`,
            },
            {
              label: 'Harcanmamış kısım',
              value: `${fNum(preview.unspent_purchased_coins)} temel + ${fNum(preview.unspent_bonus_coins)} bonus coin`,
            },
            {
              label: 'Alıcıya borç yazılacak',
              value: `${fNum(preview.buyer_debt_purchased_coins)} temel + ${fNum(preview.buyer_debt_bonus_coins)} bonus coin`,
            },
            {
              label: 'Tahmini bakiye (sonra)',
              value: `${fNum(preview.balance_after_purchased_coins)} temel + ${fNum(preview.balance_after_bonus_coins)} bonus coin`,
            },
            {
              label: 'Kazandan geri alınacak',
              value: `${fNum(preview.clawed_coins_estimate)} coin · ${fMin(preview.clawed_minor_estimate, fText(preview.currency ?? currency))}`,
            },
            {
              label: 'Kazandan tahsil edilemeyen',
              value: fMin(preview.buyer_absorbed_minor, fText(preview.currency ?? currency)),
            },
            { label: 'Etkilenen kazanan', value: fNum(earners.length) },
          ]}
        />
      ) : null}
      {preview && earners.length > 0 ? (
        earners.map((e) => (
          <InfoBanner key={`${String(e.earner_id)}-preview`}>
            {`Kazanan ${String(e.earner_id).slice(0, 8)}… · ${fNum(e.coins_spent)} coin harcandı · kazandan ${fNum(e.recovered_coins)} coin · ${fMin(Number(e.applied_pending ?? 0) + Number(e.applied_available ?? 0), currency)} geri alınacak · komisyon ${fMin(e.commission_absorbed, currency)} platformda kalır${Number(e.applied_buyer_minor ?? 0) > 0 ? ` · ${fMin(e.applied_buyer_minor, currency)} tahsil edilemedi, alıcıya yazılacak` : ''}${e.any_released ? ' · kazanç çekilebilir durumda' : ''}`}
          </InfoBanner>
        ))
      ) : null}
      {preview && earners.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Bu paketten çağrılarda harcanıp kazanca dönüşen coin yok; yalnızca kalan coinler cüzdandan düşülecek.
        </AppText>
      ) : null}

      <AppText variant="caption" color={colors.textSecondary}>
        Sağlayıcı iade kimliği (zorunlu)
      </AppText>
      <TextInput
        value={providerRef}
        onChangeText={setProviderRef}
        placeholder="App Store / Play iade işlem kimliği"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
        editable={!busy}
        style={fieldStyle(false)}
      />
      <AppText variant="caption" color={colors.textSecondary}>
        Gerekçe (opsiyonel)
      </AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="İade nedeni…"
        placeholderTextColor={colors.muted}
        multiline
        maxLength={500}
        editable={!busy}
        style={fieldStyle(true)}
      />
      {error ? (
        <AppText variant="caption" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
      <Button
        label={busy ? 'İade işleniyor…' : 'İadeyi onayla ve uygula'}
        variant="danger"
        loading={busy}
        disabled={busy || previewBusy || !preview || providerRef.trim().length === 0}
        onPress={() => void submit()}
      />
      <InfoBanner>Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır.</InfoBanner>
    </SectionCard>
  );
}
