import { Ionicons } from '@expo/vector-icons';
import {
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

export interface ChatComposerHandle {
  /** Giriş metnini değiştirir; `focus` true ise klavyeyi açar. */
  setText: (text: string, focus?: boolean) => void;
  clear: () => void;
  focus: () => void;
}

interface ChatComposerRowProps {
  /** Komut için üst bileşenin tuttuğu başvuru (setText/clear/focus). */
  handleRef: RefObject<ChatComposerHandle | null>;
  /** Gönderim sırasında anlık taslağa erişim: her tuş vuruşunda güncellenir. */
  draftRef: RefObject<string>;
  editing: boolean;
  hasPendingMedia: boolean;
  voiceOn: boolean;
  voicePreparing: boolean;
  attachmentBusy: boolean;
  stickersOn: boolean;
  mediaOn: boolean;
  cameraOn: boolean;
  /** Yazma göstergesi yayını için boş olmayan her değişimde çağrılır. */
  onTyping: () => void;
  /** Giriş boş ↔ dolu geçişini üst ekrana bildirir (öneri şeridi vb.). */
  onHasTextChange: (hasText: boolean) => void;
  onSendPressIn: () => void;
  onSendPress: () => void;
  onVoicePress: () => void;
  onStickerPress: () => void;
  onAttachPress: () => void;
  onCameraPress: () => void;
  /** Hediye düğmesi (üst ekran özellik bayrağına göre ya da null). */
  gift?: ReactNode;
}

/**
 * Sohbet giriş satırı: metin alanı + ek/medya, çıkartma, hediye ve
 * kaydet / ses (mikrofon) / gönder düğmesi. Taslak metin yalnızca bu küçük
 * bileşenin durumunda tutulur; böylece her tuş vuruşunda tüm sohbet ekranı
 * (mesaj listesi, başlık, katmanlar) yeniden çizilmez ve mikrofon ↔ gönder
 * düğmesi anında dönüşür. Üst ekran metne yalnızca `draftRef` üzerinden
 * (gönderim) ve dolu/boş sinyaliyle (öneri şeridi) erişir.
 */
export function ChatComposerRow({
  handleRef,
  draftRef,
  editing,
  hasPendingMedia,
  voiceOn,
  voicePreparing,
  attachmentBusy,
  stickersOn,
  mediaOn,
  cameraOn,
  onTyping,
  onHasTextChange,
  onSendPressIn,
  onSendPress,
  onVoicePress,
  onStickerPress,
  onAttachPress,
  onCameraPress,
  gift,
}: ChatComposerRowProps) {
  const { t, isRTL } = useI18n();
  const [text, setText] = useState('');
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const lastHasTextRef = useRef(false);

  const commitText = useCallback(
    (value: string) => {
      draftRef.current = value;
      setText(value);
      const hasText = value.trim().length > 0;
      if (hasText !== lastHasTextRef.current) {
        lastHasTextRef.current = hasText;
        onHasTextChange(hasText);
      }
    },
    [draftRef, onHasTextChange]
  );

  useImperativeHandle(
    handleRef,
    () => ({
      setText: (value: string, focus = false) => {
        commitText(value);
        if (focus) inputRef.current?.focus();
      },
      clear: () => commitText(''),
      focus: () => inputRef.current?.focus(),
    }),
    [commitText]
  );

  const hasText = text.trim().length > 0;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
        paddingBottom: spacing.sm,
        paddingTop: spacing.xs,
      }}
    >
      {stickersOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('stickers.title')}
          onPress={onStickerPress}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Ionicons name="happy-outline" size={21} color={colors.accent} />
        </Pressable>
      ) : null}

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={(value) => {
            commitText(value);
            if (value.trim()) onTyping();
          }}
          placeholder={t('messages.messagePlaceholder')}
          placeholderTextColor={colors.muted}
          multiline
          maxLength={4000}
          style={{
            minHeight: 42,
            maxHeight: 112,
            borderRadius: 21,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            paddingLeft: spacing.md,
            paddingRight: mediaOn ? (cameraOn ? 86 : 46) : spacing.md,
            paddingTop: 10,
            paddingBottom: 10,
            fontSize: 15,
            color: colors.text,
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          }}
        />
        {mediaOn ? (
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              right: 4,
              top: 0,
              bottom: 0,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.addMedia')}
              hitSlop={4}
              onPress={onAttachPress}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.68 : 1,
              })}
            >
              <Ionicons name="attach-outline" size={21} color={colors.textSecondary} />
            </Pressable>
            {cameraOn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('feed.cameraPhoto')}
                hitSlop={4}
                onPress={onCameraPress}
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.68 : 1,
                })}
              >
                <Ionicons name="camera-outline" size={21} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {gift}

      {editing ? (
        <Pressable
          key="composer-save-edit"
          accessibilityRole="button"
          accessibilityLabel={t('messages.saveEdit')}
          onPressIn={onSendPressIn}
          onPress={onSendPress}
          hitSlop={8}
          disabled={!hasText}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: hasText ? colors.accent : colors.surfaceStrong,
          }}
        >
          <Ionicons
            name="checkmark"
            size={21}
            color={hasText ? colors.onPrimary : colors.muted}
          />
        </Pressable>
      ) : !hasText && !hasPendingMedia && voiceOn ? (
        <Pressable
          key="composer-voice"
          accessibilityRole="button"
          accessibilityLabel={t('messages.recordVoice')}
          disabled={voicePreparing || attachmentBusy}
          onPress={onVoicePress}
          hitSlop={4}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor:
              voicePreparing || attachmentBusy ? colors.surfaceStrong : colors.success,
            opacity: pressed ? 0.84 : 1,
          })}
        >
          {voicePreparing ? (
            <ActivityIndicator size="small" color={colors.muted} />
          ) : (
            <Ionicons name="mic" size={21} color={colors.onPrimary} />
          )}
        </Pressable>
      ) : (
        <Pressable
          key="composer-send"
          accessibilityRole="button"
          accessibilityLabel={t('messages.send')}
          onPressIn={onSendPressIn}
          onPress={onSendPress}
          hitSlop={8}
          disabled={!hasText && !hasPendingMedia}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor:
              hasPendingMedia || hasText ? colors.accent : colors.surfaceStrong,
          }}
        >
          <Ionicons
            name="send"
            size={19}
            color={hasPendingMedia || hasText ? colors.onPrimary : colors.muted}
          />
        </Pressable>
      )}
    </View>
  );
}