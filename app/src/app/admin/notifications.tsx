import { useCallback, useState } from 'react';
import { Alert, ScrollView, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type Paged, type PushDeviceRow } from '@/features/admin/api';
import { fmtDateTime, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

interface NotificationsOverview {
  devices: {
    devices_total: number;
    devices_active: number;
    devices_disabled: number;
    devices_ios: number;
    devices_android: number;
    users_with_devices: number;
  };
  queue: {
    queued: number;
    sending: number;
    sent_24h: number;
    failed_24h: number;
    last_sent_at: string | null;
  };
}

interface GiftBroadcastState {
  settings: {
    enabled: boolean;
    leaderboard_enabled: boolean;
    min_coins: number;
    updated_at: string;
  };
  recent: {
    id: string;
    sender_username: string;
    sender_display_name: string;
    recipient_username: string;
    recipient_display_name: string;
    gift_id: string;
    gift_name_tr: string;
    gift_name_en: string;
    quantity: number;
    total_coins: number;
    created_at: string;
  }[];
  stats: { last_24h: number; last_7d: number };
}

interface GiftBroadcastDraft {
  enabled: boolean;
  leaderboard: boolean;
  minCoins: string;
}

const PLATFORMS = [
  { value: '', label: 'Tüm platformlar' },
  { value: 'ios', label: 'iOS' },
  { value: 'android', label: 'Android' },
];

const ACTIVE_OPTIONS = [
  { value: '', label: 'Tüm cihazlar' },
  { value: 'active', label: 'Aktif' },
  { value: 'disabled', label: 'Devre dışı' },
];

export default function AdminNotificationsScreen() {
  const { has } = useAdmin();
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('');
  const [active, setActive] = useState('');
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<PushDeviceRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastLink, setBroadcastLink] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [giftDraft, setGiftDraft] = useState<GiftBroadcastDraft | null>(null);
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftError, setGiftError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const overview = useAdminQuery(
    useCallback(() => adminRpc<NotificationsOverview>('admin_notifications_overview'), [])
  );
  const gift = useAdminQuery(
    useCallback(() => adminRpc<GiftBroadcastState>('admin_gift_broadcast_settings'), [])
  );
  const list = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<PushDeviceRow>>('admin_list_push_devices', {
          p_search: debounced || null,
          p_platform: platform || null,
          p_active: active ? active === 'active' : null,
          p_limit: 25,
          p_offset: offset,
        }),
      [debounced, platform, active, offset]
    )
  );
  const canManage = has('notifications.manage');
  const giftSettings = gift.data?.settings;
  // Form taslağı yalnızca kullanıcı dokununca dolar; sunucu verisi tek kaynaktır.
  const giftModel: GiftBroadcastDraft | null =
    giftDraft ??
    (giftSettings
      ? {
          enabled: giftSettings.enabled,
          leaderboard: giftSettings.leaderboard_enabled,
          minCoins: String(giftSettings.min_coins),
        }
      : null);

  const patchGift = (patch: Partial<GiftBroadcastDraft>) => {
    if (!giftModel) return;
    setGiftError(null);
    setGiftDraft({ ...giftModel, ...patch });
  };

  const run = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_push_device_disabled', {
        p_device_id: target.id,
        p_disabled: !target.disabled,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      list.reload();
      overview.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('notifications.view')) return <InfoBanner>Bildirim verileri için yetki gerekir.</InfoBanner>;

  const title = broadcastTitle.trim();
  const body = broadcastBody.trim();
  const link = broadcastLink.trim();
  const canSend = title.length >= 3 && body.length >= 3 && !broadcastBusy;

  const sendBroadcast = async () => {
    setBroadcastBusy(true);
    try {
      const result = await adminRpc<{ sent: number; pushed: number }>('admin_send_broadcast', {
        p_title: title,
        p_body: body,
        p_deep_link: link || null,
      });
      Alert.alert(
        'Duyuru gönderildi',
        `${fmtNumber(result.sent)} kullanıcıya bildirim düştü, ${fmtNumber(result.pushed)} push kuyruğa eklendi.`
      );
      setBroadcastTitle('');
      setBroadcastBody('');
      setBroadcastLink('');
    } catch (caught) {
      Alert.alert(
        'Gönderilemedi',
        caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.'
      );
    } finally {
      setBroadcastBusy(false);
    }
  };

  const confirmBroadcast = () => {
    if (!canSend) return;
    Alert.alert(
      'Toplu duyuru',
      `"${title}" duyurusu tüm kullanıcılara gönderilecek. Emin misin?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Gönder', style: 'destructive', onPress: () => void sendBroadcast() },
      ]
    );
  };

  const saveGiftSettings = async () => {
    if (!giftModel) return;
    const raw = giftModel.minCoins.trim();
    const minCoins = Number.parseInt(raw, 10);
    if (!/^\d+$/.test(raw) || minCoins < 1 || minCoins > 1000000) {
      setGiftError('Coin eşiği 1 ile 1.000.000 arasında tam sayı olmalı.');
      return;
    }
    setGiftBusy(true);
    setGiftError(null);
    try {
      await adminRpc('admin_update_gift_broadcast_settings', {
        p_patch: {
          enabled: giftModel.enabled,
          leaderboard_enabled: giftModel.leaderboard,
          min_coins: minCoins,
        },
      });
      setGiftDraft(null);
      gift.reload();
      Alert.alert('Kaydedildi', 'Hediye duyuru ayarları güncellendi.');
    } catch (caught) {
      setGiftError(caught instanceof Error ? caught.message : 'Kaydedilemedi.');
    } finally {
      setGiftBusy(false);
    }
  };

  return (
    <AdminPage>
      <AdminHeader title="Bildirim Yönetimi" subtitle="Push cihazları ve gönderim kuyruğu" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        {overview.data ? (
          <>
            <StatGrid>
              <StatTile label="Kayıtlı cihaz" value={fmtNumber(overview.data.devices.devices_total)} hint={`${fmtNumber(overview.data.devices.users_with_devices)} kullanıcı`} />
              <StatTile label="Aktif" value={fmtNumber(overview.data.devices.devices_active)} tone="success" />
              <StatTile label="Devre dışı" value={fmtNumber(overview.data.devices.devices_disabled)} tone={overview.data.devices.devices_disabled > 0 ? 'danger' : 'default'} />
              <StatTile label="iOS / Android" value={`${fmtNumber(overview.data.devices.devices_ios)} / ${fmtNumber(overview.data.devices.devices_android)}`} />
            </StatGrid>
            <SectionCard title="Gönderim kuyruğu">
              <KeyValueList
                rows={[
                  { label: 'Kuyrukta', value: fmtNumber(overview.data.queue.queued) },
                  { label: 'Gönderiliyor', value: fmtNumber(overview.data.queue.sending) },
                  { label: 'Son 24 saat gönderilen', value: fmtNumber(overview.data.queue.sent_24h) },
                  { label: 'Son 24 saat hata', value: fmtNumber(overview.data.queue.failed_24h) },
                  { label: 'Son gönderim', value: overview.data.queue.last_sent_at ? fmtRelative(overview.data.queue.last_sent_at) : '—' },
                ]}
              />
            </SectionCard>
          </>
        ) : overview.loading ? (
          <LoadingBlock />
        ) : overview.error ? (
          <ErrorBlock message={overview.error} onRetry={overview.reload} />
        ) : null}

        <SectionCard
          title="Hediye Duyuruları"
          subtitle="Eşik üstü hediyeler tüm çevrimiçi kullanıcılara canlı duyurulur"
          right={
            gift.data ? (
              <StatusBadge
                label={gift.data.settings.enabled ? 'Açık' : 'Kapalı'}
                tone={gift.data.settings.enabled ? 'success' : 'danger'}
              />
            ) : undefined
          }
        >
          {gift.loading && !gift.data ? <LoadingBlock /> : null}
          {gift.error && !gift.data ? <ErrorBlock message={gift.error} onRetry={gift.reload} /> : null}
          {giftModel ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" style={{ fontWeight: '600' }}>
                    Duyurular açık
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    Kapalıyken eşik üstü hediyeler duyurulmaz; hediye işlemi yine tamamlanır.
                  </AppText>
                </View>
                <Switch
                  value={giftModel.enabled}
                  disabled={!canManage || giftBusy}
                  onValueChange={(value) => patchGift({ enabled: value })}
                  trackColor={{ true: colors.accent }}
                />
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" style={{ fontWeight: '600' }}>
                    Haftalık hediye sıralaması
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    Kapatınca “En çok hediye gönderenler” listesi gizlenir.
                  </AppText>
                </View>
                <Switch
                  value={giftModel.leaderboard}
                  disabled={!canManage || giftBusy}
                  onValueChange={(value) => patchGift({ leaderboard: value })}
                  trackColor={{ true: colors.accent }}
                />
              </View>

              <Input
                label="Coin eşiği"
                value={giftModel.minCoins}
                onChangeText={(value) => patchGift({ minCoins: value.replace(/[^0-9]/g, '') })}
                keyboardType="number-pad"
                editable={canManage && !giftBusy}
                maxLength={7}
                placeholder="2000"
              />
              <AppText variant="small" color={colors.muted}>
                Bu tutar ve üzerindeki hediyeler duyurulur. Önerilen: 2000.
              </AppText>

              {giftError ? (
                <AppText variant="small" color={colors.danger}>
                  {giftError}
                </AppText>
              ) : null}

              <Button label="Kaydet" disabled={!canManage} loading={giftBusy} onPress={saveGiftSettings} />

              <KeyValueList
                rows={[
                  { label: 'Son 24 saat', value: fmtNumber(gift.data?.stats.last_24h ?? 0) },
                  { label: 'Son 7 gün', value: fmtNumber(gift.data?.stats.last_7d ?? 0) },
                  {
                    label: 'Son güncelleme',
                    value: gift.data ? fmtRelative(gift.data.settings.updated_at) : '—',
                  },
                ]}
              />
            </>
          ) : null}
        </SectionCard>

        {gift.data && gift.data.recent.length > 0 ? (
          <SectionCard title="Son duyurular" subtitle="En yeni 10 kayıt; 7 günden eskiler otomatik silinir.">
            <View style={{ gap: spacing.sm }}>
              {gift.data.recent.map((row) => (
                <View key={row.id} style={{ gap: 2 }}>
                  <AppText variant="small" style={{ fontWeight: '600' }}>
                    @{row.sender_username} → @{row.recipient_username}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {row.quantity > 1 ? `${fmtNumber(row.quantity)}× ` : ''}
                    {row.gift_name_tr} · {fmtNumber(row.total_coins)} coin · {fmtRelative(row.created_at)}
                  </AppText>
                </View>
              ))}
            </View>
          </SectionCard>
        ) : null}

        {canManage ? (
          <SectionCard
            title="Toplu duyuru"
            subtitle="Bildirim sekmesine ve push olarak tüm kullanıcılara gönderilir"
          >
            <Input
              label="Başlık"
              value={broadcastTitle}
              onChangeText={setBroadcastTitle}
              maxLength={120}
              placeholder="Örn. Haftanın ödülleri açıklandı"
            />
            <Input
              label="Mesaj"
              value={broadcastBody}
              onChangeText={setBroadcastBody}
              maxLength={800}
              multiline
              placeholder="Kullanıcıların göreceği metin"
              style={{ height: 110, paddingTop: spacing.md, textAlignVertical: 'top' }}
            />
            <Input
              label="Bağlantı (isteğe bağlı)"
              value={broadcastLink}
              onChangeText={setBroadcastLink}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="/wealth veya /post/…"
            />
            <AppText variant="small" color={colors.textSecondary}>
              {broadcastTitle.length}/120 başlık · {broadcastBody.length}/800 mesaj
            </AppText>
            <Button
              label="Tüm kullanıcılara gönder"
              disabled={!canSend}
              loading={broadcastBusy}
              onPress={confirmBroadcast}
            />
          </SectionCard>
        ) : null}

        <SectionTitle>Cihazlar</SectionTitle>
        <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı adı veya cihaz sonu" />
        <ChipBar options={PLATFORMS} value={platform} onChange={(value) => { setPlatform(value); setOffset(0); }} />
        <ChipBar options={ACTIVE_OPTIONS} value={active} onChange={(value) => { setActive(value); setOffset(0); }} />

        {list.loading && !list.data ? <LoadingBlock /> : null}
        {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}
        {list.data && list.data.rows.length === 0 ? <EmptyBlock title="Cihaz bulunamadı" /> : null}
        {list.data?.rows.map((device) => (
          <SectionCard
            key={device.id}
            title={`@${device.username} · ${device.platform === 'ios' ? 'iOS' : 'Android'}`}
            subtitle={`••••${device.token_tail} · ${device.environment} · ${fmtDateTime(device.created_at)}`}
            right={<StatusBadge label={device.disabled ? 'Devre dışı' : 'Aktif'} tone={device.disabled ? 'danger' : 'success'} />}
          >
            <AppText variant="small" color={colors.textSecondary}>
              Son görülme: {fmtRelative(device.last_seen_at)}
            </AppText>
            {canManage ? (
              <ActionPill
                label={device.disabled ? 'Etkinleştir' : 'Devre dışı bırak'}
                icon={device.disabled ? 'notifications' : 'notifications-off'}
                tone={device.disabled ? 'accent' : 'danger'}
                onPress={() => {
                  setError(null);
                  setReason('');
                  setTarget(device);
                }}
              />
            ) : null}
          </SectionCard>
        ))}
        {list.data ? <Pager total={list.data.total} limit={list.data.limit} offset={list.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title={target?.disabled ? 'Cihazı etkinleştir' : 'Cihazı devre dışı bırak'}
        description="Devre dışı cihazlara push bildirimi gönderilmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={!target?.disabled}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
          }
        }}
        onConfirm={run}
      />
    </AdminPage>
  );
}
