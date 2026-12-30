import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { ActionPill, InfoBanner, Sheet } from '@/features/admin/ui';
import { adminErrorMessage } from '@/features/admin/api';
import { banAccount, sendCoins, setAccountStatus, setPublisherStatus, terminateSessions } from './api';
import type { PersonView } from './types';

/**
 * Kişi sayfasının yönetim işlemleri.
 *
 * Hiçbir işlem otomatik değildir; hepsi yöneticinin onayı ve gerekçesiyle
 * çalışır, sunucu `admin_log` ile kim/ne/neden kaydını tutar.
 */

type Panel = 'coins' | 'ban' | 'status' | 'sessions' | 'publisher' | null;

const BAN_OPTIONS: Array<{ label: string; hint: string; hours: number | null }> = [
  { label: '1 saat', hint: 'Kısa uyarı', hours: 1 },
  { label: '24 saat', hint: 'Bir gün', hours: 24 },
  { label: '7 gün', hint: 'Haftalık durdurma', hours: 168 },
  { label: 'Süresiz', hint: 'Yönetici kaldırana dek kapalı', hours: null },
];

const STATUS_OPTIONS: Array<{ label: string; value: string; hint: string }> = [
  { label: 'Normal', value: 'active', hint: 'Her şey açık' },
  { label: 'Kısıtlı', value: 'restricted', hint: 'Keşfet ve arama kapalı' },
  { label: 'Askıya alınmış', value: 'suspended', hint: 'Giriş yapabilir, kullanamaz' },
];

/**
 * Elle yayıncılık kararı (başvuru beklenmez). Sunucu tarafı işlemin tamamını
 * yapar: unvan, rozet ve "Sigo Yayıncılar" grubu — bkz. admin_set_publisher.
 */
const PUBLISHER_OPTIONS: Array<{ label: string; value: 'grant' | 'revoke'; hint: string }> = [
  {
    label: 'Sigo yayıncısı yap',
    value: 'grant',
    hint: '“Yayıncı” unvanı + Sigo Yayıncılar grubu (erkek hesaplar hariç) + kullanıcıya bildirim',
  },
  {
    label: 'Unvanı geri al',
    value: 'revoke',
    hint: 'Unvan kaldırılır, onaylı başvurusu gerekçesiyle reddedilir, gruptan çıkarılır',
  },
];

