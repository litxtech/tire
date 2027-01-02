import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { MessageAttachment } from '../types';

function formatFileSize(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface FileMessageCardProps {
  attachment: MessageAttachment;
  isOwn: boolean;
}

/**
 * PDF/dosya eki kartı: belge ikonu, dosya adı, boyut ve tür; karta dokununca
 * dosya sistem tarayıcısında/uygulamasında açılır (olmadı yine uygulama içi
 * tarayıcıya düşülür).
 */
export function FileMessageCard({ attachment, isOwn }: FileMessageCardProps) {
  const { t } = useI18n();
  const [opening, setOpening] = useState(false);
  const name = attachment.fileName || t('messages.previewFile');
  const sizeLabel = formatFileSize(attachment.sizeBytes);
  const isPdf =
    (attachment.contentType ?? '').toLowerCase() === 'application/pdf' ||
    /\.pdf$/i.test(attachment.fileName ?? '');

  const open = useCallback(async () => {
    if (!attachment.url || opening) return;
    setOpening(true);
    try {
      try {
        await Linking.openURL(attachment.url);
      } catch {
        await WebBrowser.openBrowserAsync(attachment.url);
      }
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.fileOpenFailed'));
    } finally {
      setOpening(false);
    }
  }, [attachment.url, opening, t]);

  const ink = isOwn ? colors.onPrimary : colors.text;
  const soft = isOwn ? 'rgba(255,255,255,0.68)' : colors.textSecondary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('messages.openFile', { name })}
      onPress={() => void open()}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minWidth: 200,
        maxWidth: 250,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: isOwn ? 'rgba(255,255,255,0.24)' : colors.border,
        backgroundColor: isOwn ? 'rgba(255,255,255,0.16)' : colors.surfaceStrong,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isOwn ? 'rgba(255,255,255,0.22)' : colors.dangerSoft,
        }}
      >
        <Ionicons
          name="document-text"
          size={22}
          color={isOwn ? colors.onPrimary : colors.danger}
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color={ink} numberOfLines={2} style={{ fontWeight: '700' }}>
          {name}
        </AppText>
        <AppText variant="small" color={soft} numberOfLines={1}>
          {[isPdf ? t('messages.pdfLabel') : t('messages.previewFile'), sizeLabel]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      </View>
      {opening ? (
        <ActivityIndicator size="small" color={isOwn ? colors.onPrimary : colors.accent} />
      ) : (
        <Ionicons name="download-outline" size={18} color={soft} />
      )}
    </Pressable>
  );
}
