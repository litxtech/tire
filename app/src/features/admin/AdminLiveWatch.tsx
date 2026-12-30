import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  AudioSession,
  LiveKitRoom,
  useConnectionState,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
  VideoTrack,
} from '@livekit/react-native';
import { ConnectionState, Track, type RoomOptions } from 'livekit-client';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc, type CallRow } from '@/features/admin/api';
import { fetchAdminLiveToken, type LiveKitToken } from '@/features/livekit/api';

/**
 * Yönetici canlı görüşme izleme katmanı.
 *
 * Telefon ve tablette tam ekran açılır; iki tarafın görüntüsü yarı saydam,
 * ince çerçeveli ve yuvarlak köşeli cam pencerelerde yan yana (geniş ekranda)
 * veya alt alta (dikeyde) gösterilir. Ekranda yalnızca üç eylem vardır:
 * Çık · Ban · Sil. İzleme başlangıcı sunucuda denetim kaydına yazılır; görüntü
 * veya ses kaydedilmez ve tarafların ekranında herhangi bir uyarı gösterilmez.
 */

const OBSERVER_PREFIX = 'six7_admin_observer_';
const BAN_PRESETS: { label: string; hours: number }[] = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

type BanMode = 'timed' | 'permanent';
type TargetAction = 'ban' | 'delete';

interface TargetPerson {
  id: string;
  username: string;
  roleLabel: string;
}

interface TokenState {
  key: string;
  token?: LiveKitToken;
  error?: string;
}

interface ConnectionSnapshot {
  key: string;
  error: string | null;
  ended: boolean;
}

// RN'de tek-PeerConnection modu uzak kamerayı bağlamaz; gözlemci de aynı
// ayarlarla bağlanır ki karşı tarafın görüntüsü siyah kalmasın.
const watchRoomOptions: RoomOptions = {
  singlePeerConnection: false,
  adaptiveStream: true,
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
  reconnectPolicy: {
    nextRetryDelayInMs: (context) => Math.min(500 * 2 ** context.retryCount, 5000),
  },
};

function liveErrorMessage(error: unknown): string {
  if (error instanceof Error && /connect|websocket|signal/i.test(error.message)) {
    return 'Görüşme odasına bağlanılamadı. Görüşme sona ermiş olabilir.';
  }
  return adminErrorMessage(error);
}

function banDurationLabel(hours: number): string {
  if (hours % 24 === 0 && hours >= 24) {
    const days = hours / 24;
    return days === 30 ? '30 gün' : `${days} gün`;
  }
  return `${hours} saat`;
}