/** "1.250", "-250", "250 " gibi girdileri tek coin sayısına çevirir. */
function parseCoins(value: string): number {
  const n = Number(value.replace(/\s+/g, '').replace(',', ''));
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function ReasonField({ reason, setReason }: { reason: string; setReason: (value: string) => void }) {
  return (
    <FieldShell label="Gerekçe" hint="Admin işlem geçmişine bu metin yazılır.">
      <TextInput
        value={reason}
        onChangeText={setReason}
        multiline
        placeholder="Ör. Toplu kayıt cihaz çifti"
        placeholderTextColor={colors.muted}
        style={{
          minHeight: 62,
          textAlignVertical: 'top',
          fontSize: 15,
          color: colors.text,
          padding: spacing.md,
        }}
      />
    </FieldShell>
  );
}

function CoinField({
  amount,
  setAmount,
  reason,
  setReason,
}: {
  amount: string;
  setAmount: (value: string) => void;
  reason: string;
  setReason: (value: string) => void;
}) {
  const coins = parseCoins(amount);
  return (
    <View style={{ gap: spacing.sm }}>
      <FieldShell label="Coin miktarı" hint="Pozitif miktar cüzdana eklenir, negatif düşülür.">
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="numbers-and-punctuation"
          placeholder="Ör. 500 veya -250"
          placeholderTextColor={colors.muted}
          style={{ fontSize: 16, color: colors.text, paddingVertical: spacing.sm }}
        />
      </FieldShell>
      <AppText variant="small" color={colors.textSecondary}>
        {coins === 0
          ? 'Miktar girin.'
          : `${Math.abs(coins).toLocaleString('tr-TR')} coin ${coins > 0 ? 'eklenecek' : 'düşülecek'}.`}
      </AppText>
      <ReasonField reason={reason} setReason={setReason} />
    </View>
  );
}

function FieldShell({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 4 }}>
      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
      <View
        style={{
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
        }}
      >
        {children}
      </View>
      {hint ? (
        <AppText variant="small" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function PersonActions({
  person,
  canManage,
  canAdjust,
  canPublishers,
  onDone,
  onImpersonate,
  onVisitProfile,
}: {
  person: PersonView;
  canManage: boolean;
  canAdjust: boolean;
  /** `publishers.manage` yetkisi: elle yayıncı atama/geri alma düğmesini açar. */
  canPublishers?: boolean;
  onDone: () => void;
  /** Yönetici hesap takası yetkisi varsa "Hesabına gir" düğmesi gösterilir. */
  onImpersonate?: () => void;
  /** Hesabın herkese açık profiline gider; silinmiş veya kullanıcı adı olmayan hesapta gösterilmez. */
  onVisitProfile?: () => void;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [selectedHours, setSelectedHours] = useState<number | null>(24);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [publisherMode, setPublisherMode] = useState<'grant' | 'revoke' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const close = () => {
    setPanel(null);
    setReason('');
    setAmount('');
    setError(null);
  };

  // Panel değişince önceki form artıkları taşınmaz.
  const openPanel = (next: Exclude<Panel, null>) => {
    setReason('');
    setAmount('');
    setError(null);
    setSelectedHours(next === 'ban' ? 24 : null);
    setSelectedStatus(next === 'status' ? 'active' : null);
    setPublisherMode(next === 'publisher' ? 'grant' : null);
    setPanel(next);
  };

  async function run(action: () => Promise<unknown>, doneText: string | ((result: unknown) => string)) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      setNotice(typeof doneText === 'function' ? doneText(result) : doneText);
      close();
      onDone();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const title = person.name ?? person.username ?? 'Bu hesap';

  return (
    <View style={{ gap: spacing.sm }}>
      {notice ? (
        <AppText variant="small" color={colors.success}>
          {notice}
        </AppText>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {onVisitProfile ? (
          <ActionPill label="Profili ziyaret et" icon="person-circle-outline" tone="neutral" onPress={onVisitProfile} />
        ) : null}
        {onImpersonate ? (
          <ActionPill label="Hesabına gir" icon="log-in-outline" onPress={onImpersonate} />
        ) : null}
        {canAdjust ? (
          <ActionPill label="Coin gönder" icon="add-circle-outline" onPress={() => openPanel('coins')} />
        ) : null}
        {canManage ? (
          <ActionPill label="Erişim engeli" icon="ban-outline" tone="danger" onPress={() => openPanel('ban')} />
        ) : null}
        {canManage ? (
          <ActionPill label="Hesap durumu" icon="swap-horizontal-outline" tone="neutral" onPress={() => openPanel('status')} />
        ) : null}
        {canPublishers ? (
          <ActionPill
            label="Sigo yayıncılığı"
            icon="ribbon-outline"
            tone="accent"
            onPress={() => openPanel('publisher')}
          />
        ) : null}
        {canManage ? (
          <ActionPill label="Oturumları kapat" icon="log-out-outline" tone="neutral" onPress={() => openPanel('sessions')} />
        ) : null}
      </View>

      <Sheet
        visible={panel === 'coins'}
        title="Coin gönder"
        subtitle={title}
        onClose={close}
        footer={
          <Button
            label={busy ? 'Gönderiliyor…' : 'Coinleri gönder'}
            disabled={busy || !reason.trim() || !amount.trim()}
            onPress={() =>
              void run(
                () => sendCoins({ userId: person.user_id, bonus: parseCoins(amount), reason: reason.trim() }),
                'Coinler gönderildi ve kayda işlendi.'
              )
            }
          />
        }
      >
        <CoinField amount={amount} setAmount={setAmount} reason={reason} setReason={setReason} />
        <InfoBanner tone="warning">
          Gönderilen coin cüzdan hareketine “yönetici düzenlemesi” olarak yazılır ve geri alınamaz; hata durumunda
          tersi yönde aynı miktarda düşülerek düzeltilir.
        </InfoBanner>
      </Sheet>

      <Sheet
        visible={panel === 'ban'}
        title="Erişim engeli"
        subtitle="Hesap kapatılmaz; giriş ve kullanım süreli engellenir."
        onClose={close}
        footer={
          <Button
            label={busy ? 'Uygulanıyor…' : 'Engeli uygula'}
            variant="danger"
            disabled={busy || !reason.trim()}
            onPress={() =>
              void run(
                () => banAccount(person.user_id, selectedHours, reason.trim()),
                'Erişim engeli uygulandı.'
              )
            }
          />
        }
      >
        <View style={{ gap: spacing.xs }}>
          {BAN_OPTIONS.map((option) => {
            const active = option.hours === selectedHours;
            return (
              <View
                key={option.label}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="caption">{option.label}</AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {option.hint}
                  </AppText>
                </View>
                <ActionPill
                  label="Seç"
                  tone={active ? 'accent' : 'neutral'}
                  onPress={() => setSelectedHours(option.hours)}
                />
              </View>
            );
          })}
        </View>
        <ReasonField reason={reason} setReason={setReason} />
      </Sheet>

      <Sheet
        visible={panel === 'status'}
        title="Hesap durumu"
        subtitle={title}
        onClose={close}
        footer={
          <Button
            label={busy ? 'Uygulanıyor…' : 'Durumu güncelle'}
            disabled={busy || !reason.trim() || selectedStatus === null}
            onPress={() =>
              void run(
                () => setAccountStatus(person.user_id, selectedStatus as string, reason.trim()),
                'Hesap durumu güncellendi.'
              )
            }
          />
        }
      >
        <View style={{ gap: spacing.xs }}>
          {STATUS_OPTIONS.map((option) => {
            const active = option.value === selectedStatus;
            return (
              <View
                key={option.value}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="caption">{option.label}</AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {option.hint}
                  </AppText>
                </View>
                <ActionPill label="Seç" tone={active ? 'accent' : 'neutral'} onPress={() => setSelectedStatus(option.value)} />
              </View>
            );
          })}
        </View>
        <ReasonField reason={reason} setReason={setReason} />
      </Sheet>

      <Sheet
        visible={panel === 'sessions'}
        title="Oturumları kapat"
        subtitle="Kişinin bütün cihazları çıkış yapar; yeni şifre ile girebilir."
        onClose={close}
        footer={
          <Button
            label={busy ? 'Gönderiliyor…' : 'Tüm oturumları kapat'}
            variant="danger"
            disabled={busy || !reason.trim()}
            onPress={() =>
              void run(
                () => terminateSessions(person.user_id, reason.trim()),
                'Oturumlar kapatıldı.'
              )
            }
          />
        }
      >
        <ReasonField reason={reason} setReason={setReason} />
      </Sheet>

      <Sheet
        visible={panel === 'publisher'}
        title="Sigo yayıncılığı"
        subtitle="Unvan ve grup üyeliği tek kararla birlikte gelir; erkek hesaplar gruba eklenmez."
        onClose={close}
        footer={
          <Button
            label={busy ? 'Uygulanıyor…' : publisherMode === 'grant' ? 'Yayıncı yap' : 'Unvanı geri al'}
            variant={publisherMode === 'grant' ? 'primary' : 'danger'}
            disabled={busy || publisherMode === null || (publisherMode === 'revoke' && !reason.trim())}
            onPress={() =>
              void run(
                () =>
                  setPublisherStatus(
                    person.user_id,
                    publisherMode === 'grant',
                    publisherMode === 'grant' ? reason.trim() || null : reason.trim()
                  ),
                (result) => {
                  if (publisherMode !== 'grant') return 'Yayıncı unvanı geri alındı; kişi gruptan çıkarıldı.';
                  const room = (result as { room?: string } | null)?.room;
                  return room === 'gender_blocked'
                    ? 'Yayıncı unvanı verildi; erkek hesap olduğu için “Sigo Yayıncılar” grubuna eklenmedi ve bilgilendirildi.'
                    : 'Yayıncı unvanı verildi; kişi “Sigo Yayıncılar” grubuna eklendi ve bilgilendirildi.';
                }
              )
            }
          />
        }
      >
        <View style={{ gap: spacing.xs }}>
          {PUBLISHER_OPTIONS.map((option) => {
            const active = option.value === publisherMode;
            return (
              <View
                key={option.value}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="caption">{option.label}</AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {option.hint}
                  </AppText>
                </View>
                <ActionPill label="Seç" tone={active ? 'accent' : 'neutral'} onPress={() => setPublisherMode(option.value)} />
              </View>
            );
          })}
        </View>
        <ReasonField reason={reason} setReason={setReason} />
        <InfoBanner tone="warning">
          Geri alma, kişinin onaylanmış başvurusunu da gerekçesiyle reddedilmiş duruma çeker; yayıncılığın tek
          kaynağı bozulmasın diye. Kişi gruba yeniden ancak yayıncılığı tekrar onaylanınca katılabilir.
        </InfoBanner>
      </Sheet>

      {error ? (
        <InfoBanner tone="danger">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Ionicons name="alert-circle" size={15} color={colors.danger} />
            <AppText variant="small" color={colors.danger}>
              {error}
            </AppText>
          </View>
        </InfoBanner>
      ) : null}
    </View>
  );
}
