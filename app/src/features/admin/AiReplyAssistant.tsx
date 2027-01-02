import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import {
  adminAiErrorMessage,
  chatWithAdminAi,
  suggestAdminReply,
  type AdminAiReplySuggestion,
} from '@/features/admin/aiAssistant';
import { ErrorBlock, LoadingBlock, Sheet } from '@/features/admin/ui';

export interface AiReplyHistoryMessage {
  role: 'user' | 'admin';
  text: string;
  /** Grup sohbetinde mesajı yazan kişinin görünen adı ("Ali (@ali)"). */
  author?: string;
}

interface AiReplyAssistantProps {
  kind: 'ticket' | 'official' | 'fastcoin' | 'chat';
  /** Yanıt yazma yetkisi; false ise tetikleyici gizlenir. */
  enabled: boolean;
  /** Gönderim sürerken yeni öneri/istek engellenir. */
  busy?: boolean;
  context?: string;
  messages: AiReplyHistoryMessage[];
  /** Tetikleyici düğmenin etiketi. */
  triggerLabel?: string;
  /** Öneriyi yazma alanına koyar; kullanıcı düzenleyip kendisi gönderir. */
  onUseText: (text: string) => void;
  /** Onaydan sonra öneriyi doğrudan gönderir. */
  onSendText: (text: string) => void;
}

const KIND_COPY: Record<
  AiReplyAssistantProps['kind'],
  { title: string; subtitle: string; destination: string; draftPlaceholder: string }
> = {
  chat: {
    title: 'DeepSeek',
    subtitle: 'Sohbeti analiz eder, yanıtı ve çeviriyi senin onayınla gönderir.',
    destination: 'Bu mesaj gruba gönderilecek.',
    draftPlaceholder: 'Kendi cümlelerinle yaz, çevirsin…',
  },
  ticket: {
    title: 'DeepSeek yanıt asistanı',
    subtitle: 'Son mesajı analiz eder; senin onayın olmadan gönderilmez.',
    destination: 'Bu yanıt kullanıcıya gönderilecek.',
    draftPlaceholder: 'Kendi cümlelerinle yaz, çevirsin…',
  },
  official: {
    title: 'DeepSeek yanıt asistanı',
    subtitle: 'Son mesajı analiz eder; senin onayın olmadan gönderilmez.',
    destination: 'Bu yanıt kullanıcıya gönderilecek.',
    draftPlaceholder: 'Kendi cümlelerinle yaz, çevirsin…',
  },
  fastcoin: {
    title: 'DeepSeek yanıt asistanı',
    subtitle: 'Son mesajı analiz eder; senin onayın olmadan gönderilmez.',
    destination: 'Bu yanıt kullanıcıya gönderilecek.',
    draftPlaceholder: 'Kendi cümlelerinle yaz, çevirsin…',
  },
};

const QUICK_QUESTIONS = [
  'Bugünkü kazanç ne kadar?',
  'Bugün toplam kaç dakika konuşuldu?',
  'Bugün kimler kaç dakika konuştu?',
];

type AskEntry = {
  role: 'user' | 'assistant';
  content: string;
  noticed?: string[];
};

/** "Ali (@ali)" → "Ali"; "@ali" → "@ali". */
function shortAuthor(author: string): string {
  const match = /^(.*?)\s*\(@([^)]+)\)\s*$/.exec(author);
  if (match && match[1].trim()) return match[1].trim();
  return author;
}

/**
 * Grup odalarında ve destek/@sigo sohbetlerinde DeepSeek'ten sohbet analizi,
 * yanıt önerisi, yöneticinin kendi dilindeki taslağının çevirisi ve serbest
 * sorular (bugünkü kazanç, kullanıcı dakikaları…) ister. Model mesajı ASLA
 * kendisi göndermez: öneri gösterilir, düzenlenebilir ve gönderimden önce
 * "Gönderelim mi?" onayı istenir.
 */
