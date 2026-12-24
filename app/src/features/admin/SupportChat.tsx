import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import {
  SUPPORT_TRANSLATION_LANGUAGES,
  adminErrorMessage,
  adminRpc,
  translateSupportMessages,
  type OfficialThreadAttachment,
  type SupportPeer,
  type SupportThreadKind,
} from './api';
import { accountStatus } from './labels';
import { fmtDateTime, fmtNumber, fmtRelative, shortId } from './format';
import { useAdminQuery } from './hooks';
import {
  ActionPill,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Sheet,
  StatusBadge,
} from './ui';

/**
 * Birleşik desteğin ortak parçaları: balon, yönetici çevirisi ve konuşan
 * kullanıcının künye kartı. @sigo sohbeti ile destek talebi aynı balon
 * düzenini paylaşır; yalnızca yanıt hattı farklıdır (admin_official_reply /
 * admin_reply_support_ticket).
 */

const KIND_LABEL: Record<string, string> = {
  image: 'görsel',
  video: 'video',
  audio: 'sesli mesaj',
  voice: 'sesli mesaj',
  file: 'dosya',
  location: 'konum',
  gift: 'hediye',
  system: 'sistem',
};

/** Balon saati: bugün yalnızca saat, önceki günler gün + saat (uygulama sohbeti gibi). */
function fmtClock(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return clock;
  return `${date.getDate()}.${date.getMonth() + 1} ${clock}`;
}

const LANGUAGE_KEY = 'sigo.admin.supportLang';
const AUTO_KEY = 'sigo.admin.supportAutoTranslate';
const DEFAULT_LANGUAGE = 'tr';
/** Tek açılışta otomatik çevrilecek en yeni balon sayısı. */
const AUTO_LIMIT = 30;

export interface SupportBubbleData {
  id: string;
  mine: boolean;
  body: string | null;
  kind: string;
  createdAt: string;
  deletedForAll: boolean;
  replyToBody?: string | null;
  attachments?: OfficialThreadAttachment[] | null;
  gift?: { name?: string | null } | null;
  isRead: boolean;
  authorLabel?: string | null;
}

export interface SupportTranslations {
  language: string;
  setLanguage: (code: string) => void;
  auto: boolean;
  setAuto: (value: boolean) => void;
  translations: Record<string, string>;
  hidden: Record<string, boolean>;
  toggleHidden: (id: string) => void;
  retranslate: (id: string) => void;
  translateAll: () => void;
  pending: boolean;
  error: string | null;
}

interface TranslationStore {
  key: string;
  translations: Record<string, string>;
  hidden: Record<string, boolean>;
  error: string | null;
}

const EMPTY_STORE: TranslationStore = { key: '', translations: {}, hidden: {}, error: null };

