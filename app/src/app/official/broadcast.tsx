import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  adminErrorMessage,
  adminRpc,
  type AdminMe,
  type OfficialBroadcastCampaign,
  type OfficialBroadcastCreated,
  type OfficialBroadcastEstimate,
  type OfficialBroadcastRun,
} from '@/features/admin/api';
import { fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  MAX_BROADCAST_MEDIA,
  pickBroadcastMedia,
  type BroadcastAttachment,
} from '@/features/officialBroadcast/media';
import {
  useBroadcastMediaDraft,
  type BroadcastDraftItem,
} from '@/features/officialBroadcast/useBroadcastMediaDraft';

/**
 * @sigo resmî hesabından toplu mesaj (uygulama içi "Toplu Mesaj" ekranı).
 *
 * Yönetim panelinin kapı ekranına (AdminGate) girmeden doğrudan profildeki
 * kısayoldan açılır. Ekranın kendisi yetki kontrolü yapmaz; sunucudaki
 * admin_official_broadcast_* fonksiyonları `official_messages.send` yetkisini
 * her çağrıda kendisi doğrular.
 *
 * Hedef kitle herkese / kadınlara / erkeklere olarak seçilir. Mesaj metnine
 * resim ve video eklenebilir (en fazla 20). Teslimat her alıcıya ayrı bire bir
 * sohbet açılarak yapılır; grup kurulmaz. Kampanya parti parti boşaltılır;
 * kullanıcı ekrandan çıkarsa kampanya "running" kalır ve geri dönünce devam
 * ettirilir.
 */

const BODY_LIMIT = 4000;
const BATCH_SIZE = 25;
const BATCH_DELAY_MS = 400;
const HISTORY_LIMIT = 5;

type AudienceKey = 'all' | 'women' | 'men';

interface AudienceOption {
  key: AudienceKey;
  /** Kısa seçim etiketi (Herkese / Kadınlara / Erkeklere). */
  label: string;
  /** Onay penceresi başlığı ve gönder düğmesi. */
  sendLabel: string;
  placeholder: string;
  /** official_broadcast_audience filtreleri; cinsiyet listesi kadın/erkek ayrımı. */
  filters: Record<string, unknown>;
}

const AUDIENCES: AudienceOption[] = [
  {
    key: 'all',
    label: 'Herkese',
    sendLabel: 'Herkese gönder',
    placeholder: 'Herkese gönderilecek mesajı yaz...',
    filters: {},
  },
  {
    key: 'women',
    label: 'Kadınlara',
    sendLabel: 'Kadınlara gönder',
    placeholder: 'Kadınlara gönderilecek mesajı yaz...',
    filters: { genders: ['female', 'trans_woman'] },
  },
  {
    key: 'men',
    label: 'Erkeklere',
    sendLabel: 'Erkeklere gönder',
    placeholder: 'Erkeklere gönderilecek mesajı yaz...',
    filters: { genders: ['male'] },
  },
];

const REASON_LABEL: Record<string, string> = {
  inactive_account: 'etkin olmayan hesap',
  admin_role: 'yönetici rolü',
  admin_member: 'yetkili hesabı',
  blocked: 'resmî hesabı engellemiş',
  over_cap: 'limit dışında',
};

const STATUS_LABEL: Record<OfficialBroadcastCampaign['status'], string> = {
  draft: 'Hazırlanıyor',
  running: 'Devam ediyor',
  done: 'Tamamlandı',
  cancelled: 'İptal edildi',
  failed: 'Başarısız',
};

function runTitle(run: OfficialBroadcastRun, draining: boolean): string {
  if (draining) return 'Gönderiliyor...';
  if (run.status === 'cancelled') return 'İptal edildi';
  if (run.pending === 0) return 'Tamamlandı';
  if (run.status === 'running') return 'Duraklatıldı';
  return STATUS_LABEL[run.status as OfficialBroadcastCampaign['status']] ?? run.status;
}

function runTotal(
  run: Pick<OfficialBroadcastRun, 'sent' | 'skipped' | 'failed' | 'pending'>
): number {
  return run.sent + run.skipped + run.failed + run.pending;
}

function runDone(
  run: Pick<OfficialBroadcastRun, 'sent' | 'skipped' | 'failed' | 'pending'>
): number {
  return run.sent + run.skipped + run.failed;
}

