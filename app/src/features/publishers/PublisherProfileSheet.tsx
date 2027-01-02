import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import {
  adminChatConversations,
  adminErrorMessage,
  adminRpc,
  type AdminChatListResponse,
  type AdminChatRow,
  type AdminMe,
} from '@/features/admin/api';
import {
  downloadRecordingLink,
  openRecordingLink,
  recordingFailureText,
  recordingFileName,
  requestRecordingLink,
  type UserCallRow,
  type UserCallsResponse,
} from '@/features/admin/callRecordings';
import type { MediaRow, PersonView } from '@/features/admin/command/types';
import { fmtNumber } from '@/features/admin/format';
import {
  accountStatus,
  callStatus,
  recordingStatus,
  type Tone,
} from '@/features/admin/labels';
import { GIFT_BY_ID, GIFT_NAME_KEYS } from '@/features/gifts/catalog';
import { useI18n } from '@/i18n';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import {
  adminPersonCallRecordings,
  adminPersonSocial,
} from './api';
import {
  accountStatusLabel,
  deviceLabel,
  minutes,
  pct,
  reputationPct,
  shortDateTime,
  usd,
  usdMinor,
  withdrawalStatusLabel,
} from './format';
import type {
  PersonSocialResponse,
  PublisherGroupMember,
  SocialBlockRow,
  SocialFriendRow,
  SocialRatingRow,
} from './types';

export interface PublisherProfileTarget {
  userId: string;
  name?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}

interface PublisherProfileSheetProps {
  visible: boolean;
  target: PublisherProfileTarget | null;
  adminMe: AdminMe | null;
  /** Gruptaki canlı üye özeti (bugünkü kazanç, aktif çağrı, cihaz...). */
  member?: PublisherGroupMember | null;
  onClose: () => void;
  /** Yönetici işlemleri panelini açmak için (panel ekran kökünde çizilir). */
  onOpenAdminActions?: (target: PublisherProfileTarget) => void;
}

type TabKey = 'summary' | 'finance' | 'calls' | 'messages' | 'media' | 'security';
type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: 'summary', label: 'Özet', icon: 'person-outline' },
  { key: 'finance', label: 'Finans', icon: 'wallet-outline' },
  { key: 'calls', label: 'Aramalar', icon: 'call-outline' },
  { key: 'messages', label: 'Mesajlar', icon: 'chatbubbles-outline' },
  { key: 'media', label: 'Medya', icon: 'images-outline' },
  { key: 'security', label: 'Güvenlik', icon: 'shield-checkmark-outline' },
];

const TONE: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.surfaceStrong, fg: colors.textSecondary },
  accent: { bg: colors.accentSoft, fg: colors.accent },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
};

function isSuper(me: AdminMe | null): boolean {
  return Boolean(me && me.role === 'super_admin');
}

function can(me: AdminMe | null, permission: string): boolean {
  return Boolean(me && (isSuper(me) || me.permissions.includes(permission)));
}

function durationText(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(Number(seconds ?? 0)));
  if (total < 60) return `${total} sn`;
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return rem > 0 ? `${mins} dk ${rem} sn` : `${mins} dk`;
}

function personFullName(first: string | null, last: string | null, username: string | null): string {
  const full = [first, last].filter(Boolean).join(' ').trim();
  if (full) return full;
  return username ? `@${username}` : 'Kullanıcı';
}

function conversationTitle(row: AdminChatRow): string {
  const title = row.title?.trim();
  if (title) return title;
  const names = row.participants
    .map((p) => personFullName(p.first_name, p.last_name, p.username))
    .filter((value, index, all) => value !== 'Kullanıcı' && all.indexOf(value) === index)
    .slice(0, 3);
  if (names.length > 0) return names.join(', ');
  return row.kind === 'direct' ? 'Bire bir sohbet' : 'Grup sohbeti';
}

function conversationKindLabel(kind: string): string {
  if (kind === 'direct') return 'DM';
  if (kind === 'group') return 'Grup';
  if (kind === 'agency') return 'Ajans';
  return kind;
}

/**
 * Sigo Yayıncılar grubunda bir üyeye dokununca açılan Telegram tarzı kişi kartı.
 *
 * Altı sekmede grubu terk etmeden yöneticinin ihtiyaç duyduğu her şey durur:
 * özet + grup bilgisi, finans (cüzdan, kazanç, çekimler, hediyeler, hareketler),
 * aramalar + görüşme kayıtları, sohbetler, paylaşılan medya ve güvenlik
 * (cihaz, oturumlar, engeller, arkadaşlar, değerlendirmeler).
 */
export function PublisherProfileSheet({
  visible,
  target,
  adminMe,
  member,
  onClose,
  onOpenAdminActions,
}: PublisherProfileSheetProps) {
  const targetId = target?.userId ?? null;
  if (!visible || !target || !targetId) return null;
  return (
    <PublisherProfileSheetInner
      key={targetId}
      target={target}
      targetId={targetId}
      adminMe={adminMe}
      member={member ?? null}
      onClose={onClose}
      onOpenAdminActions={onOpenAdminActions}
    />
  );
}

