import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { AdminLiveWatch } from '@/features/admin/AdminLiveWatch';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type CallRow, type Paged } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import { suggestUsers } from './api';

/**
 * Yönetim Merkezi'nin en üstündeki "Şu anda görüşme yapılıyor" şeridi.
 *
 * Aktif (cevaplanmış) görüntülü görüşmeleri iki tarafın avatarları ve aradaki
 * okla gösterir; karta dokununca görüşme tam ekran cam izleme katmanında
 * açılır. Yalnızca çağrı izleme yetkisi olan yönetici/moderatör görür.
 */

const POLL_MS = 5000;
const CALL_LIMIT = 12;
const MONITOR_ROLES = ['super_admin', 'admin', 'moderator'];

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function ActiveCallsStrip() {
  const router = useRouter();
  const { me, has } = useAdmin();
  const canMonitor =
    has('calls.view') && Boolean(me && MONITOR_ROLES.includes(me.role));
  const [selected, setSelected] = useState<CallRow | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const selectedRef = useRef<CallRow | null>(null);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const load = useCallback(
    () =>
      adminRpc<Paged<CallRow>>('admin_list_calls', {
        p_search: null,
        p_status: 'accepted',
        p_user_id: null,
        p_limit: CALL_LIMIT,
        p_offset: 0,
      }),
    []
  );
  const query = useAdminQuery(load, canMonitor);
  const reloadRef = useRef(query.reload);
  useEffect(() => {
    reloadRef.current = query.reload;
  }, [query.reload]);

  // Ekran odaklı, uygulama ön planda ve izleme kapalıyken 5 saniyede bir tazelenir.
  useFocusEffect(
    useCallback(() => {
      if (!canMonitor) return undefined;
      const tick = () => {
        if (AppState.currentState !== 'active') return;
        if (selectedRef.current) return;
        reloadRef.current();
      };
      const timer = setInterval(tick, POLL_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (selectedRef.current) return;
        reloadRef.current();
      });
      const secondTimer = setInterval(() => {
        if (AppState.currentState === 'active') setNow(Date.now());
      }, 1000);
      return () => {
        clearInterval(timer);
        clearInterval(secondTimer);
        subscription.remove();
      };
    }, [canMonitor])
  );

  const calls = useMemo(() => query.data?.rows ?? [], [query.data]);

  // CallRow avatar taşımaz; aktif tarafların avatarları kesin kullanıcı ID'siyle
  // öneri aramasından (users.view) en fazla birer çağrıyla toplanır.
  const idsKey = useMemo(
    () =>
      Array.from(new Set(calls.flatMap((row) => [row.caller_id, row.callee_id])))
        .sort()
        .join(','),
    [calls]
  );
  const avatars = useAdminQuery<Record<string, string | null>>(
    useCallback(() => {
      if (!idsKey) return Promise.resolve({});
      const ids = idsKey.split(',');
      return Promise.all(
        ids.map(async (id) => {
          try {
            const res = await suggestUsers(id, 1);
            const hit = res.rows.find((row) => row.user_id === id) ?? res.rows[0];
            return [id, hit?.avatar ?? null] as const;
          } catch {
            return [id, null] as const;
          }
        })
      ).then((entries) => Object.fromEntries(entries) as Record<string, string | null>);
    }, [idsKey]),
    canMonitor && has('users.view') && idsKey.length > 0
  );
  const avatarMap = avatars.data ?? {};

  if (!canMonitor) return null;

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingInline: 2,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: calls.length > 0 ? colors.success : colors.muted,
            }}
          />
          <AppText variant="caption" style={{ fontWeight: '800', letterSpacing: 0.2 }} numberOfLines={1}>
            Şu anda görüşme yapılıyor
          </AppText>
          {calls.length > 0 ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                backgroundColor: colors.successSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="small" color={colors.success} style={{ fontWeight: '800' }}>
                {calls.length}
              </AppText>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tüm görüntülü görüşmeleri aç"
          hitSlop={8}
          onPress={() => router.push('/admin/live-calls' as Href)}
        >
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
            Tümü
          </AppText>
        </Pressable>
      </View>

      {query.loading && !query.data ? (
        <View
          style={{
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            padding: spacing.md,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
          }}
        >
          <ActivityIndicator size="small" color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            Aktif görüşmeler kontrol ediliyor…
          </AppText>
        </View>
      ) : query.error && !query.data ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => query.reload()}
          style={{ borderRadius: radius.lg, backgroundColor: colors.dangerSoft, padding: spacing.md }}
        >
          <AppText variant="small" color={colors.danger}>
            Aktif görüşmeler alınamadı: {query.error} — dokununca tekrar denenir.
          </AppText>
        </Pressable>
      ) : calls.length === 0 ? (
        <View style={{ borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.md }}>
          <AppText variant="small" color={colors.muted}>
            Şu anda görüntülü görüşme yok. Biri görüşme başlattığında avatarları burada belirir.
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingInline: 2, paddingBottom: 2 }}
        >
          {calls.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`@${row.caller_username} ve @${row.callee_username} görüşmesini izle`}
              onPress={() => setSelected(row)}
              style={({ pressed }) => [
                {
                  width: 182,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.sm,
                  gap: 6,
                },
                pressed ? { opacity: 0.78 } : null,
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                <Avatar
                  uri={avatarMap[row.caller_id] ?? null}
                  name={row.caller_username}
                  userId={row.caller_id}
                  size={46}
                />
                <View
                  style={{
                    marginHorizontal: -4,
                    zIndex: 2,
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: colors.accentSoft,
                    borderWidth: 1,
                    borderColor: colors.background,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="arrow-forward" size={14} color={colors.accent} />
                </View>
                <Avatar
                  uri={avatarMap[row.callee_id] ?? null}
                  name={row.callee_username}
                  userId={row.callee_id}
                  size={46}
                />
              </View>
              <AppText variant="small" numberOfLines={1} style={{ textAlign: 'center', fontWeight: '700' }}>
                @{row.caller_username} → @{row.callee_username}
              </AppText>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  Canlı · {formatElapsed(row.answered_at, now)}
                </AppText>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {selected ? (
        <AdminLiveWatch key={selected.id} call={selected} onClose={() => setSelected(null)} />
      ) : null}
    </View>
  );
}
