import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
import { ActionPill, ChipBar, InfoBanner, LoadingBlock, SegmentedControl, Sheet } from '@/features/admin/ui';
import { PersonRow } from './PersonRow';
import {
  COIN_PRESETS,
  COIN_REASON_PRESETS,
  MIN_COIN_REASON,
  adjustCoinWallet,
  hydrateCoinRecents,
  parseCoinInput,
  pushCoinRecent,
  readCoinSendDefaults,
  rememberCoinSendDefaults,
  useCoinRecents,
  useCoinSendSheet,
  type CoinKind,
  type CoinSendTarget,
  type CoinWalletResult,
} from './coinSend';
import { usePersonSearch } from './usePersonSearch';

/**
 * Admin panelinin en üstüne sabitlenmiş coin gönderme kartı.
 *
 * Eski akışta coin verme ya kişinin dosyasından ya da Coin ve Cüzdan
 * ekranının Promosyon sekmesinden yapılıyordu; şimdi tek dokunuşla açılıyor:
 * kişiyi bul → miktarı seç → gerekçeye dokun → gönder. Sheet gönderimden sonra
 * kapanmaz ve aynı kişiye art arda işlem yapılabilir, böylece toplu promosyon
 * dağıtımı baştan arama yapılarak yeniden başlamaz.
 */

const KIND_OPTIONS = [
  { value: 'bonus', label: 'Bonus' },
  { value: 'purchased', label: 'Satın alınan' },
];

const SIGN_OPTIONS = [
  { value: 'add', label: 'Ekle' },
  { value: 'sub', label: 'Geri al' },
];

export function CoinSendCard({ hidden = false }: { hidden?: boolean }) {
  const { has } = useAdmin();
  const { target, key, open, close } = useCoinSendSheet();

  useEffect(() => {
    void hydrateCoinRecents();
  }, []);

  if (!has('finance.adjust')) return null;

  return (
    <>
      {hidden ? null : <CoinSendTrigger onOpen={open} />}

      {/* key her açılışta değişir: form etkiden değil, yeniden kurulumdan sıfırlanır. */}
      <CoinSendSheet
        key={key}
        visible={target !== null}
        initial={target && target.user_id ? target : null}
        onClose={close}
      />
    </>
  );
}