function PublisherProfileSheetInner({
  target,
  targetId,
  adminMe,
  member,
  onClose,
  onOpenAdminActions,
}: {
  target: PublisherProfileTarget;
  targetId: string;
  adminMe: AdminMe | null;
  member: PublisherGroupMember | null;
  onClose: () => void;
  onOpenAdminActions?: (target: PublisherProfileTarget) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();

  const canUsersView = can(adminMe, 'users.view');
  const canChatsView = can(adminMe, 'chats.view');
  const canRecordings = can(adminMe, 'calls.recordings.manage');

  const [tab, setTab] = useState<TabKey>('summary');
  const [person, setPerson] = useState<PersonView | null>(null);
  const [social, setSocial] = useState<PersonSocialResponse | null>(null);
  const [recordings, setRecordings] = useState<UserCallsResponse | null>(null);
  const [convos, setConvos] = useState<AdminChatListResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [openingRecordingId, setOpeningRecordingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const displayName =
    member?.name?.trim() ||
    person?.name?.trim() ||
    target.name?.trim() ||
    (target.username ? `@${target.username}` : null) ||
    'Kullanıcı';
  const avatarUrl = member?.avatar_url ?? person?.avatar ?? target.avatarUrl ?? null;
  const username = member?.username ?? person?.username ?? target.username ?? null;

  // Yükleme durumu türetilir: istek anahtarı tamamlanmadan "yükleniyor" sayılır.
  // Hedef kişi değişince bileşen `key` ile yeniden kurulur; eski kişinin verisi kalmaz.
  const requestKey = `${targetId}:${reloadToken}`;
  const loading = canUsersView && loadedKey !== requestKey;

  useEffect(() => {
    if (!canUsersView) return undefined;
    const key = `${targetId}:${reloadToken}`;
    let alive = true;
    const jobs: Promise<unknown>[] = [
      adminRpc<PersonView>('admin_person_view', { p_user_id: targetId }).then((res) => {
        if (alive) setPerson(res);
        return res;
      }),
      adminPersonSocial(targetId)
        .then((res) => {
          if (alive) setSocial(res);
          return res;
        })
        .catch(() => null),
    ];
    if (canRecordings) {
      jobs.push(
        adminPersonCallRecordings(targetId, 20)
          .then((res) => {
            if (alive) setRecordings(res);
            return res;
          })
          .catch(() => {
            if (alive) setRecordings(null);
            return null;
          })
      );
    }
    if (canChatsView) {
      jobs.push(
        adminChatConversations({ userId: targetId, limit: 25 })
          .then((res) => {
            if (alive) setConvos(res);
            return res;
          })
          .catch(() => {
            if (alive) setConvos(null);
            return null;
          })
      );
    }
    Promise.allSettled(jobs).then((results) => {
      if (!alive) return;
      const first = results[0];
      if (first && first.status === 'rejected') setError(adminErrorMessage(first.reason));
      else setError(null);
      setLoadedKey(key);
    });
    return () => {
      alive = false;
    };
  }, [targetId, reloadToken, canUsersView, canChatsView, canRecordings]);

  const reload = () => setReloadToken((value) => value + 1);

  const leaveAndNavigate = (href: Href) => {
    onClose();
    router.push(href);
  };

  const openAdminFile = () => leaveAndNavigate(`/admin/person/${targetId}` as Href);
  const openPersonFile = (userId: string) => leaveAndNavigate(`/admin/person/${userId}` as Href);
  const openConversation = (conversationId: string) =>
    leaveAndNavigate(`/admin/chats/${conversationId}` as Href);
  const openAllChats = () =>
    leaveAndNavigate({ pathname: '/admin/chats', params: { user: targetId } } as Href);

  const handleRecording = async (row: UserCallRow, download: boolean) => {
    if (!row.recording_id || openingRecordingId) return;
    setOpeningRecordingId(row.recording_id);
    setActionError(null);
    try {
      const link = await requestRecordingLink(row.recording_id, download);
      if (download) await downloadRecordingLink(link, recordingFileName(row.call_id));
      else await openRecordingLink(link);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Kayıt bağlantısı alınamadı.');
    } finally {
      setOpeningRecordingId(null);
    }
  };

  const giftName = (giftId: string): string => {
    const def = GIFT_BY_ID[giftId];
    if (!def) return giftId;
    try {
      return t(GIFT_NAME_KEYS[def.id]);
    } catch {
      return giftId;
    }
  };

  const money = person?.money ?? null;
  const earnings = money?.earnings ?? null;
  const wallet = money?.wallet ?? null;
  const rep = social?.reputation ?? null;

  const quickStats: { label: string; value: string; hint?: string; tone?: Tone }[] = [
    {
      label: 'Bugün kazandığı',
      value: member ? usdMinor(member.today_minor) : '—',
      hint: member ? `${member.today_calls} arama · ${minutes(member.today_minutes)}` : undefined,
      tone: 'accent',
    },
    {
      label: 'Toplam süre',
      value: member ? minutes(member.total_minutes) : '—',
      hint: member?.last_call_at ? `Son: ${shortDateTime(member.last_call_at)}` : undefined,
    },
    {
      label: 'Son 30 gün',
      value: member ? minutes(member.minutes_30d) : '—',
      hint: member ? `${member.calls_30d} arama · yanıt ${pct(member.answer_rate_30d)}` : undefined,
    },
    {
      label: 'Kullanılabilir kazanç',
      value: usd(member?.earnings.available_usd ?? earnings?.available_usd),
      hint: member ? `Bekleyen ${usd(member.earnings.pending_usd)}` : undefined,
      tone: 'success',
    },
    {
      label: 'Cüzdan',
      value: member
        ? `${fmtNumber(member.wallet_coins)} coin`
        : wallet
          ? `${fmtNumber(wallet.total)} coin`
          : '—',
      hint: member ? `Çekilen ${usd(member.earnings.withdrawn_usd)}` : undefined,
    },
    {
      label: 'İtibar',
      value: reputationPct(member?.reputation.score ?? rep?.score),
      hint: `${member?.reputation.ratings_count ?? rep?.ratings_count ?? 0} değerlendirme`,
      tone: 'warning',
    },
    {
      label: 'Arkadaş',
      value: String(member?.friends_count ?? social?.friends.accepted_count ?? '—'),
      hint: social ? `${social.friends.pending_incoming} gelen istek` : undefined,
    },
    {
      label: 'Engel',
      value: String(member?.blocked_count ?? social?.blocks.blocked_count ?? '—'),
      hint: social ? `${social.blocks.blocked_by_count} kişi engellemiş` : undefined,
    },
  ];

  const renderPersonLine = (
    p: { user_id?: string; name: string | null; username: string | null; avatar_url: string | null },
    right?: ReactNode,
    sub?: string,
    onPressId?: string
  ) => {
    const content = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar uri={p.avatar_url ?? null} name={p.name ?? p.username ?? 'Kullanıcı'} size={30} userId={p.user_id} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
            {p.name ?? (p.username ? `@${p.username}` : 'Kullanıcı')}
          </AppText>
          {sub ?? (p.username ? `@${p.username}` : null) ? (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {sub ?? `@${p.username}`}
            </AppText>
          ) : null}
        </View>
        {right ?? null}
      </View>
    );
    if (!onPressId) return content;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => openPersonFile(onPressId)}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
      >
        {content}
      </Pressable>
    );
  };

  const renderBlockUser = (row: SocialBlockRow) =>
    renderPersonLine(
      row,
      <AppText variant="small" color={colors.muted}>
        {shortDateTime(row.created_at)}
      </AppText>,
      undefined,
      row.user_id
    );

  const renderFriend = (row: SocialFriendRow) => (
    <View key={row.friendship_id} style={{ gap: 2 }}>
      {renderPersonLine(
        row,
        row.online ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success }} />
            <AppText variant="small" color={colors.success}>
              Çevrimiçi
            </AppText>
          </View>
        ) : row.since ? (
          <AppText variant="small" color={colors.muted}>
            {shortDateTime(row.since)}
          </AppText>
        ) : null,
        undefined,
        row.user_id
      )}
    </View>
  );

  const renderRating = (row: SocialRatingRow, index: number) => {
    const tone: Tone = row.respect > 0 ? 'success' : row.respect < 0 ? 'danger' : 'neutral';
    const label = row.respect > 0 ? 'Saygılı' : row.respect < 0 ? 'Saygısız' : 'Nötr';
    return (
      <View key={`${row.rater_id}-${index}`} style={{ gap: 4 }}>
        {renderPersonLine(
          { ...row, user_id: row.rater_id },
          <Pill label={label} tone={tone} />,
          row.tags && row.tags.length > 0
            ? `${row.tags.join(', ')} · ${shortDateTime(row.created_at)}`
            : shortDateTime(row.created_at),
          row.rater_id
        )}
      </View>
    );
  };

  const renderSummary = () => (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {quickStats.map((stat) => (
          <View
            key={stat.label}
            style={{
              flexBasis: '47%',
              flexGrow: 1,
              borderRadius: radius.md,
              backgroundColor: colors.surface,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              gap: 2,
            }}
          >
            <AppText variant="small" color={colors.muted}>
              {stat.label}
            </AppText>
            <AppText
              variant="body"
              color={stat.tone ? TONE[stat.tone].fg : colors.text}
              style={{ fontWeight: '700' }}
              numberOfLines={1}
            >
              {stat.value}
            </AppText>
            {stat.hint ? (
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                {stat.hint}
              </AppText>
            ) : null}
          </View>
        ))}
      </View>

      {member ? (
        <Section title="Grup içi durum">
          <InfoRow label="Gruba katılım" value={shortDateTime(member.joined_at)} />
          <InfoRow
            label="Yayıncılık"
            value={
              member.is_publisher
                ? member.publisher_granted_at
                  ? `Yayıncı · ${shortDateTime(member.publisher_granted_at)}`
                  : 'Yayıncı'
                : 'Yayıncı değil'
            }
          />
          <InfoRow label="Dakika ücreti" value={`${fmtNumber(member.price_per_minute)} coin`} />
          <InfoRow
            label="Çevrimiçi durumu"
            value={
              member.online
                ? 'Şu an çevrimiçi'
                : member.last_seen_at
                  ? `Son görülme: ${shortDateTime(member.last_seen_at)}`
                  : 'Bilinmiyor'
            }
          />
          <InfoRow label="Cihaz / işletim sistemi" value={deviceLabel(member.device)} />
          <InfoRow
            label="Aktif çağrı"
            value={
              member.active_call
                ? member.active_call.status === 'accepted'
                  ? `${member.active_call.peer_name} ile görüşüyor`
                  : `${member.active_call.peer_name} aranıyor`
                : 'Şu an aramada değil'
            }
          />
          <InfoRow
            label="En çok görüştüğü"
            value={
              member.top_partner
                ? `${member.top_partner.name} · ${member.top_partner.calls} arama · ${minutes(member.top_partner.minutes)}`
                : 'Kayıt yok'
            }
          />
          <InfoRow label="Son arama" value={shortDateTime(member.last_call_at)} />
        </Section>
      ) : null}

      {person && person.identity.length > 0 ? (
        <Section title="Kimlik ve hesap">
          {person.identity.map((row, index) => (
            <InfoRow key={`${row.label}-${index}`} label={row.label} value={row.value ?? '—'} />
          ))}
        </Section>
      ) : null}

      {person && person.partners.length > 0 ? (
        <Section title="En çok görüştüğü kişiler">
          {person.partners.slice(0, 6).map((partner) => (
            <View key={partner.user_id} style={{ gap: 2 }}>
              {renderPersonLine(
                {
                  user_id: partner.user_id,
                  name: partner.name,
                  username: partner.username,
                  avatar_url: partner.avatar,
                },
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    {`${partner.calls} arama · ${minutes(partner.minutes)}`}
                  </AppText>
                  {partner.messages > 0 ? (
                    <AppText variant="small" color={colors.muted}>
                      {`${fmtNumber(partner.messages)} mesaj`}
                    </AppText>
                  ) : null}
                </View>,
                partner.last_call_at ? `Son arama: ${shortDateTime(partner.last_call_at)}` : undefined,
                partner.user_id
              )}
            </View>
          ))}
        </Section>
      ) : null}

      {rep && rep.ratings_count > 0 ? (
        <Section title="Değerlendirme özeti">
          <InfoRow label="Puan" value={`${reputationPct(rep.score)} · ${rep.ratings_count} oy`} />
          <InfoRow
            label="Dağılım"
            value={`${rep.respectful} saygılı · ${rep.neutral} nötr · ${rep.disrespectful} saygısız`}
          />
          {rep.tags
            ? Object.entries(rep.tags)
                .filter(([, count]) => count > 0)
                .slice(0, 8)
                .map(([tag, count]) => (
                  <InfoRow key={tag} label={tag} value={`${count} kez`} />
                ))
            : null}
        </Section>
      ) : null}

      {person && person.risk && (person.risk.score ?? 0) > 0 ? (
        <Section title="Risk özeti">
          <InfoRow label="Risk puanı" value={String(person.risk.score ?? '—')} />
          {person.risk.reasons && person.risk.reasons.length > 0 ? (
            <AppText variant="small" color={colors.textSecondary}>
              {person.risk.reasons.join(' · ')}
            </AppText>
          ) : null}
        </Section>
      ) : null}
    </View>
  );

  const renderFinance = () => (
    <View style={{ gap: spacing.md }}>
      {member?.last_withdrawal ? (
        <Section title="Son para çekimi">
          <InfoRow
            label="Tutar"
            value={usdMinor(member.last_withdrawal.amount_minor, member.last_withdrawal.currency)}
          />
          <InfoRow label="Durum" value={withdrawalStatusLabel(member.last_withdrawal.status)} />
          <InfoRow label="Talep" value={shortDateTime(member.last_withdrawal.at)} />
          <InfoRow label="Sonuç" value={shortDateTime(member.last_withdrawal.resolved_at)} />
        </Section>
      ) : null}

      {wallet ? (
        <Section title="Coin cüzdanı">
          <InfoRow label="Toplam bakiye" value={`${fmtNumber(wallet.total)} coin`} />
          <InfoRow label="Satın alınan" value={`${fmtNumber(wallet.purchased)} coin`} />
          <InfoRow label="Bonus" value={`${fmtNumber(wallet.bonus)} coin`} />
          <InfoRow label="Toplam harcanan" value={`${fmtNumber(wallet.lifetime_spent)} coin`} />
        </Section>
      ) : null}

      {earnings ? (
        <Section title="Kazanç cüzdanı">
          <InfoRow label="Kullanılabilir" value={usd(earnings.available_usd)} />
          <InfoRow label="Bekleyen" value={usd(earnings.pending_usd)} />
          <InfoRow label="İşlemde" value={usd(earnings.in_transaction_usd)} />
          <InfoRow label="Çekilen" value={usd(earnings.withdrawn_usd)} />
          <InfoRow label="Ömür boyu coin" value={fmtNumber(earnings.lifetime_coins)} />
        </Section>
      ) : null}

      {social && social.withdrawals.length > 0 ? (
        <Section title="Çekim talepleri">
          {social.withdrawals.map((row) => {
            const meta = withdrawalTone(row.status);
            return (
              <View
                key={row.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                  paddingVertical: 3,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="caption" style={{ fontWeight: '600' }}>
                    {usdMinor(row.amount_minor, row.currency)}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    {shortDateTime(row.requested_at)}
                    {row.resolved_at ? ` · ${shortDateTime(row.resolved_at)}` : ''}
                    {row.provider ? ` · ${row.provider}` : ''}
                  </AppText>
                  {row.failure_reason ? (
                    <AppText variant="small" color={colors.danger} numberOfLines={2}>
                      {row.failure_reason}
                    </AppText>
                  ) : null}
                </View>
                <Pill label={withdrawalStatusLabel(row.status)} tone={meta} />
              </View>
            );
          })}
        </Section>
      ) : null}

      {social ? (
        <Section title="Hediyeler">
          <InfoRow
            label="Aldığı hediyeler"
            value={`${social.gifts.received_count} adet · ${fmtNumber(social.gifts.received_coins)} coin`}
          />
          <InfoRow
            label="Gönderdiği hediyeler"
            value={`${social.gifts.sent_count} adet · ${fmtNumber(social.gifts.sent_coins)} coin`}
          />
          {social.gifts.received.slice(0, 4).map((gift) => (
            <InfoRow
              key={`recv-${gift.gift_id}`}
              label={`Aldı · ${giftName(gift.gift_id)}`}
              value={`${gift.qty} adet · ${fmtNumber(gift.coins)} coin`}
            />
          ))}
          {social.gifts.sent.slice(0, 4).map((gift) => (
            <InfoRow
              key={`sent-${gift.gift_id}`}
              label={`Verdi · ${giftName(gift.gift_id)}`}
              value={`${gift.qty} adet · ${fmtNumber(gift.coins)} coin`}
            />
          ))}
        </Section>
      ) : null}

      {money && money.moves.length > 0 ? (
        <Section title="Cüzdan hareketleri">
          {money.moves.slice(0, 30).map((move, index) => (
            <View
              key={`move-${index}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
                paddingVertical: 3,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="caption" numberOfLines={1}>
                  {move.type ?? 'Hareket'}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {shortDateTime(move.ts)}
                </AppText>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <AppText
                  variant="caption"
                  color={move.delta >= 0 ? colors.success : colors.danger}
                  style={{ fontWeight: '700' }}
                >
                  {`${move.delta > 0 ? '+' : ''}${fmtNumber(move.delta)} coin`}
                </AppText>
                {move.usd !== null && move.usd !== undefined ? (
                  <AppText variant="small" color={colors.muted}>
                    {usd(move.usd)}
                  </AppText>
                ) : null}
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {money && money.spend_by_kind.length > 0 ? (
        <Section title="Harcama dağılımı">
          {money.spend_by_kind.map((row, index) => (
            <InfoRow
              key={`spend-${row.type ?? index}`}
              label={`${row.type ?? 'Diğer'} · ${row.deals} işlem`}
              value={`${fmtNumber(row.coins)} coin${row.usd !== null && row.usd !== undefined ? ` · ${usd(row.usd)}` : ''}`}
            />
          ))}
        </Section>
      ) : null}

      {money && money.purchases.length > 0 ? (
        <Section title="Satın almalar">
          {money.purchases.slice(0, 12).map((row, index) => (
            <View
              key={`purchase-${index}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
                paddingVertical: 3,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="caption" numberOfLines={1}>
                  {row.package ?? `${fmtNumber(row.coins)} coin`}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {shortDateTime(row.ts)}
                  {row.status ? ` · ${row.status}` : ''}
                </AppText>
              </View>
              <AppText variant="caption" style={{ fontWeight: '600' }}>
                {usd(row.amount_usd ?? row.usd)}
              </AppText>
            </View>
          ))}
        </Section>
      ) : null}

      {!money && !social && !member ? <Empty text="Finans kaydı bulunamadı." /> : null}
    </View>
  );

  const renderCalls = () => {
    const recordingRows = (recordings?.rows ?? []).filter((row) => Boolean(row.recording_id));
    const callRows = person?.calls ?? [];
    return (
      <View style={{ gap: spacing.md }}>
        {actionError ? <Notice tone="error" message={actionError} /> : null}

        <Section title="Görüşme kayıtları">
          {!canRecordings ? (
            <Empty text="Kayıtları görmek için görüşme kaydı yetkisi (calls.recordings.manage) gerekir." />
          ) : recordingRows.length === 0 ? (
            <Empty text="Hazır görüşme kaydı yok." />
          ) : (
            recordingRows.map((row) => {
              const partner =
                row.user_role === 'caller' ? row.callee_username : row.caller_username;
              const rec = recordingStatus(row.recording_status);
              const canOpen = Boolean(
                row.recording_id && row.recording_status && row.recording_status !== 'failed'
              );
              const busy = openingRecordingId === row.recording_id;
              const failure =
                row.recording_status === 'failed'
                  ? recordingFailureText(row.recording_error)
                  : null;
              const durationSeconds =
                row.recording_duration_seconds ?? row.duration_seconds ?? 0;
              return (
                <View
                  key={row.call_id}
                  style={{
                    borderRadius: radius.md,
                    backgroundColor: colors.surface,
                    padding: spacing.sm,
                    gap: 6,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
                        {`@${partner}`}
                      </AppText>
                      <AppText variant="small" color={colors.muted} numberOfLines={1}>
                        {shortDateTime(row.recording_ready_at ?? row.ended_at ?? row.created_at)}
                        {durationSeconds > 0 ? ` · ${durationText(durationSeconds)}` : ''}
                      </AppText>
                    </View>
                    {canOpen ? null : <Pill label={rec.label} tone={rec.tone} />}
                  </View>
                  {failure ? (
                    <AppText variant="small" color={colors.danger}>
                      {failure}
                    </AppText>
                  ) : null}
                  {canOpen ? (
                    <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                      <SmallAction
                        icon="play-circle-outline"
                        label="Kaydı aç"
                        busy={busy}
                        onPress={() => void handleRecording(row, false)}
                      />
                      <SmallAction
                        icon="download-outline"
                        label="İndir"
                        busy={false}
                        disabled={busy}
                        onPress={() => void handleRecording(row, true)}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </Section>

        <Section title="Son aramalar">
          {callRows.length === 0 ? (
            <Empty text="Arama kaydı yok." />
          ) : (
            callRows.slice(0, 25).map((row, index) => {
              const meta = callStatus(row.status);
              const name = row.with ?? 'Silinmiş hesap';
              return (
                <View
                  key={`${row.ts ?? index}-${index}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                    paddingVertical: 3,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
                      {name}
                    </AppText>
                    <AppText variant="small" color={colors.muted} numberOfLines={1}>
                      {[row.direction, shortDateTime(row.ts), durationText(row.seconds)]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Pill label={meta.label} tone={meta.tone} />
                    {row.charged_usd !== null && row.charged_usd !== undefined && row.charged_usd > 0 ? (
                      <AppText variant="small" color={colors.muted}>
                        {usd(row.charged_usd)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </Section>
      </View>
    );
  };

  const renderMessages = () => {
    const rows = convos?.rows ?? [];
    return (
      <View style={{ gap: spacing.md }}>
        {!canChatsView ? (
          <Empty text="Sohbetleri görmek için sohbet denetimi yetkisi (chats.view) gerekir." />
        ) : rows.length === 0 ? (
          <Empty text="Bu kullanıcının sohbeti bulunamadı." />
        ) : (
          <Section title={`Sohbetler${convos ? ` (${convos.total})` : ''}`}>
            {rows.map((row) => (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                onPress={() => openConversation(row.id)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.sm,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <Avatar uri={row.avatar_url} name={conversationTitle(row)} size={34} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600', flexShrink: 1 }}>
                      {conversationTitle(row)}
                    </AppText>
                    <Pill label={conversationKindLabel(row.kind)} tone="neutral" />
                    {row.risk_hits > 0 ? (
                      <Pill label={`${row.risk_hits} risk`} tone="warning" />
                    ) : null}
                  </View>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {row.last_message_preview?.trim() || 'Mesaj yok'}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    {[
                      shortDateTime(row.last_message_at),
                      `${fmtNumber(row.message_count)} mesaj`,
                      row.member_count > 1 ? `${row.member_count} üye` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            ))}
            <Button
              label="Tüm sohbetlerini gör"
              variant="secondary"
              onPress={openAllChats}
              style={{ marginTop: spacing.xs }}
            />
          </Section>
        )}
      </View>
    );
  };

  const renderMedia = () => {
    const counts = person?.content?.counts ?? null;
    const media = (person?.content?.media ?? []).filter(
      (row): row is MediaRow & { url: string } => Boolean(row.url)
    );
    return (
      <View style={{ gap: spacing.md }}>
        {counts ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <StatBox label="Gönderi" value={fmtNumber(counts.posts ?? 0)} />
            <StatBox label="Hikâye" value={fmtNumber(counts.stories ?? 0)} />
            <StatBox label="Özel fotoğraf" value={fmtNumber(counts.private_photos ?? 0)} />
            <StatBox label="Satılan fotoğraf" value={fmtNumber(counts.photos_sold ?? 0)} />
            {counts.removed_posts ? (
              <StatBox label="Kaldırılan gönderi" value={fmtNumber(counts.removed_posts)} />
            ) : null}
          </View>
        ) : null}

        <Section title="Paylaştığı görseller">
          {media.length === 0 ? (
            <Empty text="Paylaşılmış görsel yok." />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {media.slice(0, 30).map((row, index) => (
                <Pressable
                  key={`${row.url}-${index}`}
                  accessibilityRole="imagebutton"
                  onPress={() => setImageUri(row.url)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
                >
                  <Image
                    source={{ uri: row.url }}
                    style={{
                      width: 92,
                      height: 92,
                      borderRadius: radius.sm,
                      backgroundColor: colors.surfaceStrong,
                    }}
                    contentFit="cover"
                    transition={120}
                  />
                </Pressable>
              ))}
            </View>
          )}
        </Section>
      </View>
    );
  };

  const renderSecurity = () => {
    const sessions = social?.sessions ?? [];
    const clientRows = social?.client ?? [];
    const deviceRows = social?.devices ?? [];
    const blocked = social?.blocks.blocked ?? [];
    const blockedBy = social?.blocks.blocked_by ?? [];
    const friends = social?.friends.accepted ?? [];
    const ratings = social?.ratings ?? [];

    return (
      <View style={{ gap: spacing.md }}>
        {social ? (
          <Section title="Oturum ve giriş">
            <InfoRow label="Durum" value={social.presence.online ? 'Şu an çevrimiçi' : 'Çevrimdışı'} />
            <InfoRow label="Son görülme" value={shortDateTime(social.presence.last_seen_at)} />
            <InfoRow label="Giriş sayısı" value={fmtNumber(social.login.login_count)} />
            <InfoRow label="İlk giriş" value={shortDateTime(social.login.first_login_at)} />
            <InfoRow label="Son giriş" value={shortDateTime(social.login.last_login_at)} />
            <InfoRow label="Dil" value={social.settings.language ?? '—'} />
            <InfoRow
              label="Gizlilik"
              value={`Son görülme ${social.settings.show_last_seen ? 'açık' : 'kapalı'} · okundu ${social.settings.show_read_receipts ? 'açık' : 'kapalı'}`}
            />
          </Section>
        ) : null}

        {social ? (
          <Section title="Uygulamada geçirdiği süre">
            <InfoRow label="Bugün" value={minutes(social.usage.minutes_today)} />
            <InfoRow label="Son 7 gün" value={minutes(social.usage.minutes_7d)} />
            <InfoRow label="Son 30 gün" value={minutes(social.usage.minutes_30d)} />
            <InfoRow label="Toplam" value={minutes(social.usage.minutes_total)} />
            <InfoRow label="Oturum sayısı" value={fmtNumber(social.usage.session_count)} />
            <InfoRow label="İlk başlangıç" value={shortDateTime(social.usage.first_started_at)} />
            <InfoRow label="Son başlangıç" value={shortDateTime(social.usage.last_started_at)} />
          </Section>
        ) : null}

        <Section title="Telefon / işletim sistemi">
          {clientRows.length === 0 ? (
            <Empty text="İstemci bilgisi yok." />
          ) : (
            clientRows.map((row, index) => (
              <View
                key={`client-${index}`}
                style={{
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  padding: spacing.sm,
                  gap: 2,
                }}
              >
                <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
                  {[row.platform, row.os_name, row.os_version].filter(Boolean).join(' ') || 'Bilinmiyor'}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {[row.device_model, row.browser, row.app_version].filter(Boolean).join(' · ') || '—'}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {`Son: ${shortDateTime(row.last_seen_at)} · İlk: ${shortDateTime(row.first_seen_at)}`}
                </AppText>
              </View>
            ))
          )}
        </Section>

        {deviceRows.length > 0 ? (
          <Section title="Kayıtlı cihazlar">
            {deviceRows.map((row, index) => (
              <View
                key={`device-${index}`}
                style={{
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  padding: spacing.sm,
                  gap: 2,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AppText variant="caption" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
                    {[row.device_brand, row.device_model].filter(Boolean).join(' ') || 'Cihaz'}
                  </AppText>
                  {row.is_emulator ? <Pill label="Emülatör" tone="danger" /> : null}
                </View>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {[row.platform, row.os_name, row.os_version, row.app_version].filter(Boolean).join(' · ') || '—'}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {`Son: ${shortDateTime(row.last_seen_at)} · İlk: ${shortDateTime(row.first_seen_at)}`}
                </AppText>
              </View>
            ))}
          </Section>
        ) : null}

        {sessions.length > 0 ? (
          <Section title="Son oturumlar">
            {sessions.slice(0, 12).map((session) => (
              <View
                key={session.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                  paddingVertical: 3,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="caption" numberOfLines={1}>
                    {shortDateTime(session.started_at)}
                    {session.ended_at ? ` → ${shortDateTime(session.ended_at)}` : ''}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    {[
                      session.platform,
                      session.os_name,
                      session.device_model,
                      session.city,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </AppText>
                </View>
                <AppText variant="small" color={colors.textSecondary}>
                  {minutes(session.minutes)}
                </AppText>
              </View>
            ))}
          </Section>
        ) : null}

        {social ? (
          <Section title="Engeller">
            <InfoRow label="Engellediği kişi" value={String(social.blocks.blocked_count)} />
            <InfoRow label="Kendisini engelleyen" value={String(social.blocks.blocked_by_count)} />
            {blocked.length === 0 && blockedBy.length === 0 ? (
              <Empty text="Engel kaydı yok." />
            ) : null}
            {blocked.map((row) => (
              <View key={`blk-${row.user_id}`}>{renderBlockUser(row)}</View>
            ))}
            {blockedBy.map((row) => (
              <View key={`blkby-${row.user_id}`}>
                {renderPersonLine(
                  row,
                  <AppText variant="small" color={colors.danger}>
                    {`Engellemiş · ${shortDateTime(row.created_at)}`}
                  </AppText>,
                  undefined,
                  row.user_id
                )}
              </View>
            ))}
          </Section>
        ) : null}

        {social ? (
          <Section title="Arkadaşlar">
            <InfoRow label="Kabul edilen" value={String(social.friends.accepted_count)} />
            <InfoRow
              label="Bekleyen istekler"
              value={`${social.friends.pending_incoming} gelen · ${social.friends.pending_outgoing} giden`}
            />
            {friends.length === 0 ? (
              <Empty text="Arkadaş yok." />
            ) : (
              friends.slice(0, 30).map((row) => <View key={row.friendship_id}>{renderFriend(row)}</View>)
            )}
          </Section>
        ) : null}

        {social ? (
          <Section title="Değerlendirmeler">
            <InfoRow
              label="Puan"
              value={`${reputationPct(social.reputation.score)} · ${social.reputation.ratings_count} oy`}
            />
            <InfoRow
              label="Dağılım"
              value={`${social.reputation.respectful} saygılı · ${social.reputation.neutral} nötr · ${social.reputation.disrespectful} saygısız`}
            />
            {ratings.length === 0 ? (
              <Empty text="Değerlendirme yok." />
            ) : (
              ratings.slice(0, 12).map(renderRating)
            )}
          </Section>
        ) : null}

        {!social ? <Empty text="Sosyal özet yüklenemedi." /> : null}
      </View>
    );
  };

  let body: ReactNode;
  if (!canUsersView) {
    body = <Empty text="Kişi kartı için kullanıcı görüntüleme yetkisi (users.view) gerekir." />;
  } else if (loading && !person) {
    body = (
      <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  } else if (error && !person) {
    body = (
      <View style={{ gap: spacing.md, paddingVertical: spacing.sm }}>
        <Notice tone="error" message={error} />
        <Button label="Tekrar dene" variant="secondary" onPress={reload} />
      </View>
    );
  } else {
    body = (
      <>
        {error ? <Notice tone="error" message={error} /> : null}
        {tab === 'summary'
          ? renderSummary()
          : tab === 'finance'
            ? renderFinance()
            : tab === 'calls'
              ? renderCalls()
              : tab === 'messages'
                ? renderMessages()
                : tab === 'media'
                  ? renderMedia()
                  : renderSecurity()}
      </>
    );
  }

  return (
    <>
      <BottomSheet visible title="Kişi kartı" onClose={onClose}>
        <View style={{ gap: spacing.sm }}>
          {/* Kimlik başlığı */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar uri={avatarUrl} name={displayName} size={52} userId={targetId} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                {displayName}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                {username ? (
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    @{username}
                  </AppText>
                ) : null}
                {member?.is_publisher ? <Pill label="Yayıncı" tone="accent" /> : null}
                {member?.identity_verified ? <Pill label="Kimlik doğrulı" tone="success" /> : null}
                {member?.vip ? <Pill label="VIP" tone="warning" /> : null}
                {member ? (
                  <Pill
                    label={accountStatusLabel(member.account_status)}
                    tone={accountStatus(member.account_status).tone}
                  />
                ) : null}
                {member?.online ? <Pill label="Çevrimiçi" tone="success" /> : null}
              </View>
              {member?.active_call ? (
                <AppText
                  variant="small"
                  color={member.active_call.status === 'accepted' ? colors.success : colors.warning}
                  numberOfLines={1}
                >
                  {member.active_call.status === 'accepted'
                    ? `${member.active_call.peer_name} ile görüşüyor`
                    : `${member.active_call.peer_name} aranıyor`}
                </AppText>
              ) : null}
            </View>
          </View>

          {/* Hızlı işlemler */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
            {onOpenAdminActions && canUsersView ? (
              <SmallAction
                icon="options-outline"
                label="Yönetici işlemleri"
                onPress={() => onOpenAdminActions(target)}
              />
            ) : null}
            {canUsersView ? (
              <SmallAction icon="open-outline" label="Yönetim dosyası" onPress={openAdminFile} />
            ) : null}
            <SmallAction icon="refresh-outline" label="Yenile" onPress={reload} />
          </View>

          {/* Sekmeler */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingVertical: 2 }}
          >
            {TABS.map((item) => {
              const active = item.key === tab;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setTab(item.key)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 6,
                    borderRadius: radius.full,
                    backgroundColor: active ? colors.accent : colors.surface,
                  }}
                >
                  <Ionicons
                    name={item.icon}
                    size={14}
                    color={active ? colors.onPrimary : colors.textSecondary}
                  />
                  <AppText
                    variant="small"
                    color={active ? colors.onPrimary : colors.textSecondary}
                    style={{ fontWeight: active ? '700' : '500' }}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Sekme içeriği */}
          <ScrollView
            style={{ maxHeight: Math.max(260, windowHeight * 0.6) }}
            contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {body}
          </ScrollView>
        </View>
      </BottomSheet>

      <FullscreenImageModal
        visible={Boolean(imageUri)}
        uri={imageUri ?? ''}
        onClose={() => setImageUri(null)}
      />
    </>
  );
}

/* ------------------------------- küçük parçalar ------------------------------ */

function Pill({ label, tone }: { label: string; tone: Tone }) {
  const palette = TONE[tone];
  return (
    <View
      style={{
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: radius.full,
        backgroundColor: palette.bg,
      }}
    >
      <AppText variant="small" color={palette.fg} style={{ fontWeight: '600' }} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View
      style={{
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '700' }}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: spacing.sm,
        paddingVertical: 2,
      }}
    >
      <AppText variant="small" color={colors.muted} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
      <AppText
        variant="small"
        color={colors.text}
        style={{ flex: 1, textAlign: 'right', fontWeight: '500' }}
      >
        {value}
      </AppText>
    </View>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        gap: 2,
      }}
    >
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
      <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <AppText variant="small" color={colors.muted} style={{ paddingVertical: spacing.xs }}>
      {text}
    </AppText>
  );
}

function SmallAction({
  icon,
  label,
  onPress,
  busy = false,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const blocked = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: spacing.sm,
        paddingVertical: 6,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
        opacity: blocked ? 0.55 : pressed ? 0.72 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.textSecondary} />
      ) : (
        <Ionicons name={icon} size={14} color={colors.textSecondary} />
      )}
      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function withdrawalTone(status: string | null | undefined): Tone {
  if (status === 'completed') return 'success';
  if (status === 'rejected' || status === 'failed' || status === 'cancelled') return 'danger';
  if (status === 'pending' || status === 'under_review' || status === 'approved' || status === 'processing') {
    return 'warning';
  }
  return 'neutral';
}
