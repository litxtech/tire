import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import {
  ADMIN_AI_ACTION_RPCS,
  adminAiErrorMessage,
  chatWithAdminAi,
  fetchAdminAiTraining,
  saveAdminAiTraining,
  type AdminAiAction,
  type AdminAiMessage,
  type AdminAiTraining,
} from '@/features/admin/aiAssistant';
import {
  AdminHeader,
  AdminPage,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  ReasonSheet,
} from '@/features/admin/ui';

const STORAGE_KEY = 'sigo.admin.ai.chat.v1';

const QUICK_PROMPTS = [
  'Günlük durum özeti çıkar',
  'Bekleyen KYC, çekim ve şikayetleri özetle',
  'Bugün kim kiminle en çok konuştu?',
  'Son 24 saatteki yönetici işlemlerinde risk var mı?',
  'Fastcoin satıcısının güncel durumu nedir?',
  'Bir kullanıcının tüm hareketlerini nasıl incelersin?',
];

async function loadChat(): Promise<AdminAiMessage[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AdminAiMessage =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as AdminAiMessage).role === 'user' ||
            (item as AdminAiMessage).role === 'assistant') &&
          typeof (item as AdminAiMessage).content === 'string'
      )
      .map((item) => ({ role: item.role, content: item.content.slice(0, 12000) }))
      .slice(-40);
  } catch {
    return [];
  }
}

