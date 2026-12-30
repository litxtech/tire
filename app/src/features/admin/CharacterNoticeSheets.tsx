import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { adminRpc, type Paged, type UserRow } from './api';
import {
  CHARACTER_NOTICE_CUSTOM_ROUTE,
  CHARACTER_NOTICE_KIND_META,
  CHARACTER_NOTICE_ROUTE_PATTERN,
  CHARACTER_NOTICE_TARGET_PRESETS,
  type CharacterNoticeKind,
} from './characterNotices';
import { shortId } from './format';
import { useAdminQuery, useDebouncedValue } from './hooks';
import {
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SearchField,
  SegmentedControl,
  Sheet,
} from './ui';

const KIND_OPTIONS: { value: CharacterNoticeKind; label: string }[] = [
  { value: 'news', label: 'Haber' },
  { value: 'announcement', label: 'Duyuru' },
  { value: 'request', label: 'İstek' },
];

const TARGET_OPTIONS = [
  ...CHARACTER_NOTICE_TARGET_PRESETS.map((item) => ({
    value: item.route,
    label: item.label,
  })),
  { value: CHARACTER_NOTICE_CUSTOM_ROUTE, label: 'Özel sayfa yolu…' },
];

/**
 * Karaktere bildirim göndermeden önce kullanıcı seçme sayfası.
 * Web admin'deki `UserPickerModal` ile aynı akış: arama sonuçlarından tek kişi seçilir.
 */
export function CharacterNoticeUserPicker({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (user: UserRow) => void;
}) {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const ready = term.length >= 2;

  const query = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<UserRow>>('admin_list_users', {
          p_search: term,
          p_country: null,
          p_status: null,
          p_age_status: null,
          p_email_verified: null,
          p_from: null,
          p_to: null,
          p_limit: 20,
          p_offset: 0,
        }),
      [term]
    ),
    ready
  );

  return (
    <Sheet
      visible
      title="Kullanıcı seç"
      subtitle="Karakterine haber, duyuru veya istek göndereceğin kullanıcıyı bul."
      onClose={onClose}
      footer={<Button label="Vazgeç" variant="secondary" onPress={onClose} />}
    >
      <SearchField
        value={search}
        onChangeText={setSearch}
        placeholder="Kullanıcı adı, ad soyad veya e-posta ara (en az 2 harf)"
      />
      {ready && query.loading && !query.data ? (
        <LoadingBlock label="Kullanıcılar aranıyor…" />
      ) : null}
      {ready && query.error && !query.data ? (
        <ErrorBlock message={query.error} onRetry={query.reload} />
      ) : null}
      {ready && query.data && query.error ? (
        <ErrorBlock message={query.error} onRetry={query.reload} />
      ) : null}
      {ready && query.data && query.data.rows.length === 0 ? (
        <EmptyBlock title="Eşleşen kullanıcı yok" hint="Kullanıcı adı veya e-posta ile aramayı dene." />
      ) : null}
      {!ready ? (
        <AppText variant="small" color={colors.muted}>
          Aramak için en az 2 harf yazın.
        </AppText>
      ) : null}
      {ready
        ? query.data?.rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          accessibilityLabel={`@${row.username} kullanıcısını seç`}
          onPress={() => onPick(row)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            backgroundColor: colors.surface,
            borderRadius: 14,
            padding: spacing.md,
          }}
        >
          <Avatar uri={row.avatar_url} name={row.username} size={36} userId={row.id} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
              @{row.username}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {row.country_code ?? '—'} · {row.kyc_status ?? 'kyc yok'} · {shortId(row.id)}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
          ))
        : null}
    </Sheet>
  );
}

/**
 * Seçilen kullanıcının karakterine haber / duyuru / istek kartı gönderir.
 * Doğrulama kuralları sunucu RPC'siyle aynıdır (başlık 1-60, açıklama ≤240,
 * hedef rotası "/" ile başlar, geçerlilik 1-90 gün).
 */
