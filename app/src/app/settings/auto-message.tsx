import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  fetchAutoMessage,
  saveAutoMessage,
  type AutoMessageImage,
} from '@/features/autoMessage/api';
import { compressImage, mediaCompressionAvailable } from '@/features/media/compress';
import { uploadFileWithProgress } from '@/features/media/uploadFile';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

interface PickedImage {
  uri: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
}

const BODY_LIMIT = 500;

export default function AutoMessageScreen() {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [body, setBody] = useState('');
  const [image, setImage] = useState<AutoMessageImage | null>(null);
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const messageFor = useCallback(
    (err: unknown, fallback: Parameters<typeof t>[0]): string =>
      err instanceof DataError ? t(err.messageKey) : t(fallback),
    [t]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const config = await fetchAutoMessage();
      setEnabled(config.enabled);
      setBody(config.body);
      setImage(config.image);
      setPicked(null);
    } catch (err) {
      setLoadError(messageFor(err, 'autoMessage.errors.load'));
    } finally {
      setLoading(false);
    }
  }, [messageFor]);

  useEffect(() => {
    let active = true;
    fetchAutoMessage()
      .then((config) => {
        if (!active) return;
        setEnabled(config.enabled);
        setBody(config.body);
        setImage(config.image);
        setPicked(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(messageFor(err, 'autoMessage.errors.load'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [messageFor]);

  async function pickImage() {
    setError(null);
    setNotice(null);
    try {
      // Android 13+ sistem seçicisi izin gerektirmez; iOS'ta kitaplık izni istenir.
      if (Platform.OS !== 'android') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          Alert.alert(
            t('autoMessage.photoPermissionTitle'),
            t('autoMessage.photoPermissionBody')
          );
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: mediaCompressionAvailable() ? 1 : 0.8,
        ...(Platform.OS === 'ios'
          ? {
              preferredAssetRepresentationMode:
                ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
            }
          : {}),
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      setPicked({
        uri: asset.uri,
        fileName: asset.fileName ?? `auto-message-${Date.now()}.jpg`,
        contentType: asset.mimeType ?? 'image/jpeg',
        sizeBytes: asset.fileSize ?? null,
        width: asset.width || null,
        height: asset.height || null,
      });
    } catch (err) {
      setError(messageFor(err, 'autoMessage.errors.save'));
    }
  }

  function removeImage() {
    setPicked(null);
    setImage(null);
    setError(null);
    setNotice(null);
  }

  async function handleSave() {
    if (saving) return;
    const trimmed = body.trim();
    if (enabled && !trimmed && !picked && !image) {
      setError(t('autoMessage.emptyError'));
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      let nextImage = image;
      if (picked) {
        setProgress(0);
        const compressed = await compressImage({
          uri: picked.uri,
          fileName: picked.fileName,
          sizeBytes: picked.sizeBytes,
          contentType: picked.contentType,
          width: picked.width,
          height: picked.height,
        });
        const uploaded = await uploadFileWithProgress(
          {
            uri: compressed.uri,
            name: compressed.fileName,
            contentType: compressed.contentType ?? picked.contentType,
            sizeBytes: compressed.sizeBytes,
          },
          'chat',
          (ratio) => setProgress(ratio)
        ).promise;
        nextImage = {
          url: uploaded.url,
          width: picked.width,
          height: picked.height,
        };
        setImage(nextImage);
        setPicked(null);
        setProgress(null);
      }

      const saved = await saveAutoMessage({
        enabled,
        body: trimmed || null,
        imageUrl: nextImage?.url ?? null,
        imageWidth: nextImage?.width ?? null,
        imageHeight: nextImage?.height ?? null,
      });
      setEnabled(saved.enabled);
      setBody(saved.body);
      setImage(saved.image);
      setPicked(null);
      setNotice(t('autoMessage.saved'));
    } catch (err) {
      setError(messageFor(err, 'autoMessage.errors.save'));
    } finally {
      setSaving(false);
      setProgress(null);
    }
  }

  const previewUri = picked?.uri ?? image?.url ?? null;

  return (
    <Screen scroll>
      <BackHeader title={t('autoMessage.title')} />

      {loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadError ? (
        <View style={{ gap: spacing.md }}>
          <Notice tone="error" message={loadError} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => void load()}
          />
        </View>
      ) : (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('autoMessage.subtitle')}
          </AppText>

          <Card style={{ marginTop: spacing.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '600' }}>
                  {t('autoMessage.enable')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('autoMessage.enableHint')}
                </AppText>
              </View>
              <Switch
                accessibilityLabel={t('autoMessage.enable')}
                value={enabled}
                onValueChange={(value) => {
                  setEnabled(value);
                  setError(null);
                  setNotice(null);
                }}
                disabled={saving}
                trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
                thumbColor={colors.background}
              />
            </View>
          </Card>

          <View style={{ marginTop: spacing.lg }}>
            <Input
              label={t('autoMessage.messageLabel')}
              placeholder={t('autoMessage.messagePlaceholder')}
              value={body}
              onChangeText={(value) => {
                setBody(value);
                setNotice(null);
              }}
              multiline
              maxLength={BODY_LIMIT}
              editable={!saving}
              style={{
                height: 132,
                paddingTop: spacing.md,
                paddingBottom: spacing.md,
                textAlignVertical: 'top',
              }}
            />
            <AppText
              variant="small"
              color={colors.muted}
              style={{ alignSelf: 'flex-end', marginTop: 4 }}
            >
              {body.length}/{BODY_LIMIT}
            </AppText>
          </View>

          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}
          >
            {t('autoMessage.imageLabel')}
          </AppText>

          {previewUri ? (
            <View style={{ gap: spacing.sm }}>
              <View
                style={{
                  borderRadius: radius.md,
                  overflow: 'hidden',
                  backgroundColor: colors.surfaceStrong,
                }}
              >
                <Image
                  source={{ uri: previewUri }}
                  style={{ width: '100%', height: 190 }}
                  contentFit="cover"
                  transition={120}
                  accessibilityLabel={t('autoMessage.imageLabel')}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label={t('autoMessage.changeImage')}
                  variant="secondary"
                  disabled={saving}
                  onPress={() => void pickImage()}
                  style={{ flex: 1 }}
                />
                <Button
                  label={t('autoMessage.removeImage')}
                  variant="danger"
                  disabled={saving}
                  onPress={removeImage}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('autoMessage.addImage')}
              disabled={saving}
              onPress={() => void pickImage()}
              style={({ pressed }) => ({
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.borderStrong,
                borderRadius: radius.md,
                paddingVertical: spacing.xl,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs,
                opacity: pressed || saving ? 0.6 : 1,
              })}
            >
              <Ionicons name="image-outline" size={24} color={colors.accent} />
              <AppText variant="body" color={colors.accent}>
                {t('autoMessage.addImage')}
              </AppText>
            </Pressable>
          )}

          <View style={{ marginTop: spacing.lg }}>
            <Notice tone="info" message={t('autoMessage.info')} />
          </View>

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

          <Button
            label={t('autoMessage.save')}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={saving}
            style={{ marginTop: spacing.lg }}
          />
          {saving && progress !== null ? (
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ textAlign: 'center', marginTop: spacing.sm }}
            >
              {t('autoMessage.uploading')} %{Math.round(progress * 100)}
            </AppText>
          ) : null}
          <View style={{ height: spacing.xxl }} />
        </>
      )}
    </Screen>
  );
}