export function useSupportTranslations(
  kind: SupportThreadKind,
  items: Array<{ id: string; text: string }>
): SupportTranslations {
  const [language, setLanguageState] = useState(DEFAULT_LANGUAGE);
  const [auto, setAutoState] = useState(true);
  const [store, setStore] = useState<TranslationStore>(EMPTY_STORE);
  const [pending, setPending] = useState(false);
  const requested = useRef<{ key: string; ids: Set<string> }>({ key: '', ids: new Set() });

  /** Akış + dil birlikte anahtar; dil değişince eski çeviriler kendiliğinden düşer. */
  const scopeKey = `${kind}:${language}`;
  const state = store.key === scopeKey ? store : EMPTY_STORE;

  const signature = useMemo(
    () => items.map((item) => `${item.id}:${item.text.length}`).join('|'),
    [items]
  );

  // Tercihler kalıcı; ilk değer asenkron okunduğu için promise içinde set edilir.
  useEffect(() => {
    void Promise.all([AsyncStorage.getItem(LANGUAGE_KEY), AsyncStorage.getItem(AUTO_KEY)]).then(
      ([lang, autoValue]) => {
        if (lang && SUPPORT_TRANSLATION_LANGUAGES.some((item) => item.code === lang)) {
          setLanguageState(lang);
        }
        if (autoValue === 'off') setAutoState(false);
      }
    );
  }, []);

  const patch = useCallback((key: string, mutate: (base: TranslationStore) => TranslationStore) => {
    setStore((prev) => mutate(prev.key === key ? prev : { ...EMPTY_STORE, key }));
  }, []);

  const run = useCallback(
    (targets: Array<{ id: string; text: string }>, refresh: boolean) => {
      const useful = targets.filter((item) => item.text.trim().length > 0);
      if (useful.length === 0) return;
      const key = scopeKey;
      setPending(true);
      patch(key, (base) => ({ ...base, error: null }));
      translateSupportMessages({ kind, language, items: useful, refresh })
        .then((result) => {
          patch(key, (base) => ({
            ...base,
            translations: { ...base.translations, ...result.translations },
          }));
          if (refresh) {
            const ids = new Set(useful.map((item) => item.id));
            patch(key, (base) => {
              const next = { ...base.hidden };
              for (const id of ids) delete next[id];
              return { ...base, hidden: next };
            });
          }
        })
        .catch((caught) => patch(key, (base) => ({ ...base, error: adminErrorMessage(caught) })))
        .finally(() => setPending(false));
    },
    [kind, language, scopeKey, patch]
  );

  // Otomatik çeviri: bu anahtar için hiç istenmemiş balonlar çevrilir. Dil
  // değişince istenenler unutulur, yeni dil baştan çevrilir.
  useEffect(() => {
    if (!auto) return;
    if (requested.current.key !== scopeKey) {
      requested.current = { key: scopeKey, ids: new Set<string>() };
    }
    const missing = items.filter((item) => !requested.current.ids.has(item.id));
    if (missing.length === 0) return;
    for (const item of missing) requested.current.ids.add(item.id);
    run(missing.slice(-AUTO_LIMIT), false);
  }, [auto, scopeKey, signature, run, items]);

  const setLanguage = useCallback((code: string) => {
    setLanguageState(code);
    void AsyncStorage.setItem(LANGUAGE_KEY, code).catch(() => undefined);
  }, []);

  const translateAll = useCallback(() => {
    if (requested.current.key !== scopeKey) {
      requested.current = { key: scopeKey, ids: new Set<string>() };
    }
    for (const item of items) requested.current.ids.add(item.id);
    run(items.slice(-AUTO_LIMIT), false);
  }, [items, scopeKey, run]);

  const setAuto = useCallback(
    (value: boolean) => {
      setAutoState(value);
      void AsyncStorage.setItem(AUTO_KEY, value ? 'on' : 'off').catch(() => undefined);
      if (value) translateAll();
    },
    [translateAll]
  );

  const toggleHidden = useCallback(
    (id: string) => {
      patch(scopeKey, (base) => ({ ...base, hidden: { ...base.hidden, [id]: !base.hidden[id] } }));
    },
    [patch, scopeKey]
  );

  const retranslate = useCallback(
    (id: string) => {
      if (requested.current.key !== scopeKey) {
        requested.current = { key: scopeKey, ids: new Set<string>() };
      }
      requested.current.ids.add(id);
      run(items.filter((item) => item.id === id), true);
    },
    [items, scopeKey, run]
  );

  return {
    language,
    setLanguage,
    auto,
    setAuto,
    translations: state.translations,
    hidden: state.hidden,
    toggleHidden,
    retranslate,
    translateAll,
    pending,
    error: state.error,
  };
}

