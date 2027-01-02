import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  type SupportInboxRow,
  type SupportInboxStats,
  type SupportThreadKind,
} from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { TICKET_STATUS_OPTIONS } from '@/features/admin/labels';
import {
  OfficialChatRow,
  SupportChannelBanner,
  TicketRow,
} from '@/features/admin/SupportRows';
import { SUPPORT_CHANNELS, type SupportChannelKey } from '@/features/admin/supportChannels';
import { SupportUsersPanel } from '@/features/admin/SupportUsersPanel';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';
import { FastcoinInboxRow } from '@/features/sellers/components/FastcoinInboxRow';
import {
  sellerPeerName,
  type SellerInboxEntry,
  type SellerInboxScope,
} from '@/features/sellers/team';
import {
  useFastcoinFocusRefresh,
  useFastcoinInboxFeed,
  useFastcoinSellers,
  useFastcoinTotals,
} from '@/features/sellers/useFastcoinTeam';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  StatGrid,
  StatTile,
  TabsBar,
} from '@/features/admin/ui';

const LIMIT = 25;
/**
 * "Yanıt bekleyen" görünümünde bekleyenlerin altında ayrı bölümde gösterilen
 * görüşülen (yanıtlanmış) kayıt sayısı. Tümü için "Yanıtlanan" sekmesi var.
 */
const ENGAGED_LIMIT = 10;

const OFFICIAL_SCOPES = [
  { key: 'attention', label: 'Yanıt bekleyen' },
  { key: 'unread', label: 'Okunmamış' },
  { key: 'answered', label: 'Yanıtlanan' },
  { key: 'all', label: 'Tümü' },
];

/** Taleplerde okunmamış sayısı yoktur; "Okunmamış" sekmesi yalnızca sohbette var. */
const TICKET_SCOPES = [
  { key: 'attention', label: 'Cevap bekleyen' },
  { key: 'answered', label: 'Yanıtlanan' },
  { key: 'all', label: 'Tümü' },
];

/** Destek ekranındaki dördüncü kanal: yetkili satıcı (Fastcoin) ekip gelen kutusu. */
type AdminInboxChannel = SupportChannelKey | 'fastcoin';

/** Fastcoin kapsamları; sunucudaki `admin_seller_inbox` değerleriyle aynıdır. */
const FASTCOIN_SCOPES: { key: SellerInboxScope; label: string }[] = [
  { key: 'inbox', label: 'Gelen kutusu' },
  { key: 'unread', label: 'Okunmamış' },
  { key: 'waiting', label: 'Yanıt bekleyen' },
  { key: 'orders', label: 'Açık sipariş' },
  { key: 'all', label: 'Tümü' },
];

const FASTCOIN_LIMIT = 25;

function emptyCopy(
  channel: SupportThreadKind,
  scope: string,
  hasSearch: boolean
): { title: string; hint: string } {
  if (hasSearch) {
    return {
      title: 'Arama eşleşmedi',
      hint: 'Farklı bir ad, kullanıcı adı ya da konu deneyin.',
    };
  }
  if (channel === 'ticket') {
    if (scope === 'attention') {
      return {
        title: 'Cevap bekleyen talep yok',
        hint: 'Kullanıcı yeni mesaj yazınca talep burada görünür. Geçmiş için "Tümü" sekmesine geçin.',
      };
    }
    if (scope === 'answered') {
      return {
        title: 'Yanıtlanan talep yok',
        hint: 'Yanıtladığınız ve son sözü sizde olan talepler burada listelenir.',
      };
    }
    return {
      title: 'Bu filtrede talep yok',
      hint: 'Durum filtresini değiştirip tekrar deneyin.',
    };
  }
  if (scope === 'attention') {
    return {
      title: 'Yanıt bekleyen sohbet yok',
      hint: 'Yeni mesaj gelince burada görünür. Geçmiş için "Tümü" sekmesine geçin.',
    };
  }
  if (scope === 'unread') {
    return {
      title: 'Okunmamış mesaj yok',
      hint: 'Açtığınız sohbetin balonları okundu sayılır.',
    };
  }
  if (scope === 'answered') {
    return {
      title: 'Yanıtlanan sohbet yok',
      hint: 'Yanıt verdiğiniz sohbetler burada listelenir.',
    };
  }
  return {
    title: 'Henüz sohbet yok',
    hint: 'Kullanıcılar @sigo hesabına yazdığında sohbet burada açılır.',
  };
}

