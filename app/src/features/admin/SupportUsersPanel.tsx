import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { ImpersonateIconButton } from '@/features/impersonation/ImpersonateIconButton';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';
import { useAdmin } from './AdminContext';
import { fmtNumber, fmtRelative } from './format';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, LoadingBlock, Pager, StatusBadge } from './ui';
import {
  SUPPORT_USER_SCOPES,
  USERS_LIMIT,
  isSupportUsersUnavailable,
  supportUserName,
  useSupportUsers,
  type SupportUserSample,
  type SupportUserScope,
} from './supportUsers';

/**
 * Destek gelen kutusunda kullanıcı bazlı liste: mesajı olan kullanıcıların
 * sayısı ve listesi. Satır açıldığında kişinin en yeni konuşmaları/talepleri
 * aynı yerde belirir (yeni ekran yok, tek dokunuşla sohbete geçilir).
 */
function SampleRow({
  sample,
  onOpen,
}: {
  sample: SupportUserSample;
  onOpen: (kind: SupportUserSample['kind'], id: string) => void;
}) {
  const isTicket = sample.kind === 'ticket';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isTicket ? 'Destek talebini aç' : 'Sohbeti aç'}
      onPress={() => onOpen(sample.kind, sample.id)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: pressed ? colors.surfaceStrong : colors.surface,
      })}
    >
      <Ionicons
        name={isTicket ? 'document-text-outline' : 'chatbubble-ellipses-outline'}
        size={15}
        color={colors.textSecondary}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
          {isTicket ? sample.subject || '—' : sample.preview || '—'}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <StatusBadge
            label={isTicket ? 'Destek' : 'Sohbet'}
            tone={isTicket ? 'warning' : 'accent'}
          />
          <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {fmtNumber(sample.inbound)} mesaj
            {isTicket && sample.preview ? ` · ${sample.preview}` : ''}
          </AppText>
        </View>
      </View>
      {sample.unread > 0 ? <StatusBadge label={fmtNumber(sample.unread)} tone="danger" /> : null}
      {sample.waiting ? <StatusBadge label="yanıt bekliyor" tone="warning" /> : null}
      <AppText variant="small" color={colors.muted}>
        {fmtRelative(sample.at)}
      </AppText>
    </Pressable>
  );
}

export function SupportUsersPanel({
  search,
  onOpenThread,
}: {
  search: string;
  onOpenThread: (kind: SupportUserSample['kind'], id: string) => void;
}) {
  const [scope, setScope] = useState<SupportUserScope>('writers');
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const { has, me } = useAdmin();
  const canImpersonate = has('users.impersonate');
  const { confirmAndEnter: confirmImpersonation } = useImpersonationStart();

  const term = search.trim().length >= 2 ? search.trim() : null;
  const users = useSupportUsers({ scope, search: term, offset, enabled: true });
  const rows = users.data ?? [];
  const total = rows[0]?.total ?? 0;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <AppText variant="heading">
          {scope === 'writers' ? 'Mesajı olan kullanıcılar' : 'Kullanıcılar'}
        </AppText>
        <AppText variant="small" color={colors.muted}>{fmtNumber(total)} kişi</AppText>
      </View>
      <AppText variant="small" color={colors.muted}>
        Aynı kişinin sohbetleri ve destek mesajları tek satırda toplanır; satıra
        dokununca yazdığı konuşmalar etiketleriyle (Sohbet / Destek) açılır.
      </AppText>

      <ChipBar
        options={SUPPORT_USER_SCOPES}
        value={scope}
        onChange={(value) => {
          setScope(value as SupportUserScope);
          setOffset(0);
        }}
      />

      {users.loading && rows.length === 0 ? <LoadingBlock label="Kullanıcılar yükleniyor…" /> : null}
      {users.error && rows.length === 0 && isSupportUsersUnavailable(users.error) ? (
        <InfoBanner tone="warning">
          Kişi listesi sunucu tarafında henüz yok: admin_support_users fonksiyonu için
          hazırlanan migration uygulanmalıdır. Sohbet ve talep listesi normal çalışmaya devam
          eder; satırlardaki mesaj sayıları bundan etkilenmez.
        </InfoBanner>
      ) : null}
      {users.error && rows.length === 0 && !isSupportUsersUnavailable(users.error) ? (
        <ErrorBlock message={users.error} onRetry={users.reload} />
      ) : null}
      {!users.loading && !users.error && rows.length === 0 ? (
        <EmptyBlock
          title="Bu görünümde kullanıcı yok"
          hint={
            term
              ? 'Arama eşleşmedi. Farklı bir ad ya da kullanıcı adı deneyin.'
              : 'Bu kapsamda mesaj yazan kimse yok.'
          }
        />
      ) : null}

      {rows.map((row) => {
        const name = supportUserName(row);
        const expanded = Boolean(open[row.user_id]);
        const samples = row.thread_samples ?? [];
        return (
          <View
            key={row.user_id}
            style={{
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
              paddingVertical: spacing.md,
              gap: spacing.xs,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name} kişisinin mesajları`}
              onPress={() => setOpen((value) => ({ ...value, [row.user_id]: !value[row.user_id] }))}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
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
              {canImpersonate && row.user_id !== me?.user_id ? (
                <ImpersonateIconButton
                  onPress={() =>
                    confirmImpersonation({
                      adminUserId: me?.user_id ?? '',
                      adminEmail: me?.email ?? null,
                      targetUserId: row.user_id,
                      targetUsername: row.username,
                    })
                  }
                />
              ) : null}
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <AppText
                    variant="body"
                    numberOfLines={1}
                    style={{ fontWeight: row.waiting_threads > 0 ? '700' : '600', flexShrink: 1 }}
                  >
                    {name}
                  </AppText>
                  {row.is_vip ? <StatusBadge label="VIP" tone="accent" /> : null}
                  <View style={{ flex: 1 }} />
                  <AppText variant="small" color={row.unread > 0 ? colors.accent : colors.muted}>
                    {fmtRelative(row.last_inbound_at)}
                  </AppText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText
                    variant="caption"
                    color={row.unread > 0 ? colors.textSecondary : colors.muted}
                    numberOfLines={1}
                    style={{ flex: 1 }}
                  >
                    {row.last_preview || '—'}
                  </AppText>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.muted}
                  />
                </View>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}
                >
                  <AppText variant="small" color={colors.muted}>
                    @{row.username ?? '—'}
                  </AppText>
                  <StatusBadge label={`${fmtNumber(row.inbound)} mesaj`} tone="accent" />
                  <StatusBadge
                    label={`${fmtNumber(row.threads)} konuşma`}
                    tone={row.threads > 1 ? 'warning' : 'neutral'}
                  />
                  {row.unread > 0 ? (
                    <StatusBadge label={`${fmtNumber(row.unread)} okunmamış`} tone="danger" />
                  ) : null}
                  {row.waiting_threads > 0 ? (
                    <StatusBadge label="yanıt bekliyor" tone="warning" />
                  ) : null}
                </View>
              </View>
            </Pressable>

            {expanded ? (
              <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                {samples.map((sample) => (
                  <SampleRow key={`${sample.kind}:${sample.id}`} sample={sample} onOpen={onOpenThread} />
                ))}
                {row.threads > samples.length ? (
                  <AppText variant="small" color={colors.muted}>
                    En yeni {samples.length} konuşma gösteriliyor; tümü için sohbet
                    listesinde kişiyi arayın.
                  </AppText>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}

      {rows.length > 0 ? (
        <Pager total={total} limit={USERS_LIMIT} offset={offset} onChange={setOffset} />
      ) : null}
    </View>
  );
}
