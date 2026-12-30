import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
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
import { formatDuration } from '@/features/calls/utils';
import { useI18n, type TranslationKey } from '@/i18n';
import { DraggableFloating } from './FloatingBubble';
import { LivePkLeaderboardModal } from './LivePkLeaderboard';
import { LiveStatusChip } from './LivePrep';
import { loadLiveDirectory, useLiveDirectory } from './liveStore';
import type { UseLivePkResult } from './useLivePk';
import type { LivePkBattle, LiveRoom } from './types';

/** Sunucudaki davet TTL'i (live_pk_invite_ttl); geri sayım çubuğu bunu oranlar. */
const PK_INVITE_TTL_SECONDS = 25;

interface LivePkLayerProps {
  pk: UseLivePkResult;
  isHost: boolean;
  live: LiveRoom;
  meId: string | null;
  pickerOpen: boolean;
  onClosePicker: () => void;
  /** PK'de skor hediyeden gelir; kartın destek düğmesi hediye sekmesini açar. */
  onOpenGift: () => void;
  /** Yayıncı PK daveti almak istemiyorsa ayarlardan kapatır; kart da bunu önerir. */
  pkInvitesAllowed: boolean;
  onDisableInvites: () => Promise<boolean>;
}

interface Side {
  hostId: string;
  name: string;
  avatar: string | null;
  verified: boolean;
  score: number;
}

function sideOf(battle: LivePkBattle, which: 'a' | 'b'): Side {
  return which === 'a'
    ? {
        hostId: battle.hostA,
        name: battle.hostAName,
        avatar: battle.hostAAvatar,
        verified: battle.hostAVerified,
        score: battle.scoreA,
      }
    : {
        hostId: battle.hostB,
        name: battle.hostBName,
        avatar: battle.hostBAvatar,
        verified: battle.hostBVerified,
        score: battle.scoreB,
      };
}

function opponent(battle: LivePkBattle, meId: string | null): Side {
  return sideOf(battle, battle.hostA === meId ? 'b' : 'a');
}

interface FighterSideProps {
  side: Side;
  isMe: boolean;
  leading: boolean;
  running: boolean;
  align: 'left' | 'right';
}