/** Kampanya özeti: metin yoksa ek sayısı gösterilir (ekli kampanyalarda body boş olabilir). */
function campaignPreview(
  item: Pick<OfficialBroadcastCampaign, 'body' | 'attachments'>
): string {
  const text = (item.body ?? '').trim();
  const mediaCount = item.attachments?.length ?? 0;
  if (text && mediaCount > 0) return `${text} · ${fmtNumber(mediaCount)} ek`;
  if (text) return text;
  if (mediaCount > 0) return `Yalnızca ek (${fmtNumber(mediaCount)})`;
  return '(içerik yok)';
}

function ProgressCounts({
  run,
}: {
  run: Pick<OfficialBroadcastRun, 'sent' | 'skipped' | 'failed' | 'pending'>;
}) {
  return (
    <AppText variant="small" color={colors.muted}>
      {`Gönderildi ${fmtNumber(run.sent)} · Atlanan ${fmtNumber(run.skipped)} · Hata ${fmtNumber(run.failed)} · Bekleyen ${fmtNumber(run.pending)}`}
    </AppText>
  );
}

/** Taslak ekin küçük resmi: yükleniyor (yüzde), hazır veya hata (dokun → yeniden dene). */
function DraftMediaTile({
  item,
  onRemove,
  onRetry,
}: {
  item: BroadcastDraftItem;
  onRemove: () => void;
  onRetry: () => void;
}) {
  const uploading = item.phase === 'uploading';
  const failed = item.phase === 'error';
  const percent = Math.round(item.progress * 100);
  return (
    <View
      style={{
        width: 84,
        height: 84,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: colors.surfaceStrong,
      }}
    >
      <Image
        source={{ uri: item.previewUri }}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
      />
      {item.kind === 'video' ? (
        <View
          style={{
            position: 'absolute',
            left: 6,
            bottom: 6,
            width: 24,
            height: 24,
            borderRadius: radius.full,
            backgroundColor: 'rgba(0,0,0,0.55)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="play" size={12} color="#fff" />
        </View>
      ) : null}
      {uploading ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Yüklemeyi iptal et"
          onPress={onRemove}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ActivityIndicator size="small" color="#fff" />
          <AppText variant="small" color="#fff" style={{ marginTop: 2 }}>
            {`%${percent}`}
          </AppText>
        </Pressable>
      ) : null}
      {failed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Yüklemeyi yeniden dene"
          onPress={onRetry}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.58)',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
          }}
        >
          <Ionicons name="refresh" size={18} color="#fff" />
          <AppText variant="small" color="#fff">
            Tekrar dene
          </AppText>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Eki kaldır"
        onPress={onRemove}
        hitSlop={8}
        style={{
          position: 'absolute',
          top: 4,
          right: 4,
          width: 22,
          height: 22,
          borderRadius: radius.full,
          backgroundColor: 'rgba(0,0,0,0.65)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="close" size={13} color="#fff" />
      </Pressable>
    </View>
  );
}

export default function OfficialBroadcastScreen() {
  const meQuery = useAdminQuery(useCallback(() => adminRpc<AdminMe>('admin_me'), []));
  const me = meQuery.data;
  const canSend =
    me?.role === 'super_admin' || Boolean(me?.permissions?.includes('official_messages.send'));

  const [audienceKey, setAudienceKey] = useState<AudienceKey>('all');
  const audience = AUDIENCES.find((item) => item.key === audienceKey) ?? AUDIENCES[0];

  // Tahmin isteği seçili hedef kitleye özeldir; yanıt hangi kitleye aitse
  // yalnızca o seçimde kullanılır (kitle değişirken eski sayı gösterilmez).
  const estimateQuery = useAdminQuery(
    useCallback(async () => {
      const key = audience.key;
      const value = await adminRpc<OfficialBroadcastEstimate | null>(
        'admin_official_broadcast_estimate',
        {
          p_audience: 'all',
          p_user_ids: null,
          p_filters: audience.filters,
        }
      );
      return { key, value };
    }, [audience]),
    canSend
  );
  const campaignsQuery = useAdminQuery(
    useCallback(
      () =>
        adminRpc<OfficialBroadcastCampaign[]>('admin_official_broadcasts', {
          p_limit: HISTORY_LIMIT,
        }),
      []
    ),
    canSend
  );
  const { reload: reloadEstimate } = estimateQuery;
  const { reload: reloadCampaigns } = campaignsQuery;

  const media = useBroadcastMediaDraft();

  // Tahmin yalnızca seçili hedef kitleye aitse kullanılır; kitle değişirken
  // önceki sayı ile yanlışlıkla gönderim onayı açılmasın.
  const taggedEstimate = estimateQuery.data;
  const estimate = taggedEstimate && taggedEstimate.key === audience.key ? taggedEstimate.value : null;
  const estimateLoading = canSend && estimate === null && !estimateQuery.error;
  const eligible = estimate?.eligible ?? 0;
  const reasonText = Object.entries(estimate?.reasons ?? {})
    .filter(([, count]) => Number(count) > 0)
    .map(([key, count]) => `${REASON_LABEL[key] ?? key}: ${fmtNumber(count)}`)
    .join(' · ');

  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [draining, setDraining] = useState(false);
  const [progress, setProgress] = useState<OfficialBroadcastRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const aliveRef = useRef(true);
  const abortRef = useRef(false);
  const cancelledIdsRef = useRef<Set<string>>(new Set());
  const firstFocusRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      abortRef.current = true;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
      } else if (canSend) {
        // Ekrana geri dönüldüğünde (özellikle arka planda kalan kampanya için)
        // liste ve alıcı sayısı tazelenir.
        abortRef.current = false;
        reloadCampaigns();
        reloadEstimate();
      }
      return () => {
        // Ekrandan çıkınca döngü durur; kampanya sunucuda "running" kalır.
        abortRef.current = true;
      };
    }, [canSend, reloadCampaigns, reloadEstimate])
  );

  const drain = useCallback(
    async (id: string) => {
      abortRef.current = false;
      setDraining(true);
      setError(null);
      try {
        for (;;) {
          const result = await adminRpc<OfficialBroadcastRun>('admin_official_broadcast_run', {
            p_broadcast_id: id,
            p_batch: BATCH_SIZE,
          });
          if (!aliveRef.current) break;
          if (cancelledIdsRef.current.has(id)) break;
          setProgress(result);
          const finished =
            result.pending === 0 ||
            result.status === 'cancelled' ||
            result.status === 'done' ||
            result.processed === 0;
          if (abortRef.current || finished) break;
          await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS));
          if (abortRef.current || !aliveRef.current) break;
        }
      } catch (caught) {
        if (aliveRef.current) setError(adminErrorMessage(caught));
      } finally {
        abortRef.current = false;
        if (aliveRef.current) {
          setDraining(false);
          reloadCampaigns();
          reloadEstimate();
        }
      }
    },
    [reloadCampaigns, reloadEstimate]
  );

  const start = async (
    text: string,
    attachments: BroadcastAttachment[],
    target: AudienceOption
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    let created: OfficialBroadcastCreated | null = null;
    try {
      created = await adminRpc<OfficialBroadcastCreated>('admin_official_broadcast_create_media', {
        p_body: text || null,
        p_attachments: attachments,
        p_audience: 'all',
        p_user_ids: null,
        p_filters: target.filters,
        p_label: null,
        p_max: null,
      });
    } catch (caught) {
      if (aliveRef.current) setError(adminErrorMessage(caught));
    } finally {
      if (aliveRef.current) setBusy(false);
    }
    if (!created || !aliveRef.current) return;
    setNotice(
      `${target.label} kampanya başladı: ${fmtNumber(created.pending)} alıcıya ayrı mesaj gönderiliyor, ${fmtNumber(created.skipped)} hesap atlandı.`
    );
    setBody('');
    media.clear();
    setProgress({
      broadcast_id: created.broadcast_id,
      status: 'running',
      processed: 0,
      batch_sent: 0,
      batch_skipped: 0,
      batch_failed: 0,
      sent: 0,
      skipped: created.skipped,
      failed: 0,
      pending: created.pending,
    });
    await drain(created.broadcast_id);
  };

  const handlePickMedia = async () => {
    if (busy || draining) return;
    const remaining = MAX_BROADCAST_MEDIA - media.items.length;
    if (remaining <= 0) {
      setError(`En fazla ${MAX_BROADCAST_MEDIA} resim/video ekleyebilirsin.`);
      return;
    }
    setError(null);
    try {
      const result = await pickBroadcastMedia(remaining);
      if (!aliveRef.current) return;
      if (result.status === 'denied') {
        setError('Galeriye erişim izni verilmedi. Ayarlardan fotoğraf iznini açabilirsin.');
        return;
      }
      if (result.status === 'canceled') return;
      if (result.assets.length === 0) {
        setError('Seçilen dosyalar desteklenmiyor. Yalnızca resim ve video ekleyebilirsin.');
        return;
      }
      media.addAssets(result.assets);
    } catch {
      if (aliveRef.current) setError('Galeri açılamadı. Lütfen tekrar dene.');
    }
  };

  const confirmSend = () => {
    const text = body.trim();
    const attachments = media.attachments;
    if (!text && attachments.length === 0) {
      setError('Bir mesaj yaz veya resim/video ekle.');
      return;
    }
    if (text.length > BODY_LIMIT) {
      setError(`Mesaj en fazla ${BODY_LIMIT} karakter olabilir.`);
      return;
    }
    if (media.uploadingCount > 0) {
      setError('Ekler yükleniyor. Yükleme bitince gönderebilirsin.');
      return;
    }
    if (media.failedCount > 0) {
      setError('Yüklenemeyen ek var. Kaldır veya yeniden dene.');
      return;
    }
    if (busy || draining) return;
    const eligibleCount = estimate?.eligible ?? 0;
    if (eligibleCount <= 0) return;
    const parts: string[] = [];
    if (text) parts.push('metin');
    if (attachments.length > 0) parts.push(`${fmtNumber(attachments.length)} resim/video`);
    Alert.alert(
      audience.sendLabel,
      `${fmtNumber(eligibleCount)} hesaba @sigo resmî hesabından ${parts.join(' + ')} gönderilecek. Her alıcıya ayrı bire bir mesaj iletilir; grup kurulmaz. Onaylıyor musun?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Gönder', onPress: () => void start(text, attachments, audience) },
      ]
    );
  };

  const pause = () => {
    if (!draining) return;
    abortRef.current = true;
    setNotice('Gönderim duraklatıldı. Kaldığı yerden devam ettirebilirsin.');
  };

  const cancelCampaign = (id: string) => {
    Alert.alert('Kampanyayı iptal et', 'Bekleyen alıcılara mesaj gönderilmez. İptal edilsin mi?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'İptal et',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            if (busy) return;
            cancelledIdsRef.current.add(id);
            abortRef.current = true;
            setBusy(true);
            setError(null);
            try {
              await adminRpc('admin_official_broadcast_cancel', { p_broadcast_id: id });
              if (!aliveRef.current) return;
              setNotice('Kampanya iptal edildi; bekleyen alıcılara mesaj gitmeyecek.');
              setProgress((current) => (current && current.broadcast_id === id ? null : current));
              reloadCampaigns();
            } catch (caught) {
              cancelledIdsRef.current.delete(id);
              if (aliveRef.current) setError(adminErrorMessage(caught));
            } finally {
              if (aliveRef.current) setBusy(false);
            }
          })();
        },
      },
    ]);
  };

  const campaigns = campaignsQuery.data ?? [];
  const runningCampaign = campaigns.find((item) => item.status === 'running' && item.pending > 0);
  const pausedInProgress =
    !draining && progress !== null && progress.pending > 0 && progress.status === 'running';
  const otherRunning =
    runningCampaign && (!progress || runningCampaign.id !== progress.broadcast_id)
      ? runningCampaign
      : null;
  const blockedByRunning = draining || pausedInProgress || Boolean(otherRunning);
  const history = campaigns
    .filter((item) => item.id !== progress?.broadcast_id && item.id !== otherRunning?.id)
    .slice(0, 3);

  const progressTotal = progress ? runTotal(progress) : 0;
  const progressDone = progress ? runDone(progress) : 0;
  const percent =
    progressTotal > 0 ? Math.min(100, Math.round((progressDone / progressTotal) * 100)) : 100;
  const progressFinished =
    progress !== null &&
    (progress.pending === 0 || progress.status === 'cancelled' || progress.status === 'done');

  const mediaReady = media.attachments.length;
  const mediaBusy = media.uploadingCount > 0;
  const mediaFailed = media.failedCount > 0;
  const canSubmit =
    !busy &&
    !draining &&
    !mediaBusy &&
    !mediaFailed &&
    (body.trim().length > 0 || mediaReady > 0) &&
    eligible > 0;

  return (
    <Screen scroll>
      <BackHeader
        title="Toplu Mesaj"
        subtitle={canSend ? '@sigo resmî hesabı · Toplu mesaj' : undefined}
      />

      {meQuery.loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : !canSend ? (
        <View style={{ gap: spacing.md }}>
          <Notice
            tone="error"
            message={
              meQuery.error ??
              'Bu ekran yalnızca resmî toplu mesaj gönderme yetkisi olan hesaplara açıktır.'
            }
          />
          <Button label="Tekrar dene" variant="secondary" onPress={meQuery.reload} />
        </View>
      ) : (
        <View style={{ gap: spacing.md, paddingBottom: spacing.xxl }}>
          {error ? <Notice tone="error" message={error} /> : null}
          {notice ? <Notice tone="success" message={notice} /> : null}

          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="people-outline" size={18} color={colors.accent} />
              <AppText variant="body" style={{ fontWeight: '700', flex: 1 }}>
                Alıcılar
              </AppText>
              {estimateLoading ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <AppText variant="heading">{fmtNumber(eligible)}</AppText>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {AUDIENCES.map((option) => {
                const active = option.key === audience.key;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: busy || draining }}
                    disabled={busy || draining}
                    onPress={() => {
                      if (option.key === audienceKey) return;
                      setAudienceKey(option.key);
                      setError(null);
                      setNotice(null);
                    }}
                    style={{
                      flex: 1,
                      height: 38,
                      borderRadius: radius.full,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accentSoft : colors.surfaceStrong,
                    }}
                  >
                    <AppText
                      variant="small"
                      color={active ? colors.accent : colors.textSecondary}
                      style={{ fontWeight: '700' }}
                    >
                      {option.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {estimateLoading ? null : (
              <AppText variant="caption" color={colors.textSecondary}>
                {`${audience.label} · Toplam ${fmtNumber(estimate?.total ?? 0)} hesap · ${fmtNumber(estimate?.skipped ?? 0)} hesap atlanacak.`}
              </AppText>
            )}
            {reasonText ? (
              <AppText variant="small" color={colors.muted}>
                {`Atlananlar — ${reasonText}`}
              </AppText>
            ) : null}
            {estimateQuery.error ? (
              <AppText variant="caption" color={colors.danger}>
                {estimateQuery.error}
              </AppText>
            ) : null}
          </Card>

          {progress ? (
            <Card style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons
                  name={
                    draining
                      ? 'cloud-upload-outline'
                      : progress.status === 'cancelled'
                        ? 'close-circle-outline'
                        : progress.pending === 0
                          ? 'checkmark-circle-outline'
                          : 'pause-circle-outline'
                  }
                  size={18}
                  color={
                    draining
                      ? colors.accent
                      : progress.status === 'cancelled'
                        ? colors.danger
                        : progress.pending === 0
                          ? colors.success
                          : colors.accent
                  }
                />
                <AppText variant="body" style={{ fontWeight: '600', flex: 1 }}>
                  {runTitle(progress, draining)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {`${fmtNumber(progressDone)} / ${fmtNumber(progressTotal)}`}
                </AppText>
              </View>

              <View
                style={{
                  height: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.surfaceStrong,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${percent}%`,
                    height: '100%',
                    backgroundColor:
                      progress.status === 'cancelled' ? colors.danger : colors.accent,
                  }}
                />
              </View>

              <ProgressCounts run={progress} />

              {draining ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
                  <Button
                    label="Duraklat"
                    variant="secondary"
                    disabled={busy}
                    onPress={pause}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="İptal et"
                    variant="danger"
                    disabled={busy}
                    onPress={() => cancelCampaign(progress.broadcast_id)}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : pausedInProgress ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
                  <Button
                    label="Devam et"
                    disabled={busy}
                    onPress={() => void drain(progress.broadcast_id)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="İptal et"
                    variant="danger"
                    disabled={busy}
                    onPress={() => cancelCampaign(progress.broadcast_id)}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : progressFinished ? (
                <Button
                  label="Yeni mesaj yaz"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => {
                    setProgress(null);
                    setNotice(null);
                    setError(null);
                    reloadEstimate();
                    reloadCampaigns();
                  }}
                />
              ) : null}
            </Card>
          ) : null}

          {otherRunning ? (
            <Card style={{ gap: spacing.sm, borderWidth: 1, borderColor: colors.accent }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons name="cloud-upload-outline" size={18} color={colors.accent} />
                <AppText variant="body" style={{ fontWeight: '600', flex: 1 }}>
                  Devam eden kampanya
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {`${fmtNumber(runDone(otherRunning))} / ${fmtNumber(runTotal(otherRunning))}`}
                </AppText>
              </View>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {campaignPreview(otherRunning)}
              </AppText>
              <ProgressCounts run={otherRunning} />
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
                <Button
                  label="Devam et"
                  loading={draining}
                  disabled={busy || draining}
                  onPress={() => {
                    setNotice(null);
                    void drain(otherRunning.id);
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  label="İptal et"
                  variant="danger"
                  disabled={busy || draining}
                  onPress={() => cancelCampaign(otherRunning.id)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          ) : null}

          {blockedByRunning ? (
            <Notice
              tone="info"
              message="Devam eden bir kampanya var. Yeni mesaj yazmak için önce onu tamamla ya da iptal et."
            />
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Input
                label="Mesaj"
                placeholder={audience.placeholder}
                value={body}
                onChangeText={(value) => {
                  setBody(value);
                  setNotice(null);
                  setError(null);
                }}
                multiline
                maxLength={BODY_LIMIT}
                editable={!busy}
                style={{
                  height: 150,
                  paddingTop: spacing.md,
                  paddingBottom: spacing.md,
                  textAlignVertical: 'top',
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                }}
              >
                <AppText variant="small" color={colors.muted}>
                  İstersen metne resim ve video ekleyebilirsin (isteğe bağlı).
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {`${body.length} / ${BODY_LIMIT}`}
                </AppText>
              </View>

              <Button
                label={
                  media.items.length > 0
                    ? `Resim / video ekle (${media.items.length}/${MAX_BROADCAST_MEDIA})`
                    : 'Resim / video ekle'
                }
                variant="secondary"
                disabled={busy || media.items.length >= MAX_BROADCAST_MEDIA}
                onPress={() => void handlePickMedia()}
              />

              {media.items.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.sm }}
                  style={{ marginTop: spacing.xs }}
                >
                  {media.items.map((item) => (
                    <DraftMediaTile
                      key={item.id}
                      item={item}
                      onRemove={() => media.remove(item.id)}
                      onRetry={() => media.retry(item.id)}
                    />
                  ))}
                </ScrollView>
              ) : null}

              {mediaBusy ? (
                <AppText variant="small" color={colors.muted}>
                  {`Ekler yükleniyor (${media.uploadingCount}). Yükleme bitince gönderebilirsin.`}
                </AppText>
              ) : null}
              {mediaFailed ? (
                <AppText variant="small" color={colors.danger}>
                  Bazı ekler yüklenemedi. Kaldır veya yeniden dene.
                </AppText>
              ) : null}

              <AppText variant="small" color={colors.muted}>
                Mesajlar ve ekler @sigo resmî hesabından her alıcıya ayrı bire bir sohbet olarak
                iletilir; grup kurulmaz. Kullanıcı yanıtları Destek gelen kutusuna düşer.
              </AppText>
              <Button
                label={audience.sendLabel}
                loading={busy}
                disabled={!canSubmit}
                onPress={confirmSend}
                style={{ marginTop: spacing.xs }}
              />
              {estimate && eligible <= 0 ? (
                <AppText variant="small" color={colors.muted}>
                  Şu anda gönderilebilecek uygun hesap bulunmuyor.
                </AppText>
              ) : null}
            </View>
          )}

          {history.length > 0 ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              <AppText variant="heading">Son kampanyalar</AppText>
              {history.map((item) => {
                const done = item.sent + item.skipped + item.failed;
                const total = done + item.pending;
                return (
                  <Card key={item.id} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Ionicons
                        name={
                          item.status === 'done'
                            ? 'checkmark-circle-outline'
                            : item.status === 'cancelled'
                              ? 'close-circle-outline'
                              : item.status === 'failed'
                                ? 'alert-circle-outline'
                                : 'time-outline'
                        }
                        size={16}
                        color={
                          item.status === 'done'
                            ? colors.success
                            : item.status === 'cancelled' || item.status === 'failed'
                              ? colors.danger
                              : colors.accent
                        }
                      />
                      <AppText variant="body" style={{ fontWeight: '600', flex: 1 }}>
                        {STATUS_LABEL[item.status] ?? item.status}
                      </AppText>
                      <AppText variant="small" color={colors.muted}>
                        {fmtDateTime(item.created_at)}
                      </AppText>
                    </View>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                      {campaignPreview(item)}
                    </AppText>
                    <AppText variant="small" color={colors.muted}>
                      {`Gönderildi ${fmtNumber(item.sent)} / ${fmtNumber(total)} · Atlanan ${fmtNumber(item.skipped)} · Hata ${fmtNumber(item.failed)}${item.pending > 0 ? ` · Bekleyen ${fmtNumber(item.pending)}` : ''}`}
                    </AppText>
                  </Card>
                );
              })}
            </View>
          ) : null}

          {campaignsQuery.error ? (
            <Notice tone="error" message={campaignsQuery.error} />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
