import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  blastFinished,
  cancelBlast,
  createBlast,
  deleteBlastTemplate,
  fetchBlastState,
  runBlast,
  saveBlastTemplate,
  type BlastProgress,
  type BlastState,
  type BlastTemplate,
} from '@/features/bulkMessage/api';
import { useI18n, type TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';

/**
 * Gönderim hem uygulama açıkken (bu ekran) hem kapanınca (pg_cron) sürer.
 * Ekran yalnızca ilerlemeyi canlı göstermek için kısa aralıklarla partiyi
 * ilerletir; zamanlayıcı workste altyapısı aynı isi arka planda da yapar.
 * Kota gibi bir sebeple ilerleme durursa bekleme katlanarak uzar; ekran açıkken
 * saatlerce aynı hızda RPC atılmaz ama gönderim kendiliğinden devam eder.
 */
const PUMP_DELAY_MS = 1200;
const PUMP_MAX_DELAY_MS = 30000;
const PUMP_BATCH = 60;

function reasonKey(reason: BlastState['reason']): TranslationKey {
  switch (reason) {
    case 'feature_disabled':
      return 'bulkMessage.reason.featureDisabled';
    case 'blast_active':
      return 'bulkMessage.reason.active';
    case 'cooling_down':
      return 'bulkMessage.reason.coolingDown';
    case 'not_eligible':
    default:
      return 'bulkMessage.reason.notEligible';
  }
}

export default function BulkMessageScreen() {
  const { t, locale } = useI18n();
  const [state, setState] = useState<BlastState | null>(null);
  const [progress, setProgress] = useState<BlastProgress | null>(null);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pumping = useRef(false);
  const activeId = useRef<string | null>(null);
  const pumpRef = useRef<() => void>(() => {});
  const idlePumps = useRef(0);
  const lastProcessed = useRef(-1);

  const messageFor = useCallback(
    (err: unknown, fallback: TranslationKey): string =>
      err instanceof DataError ? t(err.messageKey) : t(fallback),
    [t]
  );

  const stopPump = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const schedulePump = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const wait = Math.min(
      PUMP_MAX_DELAY_MS,
      PUMP_DELAY_MS * 2 ** Math.min(idlePumps.current, 5)
    );
    timer.current = setTimeout(() => pumpRef.current(), wait);
  }, []);

  const pump = useCallback(async () => {
    const blastId = activeId.current;
    if (!blastId || pumping.current || !mounted.current) return;
    pumping.current = true;
    try {
      const next = await runBlast(blastId, PUMP_BATCH);
      if (!mounted.current) return;
      const processed = next ? next.sent + next.skipped + next.failed : -1;
      idlePumps.current = processed === lastProcessed.current ? idlePumps.current + 1 : 0;
      lastProcessed.current = processed;
      setProgress(next);
      if (!next || !blastFinished(next)) schedulePump();
      else stopPump();
    } catch {
      // Ağ hatası bile gönderimi durdurmaz: partiyi yeniden deneriz.
      idlePumps.current += 1;
      if (mounted.current) schedulePump();
    } finally {
      pumping.current = false;
    }
  }, [schedulePump, stopPump]);

  useEffect(() => {
    pumpRef.current = () => void pump();
  }, [pump]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, []);

  const applyState = useCallback(
    (next: BlastState) => {
      setState(next);
      if (next.active && !blastFinished(next.active)) {
        activeId.current = next.active.blastId;
        idlePumps.current = 0;
        lastProcessed.current = next.active.sent + next.active.skipped + next.active.failed;
        setProgress(next.active);
        schedulePump();
      } else {
        activeId.current = next.active?.blastId ?? null;
        setProgress(next.active);
        if (next.active && blastFinished(next.active)) stopPump();
      }
    },
    [schedulePump, stopPump]
  );

  const load = useCallback(
    async (prefill = true) => {
      setLoading(true);
      setLoadError(null);
      try {
        const next = await fetchBlastState();
        if (!mounted.current) return;
        applyState(next);
        if (prefill) {
          setBody((current) =>
            current.trim() ? current : next.active?.body || next.savedBody || next.templates[0]?.body || ''
          );
        }
      } catch (err) {
        if (mounted.current) setLoadError(messageFor(err, 'bulkMessage.errors.load'));
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [applyState, messageFor]
  );

  useEffect(() => {
    // İlk yükleme: `loading=true` doğuşta gelir, bu yüzden yalnızca sonuç
    // geldiğinde durum değiştirilir (bkz. settings/auto-message.tsx kalıbı).
    let active = true;
    fetchBlastState()
      .then((next) => {
        if (!active) return;
        applyState(next);
        setBody((current) =>
          current.trim() ? current : next.active?.body || next.savedBody || next.templates[0]?.body || ''
        );
      })
      .catch((err) => {
        if (active) setLoadError(messageFor(err, 'bulkMessage.errors.load'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyState, messageFor]);

  const active = progress ?? state?.active ?? null;
  const running = active !== null && !blastFinished(active);
  const canCompose = state?.allowed === true;
  const templates: BlastTemplate[] = state?.templates ?? [];
  const bodyLimit = state?.bodyMax ?? 500;
  const audience = state?.audience ?? 0;
  const percent =
    active && active.total > 0
      ? Math.min(100, Math.round(((active.sent + active.skipped + active.failed) / active.total) * 100))
      : 0;

  async function mutate(done: () => Promise<void>, fallback: TranslationKey) {
    setError(null);
    try {
      await done();
    } catch (err) {
      if (mounted.current) setError(messageFor(err, fallback));
    }
  }

  async function handleSaveTemplate() {
    const trimmed = body.trim();
    if (!trimmed) {
      setError(t('bulkMessage.emptyError'));
      return;
    }
    if (trimmed.length > bodyLimit) {
      setError(t('bulkMessage.errors.tooLong'));
      return;
    }
    setBusy(true);
    setNotice(null);
    await mutate(async () => {
      await saveBlastTemplate(trimmed);
      const next = await fetchBlastState();
      if (!mounted.current) return;
      setState(next);
      setNotice(t('bulkMessage.templateSaved'));
    }, 'bulkMessage.errors.save');
    if (mounted.current) setBusy(false);
  }

  async function handleDeleteTemplate(id: string) {
    await mutate(async () => {
      await deleteBlastTemplate(id);
      const next = await fetchBlastState();
      if (!mounted.current) return;
      setState(next);
    }, 'bulkMessage.errors.save');
  }

  async function startSend(trimmed: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createBlast(trimmed);
      if (!mounted.current) return;
      if (!created) {
        setError(t('bulkMessage.errors.send'));
        return;
      }
      activeId.current = created.blastId;
      idlePumps.current = 0;
      lastProcessed.current = created.sent + created.skipped + created.failed;
      setProgress(created);
      setState((current) =>
        current ? { ...current, allowed: false, reason: 'blast_active', active: created } : current
      );
      if (!blastFinished(created)) schedulePump();
    } catch (err) {
      if (mounted.current) {
        setError(messageFor(err, 'bulkMessage.errors.send'));
        await load(false);
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  function confirmSend() {
    const trimmed = body.trim();
    if (!trimmed) {
      setError(t('bulkMessage.emptyError'));
      return;
    }
    if (trimmed.length > bodyLimit) {
      setError(t('bulkMessage.errors.tooLong'));
      return;
    }
    Alert.alert(t('bulkMessage.confirmTitle'), t('bulkMessage.confirmBody', { count: audience }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('bulkMessage.send'), onPress: () => void startSend(trimmed) },
    ]);
  }

  async function handleCancel() {
    if (!active) return;
    setBusy(true);
    await mutate(async () => {
      const canceled = await cancelBlast(active.blastId);
      stopPump();
      activeId.current = canceled?.blastId ?? null;
      if (canceled) setProgress(canceled);
      if (mounted.current) setNotice(t('bulkMessage.canceled'));
      const next = await fetchBlastState();
      if (!mounted.current) return;
      setState(next);
    }, 'bulkMessage.errors.send');
    if (mounted.current) setBusy(false);
  }

  const coolingDate = state?.nextAt ? new Date(state.nextAt).toLocaleDateString(locale) : null;

  return (
    <Screen scroll>
      <BackHeader title={t('bulkMessage.title')} />

      {loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadError ? (
        <View style={{ gap: spacing.md }}>
          <Notice tone="error" message={loadError} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load()} />
        </View>
      ) : (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('bulkMessage.subtitle', { count: audience })}
          </AppText>

          {active ? (
            <Card style={{ marginTop: spacing.lg, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons
                  name={running ? 'cloud-upload-outline' : 'checkmark-circle-outline'}
                  size={16}
                  color={running ? colors.accent : colors.success}
                />
                <AppText variant="body" style={{ fontWeight: '600', flex: 1 }}>
                  {running ? t('bulkMessage.sending') : t('bulkMessage.finished')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {active.sent} / {active.total}
                </AppText>
              </View>

              <View
                style={{
                  height: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.surfaceStrong,
                  overflow: 'hidden',
                }}
              >
                <View style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.accent }} />
              </View>

              <AppText variant="small" color={colors.muted}>
                {t('bulkMessage.counts', { sent: active.sent, skipped: active.skipped, failed: active.failed })}
              </AppText>

              {running ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
                  <Button
                    label={t('bulkMessage.sendNow')}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => void pump()}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('bulkMessage.stop')}
                    variant="danger"
                    disabled={busy}
                    onPress={() => void handleCancel()}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : (
                <Button
                  label={t('bulkMessage.newBlast')}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => void load()}
                />
              )}
            </Card>
          ) : null}

          {!canCompose && !active && state ? (
            <View style={{ marginTop: spacing.lg }}>
              <Notice
                tone="info"
                message={
                  state.reason === 'cooling_down' && coolingDate
                    ? t('bulkMessage.reason.coolingDown', { date: coolingDate })
                    : t(reasonKey(state.reason))
                }
              />
            </View>
          ) : null}

          {canCompose ? (
            <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
              <Input
                label={t('bulkMessage.bodyLabel')}
                placeholder={t('bulkMessage.bodyPlaceholder')}
                value={body}
                onChangeText={(value) => {
                  setBody(value);
                  setNotice(null);
                }}
                multiline
                maxLength={bodyLimit}
                editable={!busy}
                style={{
                  height: 132,
                  paddingTop: spacing.md,
                  paddingBottom: spacing.md,
                  textAlignVertical: 'top',
                }}
              />
              <AppText variant="small" color={colors.muted} style={{ alignSelf: 'flex-end', marginTop: -6 }}>
                {body.length} / {bodyLimit}
              </AppText>

              {templates.length > 0 ? (
                <View>
                  <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>
                    {t('bulkMessage.templatesTitle')}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {templates.map((template) => (
                      <View
                        key={template.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingVertical: 6,
                          paddingHorizontal: 10,
                          borderRadius: radius.full,
                          backgroundColor:
                            body.trim() === template.body ? colors.accentSoft : colors.surfaceStrong,
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={template.body}
                          onPress={() => {
                            setBody(template.body);
                            setNotice(null);
                          }}
                          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}
                        >
                          <AppText variant="caption" numberOfLines={1} style={{ maxWidth: 180 }}>
                            {template.body}
                          </AppText>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('bulkMessage.deleteTemplate')}
                          hitSlop={8}
                          onPress={() => void handleDeleteTemplate(template.id)}
                        >
                          <Ionicons name="close" size={13} color={colors.textSecondary} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label={t('bulkMessage.saveTemplate')}
                  variant="secondary"
                  disabled={busy || templates.length >= (state?.templateLimit ?? 5)}
                  onPress={() => void handleSaveTemplate()}
                  style={{ flex: 1 }}
                />
                {state?.savedBody ? (
                  <Button
                    label={t('bulkMessage.useSaved')}
                    variant="ghost"
                    onPress={() => {
                      setBody(state.savedBody ?? '');
                      setNotice(null);
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>

              <Notice tone="info" message={t('bulkMessage.info', { count: audience })} />

              {error ? <Notice tone="error" message={error} /> : null}
              {notice ? <Notice tone="success" message={notice} /> : null}

              <Button
                label={t('bulkMessage.sendToAll', { count: audience })}
                onPress={confirmSend}
                loading={busy}
                disabled={busy || audience === 0 || body.trim().length === 0}
              />
            </View>
          ) : (
            <>
              {error ? (
                <View style={{ marginTop: spacing.md }}>
                  <Notice tone="error" message={error} />
                </View>
              ) : null}
              {notice ? (
                <View style={{ marginTop: spacing.md }}>
                  <Notice tone="success" message={notice} />
                </View>
              ) : null}
            </>
          )}

          <View style={{ height: spacing.xxl }} />
        </>
      )}
    </Screen>
  );
}