/** Kartın tetikleyicisi: boş bir sheet açar ve son gönderilen kişileri tek dokunuşla tekrar sunar. */
function CoinSendTrigger({ onOpen }: { onOpen: (target: CoinSendTarget | null) => void }) {
  const recents = useCoinRecents();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Coin gönder"
      onPress={() => onOpen(null)}
      style={({ pressed }) => [
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          padding: spacing.md,
          gap: spacing.xs,
        },
        pressed ? { opacity: 0.8 } : null,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.sm,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="add-circle-outline" size={22} color={colors.accent} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="heading">Coin gönder</AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            Kişiyi ara, miktarı seç, tek ekranda bitir.
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </View>

      {recents.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 }}>
          <AppText variant="small" color={colors.muted} style={{ marginRight: 2 }}>
            Son:
          </AppText>
          {recents.map((item) => (
            <Pressable
              key={item.user_id}
              accessibilityRole="button"
              accessibilityLabel={`${item.name ?? item.username ?? 'Kişi'} hesabına tekrar coin gönder`}
              hitSlop={6}
              onPress={(event) => {
                event.stopPropagation();
                onOpen({
                  user_id: item.user_id,
                  name: item.name,
                  username: item.username,
                  avatar: item.avatar,
                  public_id: item.public_id,
                  coins: null,
                });
              }}
              style={{ width: 32, height: 32, borderRadius: 16 }}
            >
              <Avatar uri={item.avatar} name={item.name ?? item.username} userId={item.user_id} size={32} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

export function CoinSendSheet({
  visible,
  initial,
  onClose,
  inline = false,
  lockTarget = false,
  onDone,
}: {
  visible: boolean;
  initial?: CoinSendTarget | null;
  onClose: () => void;
  inline?: boolean;
  lockTarget?: boolean;
  onDone?: (wallet: CoinWalletResult, delta: number, kind: CoinKind) => void;
}) {
  const last = readCoinSendDefaults();
  const [chosen, setChosen] = useState<CoinSendTarget | null>(initial ?? null);
  const [query, setQuery] = useState('');
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<CoinKind>(last.kind);
  const [sign, setSign] = useState<'add' | 'sub'>('add');
  const [reason, setReason] = useState(last.reason);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const search = usePersonSearch(query, { limit: 6, enabled: visible && chosen === null });
  const value = parseCoinInput(amount);
  const delta = value === 0 ? 0 : sign === 'sub' ? -Math.abs(value) : Math.abs(value);
  const trimmedReason = reason.trim();
  // Silinmiş hesap arşivine coin işlenmez; cüzdan satırı artık canlı değildir.
  const archived = chosen?.deleted === true;
  const canSend = !busy && chosen !== null && !archived && delta !== 0 && trimmedReason.length >= MIN_COIN_REASON;

  const resetForm = () => {
    setAmount('');
    setSign('add');
    setError(null);
  };

  async function send() {
    if (!chosen || delta === 0) return;
    setBusy(true);
    setError(null);
    try {
      const wallet = await adjustCoinWallet({
        userId: chosen.user_id,
        amount: delta,
        kind,
        reason: trimmedReason,
      });
      const title = chosen.name ?? chosen.username ?? 'Hesap';
      setNotice(
        `${title} · ${delta > 0 ? '+' : '−'}${fmtNumber(Math.abs(delta))} ${kind === 'bonus' ? 'bonus' : 'satın alınan'} coin · ` +
          `yeni toplam ${fmtNumber(wallet?.total_coins ?? 0)}`
      );
      pushCoinRecent({
        user_id: chosen.user_id,
        name: chosen.name,
        username: chosen.username,
        avatar: chosen.avatar,
        public_id: chosen.public_id ?? null,
        amount: delta,
        kind,
        at: new Date().toISOString(),
      });
      setAmount('');
      rememberCoinSendDefaults({ kind, reason: trimmedReason });
      setBusy(false);
      onDone?.(wallet, delta, kind);
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  }

  return (
    <Sheet
      visible={visible}
      inline={inline}
      title="Coin gönder"
      subtitle={chosen ? undefined : 'İsim, @kullanıcı adı, e-posta, hesap no veya ID ile ara.'}
      onClose={onClose}
      footer={
        chosen ? (
          <View style={{ gap: spacing.xs }}>
            {error ? (
              <AppText variant="small" color={colors.danger}>
                {error}
              </AppText>
            ) : null}
            <Button
              label={
                busy
                  ? 'Gönderiliyor…'
                  : archived
                    ? 'Silinmiş hesap gönderime kapalı'
                    : delta === 0
                      ? 'Miktar girin'
                      : `${delta > 0 ? '+' : '−'}${fmtNumber(Math.abs(delta))} ${kind === 'bonus' ? 'bonus' : 'satın alınan'} gönder`
              }
              disabled={!canSend}
              loading={busy}
              onPress={() => void send()}
            />
          </View>
        ) : (
          <AppText variant="small" color={colors.muted}>
            Göndermek için bir kişi seç.
          </AppText>
        )
      }
    >
      {notice ? <InfoBanner tone="warning">{notice}</InfoBanner> : null}

      {chosen ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceStrong,
            padding: spacing.md,
          }}
        >
          <Avatar uri={chosen.avatar} name={chosen.name ?? chosen.username} userId={chosen.user_id} size={40} />
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
              {chosen.name ?? chosen.username ?? 'Adsız hesap'}
            </AppText>
            <AppText variant="small" color={archived ? colors.danger : colors.textSecondary} numberOfLines={1}>
              {archived
                ? 'Silinmiş hesap arşivi · bu kişiye coin işlenemez'
                : [
                    chosen.username ? `@${chosen.username}` : null,
                    chosen.public_id ? `No ${chosen.public_id}` : null,
                    chosen.coins !== null ? `bakiye ${fmtNumber(chosen.coins)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </AppText>
          </View>
          {lockTarget ? null : (
            <ActionPill
              label="Değiştir"
              icon="swap-horizontal"
              tone="neutral"
              onPress={() => {
                setChosen(null);
                setQuery('');
                setNotice(null);
                resetForm();
              }}
            />
          )}
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              height: 48,
              borderRadius: radius.md,
              backgroundColor: colors.surfaceStrong,
              paddingHorizontal: spacing.md,
            }}
          >
            <Ionicons name="search" size={19} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Kim?"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              style={{ flex: 1, fontSize: 16, color: colors.text, paddingVertical: 0 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" hitSlop={10} onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={19} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          {search.active ? (
            <View style={{ gap: 4 }}>
              {search.loading && search.rows.length === 0 ? <LoadingBlock label="Aranıyor…" /> : null}
              {search.rows.map((row, index) => (
                <PersonRow
                  key={`${row.user_id}-${index}`}
                  row={row}
                  onPress={() => {
                    setChosen({
                      user_id: row.user_id,
                      name: row.name,
                      username: row.username,
                      avatar: row.avatar,
                      public_id: row.public_id ?? null,
                      coins: row.coins ?? null,
                      deleted: row.deleted,
                    });
                    setQuery('');
                    setError(null);
                  }}
                />
              ))}
              {search.directUuid ? (
                <PersonRow
                  row={{
                    user_id: search.directUuid,
                    name: 'ID ile aç',
                    username: null,
                    avatar: null,
                    public_id: null,
                    country: null,
                    coins: null,
                    risk: null,
                    deleted: false,
                    status_label: null,
                  }}
                  onPress={() => {
                    setChosen({
                      user_id: search.directUuid as string,
                      name: 'ID ile aç',
                      username: null,
                      avatar: null,
                      public_id: null,
                      coins: null,
                    });
                    setQuery('');
                  }}
                />
              ) : null}
              {!search.loading && search.rows.length === 0 && !search.directUuid ? (
                <AppText variant="small" color={colors.muted}>
                  “{search.term}” ile eşleşen hesap yok.
                </AppText>
              ) : null}
            </View>
          ) : (
            <RecentsStrip onPick={(item) => setChosen(item)} />
          )}
        </View>
      )}

      {chosen ? (
        <>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
              MİKTAR
            </AppText>
            <ChipBar
              options={COIN_PRESETS.map((preset) => ({ value: String(preset), label: fmtNumber(preset) }))}
              value={String(Math.abs(value) || '')}
              onChange={(next) => setAmount(next)}
            />
            <TextInput
              value={amount}
              onChangeText={(next) => {
                setAmount(next);
                setNotice(null);
              }}
              placeholder="Başka bir miktar yaz"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              style={{
                height: 48,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                color: colors.text,
                fontSize: 16,
              }}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700', marginBottom: 4 }}>
                YÖN
              </AppText>
              <SegmentedControl options={SIGN_OPTIONS} value={sign} onChange={(next) => setSign(next as 'add' | 'sub')} />
            </View>
            <View style={{ flex: 1.25 }}>
              <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700', marginBottom: 4 }}>
                CÜZDAN
              </AppText>
              <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={(next) => setKind(next as CoinKind)} />
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
              GEREKÇE
            </AppText>
            <ChipBar
              options={COIN_REASON_PRESETS.map((preset) => ({ value: preset, label: preset }))}
              value={trimmedReason}
              onChange={(next) => setReason(next)}
            />
            <TextInput
              value={reason}
              onChangeText={(next) => {
                setReason(next);
                setNotice(null);
              }}
              placeholder="Denetim kaydına ve kullanıcıya geçen gerekçe"
              placeholderTextColor={colors.muted}
              multiline
              style={{
                minHeight: 54,
                textAlignVertical: 'top',
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                padding: spacing.md,
                color: colors.text,
                fontSize: 16,
              }}
            />
          </View>

          <InfoBanner>
            Coinler silinemez kayıt olarak işlenir; yanlış gönderdiysen aynı kişiye aynı miktarda “Geri al”
            yap. Satın alınan coin seviyeyi büyütür, bonus büyütmez.
          </InfoBanner>
        </>
      ) : null}
    </Sheet>
  );
}

/** Daha önce coin gönderilenler: aramaya gerek kalmadan tek dokunuşla seçilir. */
function RecentsStrip({ onPick }: { onPick: (chosen: CoinSendTarget) => void }) {
  const recents = useCoinRecents();
  if (recents.length === 0) {
    return (
      <AppText variant="small" color={colors.muted}>
        Henüz coin göndermediğin birisi var mı? İsim, kullanıcı adı, e-posta, hesap numarası (No) veya ID
        yazarak arayabilirsin.
      </AppText>
    );
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
        SON GÖNDERİLENLER
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
        {recents.map((item) => (
          <Pressable
            key={item.user_id}
            accessibilityRole="button"
            accessibilityLabel={`${item.name ?? item.username ?? 'Kişi'} için coin gönder`}
            onPress={() =>
              onPick({
                user_id: item.user_id,
                name: item.name,
                username: item.username,
                avatar: item.avatar,
                public_id: item.public_id,
                coins: null,
              })
            }
            style={({ pressed }) => [
              { alignItems: 'center', gap: 4, width: 66 },
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            <Avatar uri={item.avatar} name={item.name ?? item.username} userId={item.user_id} size={46} />
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {item.name ?? item.username ?? '—'}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