function ActionCard({
  action,
  onApprove,
}: {
  action: AdminAiAction;
  onApprove: () => void;
}) {
  return (
    <View
      style={{
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: action.danger ? colors.danger : colors.border,
        backgroundColor: action.danger ? colors.dangerSoft : colors.surface,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Ionicons
          name={action.danger ? 'warning-outline' : 'sparkles-outline'}
          size={16}
          color={action.danger ? colors.danger : colors.accent}
        />
        <AppText variant="caption" color={action.danger ? colors.danger : colors.accent} style={{ flex: 1 }}>
          {action.label}
          {action.danger ? ' · yüksek risk' : ''}
        </AppText>
      </View>
      <AppText variant="body">{action.summary}</AppText>
      <AppText variant="caption" color={colors.muted}>
        {action.rpc}
      </AppText>
      <Button
        label="İncele ve onayla"
        variant={action.danger ? 'danger' : 'primary'}
        onPress={onApprove}
      />
    </View>
  );
}

export default function AdminAiAssistantScreen() {
  const { has } = useAdmin();
  const canUse = has('dashboard.view');
  const canManageTraining = has('settings.manage');

  const [messages, setMessages] = useState<AdminAiMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actions, setActions] = useState<AdminAiAction[]>([]);

  const [pending, setPending] = useState<AdminAiAction | null>(null);
  const [reason, setReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [trainingOpen, setTrainingOpen] = useState(false);
  const [training, setTraining] = useState<AdminAiTraining | null>(null);
  const [trainingText, setTrainingText] = useState('');
  const [trainingLoading, setTrainingLoading] = useState(false);
  const [trainingSaving, setTrainingSaving] = useState(false);
  const [trainingError, setTrainingError] = useState<string | null>(null);
  const [trainingNotice, setTrainingNotice] = useState<string | null>(null);

  const scrollRef = useRef<ScrollViewInstance | null>(null);

  useEffect(() => {
    let alive = true;
    void loadChat().then((stored) => {
      if (!alive) return;
      if (stored.length > 0) setMessages(stored);
      setHydrated(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40))).catch(
      () => undefined
    );
  }, [messages, hydrated]);

  useEffect(() => {
    if (messages.length > 0 || busy) {
      const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [messages, busy, actions]);

  const send = useCallback(
    async (rawText?: string) => {
      const content = (rawText ?? input).trim();
      if (!content || busy || !canUse) return;
      const nextMessages: AdminAiMessage[] = [...messages, { role: 'user', content }];
      setMessages(nextMessages);
      setInput('');
      setBusy(true);
      setError(null);
      setNotice(null);
      setActions([]);
      try {
        const reply = await chatWithAdminAi(nextMessages);
        setMessages([...nextMessages, { role: 'assistant', content: reply.reply }]);
        setActions((reply.actions ?? []).filter((action) => ADMIN_AI_ACTION_RPCS.has(action.rpc)));
      } catch (caught) {
        setError(adminAiErrorMessage(caught));
      } finally {
        setBusy(false);
      }
    },
    [busy, canUse, input, messages]
  );

  const clearChat = useCallback(() => {
    setMessages([]);
    setActions([]);
    setError(null);
    setNotice(null);
    void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  }, []);

  const startAction = (action: AdminAiAction) => {
    if (!ADMIN_AI_ACTION_RPCS.has(action.rpc)) {
      setError('Bu işlem güvenli işlem listesinde değil.');
      return;
    }
    setActionError(null);
    setReason(action.reason || '');
    setPending(action);
  };

  const applyAction = async () => {
    if (!pending || actionBusy) return;
    if (reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      await adminRpc(pending.rpc, { ...pending.args, p_reason: reason.trim() });
      const done = pending;
      setPending(null);
      setActions((current) => current.filter((item) => item !== done));
      setNotice(`İşlem uygulandı: ${done.summary}`);
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: `İşlem uygulandı ve denetim kaydına yazıldı: ${done.summary}`,
        },
      ]);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'İşlem uygulanamadı.');
    } finally {
      setActionBusy(false);
    }
  };

  const openTraining = async () => {
    setTrainingOpen(true);
    setTrainingLoading(true);
    setTrainingError(null);
    setTrainingNotice(null);
    try {
      const data = await fetchAdminAiTraining();
      setTraining(data);
      setTrainingText(data.instructions ?? '');
    } catch (caught) {
      setTrainingError(adminAiErrorMessage(caught));
    } finally {
      setTrainingLoading(false);
    }
  };

  const saveTraining = async () => {
    if (trainingSaving || !canManageTraining) return;
    setTrainingSaving(true);
    setTrainingError(null);
    setTrainingNotice(null);
    try {
      const saved = await saveAdminAiTraining(trainingText);
      setTraining(saved);
      setTrainingText(saved.instructions ?? '');
      setTrainingNotice('Eğitim notları kaydedildi. Asistan sonraki yanıtlarında bunları uygular.');
    } catch (caught) {
      setTrainingError(adminAiErrorMessage(caught));
    } finally {
      setTrainingSaving(false);
    }
  };

  if (!canUse) {
    return (
      <AdminPage>
        <AdminHeader title="DeepSeek Asistan" subtitle="Yönetim yapay zekâ yardımcısı" />
        <InfoBanner tone="warning">
          Yönetim asistanını kullanmak için dashboard görüntüleme yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage style={{ paddingHorizontal: 0 }}>
      <View style={{ paddingHorizontal: spacing.lg }}>
        <AdminHeader
          title="DeepSeek"
          subtitle="Sigo Asistanı · tüm yetkili verilerine erişir, işlemleri onayınızla uygular"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Asistan eğitimi"
                hitSlop={8}
                onPress={() => void openTraining()}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="school-outline" size={20} color={colors.accent} />
              </Pressable>
              {messages.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Yeni sohbet"
                  hitSlop={8}
                  disabled={busy}
                  onPress={clearChat}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="create-outline" size={20} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
          }
        />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
        style={{ flex: 1 }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            gap: spacing.xs,
            paddingBottom: spacing.sm,
          }}
        >
          {QUICK_PROMPTS.map((prompt) => (
            <Pressable
              key={prompt}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void send(prompt)}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: busy ? 0.5 : 1,
              }}
            >
              <AppText variant="caption" color={colors.textSecondary}>
                {prompt}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            gap: spacing.md,
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          {messages.length === 0 && !busy ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.accent,
                  marginBottom: spacing.md,
                }}
              >
                <Ionicons name="sparkles" size={28} color={colors.onPrimary} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                Merhaba, ben Sigo asistanınım.
              </AppText>
              <AppText
                variant="body"
                color={colors.textSecondary}
                style={{ textAlign: 'center', marginTop: spacing.xs, maxWidth: 340 }}
              >
                Bir kullanıcının tüm hareketlerini, kimin kiminle ne konuştuğunu, görüşme kaydı
                analizini, destek yanıtı önerilerini ve platform durumunu sorabilirsin. Değişiklik
                istediğinde önce öneri sunar, onayın olmadan uygulamam.
              </AppText>
            </View>
          ) : null}

          {messages.map((message, index) => {
            const mine = message.role === 'user';
            return (
              <View
                key={`${message.role}-${index}`}
                style={{
                  flexDirection: 'row',
                  justifyContent: mine ? 'flex-end' : 'flex-start',
                  alignItems: 'flex-end',
                  gap: spacing.xs,
                }}
              >
                {!mine ? (
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.accent,
                    }}
                  >
                    <Ionicons name="sparkles" size={14} color={colors.onPrimary} />
                  </View>
                ) : null}
                <View
                  style={{
                    maxWidth: '84%',
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm + 2,
                    borderRadius: radius.lg,
                    borderBottomLeftRadius: mine ? radius.lg : 6,
                    borderBottomRightRadius: mine ? 6 : radius.lg,
                    backgroundColor: mine ? colors.primary : colors.surface,
                    borderWidth: mine ? 0 : 1,
                    borderColor: colors.border,
                  }}
                >
                  <AppText variant="body" color={mine ? colors.onPrimary : colors.text}>
                    {message.content}
                  </AppText>
                </View>
              </View>
            );
          })}

          {busy ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: spacing.xs,
              }}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.accent,
                }}
              >
                <Ionicons name="sparkles" size={14} color={colors.onPrimary} />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm + 2,
                  borderRadius: radius.lg,
                  borderBottomLeftRadius: 6,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <ActivityIndicator size="small" color={colors.accent} />
                <AppText variant="body" color={colors.textSecondary}>
                  Verileri inceliyor…
                </AppText>
              </View>
            </View>
          ) : null}

          {error ? <ErrorBlock message={error} onRetry={() => void send()} /> : null}
          {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}

          {actions.map((action, index) => (
            <ActionCard
              key={`${action.rpc}-${index}`}
              action={action}
              onApprove={() => startAction(action)}
            />
          ))}
        </ScrollView>

        <View
          style={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.xs,
            paddingBottom: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: spacing.sm,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radius.xl,
              backgroundColor: colors.surface,
              paddingLeft: spacing.md,
              paddingRight: spacing.xs,
              paddingVertical: spacing.xs,
            }}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Bir kişi, sohbet, çağrı, işlem veya platform durumu sor…"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={4000}
              editable={!busy}
              style={{
                flex: 1,
                maxHeight: 120,
                minHeight: 40,
                paddingVertical: spacing.sm,
                fontSize: 15,
                color: colors.text,
                textAlignVertical: 'center',
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gönder"
              disabled={busy || !input.trim()}
              onPress={() => void send()}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.accent,
                opacity: busy || !input.trim() ? 0.45 : 1,
              }}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Ionicons name="arrow-up" size={20} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>
          <AppText
            variant="caption"
            color={colors.muted}
            style={{ marginTop: spacing.xs, paddingHorizontal: spacing.xs }}
          >
            Yanıtlar canlı Supabase verileri ve kayıtlı eğitim notlarıyla üretilir. Tehlikeli
            işlemler gerekçe ve onay ister.
          </AppText>
        </View>
      </KeyboardAvoidingView>

      <ReasonSheet
        visible={Boolean(pending)}
        title={pending?.summary ?? 'İşlemi uygula'}
        description="İşlem, oturumunuzdaki yetkilerle ve denetim kaydıyla uygulanır."
        reason={reason}
        onChangeReason={(value) => {
          setReason(value);
          if (actionError) setActionError(null);
        }}
        confirmLabel={pending?.danger ? 'Onayla ve uygula (yüksek risk)' : 'Onayla ve uygula'}
        danger={Boolean(pending?.danger)}
        busy={actionBusy}
        error={actionError}
        onCancel={() => {
          if (!actionBusy) setPending(null);
        }}
        onConfirm={() => void applyAction()}
      >
        {pending ? (
          <View style={{ gap: spacing.xs }}>
            {pending.danger ? (
              <InfoBanner tone="danger">
                Bu işlem kullanıcı, para veya yetki durumunu değiştirebilir. Ayrıntıları kontrol
                edin.
              </InfoBanner>
            ) : null}
            <AppText variant="caption" color={colors.textSecondary}>
              İşlem: {pending.label} ({pending.rpc})
            </AppText>
            {pending.args && Object.keys(pending.args).length > 0 ? (
              <View
                style={{
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.sm,
                }}
              >
                {Object.entries(pending.args).map(([key, value]) => (
                  <AppText key={key} variant="caption" color={colors.textSecondary}>
                    {key}: {typeof value === 'string' ? value : JSON.stringify(value)}
                  </AppText>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ReasonSheet>

      <ReasonSheet
        visible={trainingOpen}
        title="Asistan eğitimi ve hafıza"
        description="Buraya yazdıklarınız tüm yönetici sohbetlerinde, yanıt önerilerinde ve görüşme analizlerinde kullanılır."
        reason={trainingText}
        onChangeReason={(value) => setTrainingText(value)}
        reasonLabel={`Eğitim talimatları · ${trainingText.length}/${
          training?.max_chars ?? 12000
        } karakter`}
        reasonPlaceholder="Örn. Destek yanıtlarında kullanıcının adıyla hitap et; kampanya adlarını çevirme…"
        maxReasonLength={training?.max_chars ?? 12000}
        confirmLabel={trainingSaving ? 'Kaydediliyor…' : 'Eğitimi kaydet'}
        busy={trainingSaving}
        error={trainingError}
        infoText="Güvenlik, izin ve onay kuralları her zaman bu notların üstünde tutulur."
        confirmDisabled={!canManageTraining || trainingLoading || trainingSaving}
        onCancel={() => {
          if (!trainingSaving) setTrainingOpen(false);
        }}
        onConfirm={() => void saveTraining()}
      >
        {trainingLoading ? <LoadingBlock label="Eğitim notları yükleniyor…" /> : null}
        {trainingNotice ? <InfoBanner>{trainingNotice}</InfoBanner> : null}
        {!canManageTraining ? (
          <InfoBanner tone="warning">
            Değişiklik yapmak için settings.manage yetkisi gerekir.
          </InfoBanner>
        ) : null}
      </ReasonSheet>
    </AdminPage>
  );
}
