import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import {
  adminAiErrorMessage,
  suggestAdminReply,
  type AdminAiReplySuggestion,
} from '@/features/admin/aiAssistant';
import { ActionPill, ErrorBlock, InfoBanner, LoadingBlock, Sheet } from '@/features/admin/ui';

interface AiReplyAssistantProps {
  kind: 'ticket' | 'official' | 'fastcoin' | 'chat';
  /** Yanıt yazma yetkisi; false ise tetikleyici gizlenir. */
  enabled: boolean;
  /** Gönderim sürerken yeni öneri/istek engellenir. */
  busy?: boolean;
  context?: string;
  messages: { role: 'user' | 'admin'; text: string }[];
  /** Öneriyi yazma alanına koyar; kullanıcı düzenleyip kendisi gönderir. */
  onUseText: (text: string) => void;
  /** Onaydan sonra öneriyi doğrudan gönderir. */
  onSendText: (text: string) => void;
}

/**
 * Destek/@sigo sohbetlerinde DeepSeek'ten yanıt taslağı ister.
 * Model mesajı ASLA kendisi göndermez: öneri gösterilir, düzenlenebilir ve
 * gönderimden önce "Gönderelim mi?" onayı istenir.
 */
export function AiReplyAssistant({
  kind,
  enabled,
  busy = false,
  context,
  messages,
  onUseText,
  onSendText,
}: AiReplyAssistantProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdminAiReplySuggestion | null>(null);
  const [activeText, setActiveText] = useState('');
  const [activeLabel, setActiveLabel] = useState('Önerilen yanıt');

  const load = useCallback(async () => {
    if (loading || messages.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const suggestion = await suggestAdminReply({
        kind,
        context,
        messages: messages.slice(-12),
      });
      setResult(suggestion);
      setActiveText(suggestion.reply);
      setActiveLabel('Önerilen yanıt');
    } catch (caught) {
      setError(adminAiErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [context, kind, loading, messages]);

  const openAssistant = () => {
    setOpen(true);
    setResult(null);
    setError(null);
    setActiveText('');
    void load();
  };

  const confirmSend = () => {
    const text = activeText.trim();
    if (!text) return;
    Alert.alert(
      'Gönderelim mi?',
      `${text.length > 600 ? `${text.slice(0, 600)}…` : text}\n\nBu yanıt kullanıcıya gönderilecek.`,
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

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <ActionPill
          label="AI yanıt önerisi"
          icon="sparkles-outline"
          tone="accent"
          disabled={busy}
          onPress={openAssistant}
        />
      </View>

      <Sheet
        visible={open}
        title="AI yanıt önerisi"
        subtitle="DeepSeek son mesajı analiz eder; metin siz onaylamadan gönderilmez."
        onClose={() => {
          if (!loading) setOpen(false);
        }}
        footer={
          <View style={{ gap: spacing.sm }}>
            {result ? (
              <>
                <Button
                  label="Gönder"
                  onPress={confirmSend}
                  disabled={busy || loading || !activeText.trim()}
                  loading={busy}
                />
                <Button
                  label="Yanıtı düzenle"
                  variant="secondary"
                  disabled={busy || loading || !activeText.trim()}
                  onPress={() => {
                    onUseText(activeText);
                    setOpen(false);
                  }}
                />
              </>
            ) : null}
            {result ? (
              <Button
                label="Yeniden öner"
                variant="ghost"
                disabled={loading || busy}
                onPress={() => void load()}
              />
            ) : null}
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {loading ? <LoadingBlock label="DeepSeek yanıt taslağı hazırlıyor…" /> : null}

          {!loading && error ? (
            <>
              <ErrorBlock message={error} onRetry={() => void load()} />
              <Button
                label="Tekrar dene"
                variant="secondary"
                onPress={() => void load()}
                disabled={loading}
              />
            </>
          ) : null}

          {!loading && result ? (
            <>
              <View
                style={{
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.accent,
                  backgroundColor: colors.surface,
                  padding: spacing.md,
                  gap: spacing.xs,
                }}
              >
                <AppText variant="caption" color={colors.accent}>
                  {activeLabel}
                </AppText>
                <AppText variant="body">{activeText}</AppText>
              </View>

              {result.reply_tr && result.reply_tr.trim() !== activeText.trim() ? (
                <View
                  style={{
                    borderRadius: radius.md,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: spacing.md,
                    gap: spacing.xs,
                  }}
                >
                  <AppText variant="caption" color={colors.textSecondary}>
                    Türkçe karşılığı
                  </AppText>
                  <AppText variant="body">{result.reply_tr}</AppText>
                </View>
              ) : null}

              {result.reasoning_tr ? (
                <InfoBanner>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Neden bu yanıt: {result.reasoning_tr}
                  </AppText>
                </InfoBanner>
              ) : null}

              {result.risks.length > 0 ? (
                <InfoBanner tone="warning">
                  <AppText variant="caption" color={colors.warning}>
                    Dikkat: {result.risks.join(' · ')}
                  </AppText>
                </InfoBanner>
              ) : null}

              {result.alternatives.length > 0 ? (
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Alternatifler
                  </AppText>
                  {result.alternatives.map((item, index) => (
                    <View
                      key={`${item.label}-${index}`}
                      style={{
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: 'transparent',
                        backgroundColor: colors.surface,
                        padding: spacing.sm,
                        gap: spacing.xs,
                      }}
                    >
                      <AppText variant="caption" color={colors.accent}>
                        {item.label}
                      </AppText>
                      <AppText variant="body">{item.text}</AppText>
                      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                        <ActionPill
                          label="Bunu seç"
                          tone="neutral"
                          icon="checkmark-circle-outline"
                          onPress={() => {
                            setActiveText(item.text);
                            setActiveLabel(item.label);
                          }}
                        />
                        <ActionPill
                          label="Düzenle"
                          tone="neutral"
                          icon="create-outline"
                          onPress={() => {
                            onUseText(item.text);
                            setOpen(false);
                          }}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              <AppText variant="caption" color={colors.muted}>
                Gönder’e bastığınızda ayrıca “Gönderelim mi?” onayı sorulur.
              </AppText>
            </>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}