export function CharacterNoticeComposer({
  user,
  onClose,
  onSent,
}: {
  user: UserRow;
  onClose: () => void;
  onSent: (summary: string) => void;
}) {
  const [kind, setKind] = useState<CharacterNoticeKind>('news');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [target, setTarget] = useState<string>(CHARACTER_NOTICE_TARGET_PRESETS[0].route);
  const [customRoute, setCustomRoute] = useState('');
  const [daysText, setDaysText] = useState('30');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  const cleanBody = body.trim();
  const route = target === CHARACTER_NOTICE_CUSTOM_ROUTE ? customRoute.trim() : target;

  const submit = async () => {
    if (busy) return;
    setError(null);
    if (cleanTitle.length < 1 || cleanTitle.length > 60) {
      setError('Başlık 1-60 karakter arasında olmalıdır.');
      return;
    }
    if (cleanBody.length > 240) {
      setError('Açıklama en fazla 240 karakter olabilir.');
      return;
    }
    if (!CHARACTER_NOTICE_ROUTE_PATTERN.test(route)) {
      setError('Hedef sayfa adresi "/" ile başlamalı; boşluk ve köşeli parantez içermemelidir.');
      return;
    }
    const days = Number(daysText);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setError('Geçerlilik süresi 1-90 gün arasında tam sayı olmalıdır.');
      return;
    }
    setBusy(true);
    try {
      await adminRpc<{ id: string }>('admin_send_character_notice', {
        p_user_id: user.id,
        p_kind: kind,
        p_title: cleanTitle,
        p_body: cleanBody || null,
        p_target_route: route,
        p_expires_days: days,
      });
      onSent(
        `@${user.username} kullanıcısına “${cleanTitle}” ${CHARACTER_NOTICE_KIND_META[kind].label.toLowerCase()} bildirimi gönderildi. Kullanıcı profiline girdiğinde karakteri kartı cebinden çıkarıp gösterecek.`
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      title="Karaktere bildirim gönder"
      subtitle={`@${user.username} · kullanıcı profiline girdiğinde karakter kartı gösterir, dokununca hedef sayfa açılır.`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <Button
            label={busy ? 'Gönderiliyor…' : 'Gönder'}
            loading={busy}
            onPress={() => void submit()}
          />
          <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={onClose} />
        </View>
      }
    >
      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Tür
        </AppText>
        <SegmentedControl
          options={KIND_OPTIONS}
          value={kind}
          onChange={(value) => {
            const next = KIND_OPTIONS.find((option) => option.value === value);
            if (next) setKind(next.value);
          }}
        />
      </View>

      <Input
        label="Başlık"
        value={title}
        onChangeText={setTitle}
        maxLength={60}
        placeholder="örn. Yeni sezon ödülleri başladı"
      />
      <AppText variant="small" color={colors.muted}>
        Karakterin yanındaki kartta kalın yazıyla görünür. {cleanTitle.length}/60
      </AppText>

      <Input
        label="Açıklama (isteğe bağlı)"
        value={body}
        onChangeText={setBody}
        maxLength={240}
        multiline
        placeholder="Kullanıcıya kısa bir açıklama yaz…"
        style={{ height: 96, paddingTop: spacing.md, textAlignVertical: 'top' }}
      />
      <AppText variant="small" color={colors.muted}>
        Kartta başlığın altında küçük görünür. {body.length}/240
      </AppText>

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Tıklayınca açılacak sayfa (zorunlu)
        </AppText>
        <ChipBar options={TARGET_OPTIONS} value={target} onChange={setTarget} />
        <AppText variant="small" color={colors.muted}>
          Seçili hedef: {route || '—'}
        </AppText>
      </View>

      {target === CHARACTER_NOTICE_CUSTOM_ROUTE ? (
        <Input
          label="Özel sayfa yolu"
          value={customRoute}
          onChangeText={setCustomRoute}
          maxLength={200}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="/sayfa/yolu"
        />
      ) : null}

      <Input
        label="Kaç gün geçerli olsun?"
        value={daysText}
        onChangeText={(value) => setDaysText(value.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={2}
        placeholder="30"
      />
      <AppText variant="small" color={colors.muted}>
        1-90 gün. Süre dolunca kart kendiliğinden kaybolur.
      </AppText>

      <InfoBanner>
        Tıklanınca hedef sayfa açılır ve kart bir daha gösterilmez. Kullanıcının aynı anda en fazla 5
        açık bildirimi olabilir; en eskisi önce gösterilir.
      </InfoBanner>
    </Sheet>
  );
}