/** Kartın bir kanadı: gradient halkalı avatar, isim + doğrulama, altın skor. */
function FighterSide({ side, isMe, leading, running, align }: FighterSideProps) {
  const { t, formatNumber } = useI18n();
  const right = align === 'right';
  const highlight = leading && running;
  return (
    <View style={[styles.fighter, right ? styles.fighterRight : null]}>
      <View style={styles.avatarWrap}>
        <LinearGradient
          colors={highlight ? ['#FDE68A', '#F59E0B'] : ['#22D3EE', '#A855F7', '#F472B6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatarRing}
        >
          <View style={styles.avatarInner}>
            <Avatar uri={side.avatar} name={side.name} userId={side.hostId} size={44} />
          </View>
        </LinearGradient>
        <View style={[styles.crownBadge, right ? styles.crownBadgeRight : null]}>
          <Ionicons name={highlight ? 'trophy' : 'star'} size={8} color="#7C2D12" />
        </View>
      </View>
      <View style={[styles.fighterNameRow, right ? styles.fighterNameRowRight : null]}>
        <AppText
          variant="small"
          color="#FFFFFF"
          numberOfLines={1}
          style={styles.fighterName}
        >
          {isMe ? t('messages.you') : side.name || t('common.user')}
        </AppText>
        {side.verified ? <VerifiedBadge size={11} /> : null}
      </View>
      <View style={[styles.fighterScoreRow, right ? styles.fighterScoreRowRight : null]}>
        <Ionicons name="gift" size={12} color="#FDE68A" />
        <AppText
          variant="heading"
          color="#FDE68A"
          numberOfLines={1}
          style={styles.fighterScore}
        >
          {formatNumber(side.score)}
        </AppText>
      </View>
    </View>
  );
}

/**
 * PK katmanı: eşleşme skoru, davet kartı ve rakip seçici. Yayın sahibi
 * daveti gönderir, karşı taraf kabul edince iki odanın hediye toplamı
 * yarısındaki sürede yarışır. PK yalnızca iki yayıncı arasındadır.
 */
export function LivePkLayer({
  pk,
  isHost,
  live,
  meId,
  pickerOpen,
  onClosePicker,
  onOpenGift,
  pkInvitesAllowed,
  onDisableInvites,
}: LivePkLayerProps) {
  const { t, formatNumber } = useI18n();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const battle = pk.battle;
  const [inviting, setInviting] = useState<string | null>(null);
  // Yanıt durumu davet kimliğine bağlıdır: yeni davet gelince eski yanıt
  // kendiliğinden geçersiz sayılır, sıfırlamak için efekte gerek yoktur.
  const [answering, setAnswering] = useState<{
    battleId: string | null;
    kind: 'accept' | 'decline';
  } | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [acting, setActing] = useState<'end' | 'cancel' | null>(null);
  const [leaderOpen, setLeaderOpen] = useState(false);
  const { items: directoryItems, status: directoryStatus } = useLiveDirectory();

  // Rakip listesi sahneyle birlikte ısıtılır; seçici açılınca ağ beklenmez.
  useEffect(() => {
    void loadLiveDirectory();
  }, []);
  useEffect(() => {
    if (!pickerOpen) return;
    void loadLiveDirectory();
  }, [pickerOpen]);

  // Hata balonu kendiliğinden düşer; kullanıcı eylemini bloke etmez.
  const errorKey = pk.errorKey;
  const clearError = pk.clearError;
  useEffect(() => {
    if (!errorKey) return undefined;
    const timer = setTimeout(clearError, 2800);
    return () => clearTimeout(timer);
  }, [clearError, errorKey]);

  // İzlenen yayıncı solda durur; izleyici kendi baktığı tarafı tanır.
  const pair = useMemo(() => {
    if (!battle) return null;
    const a = sideOf(battle, 'a');
    const b = sideOf(battle, 'b');
    return a.hostId === live.hostId ? { left: a, right: b } : { left: b, right: a };
  }, [battle, live.hostId]);

  const standing = useMemo(() => {
    if (!pair) return null;
    const total = pair.left.score + pair.right.score;
    if (total <= 0) return { left: 0.5, leader: null as 'left' | 'right' | null };
    let leader: 'left' | 'right' | null = null;
    if (pair.left.score > pair.right.score) leader = 'left';
    else if (pair.right.score > pair.left.score) leader = 'right';
    return {
      left: Math.min(0.94, Math.max(0.06, pair.left.score / total)),
      leader,
    };
  }, [pair]);

  const incomingStandalone =
    pk.incoming && pk.incoming.battleId !== battle?.battleId ? pk.incoming : null;
  const incomingId = incomingStandalone?.battleId ?? null;
  const answeringKind =
    answering !== null && answering.battleId === incomingId ? answering.kind : null;

  // Davet edenin izleyici sayısı dizinden tazelenir (paket sayısı yoksa yedek).
  useEffect(() => {
    if (incomingId) void loadLiveDirectory();
  }, [incomingId]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 2800);
    return () => clearTimeout(timer);
  }, [notice]);

  const inviter = useMemo(
    () => (incomingStandalone ? opponent(incomingStandalone, meId) : null),
    [incomingStandalone, meId]
  );
  const inviterViewers = useMemo(() => {
    if (!incomingStandalone) return 0;
    const fromDirectory = directoryItems.find(
      (room) => room.liveId === incomingStandalone.roomA
    )?.viewerCount;
    return Math.max(incomingStandalone.viewerCountA, fromDirectory ?? 0);
  }, [directoryItems, incomingStandalone]);
  const incomingSeconds = pk.incomingSecondsLeft;
  const inviteProgress =
    incomingSeconds === null
      ? 0
      : Math.max(0, Math.min(1, incomingSeconds / PK_INVITE_TTL_SECONDS));

  const handleRespond = useCallback(
    async (accept: boolean) => {
      if (answeringKind) return;
      setAnswering({ battleId: incomingId, kind: accept ? 'accept' : 'decline' });
      try {
        await pk.respond(accept);
      } finally {
        setAnswering(null);
      }
    },
    [answeringKind, incomingId, pk]
  );

  const handleDisableInvites = useCallback(async () => {
    if (answeringKind) return;
    setAnswering({ battleId: incomingId, kind: 'decline' });
    try {
      // Bekleyen davet önce reddedilir, sonra tercih kalıcı olarak kapanır.
      if (incomingStandalone) await pk.respond(false);
    } finally {
      setAnswering(null);
    }
    const saved = await onDisableInvites();
    setNotice(saved ? 'live.pkInvitesOffToast' : 'errors.saveFailed');
  }, [answeringKind, incomingId, incomingStandalone, onDisableInvites, pk]);

  const handleInvite = useCallback(
    async (targetHostId: string) => {
      setInviting(targetHostId);
      const created = await pk.invite(targetHostId);
      setInviting(null);
      if (created) onClosePicker();
    },
    [onClosePicker, pk]
  );

  // PK iki kişiliktir: başka bir PK'de ya da ortak yayında olan oda aday olamaz.
  const candidates = useMemo(() => {
    const seen = new Set([live.hostId]);
    return directoryItems
      .filter((room) => {
        if (seen.has(room.hostId) || room.liveId === live.liveId) return false;
        if (room.pkBattleId || room.cobroadcastId) return false;
        seen.add(room.hostId);
        return true;
      })
      .slice(0, 12);
  }, [directoryItems, live.hostId, live.liveId]);

  const running = battle?.status === 'active';
  const ended = battle?.status === 'ended';
  const countdown =
    battle && (battle.status === 'invited' || battle.status === 'active') ? pk.secondsLeft : null;
  const leftPct = standing ? Math.round(standing.left * 100) : 50;
  const rightPct = 100 - leftPct;

  // Kart her maçta küçük hap hâlinde açılır; büyütmek kullanıcının isteğine
  // bağlıdır ve yalnızca o maç için geçerlidir. Yeni maç yine küçük başlar.
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const compact = battle !== null && expandedFor !== battle.battleId;
  const pillLabel = running
    ? t('live.pkActive')
    : ended
      ? t('live.pkEnded')
      : t('live.pkPending');

  const handleFinish = useCallback(async () => {
    if (acting) return;
    setActing('end');
    try {
      await pk.finish();
    } finally {
      setActing(null);
    }
  }, [acting, pk]);

  const handleCancel = useCallback(async () => {
    if (acting) return;
    setActing('cancel');
    try {
      await pk.cancel();
    } finally {
      setActing(null);
    }
  }, [acting, pk]);

  const winnerName =
    battle?.winnerHostId && pair
      ? battle.winnerHostId === pair.left.hostId
        ? pair.left.name
        : pair.right.name
      : '';

  const cardW = Math.min(screenW - 24, 430);

  return (
    /* Dokunuş katmanı (sohbet açma) ve üst şerit z-index ile yarışır; PK kartı
       onların üstünde olmazsa davet kartına dokunmak sohbeti açar. */
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.layer]}>
      {battle && pair && standing ? (
        /* Neon PK BATTLE kartı: üstte ortada kurdele, iki yanda halkalı avatar
           ve altın skor, ortada VS + süre, altta iki renkli pay çubuğu. */
        <DraggableFloating
          storageKey="live.pk.strip.v2"
          defaultPosition={({ topInset }) => ({
            // Kart solda açılır; kullanıcı isterse parmakla taşır.
            x: spacing.sm,
            // Başlık şeridi ve bakiyeyi örten kurdelenin altında kalsın diye.
            y: topInset + 118,
          })}
        >
          {compact ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${pillLabel} ${formatNumber(pair.left.score)} - ${formatNumber(pair.right.score)}. ${t('live.pkExpand')}`}
              onPress={() => setExpandedFor(battle.battleId)}
              style={({ pressed }) => [
                styles.miniPill,
                { maxWidth: Math.min(screenW - 32, 420) },
                pressed ? { opacity: 0.85 } : null,
              ]}
            >
              <Ionicons
                name={ended ? 'trophy' : 'thunderstorm'}
                size={11}
                color="#FDE68A"
              />
              <AppText variant="small" color="#FDE68A" numberOfLines={1} style={styles.miniTag}>
                {pillLabel}
              </AppText>
              {countdown !== null ? (
                <AppText
                  variant="small"
                  color="#FFFFFF"
                  numberOfLines={1}
                  style={styles.miniCountdown}
                >
                  {formatDuration(countdown)}
                </AppText>
              ) : null}
              <AppText
                variant="small"
                color="rgba(255,255,255,0.88)"
                numberOfLines={1}
                style={styles.miniScore}
              >
                {formatNumber(pair.left.score)} · {formatNumber(pair.right.score)}
              </AppText>
              <Ionicons name="expand-outline" size={12} color="rgba(255,255,255,0.72)" />
              <View style={styles.miniBar} pointerEvents="none">
                <View style={[styles.miniBarLeft, { width: `${leftPct}%` }]} />
                <View style={styles.miniBarRight} />
              </View>
            </Pressable>
          ) : (
            <View style={{ width: cardW }}>
              <LinearGradient
                colors={['#A855F7', '#EC4899', '#FB923C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cardBorder}
              >
                <View style={styles.cardInner}>
                  <LinearGradient
                    colors={['rgba(124,58,237,0.32)', 'rgba(18,14,34,0.98)', 'rgba(219,39,119,0.22)']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardTint}
                    pointerEvents="none"
                  />

                  {/* Üstte ortada taşan PK BATTLE kurdelesi. */}
                  <View style={styles.ribbonWrap} pointerEvents="none">
                    <LinearGradient
                      colors={['#F472B6', '#A855F7']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.ribbon}
                    >
                      <Ionicons
                        name={ended ? 'trophy' : 'thunderstorm'}
                        size={12}
                        color="#FDE68A"
                      />
                      <AppText variant="small" color="#FFFFFF" style={styles.ribbonText}>
                        {t('live.pkBattle')}
                      </AppText>
                    </LinearGradient>
                  </View>

                  {/* Sağ üstte küçük araçlar: sıralama, küçült/ kapat. */}
                  <View style={styles.cardTools}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('live.pkLeaderOpen')}
                      onPress={() => setLeaderOpen(true)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      style={({ pressed }) => [
                        styles.cardIconButton,
                        pressed ? { opacity: 0.74 } : null,
                      ]}
                    >
                      <Ionicons name="trophy-outline" size={12} color="#FDE68A" />
                    </Pressable>
                    {ended ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('common.close')}
                        onPress={() => pk.dismiss(battle.battleId)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        style={({ pressed }) => [
                          styles.cardIconButton,
                          pressed ? { opacity: 0.74 } : null,
                        ]}
                      >
                        <Ionicons name="close" size={13} color="#FFFFFF" />
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('live.pkMinimize')}
                        onPress={() => setExpandedFor(null)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        style={({ pressed }) => [
                          styles.cardIconButton,
                          pressed ? { opacity: 0.74 } : null,
                        ]}
                      >
                        <Ionicons name="contract-outline" size={12} color="#FFFFFF" />
                      </Pressable>
                    )}
                  </View>

                  <View style={styles.fightRow}>
                    <FighterSide
                      side={pair.left}
                      isMe={pair.left.hostId === meId}
                      leading={standing.leader === 'left'}
                      running={running}
                      align="left"
                    />

                    <View style={styles.centerCol}>
                      <AppText color="#FFFFFF" style={styles.vsText}>
                        VS
                      </AppText>
                      {running && countdown !== null ? (
                        <View style={styles.timerPill}>
                          <Ionicons name="stopwatch-outline" size={11} color="#FFFFFF" />
                          <AppText variant="small" color="#FFFFFF" style={styles.timerText}>
                            {formatDuration(countdown)}
                          </AppText>
                        </View>
                      ) : ended ? (
                        <View style={styles.timerPill}>
                          <AppText variant="small" color="#FFFFFF" style={styles.timerText}>
                            {t('live.pkEnded')}
                          </AppText>
                        </View>
                      ) : (
                        <View style={styles.waitPill}>
                          <PulseDot size={5} color="#FDE68A" />
                          <AppText color="#FDE68A" numberOfLines={2} style={styles.waitText}>
                            {t('live.pkWaiting')}
                          </AppText>
                        </View>
                      )}
                    </View>

                    <FighterSide
                      side={pair.right}
                      isMe={pair.right.hostId === meId}
                      leading={standing.leader === 'right'}
                      running={running}
                      align="right"
                    />
                  </View>

                  {ended ? (
                    <View style={styles.resultBanner}>
                      <Ionicons
                        name={battle.winnerHostId ? 'trophy' : 'hand-left-outline'}
                        size={13}
                        color="#FDE68A"
                      />
                      <AppText
                        variant="small"
                        color="#FDE68A"
                        numberOfLines={1}
                        style={styles.resultBannerText}
                      >
                        {battle.winnerHostId
                          ? t('live.pkWinner', { name: winnerName || t('common.user') })
                          : t('live.pkDraw')}
                      </AppText>
                    </View>
                  ) : null}

                  <View style={styles.pctRow}>
                    <AppText variant="small" color="#67E8F9" style={styles.pctText}>
                      %{leftPct}
                    </AppText>
                    <AppText variant="small" color="#F9A8D4" style={styles.pctText}>
                      %{rightPct}
                    </AppText>
                  </View>
                  <View style={styles.payBar} pointerEvents="none">
                    <View style={[styles.payHalf, { flex: leftPct }]}>
                      <LinearGradient
                        colors={['#22D3EE', '#3B82F6']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.payFill}
                      />
                    </View>
                    <View style={[styles.payHalf, { flex: rightPct }]}>
                      <LinearGradient
                        colors={['#F472B6', '#EF4444']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.payFill}
                      />
                    </View>
                  </View>

                  {ended ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.close')}
                      onPress={() => pk.dismiss(battle.battleId)}
                      style={({ pressed }) => [
                        styles.cardAction,
                        styles.cardActionClose,
                        pressed ? { opacity: 0.84 } : null,
                      ]}
                    >
                      <Ionicons name="close" size={14} color="#FFFFFF" />
                      <AppText variant="small" color="#FFFFFF" style={styles.cardActionText}>
                        {t('common.close')}
                      </AppText>
                    </Pressable>
                  ) : isHost && running ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('live.pkEnd')}
                      accessibilityState={{ busy: acting === 'end', disabled: acting !== null }}
                      disabled={acting !== null}
                      onPress={() => void handleFinish()}
                      style={({ pressed }) => [
                        styles.cardAction,
                        pressed ? { opacity: 0.86 } : null,
                        acting === 'cancel' ? { opacity: 0.6 } : null,
                      ]}
                    >
                      <LinearGradient
                        colors={['#EF4444', '#BE185D']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                      />
                      {acting === 'end' ? (
                        <PulseDot size={9} color="#FFFFFF" />
                      ) : (
                        <Ionicons name="flag" size={13} color="#FFFFFF" />
                      )}
                      <AppText variant="small" color="#FFFFFF" style={styles.cardActionText}>
                        {acting === 'end' ? t('live.pkEnding') : t('live.pkEnd')}
                      </AppText>
                    </Pressable>
                  ) : battle.status === 'invited' && battle.hostA === meId ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('live.pkCancel')}
                      accessibilityState={{ busy: acting === 'cancel', disabled: acting !== null }}
                      disabled={acting !== null}
                      onPress={() => void handleCancel()}
                      style={({ pressed }) => [
                        styles.cardAction,
                        styles.cardActionClose,
                        pressed ? { opacity: 0.84 } : null,
                        acting === 'end' ? { opacity: 0.6 } : null,
                      ]}
                    >
                      {acting === 'cancel' ? (
                        <PulseDot size={9} color="#FFFFFF" />
                      ) : (
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      )}
                      <AppText variant="small" color="#FFFFFF" style={styles.cardActionText}>
                        {acting === 'cancel' ? t('live.pkCancelling') : t('live.pkCancel')}
                      </AppText>
                    </Pressable>
                  ) : !isHost && running ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('live.pkSupport')}
                      onPress={onOpenGift}
                      style={({ pressed }) => [
                        styles.cardAction,
                        pressed ? { opacity: 0.86 } : null,
                      ]}
                    >
                      <LinearGradient
                        colors={['#F59E0B', '#DB2777']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                      />
                      <Ionicons name="gift" size={13} color="#FFFFFF" />
                      <AppText variant="small" color="#FFFFFF" style={styles.cardActionText}>
                        {t('live.pkSupport')}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </LinearGradient>
            </View>
          )}
        </DraggableFloating>
      ) : null}

      {incomingStandalone && inviter && pkInvitesAllowed ? (
        <View style={[styles.inviteCard, { bottom: insets.bottom + 150 }]}>
          <LinearGradient
            colors={['rgba(124,58,237,0.46)', 'rgba(219,39,119,0.24)', 'rgba(14,17,25,0.97)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.inviteAccent} pointerEvents="none" />

          <View style={styles.inviteHead}>
            <View style={styles.inviteTag}>
              <Ionicons name="thunderstorm" size={12} color="#FDE68A" />
              <AppText variant="small" color="#FDE68A" style={styles.inviteTagText}>
                {t('live.pkIncomingTitle')}
              </AppText>
            </View>
            <View style={{ flex: 1 }} />
            {incomingSeconds !== null ? (
              <View style={styles.inviteCountdown}>
                <Ionicons name="time-outline" size={12} color="#FFFFFF" />
                <AppText variant="small" color="#FFFFFF" style={styles.inviteCountdownText}>
                  {formatDuration(incomingSeconds)}
                </AppText>
              </View>
            ) : null}
          </View>

          <View style={styles.inviteWho}>
            <View style={styles.inviteAvatarRing}>
              <Avatar
                uri={inviter.avatar}
                name={inviter.name}
                userId={inviter.hostId}
                size={52}
              />
            </View>
            <View style={styles.inviteWhoText}>
              <View style={styles.inviteNameRow}>
                <AppText
                  variant="heading"
                  color="#FFFFFF"
                  numberOfLines={1}
                  style={styles.inviteName}
                >
                  {inviter.name || t('common.user')}
                </AppText>
                {inviter.verified ? <VerifiedBadge size={13} /> : null}
              </View>
              <View style={styles.inviteMetaRow}>
                <View style={styles.inviteLiveChip}>
                  <PulseDot size={5} color="#FFFFFF" />
                  <AppText variant="small" color="#FFFFFF" style={styles.inviteLiveText}>
                    {t('live.badge')}
                  </AppText>
                </View>
                <View style={styles.inviteViewerChip}>
                  <Ionicons name="eye-outline" size={12} color="rgba(255,255,255,0.86)" />
                  <AppText
                    variant="small"
                    color="rgba(255,255,255,0.9)"
                    numberOfLines={1}
                    style={styles.inviteMetaText}
                  >
                    {t('live.viewers', { count: inviterViewers })}
                  </AppText>
                </View>
              </View>
            </View>
          </View>

          <AppText variant="caption" color="rgba(255,255,255,0.84)" style={styles.inviteSub}>
            {t('live.pkIncomingSub')}
          </AppText>

          {incomingSeconds !== null ? (
            <View style={styles.inviteProgressTrack} pointerEvents="none">
              <View style={[styles.inviteProgressBar, { width: `${inviteProgress * 100}%` }]} />
            </View>
          ) : null}

          <View style={styles.inviteActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('live.pkDecline')}
              accessibilityState={{
                disabled: answeringKind !== null,
                busy: answeringKind === 'decline',
              }}
              disabled={answeringKind !== null}
              onPress={() => void handleRespond(false)}
              style={({ pressed }) => [
                styles.inviteDecline,
                pressed ? { opacity: 0.82 } : null,
                answeringKind === 'decline' ? { opacity: 0.6 } : null,
              ]}
            >
              {answeringKind === 'decline' ? (
                <PulseDot size={10} color="#FFFFFF" />
              ) : (
                <Ionicons name="close" size={17} color="#FFFFFF" />
              )}
              <AppText variant="body" color="#FFFFFF" style={styles.inviteDeclineText}>
                {t('live.pkDecline')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('live.pkAccept')}
              accessibilityState={{
                disabled: answeringKind !== null,
                busy: answeringKind === 'accept',
              }}
              disabled={answeringKind !== null}
              onPress={() => void handleRespond(true)}
              style={({ pressed }) => [
                styles.inviteAccept,
                pressed ? { opacity: 0.88 } : null,
                answeringKind === 'accept' ? { opacity: 0.75 } : null,
              ]}
            >
              <LinearGradient
                colors={['#FF3DC8', '#A855F7']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {answeringKind === 'accept' ? (
                <PulseDot size={10} color="#FFFFFF" />
              ) : (
                <Ionicons name="thunderstorm" size={16} color="#FFFFFF" />
              )}
              <AppText variant="body" color="#FFFFFF" style={styles.inviteAcceptText}>
                {t('live.pkAccept')}
              </AppText>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('live.pkDisableInvites')}
            disabled={answeringKind !== null}
            onPress={() => void handleDisableInvites()}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            style={({ pressed }) => [styles.inviteMuteRow, pressed ? { opacity: 0.7 } : null]}
          >
            <Ionicons name="notifications-off-outline" size={12} color="rgba(255,255,255,0.64)" />
            <AppText variant="small" color="rgba(255,255,255,0.68)" style={styles.inviteMuteText}>
              {t('live.pkDisableInvites')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {notice ? (
        <View style={[styles.noticeToast, { bottom: insets.bottom + 150 }]} pointerEvents="none">
          <Ionicons name="checkmark-circle" size={15} color="#86EFAC" />
          <AppText variant="small" color="#FFFFFF">
            {t(notice)}
          </AppText>
        </View>
      ) : null}

      {pk.errorKey ? (
        <View style={[styles.snackbar, { bottom: insets.bottom + 150 }]}>
          <Ionicons name="alert-circle" size={14} color="#FCA5A5" />
          <AppText variant="small" color="#FFFFFF">
            {t(pk.errorKey)}
          </AppText>
        </View>
      ) : null}

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={onClosePicker}>
        <View style={styles.sheetScrim}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('live.chatClose')}
            onPress={onClosePicker}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <View style={styles.sheetHead}>
              <View style={{ flex: 1 }}>
                <AppText variant="heading" color="#FFFFFF">
                  {t('live.pkPick')}
                </AppText>
                <AppText variant="small" color="rgba(255,255,255,0.66)">
                  {t('live.pkPickHint')}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={onClosePicker}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.sheetClose}
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            {candidates.length === 0 ? (
              <View style={styles.sheetEmpty}>
                {directoryStatus === 'loading' ? (
                  <LiveStatusChip label={t('live.prep.finding')} />
                ) : (
                  <AppText variant="body" color="rgba(255,255,255,0.72)">
                    {t('live.pkPickEmpty')}
                  </AppText>
                )}
              </View>
            ) : (
              <ScrollView
                style={styles.sheetList}
                contentContainerStyle={{ gap: spacing.sm }}
                keyboardShouldPersistTaps="handled"
              >
                {candidates.map((room) => {
                  const busy = inviting === room.hostId;
                  return (
                    <Pressable
                      key={room.liveId}
                      accessibilityRole="button"
                      accessibilityLabel={t('live.pkSend')}
                      disabled={busy}
                      onPress={() => void handleInvite(room.hostId)}
                      style={({ pressed }) => [
                        styles.candidate,
                        pressed ? { opacity: 0.82 } : null,
                        busy ? { opacity: 0.6 } : null,
                      ]}
                    >
                      <Avatar
                        uri={room.host?.avatarUrl ?? null}
                        name={room.host?.displayName ?? null}
                        userId={room.hostId}
                        size={38}
                      />
                      <View style={{ flex: 1 }}>
                        <View style={styles.candidateNameRow}>
                          <AppText
                            variant="body"
                            color="#FFFFFF"
                            numberOfLines={1}
                            style={styles.candidateName}
                          >
                            {room.host?.displayName ?? t('common.user')}
                          </AppText>
                          {room.host?.verified ? <VerifiedBadge size={12} /> : null}
                        </View>
                        <AppText variant="small" color="rgba(255,255,255,0.66)" numberOfLines={1}>
                          {room.title || t('live.title')} ·{' '}
                          {t('live.viewers', { count: room.viewerCount })}
                        </AppText>
                      </View>
                      {busy ? (
                        <View style={styles.candidateAction}>
                          <PulseDot size={9} color="#0B0D10" />
                          <AppText variant="small" color="#0B0D10" style={{ fontWeight: '700' }}>
                            {t('live.pkSendWait')}
                          </AppText>
                        </View>
                      ) : (
                        <View style={styles.candidateAction}>
                          <Ionicons name="thunderstorm-outline" size={14} color="#0B0D10" />
                          <AppText variant="small" color="#0B0D10" style={{ fontWeight: '700' }}>
                            {t('live.pkSend')}
                          </AppText>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <LivePkLeaderboardModal visible={leaderOpen} onClose={() => setLeaderOpen(false)} />
    </View>
  );
}

const CARD = {
  backgroundColor: 'rgba(20,24,33,0.82)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.12)',
} as const;

const styles = StyleSheet.create({
  layer: {
    zIndex: 6,
  },
  /** Neon dış çerçeve: mor-pembe-turuncu gradient ince halka. */
  cardBorder: {
    borderRadius: 24,
    padding: 2,
    shadowColor: '#A855F7',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  cardInner: {
    borderRadius: 22,
    paddingTop: 22,
    paddingBottom: 11,
    paddingHorizontal: 10,
    gap: 7,
    backgroundColor: '#100C20',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cardTint: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 21,
  },
  ribbonWrap: {
    position: 'absolute',
    top: -14,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 3,
  },
  ribbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 27,
    paddingHorizontal: 15,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: '#DB2777',
    shadowOpacity: 0.55,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
  ribbonText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  cardTools: {
    position: 'absolute',
    top: 7,
    right: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    zIndex: 4,
  },
  cardIconButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  fightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 4,
    paddingHorizontal: 2,
    marginTop: 4,
  },
  fighter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: 4,
  },
  fighterRight: {
    alignItems: 'flex-end',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarRing: {
    padding: 2.5,
    borderRadius: radius.full,
  },
  avatarInner: {
    padding: 1.5,
    borderRadius: radius.full,
    backgroundColor: '#171126',
  },
  crownBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDE68A',
    borderWidth: 1.5,
    borderColor: '#100C20',
  },
  crownBadgeRight: {
    right: undefined,
    left: -2,
  },
  fighterNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    maxWidth: '100%',
  },
  fighterNameRowRight: {
    justifyContent: 'flex-end',
  },
  fighterName: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
  },
  fighterScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  fighterScoreRowRight: {
    justifyContent: 'flex-end',
  },
  fighterScore: {
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(245,158,11,0.55)',
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 1 },
  },
  centerCol: {
    width: 86,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 8,
  },
  vsText: {
    fontSize: 27,
    lineHeight: 31,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.6,
    textShadowColor: '#EC4899',
    textShadowRadius: 13,
    textShadowOffset: { width: 0, height: 0 },
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(8,7,18,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  timerText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  waitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(8,7,18,0.84)',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.26)',
    maxWidth: 86,
  },
  waitText: {
    fontSize: 8.5,
    lineHeight: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  resultBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(253,230,138,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.26)',
  },
  resultBannerText: {
    fontWeight: '800',
    flexShrink: 1,
  },
  pctRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 3,
    marginTop: 1,
  },
  pctText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  payBar: {
    flexDirection: 'row',
    height: 9,
    gap: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.1)',
    padding: 1,
  },
  payHalf: {
    height: '100%',
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  payFill: {
    flex: 1,
  },
  cardAction: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    marginTop: 2,
  },
  cardActionClose: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  cardActionText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  /** Küçültülmüş hap: tek satırda etiket, süre, skor; altta ince pay çubuğu. */
  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 10,
    paddingRight: 7,
    paddingTop: 6,
    paddingBottom: 9,
    overflow: 'hidden',
    ...CARD,
    borderRadius: radius.full,
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  miniTag: {
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  miniCountdown: {
    fontSize: 10,
    lineHeight: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  miniScore: {
    fontSize: 10,
    lineHeight: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  miniBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    flexDirection: 'row',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  miniBarLeft: {
    backgroundColor: '#22D3EE',
  },
  miniBarRight: {
    flex: 1,
    backgroundColor: '#F472B6',
  },
  inviteCard: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
    padding: spacing.md,
    paddingTop: spacing.md + 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(14,17,25,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  inviteAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255,61,200,0.85)',
  },
  inviteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inviteTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inviteTagText: {
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  inviteCountdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  inviteCountdownText: {
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  inviteWho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  inviteAvatarRing: {
    padding: 3,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: 'rgba(255,61,200,0.72)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  inviteWhoText: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  inviteNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inviteName: {
    flexShrink: 1,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  inviteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  inviteLiveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: '#EF4444',
  },
  inviteLiveText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  inviteViewerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  inviteMetaText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  inviteSub: {
    lineHeight: 17,
  },
  inviteProgressTrack: {
    height: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  inviteProgressBar: {
    height: 4,
    borderRadius: radius.full,
    backgroundColor: '#FDE68A',
  },
  inviteActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 2,
  },
  inviteDecline: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  inviteDeclineText: {
    fontWeight: '800',
  },
  inviteAccept: {
    flex: 1.25,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.full,
    overflow: 'hidden',
    shadowColor: '#DB2777',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  inviteAcceptText: {
    fontWeight: '800',
  },
  inviteMuteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
  },
  inviteMuteText: {
    fontWeight: '600',
  },
  noticeToast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '88%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,13,16,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(134,239,172,0.34)',
  },
  snackbar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(69,10,10,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.4)',
  },
  sheetScrim: {
    flex: 1,
    backgroundColor: 'rgba(4,6,10,0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: '#10131A',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  sheetEmpty: {
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetList: {
    flexGrow: 0,
    maxHeight: 320,
  },
  candidate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  candidateNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  candidateName: {
    flexShrink: 1,
  },
  candidateAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: '#FDE68A',
  },
});