/** Uygulamadaki sohbet balonuyla aynı dil: kendi balonu vurgu rengi, öteki yüzey. */
export function SupportBubble({
  data,
  tr,
}: {
  data: SupportBubbleData;
  tr: SupportTranslations;
}) {
  const translation = tr.translations[data.id];
  const translatable = !data.mine && Boolean(data.body) && !data.deletedForAll;
  const showTranslation = translatable && Boolean(translation) && !tr.hidden[data.id];
  const media = (data.attachments ?? []).slice(0, 4);

  return (
    <View style={{ alignItems: data.mine ? 'flex-end' : 'flex-start', gap: 3 }}>
      {data.replyToBody ? (
        <View
          style={{
            borderLeftWidth: 2,
            borderLeftColor: colors.borderStrong,
            paddingLeft: spacing.sm,
            maxWidth: '82%',
          }}
        >
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {data.replyToBody}
          </AppText>
        </View>
      ) : null}
      <View
        style={{
          maxWidth: '82%',
          borderRadius: radius.md,
          borderBottomRightRadius: data.mine ? 4 : radius.md,
          borderBottomLeftRadius: data.mine ? radius.md : 4,
          backgroundColor: data.mine ? colors.accent : colors.surface,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: 4,
        }}
      >
        {data.authorLabel ? (
          <AppText
            variant="small"
            color={data.mine ? colors.onPrimary : colors.accent}
            style={{ fontWeight: '600', fontSize: 11, opacity: data.mine ? 0.9 : 1 }}
          >
            {data.authorLabel}
          </AppText>
        ) : null}
        {data.deletedForAll ? (
          <AppText variant="body" color={data.mine ? colors.accentSoft : colors.muted}>
            silinmiş mesaj
          </AppText>
        ) : data.body ? (
          <AppText variant="body" color={data.mine ? colors.onPrimary : colors.text}>
            {data.body}
          </AppText>
        ) : data.kind === 'gift' && data.gift?.name ? (
          <AppText variant="body" color={data.mine ? colors.onPrimary : colors.text}>
            Hediye: {data.gift.name}
          </AppText>
        ) : (
          <AppText
            variant="body"
            color={data.mine ? colors.accentSoft : colors.textSecondary}
          >
            [{KIND_LABEL[data.kind] ?? (media.length === 0 ? data.kind : 'ek')}]
          </AppText>
        )}
        {media.map((item, index) =>
          item.kind === 'image' ? (
            <Pressable
              key={`${data.id}-${index}`}
              accessibilityRole="button"
              accessibilityLabel="Görseli aç"
              onPress={() => void Linking.openURL(item.url)}
            >
              <Image
                source={{ uri: item.url }}
                style={{ width: 150, height: 150, borderRadius: radius.md }}
              />
            </Pressable>
          ) : (
            <Pressable
              key={`${data.id}-${index}`}
              accessibilityRole="button"
              onPress={() => void Linking.openURL(item.url)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 32 }}
            >
              <Ionicons
                name={item.kind === 'video' ? 'videocam-outline' : 'document-outline'}
                size={16}
                color={colors.accent}
              />
              <AppText variant="small" color={colors.accent}>
                {KIND_LABEL[item.kind] ?? 'ek'}
              </AppText>
            </Pressable>
          )
        )}
        {translatable && translation ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="language-outline" size={11} color={colors.muted} />
              <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                {tr.language.toUpperCase()} · çeviri
              </AppText>
              <View style={{ flex: 1 }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr.hidden[data.id] ? 'Çeviriyi göster' : 'Çeviriyi gizle'}
                hitSlop={10}
                onPress={() => tr.toggleHidden(data.id)}
                style={{ minHeight: 26, justifyContent: 'center', paddingRight: spacing.sm }}
              >
                <Ionicons
                  name={tr.hidden[data.id] ? 'eye-outline' : 'eye-off-outline'}
                  size={14}
                  color={colors.muted}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yeniden çevir"
                hitSlop={10}
                disabled={tr.pending}
                onPress={() => tr.retranslate(data.id)}
                style={{ minHeight: 26, justifyContent: 'center', opacity: tr.pending ? 0.4 : 1 }}
              >
                <Ionicons name="refresh" size={14} color={colors.accent} />
              </Pressable>
            </View>
            {showTranslation ? (
              <AppText variant="body" color={colors.text}>
                {translation}
              </AppText>
            ) : null}
          </View>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: data.mine ? 'flex-end' : 'flex-start',
            gap: 3,
          }}
        >
          <AppText variant="small" color={data.mine ? colors.onPrimary : colors.muted} style={{ fontSize: 11 }}>
            {fmtClock(data.createdAt)}
          </AppText>
          {data.mine ? (
            <Ionicons
              name={data.isRead ? 'checkmark-done' : 'checkmark'}
              size={13}
              color={data.isRead ? colors.onPrimary : colors.accentSoft}
            />
          ) : null}
        </View>
      </View>
      {!tr.auto && translatable && !translation ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          disabled={tr.pending}
          onPress={() => tr.retranslate(data.id)}
          style={{
            minHeight: 30,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            opacity: tr.pending ? 0.5 : 1,
          }}
        >
          <Ionicons name="language-outline" size={13} color={colors.accent} />
          <AppText variant="small" color={colors.accent}>
            {tr.pending ? 'çevriliyor…' : 'çevir'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Tek satırlık çeviri denetimi: hedef dil, otomatik anahtarı ve durum. */
export function SupportTranslationBar({ tr }: { tr: SupportTranslations }) {
  const [open, setOpen] = useState(false);
  const label =
    SUPPORT_TRANSLATION_LANGUAGES.find((item) => item.code === tr.language)?.label ?? tr.language;

  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        gap: 2,
        backgroundColor: colors.background,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Çeviri dilini seç"
          hitSlop={8}
          onPress={() => setOpen(true)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 30 }}
        >
          <Ionicons name="language" size={15} color={colors.accent} />
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '600' }}>
            {label}
          </AppText>
          <Ionicons name="chevron-down" size={13} color={colors.accent} />
        </Pressable>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: tr.auto }}
          hitSlop={8}
          onPress={() => tr.setAuto(!tr.auto)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 30 }}
        >
          <View
            style={{
              width: 34,
              height: 20,
              borderRadius: 10,
              backgroundColor: tr.auto ? colors.accent : colors.surfaceStrong,
              justifyContent: 'center',
              paddingHorizontal: 2,
            }}
          >
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: colors.onPrimary,
                alignSelf: tr.auto ? 'flex-end' : 'flex-start',
              }}
            />
          </View>
          <AppText variant="small" color={colors.textSecondary}>
            otomatik
          </AppText>
        </Pressable>

        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>
          {tr.pending ? (
            <AppText variant="small" color={colors.muted}>
              çevriliyor…
            </AppText>
          ) : !tr.auto ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={tr.translateAll}
              style={{ minHeight: 30, justifyContent: 'center' }}
            >
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '600' }}>
                şimdi çevir
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
      {tr.error ? (
        <AppText variant="small" color={colors.danger} style={{ fontSize: 11 }} numberOfLines={2}>
          {tr.error}
        </AppText>
      ) : null}

      <Sheet visible={open} title="Çeviri dili" subtitle="Balonlar bu dile çevrilir" onClose={() => setOpen(false)}>
        {SUPPORT_TRANSLATION_LANGUAGES.map((item) => {
          const active = item.code === tr.language;
          return (
            <Pressable
              key={item.code}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                tr.setLanguage(item.code);
                setOpen(false);
              }}
              style={{
                minHeight: 48,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: spacing.md,
                borderRadius: radius.md,
                backgroundColor: active ? colors.accentSoft : colors.surface,
              }}
            >
              <AppText variant="caption">{item.label}</AppText>
              <AppText variant="small" color={colors.muted}>
                {item.code.toUpperCase()}
              </AppText>
            </Pressable>
          );
        })}
      </Sheet>
    </View>
  );
}

