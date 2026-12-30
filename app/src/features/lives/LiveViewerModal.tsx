import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { radius, spacing } from '@/constants/theme';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import { useI18n, type TranslationKey } from '@/i18n';
import { listLiveViewers, liveErrorMessage } from './api';
import type { LiveViewer } from './types';

/** Yayıncıya ortak yayın daveti açan kapı: aday izleyiciler bu listeden seçilir. */
export interface LiveViewerCoInvite {
  /** Sunucunun ortak yayına uygun bulduğu izleyici kimlikleri. */
  candidateIds: string[];
  /** Daveti gönderir; sunucu kabul ederse true döner. */
  onInvite: (userId: string) => Promise<boolean>;
  /** Davet reddedildiyse nedeni; liste içinde tek satır uyarı olarak durur. */
  errorKey: TranslationKey | null;
}

interface LiveViewerModalProps {
  visible: boolean;
  liveId: string;
  /** Liste yüklenene kadar başlıkta yayının sayacı gösterilir. */
  count: number;
  onClose: () => void;
  /** Yayıncıda doluysa uygun izleyici satırlarında "Davet et" düğmesi çizilir. */
  coInvite?: LiveViewerCoInvite | null;
  /** Yayıncı yoklamasından gelen taze liste; açılışta beklemeden dolar. */
  seed?: LiveViewer[] | null;
  /** Yayıncıda liste değiştikçe artar; açık olan sayfa kendini sessizce tazeler. */
  revision?: number;
  /** Yayına yeni katılanlar; satırda "Yeni" rozeti ve halkayla öne çıkar. */
  freshIds?: ReadonlySet<string>;
}

/**
 * Yayındaki izleyici listesi. `live_viewers` istemciye kapalı olduğundan
 * liste yalnızca `list_live_viewers` RPC'sinden gelir; sağ üstteki izleyici
 * düğmesi bu sayfayı açar. Her satır avatar, ad ve kullanıcı adıyla modern
 * bir karttır: dokununca profil ziyaret edilir, sahne yığında kalır ve yayın
 * sonlanmaz. Yayıncıysa uygun izleyicilere aynı satırdan ortak yayın daveti
 * gönderilir (eski ayrı "Odadakiler" listesinin yerini bu tek liste alır).
 * Gövde her açılışta yeniden kurulur, böylece liste her seferinde taze
 * veriyle dolar.
 */
export function LiveViewerModal({
  visible,
  liveId,
  count,
  onClose,
  coInvite,
  seed,
  revision,
  freshIds,
}: LiveViewerModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <ViewerSheet
          liveId={liveId}
          count={count}
          onClose={onClose}
          coInvite={coInvite}
          seed={seed}
          revision={revision}
          freshIds={freshIds}
        />
      ) : null}
    </Modal>
  );
}

