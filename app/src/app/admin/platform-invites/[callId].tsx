import { useLocalSearchParams, type Href } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminCallChatLog,
  type AdminCallChatLogResponse,
  type AdminCallChatMessage,
} from '@/features/admin/api';
import { chatPersonHandle, chatPersonName } from '@/features/admin/chatAudit';
import { fmtDateTime, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { callStatus } from '@/features/admin/labels';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
} from '@/features/admin/ui';

/**
 * Bir görüntülü/sesli aramanın içindeki TÜM sohbet yazıları.
 *
 * Arama içi sohbet uygulamada anlık (LiveKit veri mesajı) akar; sunucuya
 * yalnızca yeni sürüm istemcinin arka planda gönderdiği kayıtlar düşer
 * (`log_call_chat_message`). Platform yönlendirmesi tespit edilen yazılar
 * kırmızı çerçeve ve kelime etiketleriyle vurgulanır. Kayıtlar 30 gün
 * saklanır; salt okunurdur ve `chats.view` yetkisi ister.
 */

function personName(message: AdminCallChatMessage): string {
  return chatPersonName({
    first_name: message.sender_first_name,
    last_name: message.sender_last_name,
    username: message.sender_username,
  });
}

function CallMessageBubble({ message }: { message: AdminCallChatMessage }) {
  const flagged = message.flags.length > 0;
  const maxSeverity = flagged ? Math.max(...message.flags.map((flag) => flag.severity)) : 0;
  const badgeTone = maxSeverity >= 4 ? 'danger' : maxSeverity === 3 ? 'warning' : 'accent';
  const name = personName(message);
  const handle = chatPersonHandle({ username: message.sender_username });

  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar uri={message.sender_avatar_url} name={name} size={28} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText variant="small" style={{ fontWeight: '700' }} numberOfLines={1}>
            {name}
          </AppText>
          {handle ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {handle}
            </AppText>
          ) : null}
        </View>
        <AppText variant="small" color={colors.muted}>
          {fmtDateTime(message.created_at)}
        </AppText>
      </View>

      <View
        style={{
          alignSelf: 'flex-start',
          maxWidth: '92%',
          backgroundColor: flagged ? colors.dangerSoft : colors.surfaceStrong,
          borderRadius: radius.md,
          borderWidth: flagged ? 1 : 0,
          borderColor: colors.danger,
          padding: spacing.sm,
          gap: 4,
        }}
      >
        <AppText variant="body">{message.body}</AppText>
        {flagged ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <Badge
              label={maxSeverity >= 4 ? 'Kritik' : maxSeverity === 3 ? 'Yüksek' : 'Orta'}
              tone={badgeTone}
            />
            {message.flags.map((flag) => (
              <Badge key={`${message.id}:${flag.term}`} label={flag.term} tone="danger" />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function AdminCallChatLogScreen() {
  const params = useLocalSearchParams<{ callId?: string }>();
  const callId = typeof params.callId === 'string' ? params.callId : '';
  const { has } = useAdmin();
  const canView = has('chats.view');
  const backHref = '/admin/platform-invites' as Href;

  const load = useCallback(() => adminCallChatLog(callId), [callId]);
  const query = useAdminQuery<AdminCallChatLogResponse>(load, canView && Boolean(callId));

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Arama içi sohbet yazıları" fallbackHref={backHref} />
        <InfoBanner tone="warning">
          Arama yazılarını görmek için “Sohbet denetimi” (chats.view) yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }
  if (!callId) {
    return (
      <AdminPage>
        <AdminHeader title="Arama içi sohbet yazıları" fallbackHref={backHref} />
        <InfoBanner>Arama seçilmedi.</InfoBanner>
      </AdminPage>
    );
  }

  const call = query.data?.call ?? null;
  const messages = query.data?.messages ?? [];
  const status = call ? callStatus(call.status) : null;
  const flaggedCount = messages.filter((message) => message.flags.length > 0).length;

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
        <AdminHeader
          title="Arama içi sohbet yazıları"
          subtitle={
            call
              ? `${fmtDateTime(call.created_at)}${
                  call.duration_seconds != null
                    ? ` · ${fmtNumber(call.duration_seconds)} sn`
                    : ''
                } · ${shortId(call.room_name)}`
              : undefined
          }
          fallbackHref={backHref}
        />

        {query.loading && !query.data ? <LoadingBlock label="Arama yazıları yükleniyor…" /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.error && query.data ? <InfoBanner tone="warning">{query.error}</InfoBanner> : null}

        {call && status ? (
          <SectionCard title="Arama">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
              <Badge label={status.label} tone={status.tone} />
              {call.end_reason ? <Badge label={call.end_reason} tone="neutral" /> : null}
              <Badge label={`${fmtNumber(messages.length)} yazı`} tone="neutral" />
              {flaggedCount > 0 ? (
                <Badge label={`${fmtNumber(flaggedCount)} işaretli`} tone="danger" />
              ) : null}
            </View>
            <KeyValueList
              rows={[
                { label: 'Başladı', value: fmtDateTime(call.created_at) },
                {
                  label: 'Yanıtlandı',
                  value: call.answered_at ? fmtDateTime(call.answered_at) : '—',
                },
                { label: 'Bitti', value: call.ended_at ? fmtDateTime(call.ended_at) : '—' },
                {
                  label: 'Süre',
                  value:
                    call.duration_seconds != null
                      ? `${fmtNumber(call.duration_seconds)} sn`
                      : '—',
                },
              ]}
            />
          </SectionCard>
        ) : null}

        {query.data && messages.length === 0 ? (
          <EmptyBlock
            title="Bu aramada kayıtlı sohbet yazısı yok"
            hint="Arama içi sohbet yalnızca bu özelliği içeren uygulama sürümünden itibaren kaydedilir."
          />
        ) : null}

        {messages.length > 0 ? (
          <SectionCard
            title="Tüm yazılar"
            subtitle="Platform yönlendirmesi tespit edilen yazılar kırmızı çerçeveli ve kelime etiketlidir."
          >
            <View style={{ gap: spacing.md }}>
              {messages.map((message) => (
                <CallMessageBubble key={message.id} message={message} />
              ))}
            </View>
          </SectionCard>
        ) : null}

        <InfoBanner>
          Kayıtlar 30 gün saklanır; görüşme bitince uygulamadaki sohbet balonları silinir. Eski
          sürüm uygulamalarda yazılanlar yalnızca karşı taraf kaydettiyse görünür.
        </InfoBanner>
      </ScrollView>
    </AdminPage>
  );
}
