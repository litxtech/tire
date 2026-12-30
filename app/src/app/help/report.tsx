import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { FeatureGuard } from '@/features/featureControls';
import { useKeyboardReveal } from '@/features/forms/useKeyboardReveal';
import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  createTicket,
  type SupportTicket,
} from '@/features/support/api';
import {
  MAX_QUICK_ATTACHMENTS,
  quickAttachmentsFromPicker,
  quickTicketSubject,
  uploadQuickAttachments,
  type QuickAttachment,
} from '@/features/support/quickReport';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const TIPS: {
  icon: keyof typeof Ionicons.glyphMap;
  title: TranslationKey;
  body: TranslationKey;
}[] = [
  { icon: 'flash-outline', title: 'support.quick.tipFastTitle', body: 'support.quick.tipFastBody' },
  { icon: 'chatbubbles-outline', title: 'support.quick.tipAskTitle', body: 'support.quick.tipAskBody' },
  { icon: 'images-outline', title: 'support.quick.tipMediaTitle', body: 'support.quick.tipMediaBody' },
];

function QuickSupportScreenInner() {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<QuickAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<SupportTicket | null>(null);
  /** Klavye açılınca yazı alanını klavyenin üstüne kaydırır. */
  const keyboard = useKeyboardReveal();
  const messageRef = useRef<ComponentRef<typeof View> | null>(null);
  const revealMessage = () => keyboard.reveal(messageRef.current);

  const pickMedia = async (kind: 'image' | 'video') => {
    if (sending) return;
    const remaining = MAX_QUICK_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      setError(t('support.quick.mediaLimit'));
      return;
    }
    if (Platform.OS === 'ios') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.accessPrivileges !== 'limited') {
        Alert.alert(t('messages.photoPermissionTitle'), t('messages.photoPermissionBody'));
        return;
      }
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: kind === 'video' ? ['videos'] : ['images'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: remaining,
        quality: 0.85,
        ...(Platform.OS === 'ios'
          ? {
              preferredAssetRepresentationMode:
                ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
            }
          : {}),
      });
      if (result.canceled) return;
      const picked = quickAttachmentsFromPicker(result.assets, remaining);
      if (picked.length === 0) return;
      setAttachments((current) => [...current, ...picked].slice(0, MAX_QUICK_ATTACHMENTS));
      setError(null);
    } catch {
      Alert.alert(t('common.error'), t('support.quick.uploadFailed'));
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
  };

  const send = async () => {
    if (sending) return;
    const cleanBody = body.trim();
    if (cleanBody.length < 2) {
      setError(t('support.quick.validationBody'));
      return;
    }
    setSending(true);
    setError(null);
    let phase: 'upload' | 'create' = 'upload';
    try {
      const uploaded = await uploadQuickAttachments(attachments);
      phase = 'create';
      const ticket = await createTicket(
        'other',
        quickTicketSubject(cleanBody, t('support.quick.subjectFallback')),
        cleanBody,
        uploaded
      );
      setSent(ticket);
      setBody('');
      setAttachments([]);
    } catch {
      setError(t(phase === 'upload' ? 'support.quick.uploadFailed' : 'support.quick.sendFailed'));
    } finally {
      setSending(false);
    }
  };

  const resetForm = () => {
    setSent(null);
    setError(null);
    setBody('');
    setAttachments([]);
  };

  const hero = (
    <LinearGradient
      colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.xs,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: radius.full,
          backgroundColor: 'rgba(255,255,255,0.2)',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: spacing.xs,
        }}
      >
        <Ionicons name="headset-outline" size={21} color="#FFFFFF" />
      </View>
      <AppText variant="title" color="#FFFFFF" style={{ fontSize: 22 }}>
        {t('support.quick.heroTitle')}
      </AppText>
      <AppText variant="caption" color="rgba(255,255,255,0.88)">
        {t('support.quick.heroSubtitle')}
      </AppText>
    </LinearGradient>
  );

  return (
    <Screen
      scroll
      scrollRef={keyboard.scrollRef}
      onScroll={keyboard.onScroll}
      style={keyboard.contentStyle}
      keyboardDismissMode="none"
    >
      <BackHeader title={t('support.quick.title')} fallbackHref="/(tabs)/messages" />

      {!user ? (
        <>
          {hero}
          <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
            <Notice tone="info" message={t('errors.sessionRequired')} />
            <Button label={t('auth.login.submit')} onPress={() => router.push('/login')} />
          </View>
          <View style={{ height: spacing.xxl }} />
        </>
      ) : sent ? (
        <>
          <View
            style={{
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
              alignItems: 'center',
              gap: spacing.sm,
            }}
          >
            <LinearGradient
              colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 60,
                height: 60,
                borderRadius: radius.full,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="checkmark" size={30} color="#FFFFFF" />
            </LinearGradient>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('support.quick.successTitle')}
            </AppText>
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ textAlign: 'center' }}
            >
              {t('support.quick.successBody')}
            </AppText>
            <View style={{ alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm }}>
              <Button
                label={t('support.quick.viewTicket')}
                onPress={() => router.push(`/help/${sent.id}`)}
              />
              <Button
                label={t('support.quick.newReport')}
                variant="secondary"
                onPress={resetForm}
              />
            </View>
          </View>
          <View style={{ height: spacing.xxl }} />
        </>
      ) : (
        <>
          {hero}

          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            {TIPS.map((tip) => (
              <View
                key={tip.title}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: radius.full,
                    backgroundColor: SIGO_BRAND.soft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={tip.icon} size={17} color={SIGO_BRAND.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption" style={{ fontWeight: '700' }}>
                    {t(tip.title)}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t(tip.body)}
                  </AppText>
                </View>
              </View>
            ))}
          </View>

          <View
            style={{
              marginTop: spacing.lg,
              padding: spacing.lg,
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              gap: spacing.md,
            }}
          >
            <View ref={messageRef} style={{ gap: spacing.xs }}>
              <AppText variant="caption" style={{ fontWeight: '700' }}>
                {t('support.quick.messageLabel')}
              </AppText>
              <TextInput
                value={body}
                onChangeText={(value) => {
                  setBody(value);
                  if (error) setError(null);
                }}
                onFocus={revealMessage}
                placeholder={t('support.quick.messagePlaceholder')}
                placeholderTextColor={colors.muted}
                multiline
                maxLength={4000}
                editable={!sending}
                textAlignVertical="top"
                style={{
                  minHeight: 130,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.md,
                  color: colors.text,
                  fontSize: 15,
                  lineHeight: 21,
                  textAlign: isRTL ? 'right' : 'left',
                  writingDirection: isRTL ? 'rtl' : 'ltr',
                }}
              />
              <AppText variant="small" color={colors.muted} style={{ textAlign: 'right' }}>
                {body.length}/4000
              </AppText>
            </View>

            {attachments.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {attachments.map((item) => (
                  <View
                    key={item.id}
                    style={{
                      width: 84,
                      height: 84,
                      borderRadius: radius.md,
                      overflow: 'hidden',
                      backgroundColor: colors.surfaceStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.kind === 'image' ? (
                      <Image
                        source={{ uri: item.uri }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={{ alignItems: 'center', gap: 3, padding: 6 }}>
                        <Ionicons name="play-circle" size={30} color={SIGO_BRAND.primary} />
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {item.fileName}
                        </AppText>
                      </View>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.remove')}
                      disabled={sending}
                      hitSlop={8}
                      onPress={() => removeAttachment(item.id)}
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        width: 22,
                        height: 22,
                        borderRadius: radius.full,
                        backgroundColor: 'rgba(0,0,0,0.6)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="close" size={13} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {(
                [
                  { kind: 'image', icon: 'image-outline', label: 'support.quick.addImage' },
                  { kind: 'video', icon: 'videocam-outline', label: 'support.quick.addVideo' },
                ] as const
              ).map((action) => {
                const disabled = sending || attachments.length >= MAX_QUICK_ATTACHMENTS;
                return (
                  <Pressable
                    key={action.kind}
                    accessibilityRole="button"
                    accessibilityLabel={t(action.label)}
                    disabled={disabled}
                    onPress={() => void pickMedia(action.kind)}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 42,
                      borderRadius: radius.full,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      backgroundColor: colors.accentSoft,
                      opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
                    })}
                  >
                    <Ionicons name={action.icon} size={16} color={colors.accent} />
                    <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                      {t(action.label)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppText variant="small" color={colors.muted}>
              {`${t('support.quick.mediaHint')} · ${attachments.length}/${MAX_QUICK_ATTACHMENTS}`}
            </AppText>

            {error ? <Notice tone="error" message={error} /> : null}

            <Button
              label={sending ? t('help.sending') : t('support.quick.send')}
              onPress={() => void send()}
              loading={sending}
              disabled={body.trim().length === 0}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('support.title')}
            onPress={() => router.push('/help')}
            style={({ pressed }) => ({
              marginTop: spacing.lg,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: spacing.sm,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="help-circle-outline" size={17} color={colors.textSecondary} />
            <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
              {t('support.title')}
            </AppText>
            <Ionicons
              name={isRTL ? 'chevron-back' : 'chevron-forward'}
              size={14}
              color={colors.muted}
            />
          </Pressable>
          <View style={{ height: spacing.xxl }} />
        </>
      )}
    </Screen>
  );
}

export default function QuickSupportScreen() {
  return (
    <FeatureGuard feature="support.quick" fallback="/help">
      <QuickSupportScreenInner />
    </FeatureGuard>
  );
}