function ViewerSheet({
  liveId,
  count,
  onClose,
  coInvite,
  seed,
  revision,
  freshIds,
}: Omit<LiveViewerModalProps, 'visible'>) {
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const [viewers, setViewers] = useState<LiveViewer[]>(() => seed ?? []);
  const [loading, setLoading] = useState(() => !seed);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(() => !!seed);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [inviteFailed, setInviteFailed] = useState(false);
  const requestRef = useRef(0);
  /** Açılışta tohum varsa ilk tazeleme hatası listeyi hata ekranına çevirmez. */
  const hadSeedRef = useRef(seed != null);
  const revisionRef = useRef(revision ?? 0);

  const candidateIds = coInvite?.candidateIds ?? null;
  const candidateSet = useMemo(() => new Set(candidateIds ?? []), [candidateIds]);
  const onInvite = coInvite?.onInvite ?? null;
  const inviteErrorKey = coInvite?.errorKey ?? null;

  useEffect(() => {
    let alive = true;
    listLiveViewers(liveId)
      .then((rows) => {
        if (!alive) return;
        setViewers(rows);
        setLoaded(true);
      })
      .catch((caught) => {
        if (!alive || hadSeedRef.current) return;
        setErrorKey(liveErrorMessage(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      requestRef.current += 1;
    };
  }, [liveId]);

  /** Yayıncıda yeni izleyici gelince/giden olunca açık liste sessizce tazelenir. */
  useEffect(() => {
    const nextRevision = revision ?? 0;
    if (revisionRef.current === nextRevision) return;
    revisionRef.current = nextRevision;
    const requestId = ++requestRef.current;
    listLiveViewers(liveId)
      .then((rows) => {
        if (requestRef.current !== requestId) return;
        setErrorKey(null);
        setViewers(rows);
        setLoaded(true);
        setLoading(false);
      })
      .catch(() => undefined);
  }, [liveId, revision]);

  const reload = useCallback(() => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setLoaded(false);
    setErrorKey(null);
    listLiveViewers(liveId)
      .then((rows) => {
        if (requestRef.current !== requestId) return;
        setViewers(rows);
        setLoaded(true);
      })
      .catch((caught) => {
        if (requestRef.current !== requestId) return;
        setErrorKey(liveErrorMessage(caught));
      })
      .finally(() => {
        if (requestRef.current === requestId) setLoading(false);
      });
  }, [liveId]);

  const refresh = useCallback(() => {
    const requestId = ++requestRef.current;
    setRefreshing(true);
    listLiveViewers(liveId)
      .then((rows) => {
        if (requestRef.current !== requestId) return;
        setErrorKey(null);
        setViewers(rows);
        setLoaded(true);
      })
      .catch((caught) => {
        if (requestRef.current !== requestId) return;
        setErrorKey(liveErrorMessage(caught));
      })
      .finally(() => {
        if (requestRef.current === requestId) setRefreshing(false);
      });
  }, [liveId]);

  /**
   * Profil ziyareti yeni bir ekrana iter; canlı sahne yığında monte kalır,
   * oda bağlantısı ve kalp atışı sürer. Modal önce kapanır ki açık pencere
   * profilin üstünde kalmasın.
   */
  const openProfile = useCallback(
    (viewer: LiveViewer) => {
      if (!viewer.username) return;
      prefetchPublicProfile({ id: viewer.userId, username: viewer.username });
      onClose();
      router.push({
        pathname: '/u/[username]',
        params: { username: viewer.username, id: viewer.userId },
      });
    },
    [onClose, router]
  );

  const handleInvite = useCallback(
    async (userId: string) => {
      if (!onInvite || invitingId) return;
      setInvitingId(userId);
      setInviteFailed(false);
      const ok = await onInvite(userId);
      setInvitingId(null);
      if (ok) {
        // Bekleyen davet şeridi sahnede görünsün diye liste kapanır.
        onClose();
        return;
      }
      setInviteFailed(true);
    },
    [invitingId, onClose, onInvite]
  );

  const total = loaded ? viewers.length : count;
  const listMaxHeight = Math.min(460, Math.round(screenHeight * 0.58));

  return (
    <View style={styles.scrim}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <LinearGradient
          colors={['#A855F7', '#EC4899', '#38BDF8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.accent}
          pointerEvents="none"
        />
        <View style={styles.handle} pointerEvents="none" />
        <View style={styles.head}>
          <View style={styles.headText}>
            <AppText variant="heading" color="#FFFFFF">
              {t('live.viewerList')}
            </AppText>
            <View style={styles.countChip}>
              <Ionicons name="eye-outline" size={12} color="#BAE6FD" />
              <AppText variant="small" color="#BAE6FD" style={styles.countText}>
                {t('live.viewers', { count: total })}
              </AppText>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.75 } : null]}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>

        {onInvite ? (
          <AppText variant="small" color="rgba(255,255,255,0.6)" style={styles.coHint}>
            {t('live.coInviteHint')}
          </AppText>
        ) : null}

        {inviteFailed && inviteErrorKey ? (
          <View style={styles.inviteError}>
            <Ionicons name="alert-circle" size={14} color="#FCA5A5" />
            <AppText variant="small" color="#FEE2E2" style={styles.inviteErrorText}>
              {t(inviteErrorKey)}
            </AppText>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.stateBox}>
            <PulseDot size={9} color="#FFFFFF" />
            <AppText variant="small" color="rgba(255,255,255,0.72)">
              {t('common.loading')}
            </AppText>
          </View>
        ) : errorKey ? (
          <View style={styles.stateBox}>
            <Ionicons name="alert-circle-outline" size={22} color="#FCA5A5" />
            <AppText variant="small" color="rgba(255,255,255,0.82)" style={styles.stateText}>
              {t(errorKey)}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={reload}
              style={({ pressed }) => [styles.retryButton, pressed ? { opacity: 0.82 } : null]}
            >
              <Ionicons name="refresh" size={14} color="#0B0D10" />
              <AppText variant="small" color="#0B0D10" style={styles.retryText}>
                {t('common.retry')}
              </AppText>
            </Pressable>
          </View>
        ) : (
          <ScrollView
            style={{ maxHeight: listMaxHeight }}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor="#FFFFFF"
                colors={['#FFFFFF']}
                progressBackgroundColor="#1B2030"
              />
            }
          >
            {viewers.length === 0 ? (
              <View style={styles.stateBox}>
                <Ionicons name="people-outline" size={24} color="rgba(255,255,255,0.6)" />
                <AppText variant="small" color="rgba(255,255,255,0.7)">
                  {t('live.viewerListEmpty')}
                </AppText>
              </View>
            ) : (
              viewers.map((viewer) => {
                const canInvite = !!onInvite && candidateSet.has(viewer.userId);
                const inviteBusy = invitingId === viewer.userId;
                const visitable = !!viewer.username;
                const fresh = !!freshIds?.has(viewer.userId);
                return (
                  <Pressable
                    key={viewer.userId}
                    accessibilityRole="button"
                    accessibilityLabel={viewer.displayName || t('common.user')}
                    accessibilityState={{ disabled: !visitable }}
                    disabled={!visitable}
                    onPress={() => openProfile(viewer)}
                    style={({ pressed }) => [
                      styles.row,
                      fresh ? styles.rowFresh : null,
                      pressed ? styles.rowPressed : null,
                    ]}
                  >
                    <View style={[styles.avatarWrap, fresh ? styles.avatarWrapFresh : null]}>
                      <Avatar
                        uri={viewer.avatarUrl}
                        name={viewer.displayName}
                        userId={viewer.userId}
                        size={42}
                      />
                      <View style={styles.onlineDot} pointerEvents="none" />
                    </View>
                    <View style={styles.rowText}>
                      <View style={styles.nameRow}>
                        <AppText
                          variant="body"
                          color="#FFFFFF"
                          numberOfLines={1}
                          style={styles.name}
                        >
                          {viewer.displayName || t('common.user')}
                        </AppText>
                        {viewer.verified ? <VerifiedBadge size={14} /> : null}
                        {fresh ? (
                          <View style={styles.freshPill}>
                            <AppText variant="small" color="#FFFFFF" style={styles.freshPillText}>
                              {t('live.viewerNew')}
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                      {viewer.username ? (
                        <AppText variant="small" color="rgba(255,255,255,0.58)" numberOfLines={1}>
                          @{viewer.username}
                        </AppText>
                      ) : null}
                    </View>
                    {canInvite ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('live.coInviteSend')}
                        accessibilityState={{ disabled: invitingId !== null, busy: inviteBusy }}
                        disabled={invitingId !== null}
                        onPress={() => void handleInvite(viewer.userId)}
                        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                        style={({ pressed }) => [
                          styles.inviteButton,
                          inviteBusy ? { opacity: 0.6 } : null,
                          pressed ? { opacity: 0.82 } : null,
                        ]}
                      >
                        {inviteBusy ? (
                          <PulseDot size={8} color="#0B0D10" />
                        ) : (
                          <Ionicons name="person-add" size={13} color="#0B0D10" />
                        )}
                        <AppText variant="small" color="#0B0D10" style={styles.inviteText}>
                          {t('live.coInviteSend')}
                        </AppText>
                      </Pressable>
                    ) : null}
                    {visitable ? (
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color="rgba(255,255,255,0.38)"
                        style={styles.chevron}
                      />
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(4,6,10,0.66)',
    justifyContent: 'flex-end',
  },
  sheet: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: '#10131A',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  accent: {
    position: 'absolute',
    top: 0,
    left: 32,
    right: 32,
    height: 3,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    opacity: 0.9,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headText: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: 6,
  },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(56,189,248,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.3)',
  },
  countText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  coHint: {
    lineHeight: 16,
    marginTop: -4,
  },
  inviteError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: 'rgba(69,10,10,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.4)',
  },
  inviteErrorText: {
    flex: 1,
  },
  stateBox: {
    minHeight: 140,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  stateText: {
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: '#FDE68A',
  },
  retryText: {
    fontWeight: '800',
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: 9,
    paddingLeft: 9,
    paddingRight: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  rowPressed: {
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderColor: 'rgba(255,255,255,0.18)',
  },
  rowFresh: {
    backgroundColor: 'rgba(236,72,153,0.12)',
    borderColor: 'rgba(244,114,182,0.45)',
  },
  avatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  avatarWrapFresh: {
    borderColor: '#F472B6',
    backgroundColor: 'rgba(236,72,153,0.14)',
  },
  freshPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(236,72,153,0.38)',
    borderWidth: 1,
    borderColor: 'rgba(244,114,182,0.6)',
  },
  freshPillText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  name: {
    fontWeight: '700',
    flexShrink: 1,
  },
  onlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: '#4ADE80',
    borderWidth: 2,
    borderColor: '#10131A',
  },
  inviteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: '#BAE6FD',
  },
  inviteText: {
    fontWeight: '800',
  },
  chevron: {
    marginLeft: -2,
  },
});