function footnote(channel: SupportThreadKind, scope: string): string {
  if (channel === 'ticket') {
    return scope === 'attention'
      ? 'Cevap bekleyen talepler en yeni kullanıcı mesajına göre sıralanır. Durum ve atama talep ekranındaki ayarlardan değişir.'
      : 'Taleplerde okunmamış sayısı yoktur; "cevap bekliyor" son mesajın kullanıcıdan geldiğini gösterir.';
  }
  return scope === 'attention'
    ? 'Yanıt bekleyen sohbetler yazılana göre sıralanır (en yeni üstte). Sohbeti açtığınızda balonlar okundu sayılır; yanıt @sigo adına gider.'
    : 'Sohbeti açtığınızda balonlar okundu sayılır; yanıt @sigo hesabından normal mesaj olarak gider.';
}

/**
 * Destek = Mesajlar sekmesinden açılan uygulama içi kutu; üç ayrı görünüm, tek ekran:
 *  - Sohbetler: kullanıcıların @sigo resmî hesabına yazdığı sohbetler (normal mesaj gibi).
 *  - Destek: kayıtlı destek talepleri; "Destek" unvanıyla görünür (durum, kategori, atama).
 *  - Kişiler: iki kanalı kişi bazında toplayan dizin.
 * Kanallar aynı listede karışmaz; her birinin kendi sayacı, şeridi, filtresi,
 * satır dili ve boş durum metni vardır.
 */
export default function AdminSupportInboxScreen() {
  return (
    <FeatureGuard feature="support.inbox" fallback="/">
      <AdminSupportInboxScreenInner />
    </FeatureGuard>
  );
}

