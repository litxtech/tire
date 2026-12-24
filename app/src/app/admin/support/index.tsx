import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  type SupportInboxRow,
  type SupportInboxStats,
} from '@/features/admin/api';
import { TICKET_STATUS_OPTIONS, ticketCategory, ticketStatus } from '@/features/admin/labels';
import { fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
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
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const LIMIT = 25;

/**
 * Uygulamadaki sohbet listesiyle aynı satır dili: büyük künye + çevrimiçi
 * noktası, kalın ad, tek satır önizleme, sağda saat. Rozetler yalnızca
 * yöneticinin karar vermesi gereken bilgiyi taşır.
 */
function InboxRow({
  row,
  showKind,
  onOpen,
}: {
  row: SupportInboxRow;
  showKind: boolean;
  onOpen: () => void;
}) {
  const isTicket = row.kind === 'ticket';
  const name = [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—';
  const title = isTicket && row.subject ? row.subject : name;
  const st = isTicket ? ticketStatus(row.ticket_status) : null;
  const cat = isTicket ? ticketCategory(row.category) : null;
  const unread = !isTicket && row.unread_count > 0;
  const bold = unread || row.waiting;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isTicket ? `${name} destek talebi` : `${name} Sigo sohbeti`}
      onPress={onOpen}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: pressed ? colors.surface : 'transparent',
      })}
    >
      <View>
        <Avatar uri={row.avatar_url} name={name} userId={row.user_id} size={52} />
        {row.is_online ? (
          <View
            style={{
              position: 'absolute',
              right: -1,
              bottom: -1,
              width: 14,
              height: 14,
              borderRadius: radius.full,
              backgroundColor: colors.success,
              borderWidth: 2,
              borderColor: colors.background,
            }}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText
            variant="body"
            numberOfLines={1}
            style={{ fontWeight: bold ? '700' : '600', flexShrink: 1 }}
          >
            {title}
          </AppText>
          {row.is_vip ? <StatusBadge label="VIP" tone="accent" /> : null}
          <View style={{ flex: 1 }} />
          <AppText variant="small" color={unread ? colors.accent : colors.muted}>
            {fmtRelative(row.last_inbound_at ?? row.last_message_at)}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText
            variant="caption"
            color={unread ? colors.textSecondary : colors.muted}
            numberOfLines={1}
            style={{ flex: 1, fontWeight: unread ? '600' : '400' }}
          >
            {row.last_preview || '—'}
          </AppText>
          {unread ? <StatusBadge label={fmtNumber(row.unread_count)} tone="danger" /> : null}
        </View>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}
        >
          {showKind ? (
            <StatusBadge label={isTicket ? 'Talep' : '@sigo'} tone={isTicket ? 'accent' : 'neutral'} />
          ) : null}
          {st ? <StatusBadge label={st.label} tone={st.tone} /> : null}
          {cat ? <StatusBadge label={cat.label} tone={cat.tone} /> : null}
          {row.waiting ? (
            <StatusBadge label="yanıt bekliyor" tone="warning" />
          ) : isTicket ? null : row.inbound_count > 0 ? (
            <StatusBadge label="yanıtlandı" tone="success" />
          ) : (
            <StatusBadge label="kullanıcı yazmadı" tone="neutral" />
          )}
          {row.priority ? <StatusBadge label="öncelikli" tone="warning" /> : null}
          <AppText variant="small" color={colors.muted}>
            @{row.username ?? '—'}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const KINDS = [
  { key: 'all', label: 'Hepsi' },
  { key: 'official', label: 'Sigo mesajları' },
  { key: 'ticket', label: 'Talepler' },
];

const SCOPES = [
  { key: 'attention', label: 'Yanıt bekleyen' },
  { key: 'unread', label: 'Okunmamış' },
  { key: 'answered', label: 'Yanıtlanan' },
  { key: 'all', label: 'Tümü' },
];

/**
 * Destek = tek gelen kutusu: @sigo resmî hesabına yazılan sohbetler ve
 * uygulama içi destek talepleri aynı listede. Sohbet balon olarak açılır,
 * yanıt normal mesaj gibi karşı tarafa gider (20270228710000).
 */
export default function AdminSupportInboxScreen() {
  const { has } = useAdmin();
  const seeOfficial = has('official_messages.view');
  const seeTickets = has('support.view');

  const [kind, setKind] = useState(seeTickets ? 'all' : 'official');
  const [scope, setScope] = useState('attention');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const term = useDebouncedValue(search.trim());

  const stats = useAdminQuery(
    useCallback(() => adminRpc<SupportInboxStats>('admin_support_inbox_stats'), [])
  );
  const inbox = useAdminQuery(
    useCallback(
      () =>
        adminRpc<SupportInboxRow[]>('admin_support_inbox', {
          p_kind: kind,
          p_scope: scope,
          p_ticket_status: seeTickets && status ? status : null,
          p_assigned_to_me: seeTickets && mine,
          p_search: term.length >= 2 ? term : null,
          p_limit: LIMIT,
          p_offset: offset,
        }),
      [kind, scope, status, mine, term, offset, seeTickets]
    )
  );

  const refresh = useCallback(() => {
    stats.reload();
    inbox.reload();
  }, [stats, inbox]);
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

  // Filtre değişince sayfa başa döner; her değişim kendi işleyicisinde yapar.
  if (!seeOfficial && !seeTickets) {
    return (
      <AdminPage>
        <AdminHeader title="Destek" />
        <InfoBanner>
          Bu ekran support.view veya official_messages.view yetkisi gerektirir. Yönetici
          rolünüzde bu yetkilerden hiçbiri tanımlı değil.
        </InfoBanner>
      </AdminPage>
    );
  }

  const rows = inbox.data ?? [];
  const total = rows[0]?.total ?? 0;
  const waitingCount = stats.data
    ? (seeOfficial ? stats.data.waiting_threads : 0) +
      (seeTickets ? (stats.data.tickets_waiting ?? 0) : 0)
    : 0;

  return (
    <AdminPage>
      <AdminHeader
        title="Destek"
        subtitle="@sigo mesajları ve destek talepleri"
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
        {stats.data ? (
          <StatGrid>
            {seeOfficial ? (
              <>
                <StatTile label="Sigo sohbeti" value={fmtNumber(stats.data.threads)} hint="konuşma" />
                <StatTile
                  label="Okunmamış"
                  value={fmtNumber(stats.data.unread)}
                  tone={stats.data.unread > 0 ? 'accent' : 'default'}
                  hint="balon"
                />
              </>
            ) : null}
            {seeTickets ? (
              <StatTile
                label="Talep"
                value={fmtNumber(stats.data.tickets ?? 0)}
                hint={`${fmtNumber(stats.data.tickets_open ?? 0)} yeni`}
              />
            ) : null}
            <StatTile
              label="Yanıt bekleyen"
              value={fmtNumber(waitingCount)}
              tone={waitingCount > 0 ? 'danger' : 'default'}
              hint="konuşma"
            />
          </StatGrid>
        ) : null}

        <TabsBar
          tabs={KINDS.filter((tab) => {
            if (tab.key === 'official') return seeOfficial;
            if (tab.key === 'ticket') return seeTickets;
            return seeOfficial && seeTickets;
          })}
          value={kind}
          onChange={(key) => {
            setKind(key);
            setOffset(0);
            if (key === 'official') {
              setStatus('');
              setMine(false);
            }
          }}
        />
        <TabsBar
          tabs={SCOPES}
          value={scope}
          onChange={(key) => {
            setScope(key);
            setOffset(0);
          }}
        />
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı, ad, konu veya kimlik"
        />

        {kind !== 'official' && seeTickets ? (
          <View style={{ gap: spacing.sm }}>
            <ChipBar
              options={[{ value: '', label: 'Tüm durumlar' }, ...TICKET_STATUS_OPTIONS]}
              value={status}
              onChange={(value) => {
                setStatus(value);
                setOffset(0);
              }}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label={mine ? 'Bana atananlar' : 'Tüm yöneticiler'}
                icon={mine ? 'person-outline' : 'people-outline'}
                tone={mine ? 'accent' : 'neutral'}
                onPress={() => {
                  setMine((value) => !value);
                  setOffset(0);
                }}
              />
            </View>
          </View>
        ) : null}

        {inbox.loading && rows.length === 0 ? <LoadingBlock label="Gelen kutusu yükleniyor…" /> : null}
        {inbox.error && rows.length === 0 ? (
          <ErrorBlock message={inbox.error} onRetry={inbox.reload} />
        ) : null}
        {!inbox.loading && !inbox.error && rows.length === 0 ? (
          <EmptyBlock
            title="Bu görünümde kayıt yok"
            hint={
              scope === 'attention'
                ? 'Yanıt bekleyen sohbet ya da talep yok. "Tümü" sekmesinden geçmiş yazışmalara bakabilirsiniz.'
                : 'Filtreleri değiştirip tekrar deneyin.'
            }
          />
        ) : null}

        {rows.length > 0 ? (
          <View>
            {rows.map((row) => (
              <InboxRow
                key={`${row.kind}:${row.id}`}
                row={row}
                showKind={kind === 'all'}
                onOpen={() =>
                  router.push(
                    row.kind === 'ticket'
                      ? `/admin/support/ticket?ticket=${row.id}`
                      : `/admin/support/official?conversation=${row.id}`
                  )
                }
              />
            ))}
          </View>
        ) : null}

        {rows.length > 0 ? (
          <SectionCard>
            <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
            <AppText variant="small" color={colors.muted}>
              Sohbeti açtığınızda balonlar okundu işaretlenir; taleplerde okunmamış sayısı yoktur,
              “cevap bekliyor” son mesajın kimden geldiğini gösterir.
            </AppText>
          </SectionCard>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