export function AiReplyAssistant({
  kind,
  enabled,
  busy = false,
  context,
  messages,
  triggerLabel = 'DeepSeek · Akıllı yanıt',
  onUseText,
  onSendText,
}: AiReplyAssistantProps) {
  const copy = KIND_COPY[kind];
  const isGroup = kind === 'chat';
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'reply' | 'ask'>('reply');

  // Yanıt sekmesi
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'auto' | 'draft'>('auto');
  const [draftText, setDraftText] = useState('');
  const [usedDraft, setUsedDraft] = useState('');
  const [usedTarget, setUsedTarget] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdminAiReplySuggestion | null>(null);
  const [activeText, setActiveText] = useState('');
  const [activeLabel, setActiveLabel] = useState('Önerilen yanıt');
  const [showTr, setShowTr] = useState(false);

  // Sor sekmesi
  const [askInput, setAskInput] = useState('');
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askThread, setAskThread] = useState<AskEntry[]>([]);

  /** Son mesaj yazanlardan başlayarak benzersiz kişiler (kime yanıt? seçimi). */
  const targets = useMemo(() => {
    if (!isGroup) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message.role !== 'user' || !message.author) continue;
      if (seen.has(message.author)) continue;
      seen.add(message.author);
      list.push(message.author);
    }
    return list;
  }, [isGroup, messages]);

  const activeTarget = useMemo(() => {
    if (!targets.length) return null;
    return selectedTarget && targets.includes(selectedTarget) ? selectedTarget : targets[0];
  }, [selectedTarget, targets]);

  const load = useCallback(
    async (draftOverride?: string, targetOverride?: string | null) => {
      if (loading || messages.length === 0) return;
      const draft = draftOverride?.trim() ?? '';
      const target = targetOverride ?? null;
      setMode(draft ? 'draft' : 'auto');
      setUsedDraft(draft);
      setUsedTarget(target);
      setLoading(true);
      setShowTr(false);
      setError(null);
      try {
        const suggestion = await suggestAdminReply({
          kind,
          context,
          draft: draft || undefined,
          targetName: isGroup && target ? target : undefined,
          messages: messages.slice(-20),
        });
        setResult(suggestion);
        setActiveText(suggestion.reply);
        setActiveLabel(draft ? 'Çevrilen mesaj' : 'Önerilen yanıt');
        if (draft) setDraftText('');
      } catch (caught) {
        setError(adminAiErrorMessage(caught));
      } finally {
        setLoading(false);
      }
    },
    [context, isGroup, kind, loading, messages]
  );

  const openAssistant = () => {
    setOpen(true);
    setTab('reply');
    setResult(null);
    setError(null);
    setActiveText('');
    setActiveLabel('Önerilen yanıt');
    setDraftText('');
    setUsedDraft('');
    setUsedTarget(null);
    setSelectedTarget(null);
    setMode('auto');
    setShowTr(false);
    setAskInput('');
    setAskError(null);
    setAskThread([]);
    setAskBusy(false);
    void load(undefined, targets[0] ?? null);
  };

  const retry = () => {
    void load(usedDraft || undefined, usedTarget ?? activeTarget);
  };

  const chooseTarget = (author: string) => {
    if (loading || busy || author === activeTarget) return;
    setSelectedTarget(author);
    void load(draftText.trim() || undefined, author);
  };

  const submitDraft = () => {
    if (!draftText.trim()) return;
    void load(draftText, activeTarget);
  };

  const sendAsk = async (questionRaw?: string) => {
    const question = (questionRaw ?? askInput).trim();
    if (!question || askBusy) return;
    const history = askThread.map((entry) => ({ role: entry.role, content: entry.content }));
    const contextual = context ? `${question}\n\n[Bağlam: ${context}]` : question;
    setAskInput('');
    setAskError(null);
    setAskBusy(true);
    setAskThread((prev) => [...prev, { role: 'user', content: question }]);
    try {
      const reply = await chatWithAdminAi([...history, { role: 'user', content: contextual }]);
      const noticed = reply.actions
        .map((action) => action.summary || action.label)
        .filter(Boolean);
      setAskThread((prev) => [
        ...prev,
        { role: 'assistant', content: reply.reply, ...(noticed.length ? { noticed } : {}) },
      ]);
    } catch (caught) {
      setAskError(adminAiErrorMessage(caught));
      setAskInput(question);
      setAskThread((prev) => prev.slice(0, -1));
    } finally {
      setAskBusy(false);
    }
  };

  const confirmSend = () => {
    const text = activeText.trim();
    if (!text) return;
    Alert.alert(
      'Gönderelim mi?',
      `${text.length > 600 ? `${text.slice(0, 600)}…` : text}\n\n${copy.destination}`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Gönder',
          onPress: () => {
            setOpen(false);
            onSendText(text);
          },
        },
      ]
    );
  };

  if (!enabled) return null;

  if (messages.length === 0) return null;

  const canUseResult = !busy && !loading && Boolean(activeText.trim());
  const replyTrDiff = Boolean(
    result?.reply_tr &&
      result.reply_tr.trim() &&
      result.reply_tr.trim() !== activeText.trim()
  );
  const inputStyle = {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
  } as const;

  const footer =
    tab === 'ask' ? (
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
        <TextInput
          value={askInput}
          onChangeText={setAskInput}
          placeholder="DeepSeek'e sor…"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={1000}
          editable={!askBusy}
          style={inputStyle}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sor"
          disabled={askBusy || !askInput.trim()}
          onPress={() => void sendAsk()}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: askBusy || !askInput.trim() ? colors.surfaceStrong : colors.accent,
          }}
        >
          {askBusy ? (
            <ActivityIndicator size="small" color={colors.muted} />
          ) : (
            <Ionicons
              name="arrow-up"
              size={20}
              color={askInput.trim() ? colors.onPrimary : colors.muted}
            />
          )}
        </Pressable>
      </View>
    ) : (
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
        <TextInput
          value={draftText}
          onChangeText={setDraftText}
          placeholder={copy.draftPlaceholder}
          placeholderTextColor={colors.muted}
          multiline
          maxLength={2000}
          editable={!loading && !busy}
          style={inputStyle}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Çevir ve öner"
          disabled={loading || busy || !draftText.trim()}
          onPress={submitDraft}
          style={{
            height: 44,
            paddingHorizontal: spacing.md,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: spacing.xs,
            backgroundColor: loading || busy || !draftText.trim() ? colors.surfaceStrong : colors.accent,
          }}
        >
          {loading && mode === 'draft' ? (
            <ActivityIndicator size="small" color={colors.muted} />
          ) : (
            <>
              <Ionicons
                name="sparkles"
                size={15}
                color={draftText.trim() && !loading ? colors.onPrimary : colors.muted}
              />
              <AppText
                variant="caption"
                color={draftText.trim() && !loading ? colors.onPrimary : colors.muted}
                style={{ fontWeight: '700' }}
              >
                Çevir
              </AppText>
            </>
          )}
        </Pressable>
      </View>
    );

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={triggerLabel}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={openAssistant}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            height: 32,
            paddingLeft: 4,
            paddingRight: spacing.sm + 2,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: colors.accent,
            backgroundColor: colors.accentSoft,
            opacity: busy ? 0.5 : pressed ? 0.78 : 1,
          })}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: radius.full,
              backgroundColor: colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="sparkles" size={13} color={colors.onPrimary} />
          </View>
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {triggerLabel}
          </AppText>
          <Ionicons name="chevron-forward" size={12} color={colors.accent} />
        </Pressable>
      </View>

      <Sheet
        visible={open}
        title={copy.title}
        subtitle={copy.subtitle}
        onClose={() => {
          if (!loading) setOpen(false);
        }}
        footer={footer}
      >
        {isGroup ? (
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: colors.surface,
              borderRadius: radius.full,
              padding: 3,
              borderWidth: 1,
              borderColor: colors.border,
              gap: 3,
            }}
          >
            {(['reply', 'ask'] as const).map((key) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setTab(key)}
                  style={{
                    flex: 1,
                    height: 36,
                    borderRadius: radius.full,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: active ? colors.accent : 'transparent',
                  }}
                >
                  <AppText
                    variant="caption"
                    color={active ? colors.onPrimary : colors.textSecondary}
                    style={{ fontWeight: active ? '700' : '500' }}
                  >
                    {key === 'reply' ? 'Yanıt' : 'Sor'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {tab === 'ask' ? (
          <>
            {askThread.length === 0 && !askBusy ? (
              <View style={{ gap: spacing.sm }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Bugünkü kazancı, kullanıcıların dakikalarını, aktif kullanıcıları sorabilirsin.
                  Yanıt yalnızca sana görünür; gruba gönderilmez.
                </AppText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.xs }}
                >
                  {QUICK_QUESTIONS.map((question) => (
                    <Pressable
                      key={question}
                      accessibilityRole="button"
                      disabled={askBusy}
                      onPress={() => void sendAsk(question)}
                      style={{
                        height: 36,
                        paddingHorizontal: spacing.md,
                        borderRadius: radius.full,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="caption" color={colors.text}>
                        {question}
                      </AppText>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {askThread.map((entry, index) => (
              <View
                key={`${entry.role}-${index}`}
                style={{
                  alignSelf: entry.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '92%',
                  borderRadius: radius.lg,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  backgroundColor:
                    entry.role === 'user' ? colors.accentSoft : colors.surface,
                  borderWidth: 1,
                  borderColor: entry.role === 'user' ? colors.accentSoft : colors.border,
                  gap: spacing.xs,
                }}
              >
                <AppText variant="body" selectable={entry.role === 'assistant'}>
                  {entry.content}
                </AppText>
                {entry.noticed && entry.noticed.length > 0 ? (
                  <AppText variant="small" color={colors.warning}>
                    İşlem önerisi: {entry.noticed.join(' · ')} — onaylamak için Yönetim › DeepSeek
                    Asistan ekranını kullan.
                  </AppText>
                ) : null}
              </View>
            ))}

            {askBusy ? <LoadingBlock label="DeepSeek verileri inceliyor…" /> : null}
            {!askBusy && askError ? (
              <ErrorBlock message={askError} onRetry={() => void sendAsk()} />
            ) : null}
          </>
        ) : (
          <>
            {isGroup && targets.length > 1 ? (
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Kime yanıt?
                </AppText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.xs }}
                >
                  {targets.map((author) => {
                    const active = author === activeTarget;
                    return (
                      <Pressable
                        key={author}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        disabled={loading || busy}
                        onPress={() => chooseTarget(author)}
                        style={{
                          height: 34,
                          paddingHorizontal: spacing.md,
                          borderRadius: radius.full,
                          borderWidth: 1,
                          borderColor: active ? colors.accent : colors.border,
                          backgroundColor: active ? colors.accent : colors.surface,
                          justifyContent: 'center',
                        }}
                      >
                        <AppText
                          variant="caption"
                          color={active ? colors.onPrimary : colors.textSecondary}
                          numberOfLines={1}
                          style={{
                            fontWeight: active ? '700' : '500',
                            maxWidth: 150,
                          }}
                        >
                          {shortAuthor(author)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {loading ? (
              <LoadingBlock
                label={
                  mode === 'draft'
                    ? 'Taslağın çevriliyor…'
                    : 'DeepSeek sohbeti analiz ediyor…'
                }
              />
            ) : null}

            {!loading && error ? <ErrorBlock message={error} onRetry={retry} /> : null}

            {!loading && result ? (
              <>
                {result.analysis_tr || result.reasoning_tr ? (
                  <View
                    style={{
                      borderRadius: radius.lg,
                      backgroundColor: colors.surface,
                      padding: spacing.md,
                      gap: spacing.xs,
                    }}
                  >
                    <AppText
                      variant="small"
                      color={colors.textSecondary}
                      style={{ fontWeight: '700' }}
                    >
                      ANALİZ
                    </AppText>
                    {result.analysis_tr ? (
                      <AppText variant="body">{result.analysis_tr}</AppText>
                    ) : null}
                    {result.reasoning_tr ? (
                      <AppText variant="caption" color={colors.textSecondary}>
                        Gerekçe: {result.reasoning_tr}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}

                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.accent,
                    backgroundColor: colors.surface,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={15}
                      color={colors.accent}
                    />
                    <AppText
                      variant="caption"
                      color={colors.accent}
                      numberOfLines={1}
                      style={{ flex: 1, fontWeight: '700' }}
                    >
                      {activeLabel}
                      {isGroup && activeTarget ? ` · ${shortAuthor(activeTarget)}` : ''}
                    </AppText>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Yeniden öner"
                      hitSlop={8}
                      disabled={loading || busy}
                      onPress={retry}
                    >
                      <Ionicons name="refresh" size={17} color={colors.textSecondary} />
                    </Pressable>
                  </View>

                  <AppText variant="body" selectable>
                    {activeText}
                  </AppText>

                  {showTr && replyTrDiff && result.reply_tr ? (
                    <View
                      style={{
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                        paddingTop: spacing.sm,
                        gap: 2,
                      }}
                    >
                      <AppText variant="small" color={colors.textSecondary}>
                        Türkçe
                      </AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {result.reply_tr}
                      </AppText>
                    </View>
                  ) : null}

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Button
                      label="Gönder"
                      onPress={confirmSend}
                      disabled={!canUseResult}
                      loading={busy}
                      style={{ flex: 1, paddingHorizontal: spacing.sm }}
                    />
                    <Button
                      label="Düzenle"
                      variant="secondary"
                      disabled={!canUseResult}
                      onPress={() => {
                        onUseText(activeText);
                        setOpen(false);
                      }}
                      style={{ flex: 1, paddingHorizontal: spacing.sm }}
                    />
                  </View>

                  {replyTrDiff ? (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={6}
                      onPress={() => setShowTr((value) => !value)}
                    >
                      <AppText variant="small" color={colors.accent}>
                        {showTr ? 'Türkçe karşılığı gizle' : 'Türkçe karşılığını göster'}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>

                {result.risks.length > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
                    <Ionicons
                      name="warning-outline"
                      size={15}
                      color={colors.warning}
                      style={{ marginTop: 1 }}
                    />
                    <AppText variant="caption" color={colors.warning} style={{ flex: 1 }}>
                      {result.risks.join(' · ')}
                    </AppText>
                  </View>
                ) : null}

                {result.alternatives.length > 0 ? (
                  <View style={{ gap: spacing.xs }}>
                    <AppText variant="small" color={colors.textSecondary}>
                      Alternatifler
                    </AppText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: spacing.xs }}
                    >
                      {result.alternatives.map((item, index) => {
                        const selected = activeText === item.text;
                        return (
                          <Pressable
                            key={`${item.label}-${index}`}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => {
                              setActiveText(item.text);
                              setActiveLabel(item.label);
                            }}
                            style={{
                              borderRadius: radius.md,
                              borderWidth: 1,
                              borderColor: selected ? colors.accent : colors.border,
                              backgroundColor: colors.surface,
                              paddingHorizontal: spacing.md,
                              paddingVertical: spacing.sm,
                              maxWidth: 220,
                            }}
                          >
                            <AppText
                              variant="caption"
                              color={selected ? colors.accent : colors.text}
                              numberOfLines={2}
                              style={{ fontWeight: selected ? '700' : '500' }}
                            >
                              {item.label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </Sheet>
    </>
  );
}