export function AdminLiveWatch({
  call,
  onClose,
  inline = false,
  onUserDeleted,
}: {
  call: CallRow;
  onClose: () => void;
  inline?: boolean;
  onUserDeleted?: (userId: string) => void;
}) {
  const { me, has, isSuper } = useAdmin();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const requestKey = `${call.id}:${attempt}`;
  const [tokenState, setTokenState] = useState<TokenState | null>(null);
  const [connection, setConnection] = useState<ConnectionSnapshot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bannedIds, setBannedIds] = useState<Set<string>>(() => new Set());
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [chooser, setChooser] = useState<TargetAction | null>(null);
  const [banTarget, setBanTarget] = useState<TargetPerson | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);
  const [banError, setBanError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TargetPerson | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canBan = has('users.manage') && Boolean(me);
  const canDelete = isSuper && Boolean(me);

  const participants = useMemo<TargetPerson[]>(
    () => [
      { id: call.caller_id, username: call.caller_username, roleLabel: 'Arayan' },
      { id: call.callee_id, username: call.callee_username, roleLabel: 'Cevaplayan' },
    ],
    [call.callee_id, call.callee_username, call.caller_id, call.caller_username]
  );

  useEffect(() => {
    let alive = true;
    fetchAdminLiveToken(call.id)
      .then((next) => {
        if (alive) setTokenState({ key: requestKey, token: next });
      })
      .catch((caught) => {
        if (alive) setTokenState({ key: requestKey, error: liveErrorMessage(caught) });
      });
    return () => {
      alive = false;
    };
  }, [call.id, requestKey]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  const currentToken = tokenState?.key === requestKey ? tokenState : null;
  const token = currentToken?.token ?? null;
  const loadingToken = currentToken === null;
  const tokenError = currentToken?.error ?? null;
  const connectionError = connection?.key === requestKey ? connection.error : null;
  const ended = connection?.key === requestKey ? connection.ended : false;

  const openBan = useCallback((target: TargetPerson) => {
    setBanError(null);
    setBanReason('');
    setBanMode('timed');
    setBanHours(24);
    setBanTarget(target);
  }, []);

  const openDelete = useCallback((target: TargetPerson) => {
    setDeleteError(null);
    setDeleteReason('');
    setDeleteTarget(target);
  }, []);

  const chooseTarget = (action: TargetAction, person: TargetPerson) => {
    setChooser(null);
    if (action === 'ban') openBan(person);
    else openDelete(person);
  };

  const startAction = (action: TargetAction) => {
    if (action === 'ban' && !canBan) return;
    if (action === 'delete' && !canDelete) return;
    const blocked = action === 'ban' ? bannedIds : deletedIds;
    const candidates = participants.filter(
      (person) => person.id !== me?.user_id && !blocked.has(person.id)
    );
    if (candidates.length === 0) {
      setNotice(action === 'ban' ? 'Banlanacak uygun katılımcı yok.' : 'Silinecek uygun hesap yok.');
      return;
    }
    if (candidates.length === 1) {
      if (action === 'ban') openBan(candidates[0]);
      else openDelete(candidates[0]);
      return;
    }
    setChooser(action);
  };

  const submitBan = async () => {
    if (!banTarget || banBusy) return;
    const reason = banReason.trim();
    if (reason.length < 3) {
      setBanError('Ban nedeni en az 3 karakter olmalı.');
      return;
    }
    setBanBusy(true);
    setBanError(null);
    try {
      const durationHours = banMode === 'timed' ? banHours : null;
      await adminRpc('admin_ban_user', {
        p_user_id: banTarget.id,
        p_duration_hours: durationHours,
        p_reason: reason,
      });
      setBannedIds((prev) => new Set(prev).add(banTarget.id));
      const durationText =
        banMode === 'timed' ? `${banDurationLabel(banHours)} süreyle` : 'kalıcı olarak';
      setNotice(`@${banTarget.username} ${durationText} banlandı.`);
      setBanTarget(null);
    } catch (caught) {
      setBanError(adminErrorMessage(caught));
    } finally {
      setBanBusy(false);
    }
  };

  const submitDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    const reason = deleteReason.trim();
    if (reason.length < 10) {
      setDeleteError('Silme gerekçesi en az 10 karakter olmalı.');
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await adminRpc('admin_hard_delete_user', {
        p_user_id: deleteTarget.id,
        p_reason: reason,
      });
      setDeletedIds((prev) => new Set(prev).add(deleteTarget.id));
      setNotice(`@${deleteTarget.username} hesabı silindi; kurtarma arşivine taşındı.`);
      setDeleteTarget(null);
      onUserDeleted?.(deleteTarget.id);
    } catch (caught) {
      setDeleteError(adminErrorMessage(caught));
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleBack = () => {
    if (banTarget) {
      if (!banBusy) setBanTarget(null);
      return;
    }
    if (deleteTarget) {
      if (!deleteBusy) setDeleteTarget(null);
      return;
    }
    if (chooser) {
      setChooser(null);
      return;
    }
    onClose();
  };

  const slots = [
    { id: call.caller_id, username: call.caller_username, roleLabel: 'Arayan' },
    { id: call.callee_id, username: call.callee_username, roleLabel: 'Cevaplayan' },
  ];

  const renderPlaceholderTiles = (state: 'loading' | 'error' | 'ended') => (
    <View style={[styles.tiles, wide ? styles.tilesWide : null]}>
      {slots.map((slot) => (
        <View key={`${slot.id}-${state}`} style={styles.tile}>
          <View style={styles.tilePlaceholder}>
            {state === 'loading' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons
                name={state === 'error' ? 'cloud-offline-outline' : 'call-outline'}
                size={28}
                color="rgba(255,255,255,0.72)"
              />
            )}
            <AppText variant="small" color="rgba(255,255,255,0.82)" style={{ textAlign: 'center' }}>
              {state === 'loading'
                ? 'Denetim bağlantısı hazırlanıyor…'
                : state === 'error'
                  ? tokenError || 'Bağlantı kurulamadı'
                  : 'Görüşme sona erdi'}
            </AppText>
          </View>
          <TileLabel username={slot.username} roleLabel={slot.roleLabel} />
        </View>
      ))}
    </View>
  );

  const content = (
    <>
      <StatusBar hidden style="light" />
      <View style={[styles.root, inline ? styles.inlineRoot : null]}>
        <View
          style={[
            styles.content,
            { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          {notice ? (
            <View style={styles.notice} pointerEvents="none">
              <AppText variant="small" color="#FFFFFF" style={{ textAlign: 'center' }}>
                {notice}
              </AppText>
            </View>
          ) : null}

          {loadingToken ? (
            renderPlaceholderTiles('loading')
          ) : tokenError ? (
            renderPlaceholderTiles('error')
          ) : ended ? (
            renderPlaceholderTiles('ended')
          ) : token ? (
            <View style={{ flex: 1 }}>
              <LiveKitRoom
                key={requestKey}
                serverUrl={token.url}
                token={token.token}
                connect
                audio={false}
                video={false}
                options={watchRoomOptions}
                onConnected={() => setConnection({ key: requestKey, error: null, ended: false })}
                onDisconnected={() => setConnection({ key: requestKey, error: null, ended: true })}
                onError={(error) =>
                  setConnection({
                    key: requestKey,
                    error: liveErrorMessage(error),
                    ended: false,
                  })
                }
              >
                <GlassStage call={call} slots={slots} wide={wide} />
              </LiveKitRoom>
              {connectionError ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bağlantıyı yeniden dene"
                  onPress={retry}
                  style={styles.errorCard}
                >
                  <Ionicons name="cloud-offline-outline" size={22} color="#FFFFFF" />
                  <AppText variant="caption" color="#FFFFFF" style={{ textAlign: 'center' }}>
                    {connectionError}
                  </AppText>
                  <AppText variant="small" color="rgba(255,255,255,0.7)">
                    Dokununca yeniden bağlanır.
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.actions}>
            <GlassAction
              icon="close"
              label="Çık"
              tint="neutral"
              onPress={onClose}
              accessibilityLabel="İzlemeyi kapat"
            />
            {canBan ? (
              <GlassAction
                icon="ban-outline"
                label="Ban"
                tint="warning"
                onPress={() => startAction('ban')}
                accessibilityLabel="Katılımcıyı banla"
              />
            ) : null}
            {canDelete ? (
              <GlassAction
                icon="trash-outline"
                label="Sil"
                tint="danger"
                onPress={() => startAction('delete')}
                accessibilityLabel="Katılımcı hesabını sil"
              />
            ) : null}
          </View>
        </View>

        {chooser ? (
          <View style={styles.overlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Seçimi kapat"
              onPress={() => setChooser(null)}
            />
            <View style={styles.glassCard}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" color="#FFFFFF">
                    {chooser === 'ban' ? 'Kim banlansın?' : 'Hangi hesap silinsin?'}
                  </AppText>
                  <AppText variant="caption" color="rgba(255,255,255,0.68)">
                    @{call.caller_username} ↔ @{call.callee_username}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  hitSlop={10}
                  onPress={() => setChooser(null)}
                >
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>
              <View style={{ gap: spacing.sm }}>
                {participants.map((person) => {
                  const isSelf = person.id === me?.user_id;
                  const banned = bannedIds.has(person.id);
                  const deleted = deletedIds.has(person.id);
                  const disabled = isSelf || banned || deleted;
                  return (
                    <Pressable
                      key={person.id}
                      accessibilityRole="button"
                      accessibilityLabel={`@${person.username} ${person.roleLabel}`}
                      accessibilityState={{ disabled }}
                      disabled={disabled}
                      onPress={() => chooseTarget(chooser, person)}
                      style={({ pressed }) => [
                        styles.pickRow,
                        disabled ? { opacity: 0.45 } : null,
                        pressed ? { opacity: 0.75 } : null,
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <AppText variant="body" color="#FFFFFF" numberOfLines={1}>
                          @{person.username}
                        </AppText>
                        <AppText variant="caption" color="rgba(255,255,255,0.65)">
                          {person.roleLabel}
                        </AppText>
                      </View>
                      {isSelf ? (
                        <AppText variant="small" color="rgba(255,255,255,0.65)">
                          Siz
                        </AppText>
                      ) : banned ? (
                        <AppText variant="small" color="#FCA5A5">
                          Banlandı
                        </AppText>
                      ) : deleted ? (
                        <AppText variant="small" color="#FCA5A5">
                          Silindi
                        </AppText>
                      ) : (
                        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ) : null}

        {banTarget ? (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.overlay}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Ban penceresini kapat"
              onPress={() => {
                if (!banBusy) setBanTarget(null);
              }}
            />
            <View style={styles.glassCard}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" color="#FFFFFF">
                    @{banTarget.username} için ban
                  </AppText>
                  <AppText variant="caption" color="rgba(255,255,255,0.68)">
                    {banTarget.roleLabel} · Süreli veya kalıcı hesap banı
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  hitSlop={10}
                  onPress={() => {
                    if (!banBusy) setBanTarget(null);
                  }}
                >
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xs }}
              >
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: banMode === 'timed' }}
                    onPress={() => setBanMode('timed')}
                    style={[styles.modeChip, banMode === 'timed' ? styles.modeChipActive : null]}
                  >
                    <AppText variant="caption" color="#FFFFFF">
                      Süreli
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: banMode === 'permanent' }}
                    onPress={() => setBanMode('permanent')}
                    style={[
                      styles.modeChip,
                      banMode === 'permanent' ? styles.modeChipActive : null,
                    ]}
                  >
                    <AppText variant="caption" color="#FFFFFF">
                      Kalıcı
                    </AppText>
                  </Pressable>
                </View>

                {banMode === 'timed' ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="caption" color="rgba(255,255,255,0.7)">
                      Ban süresi
                    </AppText>
                    <View style={styles.presetRow}>
                      {BAN_PRESETS.map((preset) => {
                        const active = banHours === preset.hours;
                        return (
                          <Pressable
                            key={preset.hours}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setBanHours(preset.hours)}
                            style={[styles.presetChip, active ? styles.presetChipActive : null]}
                          >
                            <AppText variant="small" color="#FFFFFF">
                              {preset.label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <AppText variant="small" color="rgba(255,255,255,0.55)">
                      Süre dolunca hesap otomatik olarak yeniden etkinleştirilir.
                    </AppText>
                  </View>
                ) : (
                  <View style={styles.warnBox}>
                    <AppText variant="caption" color="#FDE68A">
                      Kalıcı ban bir yönetici kaldırana kadar sürer.
                    </AppText>
                  </View>
                )}

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color="rgba(255,255,255,0.7)">
                    Gerekçe (zorunlu)
                  </AppText>
                  <TextInput
                    value={banReason}
                    onChangeText={setBanReason}
                    placeholder="Ban nedenini yazın…"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    multiline
                    maxLength={500}
                    style={styles.input}
                    textAlignVertical="top"
                  />
                </View>
                <AppText variant="small" color="rgba(255,255,255,0.55)">
                  İşlem kullanıcının oturumlarını iptal eder ve denetim kaydına yazılır.
                </AppText>
                {banError ? (
                  <View style={styles.errorBox}>
                    <AppText variant="caption" color="#FCA5A5">
                      {banError}
                    </AppText>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label="Vazgeç"
                    variant="secondary"
                    disabled={banBusy}
                    onPress={() => setBanTarget(null)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={banMode === 'timed' ? 'Süreli banla' : 'Kalıcı banla'}
                    variant="danger"
                    loading={banBusy}
                    disabled={banReason.trim().length < 3}
                    onPress={() => void submitBan()}
                    style={{ flex: 1 }}
                  />
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        ) : null}

        {deleteTarget ? (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.overlay}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Silme penceresini kapat"
              onPress={() => {
                if (!deleteBusy) setDeleteTarget(null);
              }}
            />
            <View style={styles.glassCard}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" color="#FFFFFF">
                    @{deleteTarget.username} hesabını sil
                  </AppText>
                  <AppText variant="caption" color="rgba(255,255,255,0.68)">
                    {deleteTarget.roleLabel} · Kalıcı hesap silme
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  hitSlop={10}
                  onPress={() => {
                    if (!deleteBusy) setDeleteTarget(null);
                  }}
                >
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>
              <View style={{ gap: spacing.md }}>
                <View style={styles.deleteWarn}>
                  <AppText variant="caption" color="#FCA5A5">
                    Hesap kalıcı olarak silinir, kurtarma arşivine taşınır ve oturumları kapatılır.
                    Bu işlem geri alınamaz; en az 10 karakter gerekçe gerekir.
                  </AppText>
                </View>
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color="rgba(255,255,255,0.7)">
                    Silme gerekçesi (zorunlu)
                  </AppText>
                  <TextInput
                    value={deleteReason}
                    onChangeText={setDeleteReason}
                    placeholder="Silme nedenini yazın…"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    multiline
                    maxLength={500}
                    style={styles.input}
                    textAlignVertical="top"
                  />
                </View>
                {deleteError ? (
                  <View style={styles.errorBox}>
                    <AppText variant="caption" color="#FCA5A5">
                      {deleteError}
                    </AppText>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label="Vazgeç"
                    variant="secondary"
                    disabled={deleteBusy}
                    onPress={() => setDeleteTarget(null)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Hesabı sil"
                    variant="danger"
                    loading={deleteBusy}
                    disabled={deleteReason.trim().length < 10}
                    onPress={() => void submitDelete()}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        ) : null}
      </View>
    </>
  );

  if (inline) return content;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={handleBack}>
      {content}
    </Modal>
  );
}

function GlassAction({
  icon,
  label,
  tint,
  onPress,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  tint: 'neutral' | 'warning' | 'danger';
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const palette =
    tint === 'danger'
      ? { bg: 'rgba(239,68,68,0.22)', border: 'rgba(248,113,113,0.65)', fg: '#FECACA' }
      : tint === 'warning'
        ? { bg: 'rgba(245,158,11,0.20)', border: 'rgba(251,191,36,0.6)', fg: '#FDE68A' }
        : { bg: 'rgba(255,255,255,0.10)', border: 'rgba(255,255,255,0.34)', fg: '#FFFFFF' };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed ? { opacity: 0.72 } : null,
      ]}
    >
      <Ionicons name={icon} size={20} color={palette.fg} />
      <AppText variant="caption" color={palette.fg} style={{ fontWeight: '800' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function TileLabel({
  username,
  roleLabel,
  micActive,
  cameraActive,
}: {
  username: string;
  roleLabel: string;
  micActive?: boolean;
  cameraActive?: boolean;
}) {
  return (
    <View style={styles.tileLabel}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={{ fontWeight: '700' }}>
          @{username}
        </AppText>
        <AppText variant="small" color="rgba(255,255,255,0.72)" numberOfLines={1}>
          {roleLabel}
        </AppText>
      </View>
      {typeof micActive === 'boolean' || typeof cameraActive === 'boolean' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {typeof cameraActive === 'boolean' ? (
            <Ionicons
              name={cameraActive ? 'videocam-outline' : 'videocam-off-outline'}
              size={15}
              color="rgba(255,255,255,0.85)"
            />
          ) : null}
          {typeof micActive === 'boolean' ? (
            <Ionicons
              name={micActive ? 'mic-outline' : 'mic-off-outline'}
              size={15}
              color="rgba(255,255,255,0.85)"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function GlassStage({
  call,
  slots,
  wide,
}: {
  call: CallRow;
  slots: { id: string; username: string; roleLabel: string }[];
  wide: boolean;
}) {
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const rawRemotes = useRemoteParticipants();
  const cameraTracks = useTracks([Track.Source.Camera]);
  const micTracks = useTracks([Track.Source.Microphone]);

  useEffect(() => {
    AudioSession.startAudioSession().catch(() => undefined);
    return () => {
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, []);

  const peers = useMemo(
    () => rawRemotes.filter((participant) => !participant.identity.startsWith(OBSERVER_PREFIX)),
    [rawRemotes]
  );

  const micActiveByIdentity = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const ref of micTracks) {
      map.set(ref.participant.identity, !ref.publication.isMuted);
    }
    return map;
  }, [micTracks]);

  const connected = connectionState === ConnectionState.Connected;

  return (
    <View style={[styles.tiles, wide ? styles.tilesWide : null]}>
      {slots.map((slot) => {
        const peer = peers.find((participant) => participant.identity === slot.id) ?? null;
        const cameraTrack =
          cameraTracks.find(
            (ref) =>
              ref.participant.identity === slot.id &&
              ref.participant.identity !== room.localParticipant.identity &&
              !ref.publication.isMuted
          ) ?? null;
        const micActive = micActiveByIdentity.get(slot.id) ?? false;
        return (
          <View key={`${call.id}-${slot.id}`} style={styles.tile}>
            {cameraTrack ? (
              <VideoTrack
                trackRef={cameraTrack}
                style={StyleSheet.absoluteFill}
                objectFit="cover"
                mirror={false}
                zOrder={0}
              />
            ) : (
              <View style={styles.tilePlaceholder}>
                <Ionicons
                  name={peer ? 'videocam-off-outline' : 'hourglass-outline'}
                  size={26}
                  color="rgba(255,255,255,0.6)"
                />
                <AppText variant="small" color="rgba(255,255,255,0.72)">
                  {!connected
                    ? 'Bağlanıyor…'
                    : peer
                      ? 'Kamera kapalı'
                      : 'Katılımcı bekleniyor…'}
                </AppText>
              </View>
            )}
            <TileLabel
              username={slot.username}
              roleLabel={slot.roleLabel}
              micActive={peer ? micActive : undefined}
              cameraActive={peer ? Boolean(cameraTrack) : undefined}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(8,10,14,0.74)',
  },
  inlineRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 3000,
    elevation: 3000,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  tiles: {
    flex: 1,
    gap: spacing.sm,
  },
  tilesWide: {
    flexDirection: 'row',
  },
  tile: {
    flex: 1,
    minHeight: 140,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.30)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
    position: 'relative',
  },
  tilePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  tileLabel: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(10,12,16,0.46)',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  actionBtn: {
    flex: 1,
    maxWidth: 150,
    minHeight: 54,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  notice: {
    position: 'absolute',
    top: spacing.md,
    alignSelf: 'center',
    zIndex: 5,
    maxWidth: '92%',
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(15,17,23,0.88)',
  },
  errorCard: {
    position: 'absolute',
    top: '38%',
    alignSelf: 'center',
    maxWidth: '86%',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(15,17,23,0.9)',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(4,6,10,0.66)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  glassCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    backgroundColor: 'rgba(18,20,26,0.96)',
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  modeChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeChipActive: {
    backgroundColor: 'rgba(99,102,241,0.55)',
    borderColor: 'rgba(165,180,252,0.7)',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetChip: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: 'rgba(99,102,241,0.42)',
    borderColor: 'rgba(165,180,252,0.7)',
  },
  warnBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.35)',
    backgroundColor: 'rgba(245,158,11,0.14)',
    padding: spacing.md,
  },
  deleteWarn: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.35)',
    backgroundColor: 'rgba(239,68,68,0.14)',
    padding: spacing.md,
  },
  input: {
    minHeight: 92,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: '#FFFFFF',
  },
  errorBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.4)',
    backgroundColor: 'rgba(239,68,68,0.16)',
    padding: spacing.sm,
  },
});