/** Balon + çeviri şeridi + sabit yazma alanı olan sohbet ekranı gövdesi. */
export interface SupportThreadHeaderProps {
  name: string;
  statusText?: string;
  online?: boolean;
  avatarUri?: string | null;
  userId?: string | null;
  fallbackHref?: Href;
  onOpenPeer?: () => void;
  onOpenSettings?: () => void;
  onRefresh?: () => void;
  badge?: string;
}

/**
 * Uygulamadaki sohbet başlığıyla aynı kurulum: ok, künye, durum satırı ve sağda
 * yalnızca simge düğmeler. Künye kartı başlığın altında yer kaplamaz, simgeden
 * alt panele açılır.
 */
export function SupportThreadHeader({
  name,
  statusText,
  online,
  avatarUri,
  userId,
  fallbackHref = '/admin/support',
  onOpenPeer,
  onOpenSettings,
  onRefresh,
  badge,
}: SupportThreadHeaderProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        hitSlop={8}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallbackHref))}
        style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar uri={avatarUri ?? undefined} name={name.slice(0, 1)} userId={userId ?? undefined} size={38} />
        <View style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600', flexShrink: 1 }}>
              {name}
            </AppText>
            {badge ? <StatusBadge label={badge} tone="accent" /> : null}
          </View>
          {statusText ? (
            <AppText
              variant="small"
              color={online ? colors.success : colors.muted}
              numberOfLines={1}
              style={{ fontSize: 12 }}
            >
              {statusText}
            </AppText>
          ) : null}
        </View>
      </View>
      {onRefresh ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Yenile"
          hitSlop={8}
          onPress={onRefresh}
          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="refresh" size={20} color={colors.text} />
        </Pressable>
      ) : null}
      {onOpenSettings ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Talep ayarları"
          hitSlop={8}
          onPress={onOpenSettings}
          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="options-outline" size={20} color={colors.text} />
        </Pressable>
      ) : null}
      {onOpenPeer ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kullanıcı bilgisi"
          hitSlop={8}
          onPress={onOpenPeer}
          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="person-circle-outline" size={22} color={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

interface SupportComposerProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onSend: () => void;
  sending?: boolean;
  disabled?: boolean;
  maxLength?: number;
  note?: string;
  error?: string | null;
  success?: string | null;
}

/** Kalıcı alt yazma çubuğu: balon listesi ekranın tamamını kaplar. */
export function SupportComposer({
  value,
  onChangeText,
  placeholder,
  onSend,
  sending,
  disabled,
  maxLength = 4000,
  note,
  error,
  success,
}: SupportComposerProps) {
  const canSend = Boolean(value.trim()) && !sending && !disabled;

  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
        paddingHorizontal: spacing.md,
        paddingTop: spacing.xs,
        gap: spacing.xs,
      }}
    >
      {error ? (
        <AppText variant="small" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
      {success ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="checkmark-circle" size={14} color={colors.success} />
          <AppText variant="small" color={colors.success}>
            {success}
          </AppText>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingBottom: spacing.sm }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={() => canSend && onSend()}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          blurOnSubmit={false}
          multiline
          maxLength={maxLength}
          editable={!disabled}
          style={{
            flex: 1,
            minHeight: 40,
            maxHeight: 110,
            borderRadius: radius.lg,
            backgroundColor: disabled ? colors.surfaceStrong : colors.surface,
            paddingHorizontal: spacing.md,
            paddingTop: 10,
            paddingBottom: 10,
            fontSize: 15,
            color: colors.text,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Gönder"
          disabled={!canSend}
          onPress={onSend}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: canSend ? colors.accent : colors.surfaceStrong,
          }}
        >
          <Ionicons
            name={sending ? 'arrow-forward' : 'send'}
            size={19}
            color={canSend ? colors.onPrimary : colors.muted}
          />
        </Pressable>
      </View>
      {note ? (
        <AppText variant="small" color={colors.muted} style={{ fontSize: 11, paddingBottom: spacing.xs }}>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * Konuşan kullanıcının künyesi alt panelde: yazan kim, ne kadar yüklemiş, VIP
 * mi, kaç talebi var. Sohbet ekranını işgal etmez; tam kayıt oradan açılır.
 */
export function SupportPeerSheet({
  userId,
  visible,
  onClose,
}: {
  userId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const peer = useAdminQuery(
    useCallback(() => adminRpc<SupportPeer>('admin_support_peer', { p_user_id: userId }), [userId])
  );

  const row = peer.data;
  const levelName = row?.level ? (row.level.name?.tr ?? row.level.name?.en ?? row.level.code) : '—';
  const status = row ? accountStatus(row.account_status) : null;

  return (
    <Sheet
      visible={visible}
      title="Kullanıcı bilgisi"
      subtitle={row ? `@${row.username ?? '—'} · ${shortId(row.user_id)}` : 'Künye yükleniyor…'}
      onClose={onClose}
      footer={
        row ? (
          <ActionPill
            label="Tam kullanıcı kaydını aç"
            icon="chevron-forward"
            tone="accent"
            onPress={() => {
              onClose();
              router.push(`/admin/users/${row.user_id}`);
            }}
          />
        ) : null
      }
    >
      {peer.loading && !row ? <LoadingBlock label="Künye yükleniyor…" /> : null}
      {peer.error ? <ErrorBlock message={peer.error} onRetry={peer.reload} /> : null}
      {row ? (
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar uri={row.avatar_url} name={row.first_name ?? row.username ?? '?'} userId={row.user_id} size={48} />
            <View style={{ flex: 1, gap: 3 }}>
              <AppText variant="caption">
                {[row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—'}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                {status ? <StatusBadge label={status.label} tone={status.tone} /> : null}
                {row.is_online ? <StatusBadge label="çevrimiçi" tone="success" /> : null}
                {row.vip?.active ? <StatusBadge label="VIP" tone="accent" /> : null}
                {row.identity_verified ? <StatusBadge label="doğrulanmış" tone="success" /> : null}
                {row.is_admin ? <StatusBadge label="yönetici" tone="warning" /> : null}
              </View>
            </View>
          </View>

          <KeyValueList
            rows={[
              { label: 'Yüklenen coin', value: fmtNumber(row.total_purchased_coins ?? 0) },
              { label: 'Cüzdan', value: row.wallet ? fmtNumber(row.wallet.total_coins) : '—' },
              {
                label: 'Seviye',
                value: `${levelName}${row.next_level ? ` · sonraki ${row.next_level.code}` : ''}`,
              },
              {
                label: 'VIP',
                value: row.vip?.active
                  ? `etkin · bitiş ${row.vip.expires_at ? fmtDateTime(row.vip.expires_at) : '—'}`
                  : 'yok',
              },
              { label: 'Kayıt', value: row.created_at ? fmtDateTime(row.created_at) : '—' },
              { label: 'Son giriş', value: row.last_seen_at ? fmtRelative(row.last_seen_at) : '—' },
              {
                label: 'Ülke / dil',
                value: `${row.country_code ?? '—'} · ${(row.language ?? '—').toUpperCase()}`,
              },
              {
                label: 'Hareket',
                value: row.counts
                  ? `${row.counts.posts} gönderi · ${row.counts.friends} arkadaş · ${row.counts.tickets} talep · ${row.counts.official_threads} @sigo sohbeti`
                  : '—',
              },
              { label: 'E-posta', value: row.email ?? 'yetki yok' },
            ]}
          />

          {row.bio ? (
            <InfoBanner tone="info">
              <AppText variant="small">{row.bio}</AppText>
            </InfoBanner>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}