function AdminSupportInboxScreenInner() {
  const { has, me } = useAdmin();
  const seeOfficial = has('official_messages.view');
  const seeTickets = has('support.view');
  const seeFastcoin =
    has('sellers.view') ||
    has('sellers.reply') ||
    has('sellers.orders') ||
    has('sellers.manage');
  const canImpersonate = has('users.impersonate');
  const { confirmAndEnter: confirmImpersonation } = useImpersonationStart();
  const params = useLocalSearchParams<{ channel?: string }>();

  const [channel, setChannel] = useState<AdminInboxChannel>(() =>
    params.channel === 'fastcoin' && seeFastcoin
      ? 'fastcoin'
      : seeOfficial
        ? 'official'
        : seeTickets
          ? 'ticket'
          : 'users'
  );
  const [officialScope, setOfficialScope] = useState('attention');
  const [ticketScope, setTicketScope] = useState('attention');
  const [fastcoinScope, setFastcoinScope] = useState<SellerInboxScope>('inbox');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const term = useDebouncedValue(search.trim());

  // Dizindeki "Fastcoin" düğmesi aynı ekranı parametreyle açar; ekran zaten
  // açıksa da sekmeyi Fastcoin'e taşır ve önceki aramayı temizler. Durum
  // yazımı efekt gövdesinde değil mikro-görevde yapılır (lint: set-state-in-effect).
  useEffect(() => {
    if (params.channel !== 'fastcoin' || !seeFastcoin) return;
    void Promise.resolve().then(() => {
      setChannel('fastcoin');
      setSearch('');
      setOffset(0);
    });
  }, [params.channel, seeFastcoin]);

  const threadKind: SupportThreadKind | null =
    channel === 'official' || channel === 'ticket' ? channel : null;
  const scope = channel === 'ticket' ? ticketScope : officialScope;

  const stats = useAdminQuery(
    useCallback(() => adminRpc<SupportInboxStats>('admin_support_inbox_stats'), [])
  );
  const inbox = useAdminQuery(
    useCallback(
      () =>
        threadKind
          ? adminRpc<SupportInboxRow[]>('admin_support_inbox', {
              p_kind: threadKind,
              p_scope: scope,
              p_ticket_status: threadKind === 'ticket' && status ? status : null,
              p_assigned_to_me: threadKind === 'ticket' && mine,
              p_search: term.length >= 2 ? term : null,
              p_limit: LIMIT,
              p_offset: offset,
            })
          : Promise.resolve([] as SupportInboxRow[]),
      [threadKind, scope, status, mine, term, offset]
    ),
    threadKind !== null
  );
  // "Görüşülenler": kullanıcı yazmış, son söz yöneticiden (gerçek yanıt) olan
  // kayıtlar. Yalnızca "Yanıt/Cevap bekleyen" görünümünde, bekleyenlerin
  // altında ayrı bölüm olarak listelenir; yanıt verince kayıt listeden kaybolmaz.
  const engaged = useAdminQuery(
    useCallback(
      () =>
        threadKind
          ? adminRpc<SupportInboxRow[]>('admin_support_inbox', {
              p_kind: threadKind,
              p_scope: 'engaged',
              p_ticket_status: threadKind === 'ticket' && status ? status : null,
              p_assigned_to_me: threadKind === 'ticket' && mine,
              p_search: term.length >= 2 ? term : null,
              p_limit: ENGAGED_LIMIT,
              p_offset: 0,
            })
          : Promise.resolve([] as SupportInboxRow[]),
      [threadKind, status, mine, term]
    ),
    threadKind !== null && scope === 'attention'
  );

  // Fastcoin (yetkili satıcı) ekip gelen kutusu: satıcı ekibindeki hesaplar
  // dialogları burada görür. Liste yalnızca sekme açıkken yüklenir; sayaç
  // (`useFastcoinTotals`) ise her kanalda arka planda güncel kalır ki gelen
  // mesaj sekmelerin üstündeki uyarıya düşsün.
  const fastcoin = useFastcoinSellers(seeFastcoin);
  const fastcoinTotals = useFastcoinTotals(fastcoin.sellers, seeFastcoin);
  const fastcoinFeed = useFastcoinInboxFeed({
    sellers: channel === 'fastcoin' ? fastcoin.sellers : [],
    sellersLoading: channel === 'fastcoin' ? fastcoin.loading : false,
    scope: fastcoinScope,
    search: term,
    pageSize: FASTCOIN_LIMIT,
  });
  useFastcoinFocusRefresh(
    fastcoinFeed.reload,
    channel === 'fastcoin' && fastcoin.sellers.length > 0,
    20_000
  );
  const fastcoinReload = fastcoinTotals.reload;
  const fastcoinFeedReload = fastcoinFeed.reload;

  const refresh = useCallback(() => {
    stats.reload();
    inbox.reload();
    engaged.reload();
    fastcoinReload();
    void fastcoinFeedReload(true);
  }, [stats, inbox, engaged, fastcoinReload, fastcoinFeedReload]);
  const reloadRef = useRef(refresh);
  useEffect(() => {
    reloadRef.current = refresh;
  }, [refresh]);
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reloadRef.current();
    }, [])
  );

  if (!seeOfficial && !seeTickets && !seeFastcoin) {
    return (
      <AdminPage>
        <AdminHeader title="Destek" fallbackHref="/(tabs)/messages" />
        <InfoBanner>
          Bu ekran support.view, official_messages.view veya yetkili satıcı (sellers.*)
          yetkisi gerektirir. Yönetici rolünüzde bu yetkilerden hiçbiri tanımlı değil.
        </InfoBanner>
      </AdminPage>
    );
  }

  // Kanal değişiminde önceki kanalın sonuçları bir an görünmesin: satırlar
  // kendi kanalına ait olanlarla süzülür.
  const rows = threadKind ? (inbox.data ?? []).filter((row) => row.kind === threadKind) : [];
  const total = rows[0]?.total ?? 0;
  const engagedRows =
    threadKind && scope === 'attention'
      ? (engaged.data ?? []).filter((row) => row.kind === threadKind)
      : [];
  const engagedTotal = engagedRows[0]?.total ?? 0;

  const openTarget = (targetKind: SupportThreadKind, id: string) =>
    router.push(
      targetKind === 'ticket'
        ? `/destek/ticket?ticket=${id}`
        : `/destek/official?conversation=${id}`
    );
  // Fastcoin sohbeti satıcı hesabı perspektifiyle açılır; yanıt satıcı adına
  // gider (normal mesajlar sekmesindeki Fastcoin bölümüyle aynı ekran).
  const openFastcoinEntry = (entry: SellerInboxEntry) =>
    router.push({
      pathname: '/fastcoin/[sellerId]/[conversationId]',
      params: {
        sellerId: entry.sellerId,
        conversationId: entry.conversationId,
        sellerName: entry.sellerName,
        peerName: sellerPeerName(entry),
      },
    });
  const impersonateFor = (row: SupportInboxRow) =>
    canImpersonate && row.user_id && row.user_id !== me?.user_id
      ? () =>
          confirmImpersonation({
            adminUserId: me?.user_id ?? '',
            adminEmail: me?.email ?? null,
            targetUserId: row.user_id,
            targetUsername: row.username,
          })
      : undefined;

  const channelTabs: {
    key: string;
    label: string;
    count?: number;
    icon?: ComponentProps<typeof Ionicons>['name'];
  }[] = [
    ...(seeFastcoin
      ? [
          {
            key: 'fastcoin',
            label: 'Fastcoin',
            icon: 'flash-outline' as const,
            count: fastcoinTotals.unread,
          },
        ]
      : []),
    ...(seeOfficial
      ? [
          {
            key: 'official',
            label: SUPPORT_CHANNELS.official.label,
            icon: SUPPORT_CHANNELS.official.icon,
            count: stats.data?.waiting_threads ?? 0,
          },
        ]
      : []),
    ...(seeTickets
      ? [
          {
            key: 'ticket',
            label: SUPPORT_CHANNELS.ticket.label,
            icon: SUPPORT_CHANNELS.ticket.icon,
            count: stats.data?.tickets_waiting ?? 0,
          },
        ]
      : []),
    {
      key: 'users',
      label: SUPPORT_CHANNELS.users.label,
      icon: SUPPORT_CHANNELS.users.icon,
    },
  ];

  const pickChannel = (next: string) => {
    if (next === channel) return;
    setChannel(next as SupportChannelKey);
    setSearch('');
    setOffset(0);
  };

  // Talep durumu ile kapsam çelişmesin: çözülen/kapanan bir durum seçilince
  // "cevap bekleyen" kapsamı boş liste verirdi; kapsam "Tümü"ne geçer.
  const changeStatus = (value: string) => {
    setStatus(value);
    setOffset(0);
    if (ticketScope === 'attention' && (value === 'resolved' || value === 'closed')) {
      setTicketScope('all');
    }
  };
  const changeTicketScope = (value: string) => {
    setTicketScope(value);
    setOffset(0);
    if (value === 'attention' && (status === 'resolved' || status === 'closed')) {
      setStatus('');
    }
  };

  const renderThreadList = (threadChannel: SupportThreadKind) => {
    const empty = emptyCopy(threadChannel, scope, term.length >= 2);
    return (
      <>
        {inbox.loading && rows.length === 0 ? (
          <LoadingBlock
            label={threadChannel === 'ticket' ? 'Talepler yükleniyor…' : 'Sohbetler yükleniyor…'}
          />
        ) : null}
        {inbox.error && rows.length === 0 ? (
          <ErrorBlock message={inbox.error} onRetry={inbox.reload} />
        ) : null}
        {!inbox.loading &&
        !inbox.error &&
        rows.length === 0 &&
        engagedRows.length === 0 &&
        !(scope === 'attention' && engaged.loading) ? (
          <EmptyBlock title={empty.title} hint={empty.hint} />
        ) : null}

        {rows.length > 0 ? (
          <View>
            {rows.map((row) =>
              threadChannel === 'ticket' ? (
                <TicketRow
                  key={`ticket:${row.id}`}
                  row={row}
                  onOpen={() => openTarget('ticket', row.id)}
                  onImpersonate={impersonateFor(row)}
                />
              ) : (
                <OfficialChatRow
                  key={`official:${row.id}`}
                  row={row}
                  onOpen={() => openTarget('official', row.id)}
                  onImpersonate={impersonateFor(row)}
                />
              )
            )}
          </View>
        ) : null}

        {scope === 'attention' && engaged.error ? (
          <ErrorBlock message={engaged.error} onRetry={engaged.reload} />
        ) : null}

        {scope === 'attention' && engagedRows.length > 0 ? (
          <View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
                marginTop: rows.length > 0 ? spacing.md : 0,
                marginBottom: 2,
              }}
            >
              <AppText variant="heading">Görüşülenler</AppText>
              <AppText variant="small" color={colors.muted}>
                {fmtNumber(engagedTotal)} {threadChannel === 'ticket' ? 'talep' : 'konuşma'}
              </AppText>
            </View>
            <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.xs }}>
              {threadChannel === 'ticket'
                ? 'Yanıtladığınız talepler burada kalır; cevap bekleyenlerle karışmaz.'
                : 'Yanıtladığınız sohbetler burada kalır; yanıt bekleyenlerle karışmaz.'}
            </AppText>
            {engagedRows.map((row) =>
              threadChannel === 'ticket' ? (
                <TicketRow
                  key={`engaged:ticket:${row.id}`}
                  row={row}
                  onOpen={() => openTarget('ticket', row.id)}
                  onImpersonate={impersonateFor(row)}
                />
              ) : (
                <OfficialChatRow
                  key={`engaged:official:${row.id}`}
                  row={row}
                  onOpen={() => openTarget('official', row.id)}
                  onImpersonate={impersonateFor(row)}
                />
              )
            )}
            {engagedTotal > engagedRows.length ? (
              <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.sm }}>
                Tümü için “Yanıtlanan” sekmesine geçin.
              </AppText>
            ) : null}
          </View>
        ) : null}

        {rows.length > 0 || engagedRows.length > 0 ? (
          <SectionCard>
            {rows.length > 0 ? (
              <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
            ) : null}
            <AppText variant="small" color={colors.muted}>
              {footnote(threadChannel, scope)}
            </AppText>
          </SectionCard>
        ) : null}
      </>
    );
  };

  return (
    <AdminPage>
      <AdminHeader
        title="Destek"
        subtitle="Sohbetler, destek talepleri ve Fastcoin ayrı kanallarda"
        fallbackHref="/(tabs)/messages"
        right={
          seeOfficial ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toplu mesaj"
              hitSlop={8}
              onPress={() => router.push('/admin/official/broadcast')}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="megaphone-outline" size={19} color={colors.text} />
            </Pressable>
          ) : null
        }
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Gelen Fastcoin mesajı, sekmelerin üstünde uyarı olarak durur; dokununca
            Fastcoin kanalına geçer. Sayaç arka planda periyodik tazelenir. */}
        {seeFastcoin && fastcoinTotals.unread > 0 && channel !== 'fastcoin' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Fastcoin'de ${fmtNumber(fastcoinTotals.unread)} okunmamış mesaj; sekmeye git`}
            onPress={() => pickChannel('fastcoin')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              backgroundColor: colors.accentSoft,
              borderRadius: radius.lg,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
            }}
          >
            <Ionicons name="flash" size={16} color={colors.accent} />
            <AppText variant="caption" color={colors.accent} style={{ flex: 1, fontWeight: '700' }}>
              Fastcoin · {fmtNumber(fastcoinTotals.unread)} okunmamış mesaj
            </AppText>
            <AppText variant="caption" color={colors.accent}>
              Yanıtla
            </AppText>
            <Ionicons name="chevron-forward" size={15} color={colors.accent} />
          </Pressable>
        ) : null}

        <TabsBar tabs={channelTabs} value={channel} onChange={pickChannel} />

        {channel === 'official' ? (
          <View style={{ gap: spacing.md }}>
            <SupportChannelBanner channel="official" />
            {stats.data ? (
              <StatGrid>
                <StatTile
                  label="Yanıt bekleyen"
                  value={fmtNumber(stats.data.waiting_threads)}
                  hint="sohbet"
                  tone={stats.data.waiting_threads > 0 ? 'danger' : 'default'}
                />
                <StatTile
                  label="Okunmamış"
                  value={fmtNumber(stats.data.unread)}
                  hint={`${fmtNumber(stats.data.threads)} sohbet · ${fmtNumber(stats.data.inbound)} kullanıcı mesajı`}
                  tone={stats.data.unread > 0 ? 'accent' : 'default'}
                />
              </StatGrid>
            ) : null}
            <TabsBar
              tabs={OFFICIAL_SCOPES}
              value={officialScope}
              onChange={(key) => {
                setOfficialScope(key);
                setOffset(0);
              }}
            />
            <SearchField
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              placeholder="Kullanıcı adı, ad veya soyad ara"
            />
            {renderThreadList('official')}
          </View>
        ) : null}

        {channel === 'ticket' ? (
          <View style={{ gap: spacing.md }}>
            <SupportChannelBanner channel="ticket" />
            {stats.data ? (
              <StatGrid>
                <StatTile
                  label="Cevap bekleyen"
                  value={fmtNumber(stats.data.tickets_waiting ?? 0)}
                  hint="talep"
                  tone={(stats.data.tickets_waiting ?? 0) > 0 ? 'danger' : 'default'}
                />
                <StatTile
                  label="Açık talep"
                  value={fmtNumber(stats.data.tickets_active ?? 0)}
                  hint={`${fmtNumber(stats.data.tickets_open ?? 0)} yeni · ${fmtNumber(stats.data.tickets ?? 0)} toplam`}
                />
              </StatGrid>
            ) : null}
            <TabsBar tabs={TICKET_SCOPES} value={ticketScope} onChange={changeTicketScope} />
            <ChipBar
              options={[{ value: '', label: 'Tüm durumlar' }, ...TICKET_STATUS_OPTIONS]}
              value={status}
              onChange={changeStatus}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label={mine ? 'Sadece bana atananlar' : 'Tüm yöneticiler'}
                icon={mine ? 'checkbox-outline' : 'square-outline'}
                tone={mine ? 'accent' : 'neutral'}
                onPress={() => {
                  setMine((value) => !value);
                  setOffset(0);
                }}
              />
            </View>
            <SearchField
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              placeholder="Konu, kullanıcı adı veya talep kimliği ara"
            />
            {renderThreadList('ticket')}
          </View>
        ) : null}

        {channel === 'users' ? (
          <View style={{ gap: spacing.md }}>
            <SupportChannelBanner channel="users" />
            <SearchField
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              placeholder="Ad, kullanıcı adı ara"
            />
            <SupportUsersPanel search={search} onOpenThread={openTarget} />
          </View>
        ) : null}

        {channel === 'fastcoin' ? (
          <View style={{ gap: spacing.md }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.md,
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.md,
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: radius.full,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="flash" size={19} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                  Fastcoin · Yetkili satıcı
                </AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  Kullanıcıların Fastcoin hesabına yazdığı sohbetler. Yanıt satıcı hesabından
                  gider; sipariş onayı ve coin yükleme web panelindeki Siparişler sekmesinde
                  yapılır.
                </AppText>
              </View>
            </View>

            <StatGrid>
              <StatTile
                label="Okunmamış"
                value={fmtNumber(fastcoinTotals.unread)}
                hint="mesaj"
                tone={fastcoinTotals.unread > 0 ? 'danger' : 'default'}
              />
              <StatTile
                label="Açık sipariş"
                value={fmtNumber(fastcoinTotals.openOrders)}
                hint="onay bekliyor"
                tone={fastcoinTotals.openOrders > 0 ? 'accent' : 'default'}
              />
            </StatGrid>

            <TabsBar
              tabs={FASTCOIN_SCOPES}
              value={fastcoinScope}
              onChange={(key) => setFastcoinScope(key as SellerInboxScope)}
            />

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label="Yenile"
                icon="refresh-outline"
                tone="neutral"
                onPress={refresh}
              />
            </View>

            <SearchField
              value={search}
              onChangeText={setSearch}
              placeholder="Kullanıcı adı, ad veya soyad ara"
            />

            {fastcoin.loading && fastcoin.sellers.length === 0 ? (
              <LoadingBlock label="Fastcoin erişimi yükleniyor…" />
            ) : null}
            {!fastcoin.loading && fastcoin.sellers.length === 0 ? (
              <EmptyBlock
                title="Fastcoin ekibinde değilsiniz"
                hint="Satıcı ekibine eklenen hesaplar Fastcoin sohbetlerini burada görür ve yanıtlar."
              />
            ) : null}

            {fastcoin.sellers.length > 0 &&
            fastcoinFeed.loading &&
            fastcoinFeed.items.length === 0 ? (
              <LoadingBlock label="Fastcoin sohbetleri yükleniyor…" />
            ) : null}
            {fastcoin.sellers.length > 0 &&
            fastcoinFeed.error &&
            fastcoinFeed.items.length === 0 ? (
              <ErrorBlock
                message={fastcoinFeed.error}
                onRetry={() => void fastcoinFeed.reload()}
              />
            ) : null}
            {fastcoin.sellers.length > 0 &&
            !fastcoinFeed.loading &&
            !fastcoinFeed.error &&
            fastcoinFeed.items.length === 0 ? (
              <EmptyBlock
                title={term ? 'Arama eşleşmedi' : 'Fastcoin mesajı yok'}
                hint={
                  term
                    ? 'Farklı bir ad veya kullanıcı adı deneyin.'
                    : 'Kullanıcılar Fastcoin hesabına yazdığında sohbetler burada görünür.'
                }
              />
            ) : null}

            {fastcoinFeed.items.length > 0 ? (
              <SectionCard>
                {fastcoinFeed.items.map((entry, index) => (
                  <FastcoinInboxRow
                    key={`${entry.sellerId}:${entry.conversationId}`}
                    entry={entry}
                    onPress={openFastcoinEntry}
                    showSeller={fastcoin.sellers.length > 1}
                    last={index === fastcoinFeed.items.length - 1}
                  />
                ))}
                {fastcoinFeed.hasMore ? (
                  <View style={{ paddingTop: spacing.md }}>
                    <ActionPill
                      label="Daha fazla yükle"
                      icon="chevron-down-outline"
                      onPress={() => void fastcoinFeed.loadMore()}
                    />
                  </View>
                ) : null}
                <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.sm }}>
                  Sohbeti açtığınızda mesajlar okundu sayılır; yanıt Fastcoin satıcı hesabından
                  gider. Bu ekran siparişi onaylamaz, yalnızca yazışmayı yönetir.
                </AppText>
              </SectionCard>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
