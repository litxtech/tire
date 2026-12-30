import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import {
  documentKindLabelKey,
  formatDocumentSize,
  isImageDocument,
  signedWalletDocumentUrl,
  type WalletDocument,
} from '../api';
import { walletVisuals } from '../walletVisuals';
import { WalletEmpty, WalletPill } from './WalletUi';

/**
 * Cüzdan "Belgeler" sekmesi: yöneticinin kullanıcı cüzdanına eklediği ödeme
 * dekontu, gönderim belgesi veya resmî belgeler. Görseller uygulama içinde
 * tam ekran görüntüleyicide, PDF'ler sistem tarayıcısında imzalı URL ile
 * açılır. Bildirimden gelen `focusDocId` eşleşen belgeyi kendiliğinden açar.
 */
export function DocumentsTab({
  documents,
  loading,
  error,
  focusDocId,
  onFocusConsumed,
  onRetry,
}: {
  documents: WalletDocument[];
  loading: boolean;
  error: TranslationKey | null;
  focusDocId: string | null;
  onFocusConsumed: () => void;
  onRetry: () => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<TranslationKey | null>(null);
  const [missingNotice, setMissingNotice] = useState(false);

  const activeDoc = activeId ? documents.find((doc) => doc.id === activeId) ?? null : null;

  const openDocument = useCallback(async (doc: WalletDocument) => {
    setActionError(null);
    setMissingNotice(false);
    if (isImageDocument(doc.mimeType)) {
      setActiveId(doc.id);
      return;
    }
    setOpeningId(doc.id);
    try {
      const url = await signedWalletDocumentUrl(doc.storagePath);
      if (Platform.OS === 'web') {
        await Linking.openURL(url);
      } else {
        await WebBrowser.openBrowserAsync(url, {
          toolbarColor: SIGO_BRAND.primary,
          controlsColor: SIGO_BRAND.white,
        });
      }
    } catch {
      setActionError('wallet.documents.openError');
    } finally {
      setOpeningId(null);
    }
  }, []);

  // Bildirimden gelen belge: liste hazır olduğunda eşleşen belgeyi aç.
  // Yükleme sürerken ya da hata varken odak tüketilmez; yeniden deneme
  // başarılı olunca belge yine kendiliğinden açılır.
  useEffect(() => {
    if (!focusDocId) return;
    const found = documents.find((doc) => doc.id === focusDocId);
    if (found) {
      // Açma işi (modal veya tarayıcı) geçerli çizim bittikten sonra başlar;
      // efekt gövdesinde doğrudan durum yazılmaz.
      queueMicrotask(() => {
        void openDocument(found);
        onFocusConsumed();
      });
      return;
    }
    if (!loading && !error) {
      queueMicrotask(() => {
        setMissingNotice(true);
        onFocusConsumed();
      });
    }
  }, [documents, error, focusDocId, loading, onFocusConsumed, openDocument]);

  const countLabel = `${t('wallet.documents.count')}: ${formatNumberValue(documents.length, locale)}`;

  return (
    <View style={{ gap: spacing.lg }}>
      <View
        style={{
          backgroundColor: v.soft,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
        }}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: v.card,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="folder-open-outline" size={18} color={SIGO_BRAND.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" color={v.ink}>
            {t('wallet.documents.title')}
          </AppText>
          <AppText variant="small" color={v.inkSecondary}>
            {t('wallet.documents.subtitle')}
          </AppText>
        </View>
      </View>

      {missingNotice ? <Notice tone="info" message={t('wallet.documents.notFound')} /> : null}
      {actionError ? <Notice tone="error" message={t(actionError)} /> : null}

      {loading && documents.length === 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
          <ActivityIndicator color={SIGO_BRAND.primary} />
        </View>
      ) : error && documents.length === 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Notice tone="error" message={t(error)} />
          <Button
            label={t('common.retry')}
            onPress={onRetry}
            style={{ backgroundColor: SIGO_BRAND.primary }}
          />
        </View>
      ) : documents.length === 0 ? (
        <WalletEmpty
          icon="folder-open-outline"
          title={t('wallet.documents.emptyTitle')}
          body={t('wallet.documents.emptyBody')}
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText variant="small" color={v.muted} style={{ flex: 1 }}>
              {countLabel}
            </AppText>
            {loading ? <ActivityIndicator size="small" color={SIGO_BRAND.primary} /> : null}
          </View>
          {error ? (
            <View style={{ gap: spacing.sm }}>
              <Notice tone="error" message={t(error)} />
              <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
                <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
                  {t('common.retry')}
                </AppText>
              </Pressable>
            </View>
          ) : null}
          <View
            style={{
              backgroundColor: v.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: v.border,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.xs,
            }}
          >
            {documents.map((doc, index) => {
              const isImage = isImageDocument(doc.mimeType);
              const opening = openingId === doc.id;
              return (
                <View key={doc.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={doc.title}
                    disabled={opening}
                    onPress={() => void openDocument(doc)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: spacing.md,
                      paddingVertical: spacing.md,
                      opacity: pressed || opening ? 0.7 : 1,
                    })}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: radius.md,
                        backgroundColor: v.soft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {opening ? (
                        <ActivityIndicator size="small" color={SIGO_BRAND.primary} />
                      ) : (
                        <Ionicons
                          name={isImage ? 'image-outline' : 'document-text-outline'}
                          size={18}
                          color={SIGO_BRAND.primary}
                        />
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <AppText
                        variant="body"
                        color={v.ink}
                        style={{ fontWeight: '600' }}
                        numberOfLines={2}
                      >
                        {doc.title}
                      </AppText>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 6,
                        }}
                      >
                        <WalletPill label={t(documentKindLabelKey(doc.kind))} />
                        <AppText variant="small" color={v.muted}>
                          {formatDocumentSize(doc.sizeBytes)}
                        </AppText>
                      </View>
                      <AppText variant="small" color={v.muted} numberOfLines={1}>
                        {formatDateTimeValue(doc.createdAt, locale)}
                      </AppText>
                      {doc.note ? (
                        <AppText
                          variant="small"
                          color={v.inkSecondary}
                          numberOfLines={3}
                          style={{ marginTop: 2 }}
                        >
                          {doc.note}
                        </AppText>
                      ) : null}
                    </View>
                    <Ionicons
                      name={isRTL ? 'chevron-back' : 'chevron-forward'}
                      size={14}
                      color={v.muted}
                      style={{ marginTop: 12 }}
                    />
                  </Pressable>
                  {index < documents.length - 1 ? (
                    <View
                      style={{ height: 1, backgroundColor: v.border, marginStart: 50 }}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {activeDoc && isImageDocument(activeDoc.mimeType) ? (
        <DocumentImageModal document={activeDoc} onClose={() => setActiveId(null)} />
      ) : null}
    </View>
  );
}

function DocumentImageModal({
  document: doc,
  onClose,
}: {
  document: WalletDocument;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${doc.storagePath}:${attempt}`;
  // Sonuç, hangi isteğe ait olduğuyla birlikte tutulur; yeni denemede eski
  // sonuç kendiliğinden geçersiz sayılır (efekt içinde senkron sıfırlama yok).
  const [result, setResult] = useState<{ key: string; url: string | null; failed: boolean }>({
    key: '',
    url: null,
    failed: false,
  });

  useEffect(() => {
    let alive = true;
    signedWalletDocumentUrl(doc.storagePath, 1800)
      .then((next) => {
        if (alive) setResult({ key: requestKey, url: next, failed: false });
      })
      .catch(() => {
        if (alive) setResult({ key: requestKey, url: null, failed: true });
      });
    return () => {
      alive = false;
    };
  }, [doc.storagePath, requestKey]);

  const url = result.key === requestKey ? result.url : null;
  const failed = result.key === requestKey ? result.failed : false;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(18, 8, 14, 0.96)',
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.md,
          paddingHorizontal: spacing.lg,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginBottom: spacing.md,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="heading" color={SIGO_BRAND.white} numberOfLines={2}>
              {doc.title}
            </AppText>
            <AppText
              variant="small"
              color="rgba(255,255,255,0.65)"
              numberOfLines={1}
            >
              {t(documentKindLabelKey(doc.kind))} · {formatDateTimeValue(doc.createdAt, locale)}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => ({
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: 'rgba(255,255,255,0.14)',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="close" size={22} color={SIGO_BRAND.white} />
          </Pressable>
        </View>

        <View
          style={{
            flex: 1,
            borderRadius: radius.lg,
            overflow: 'hidden',
            backgroundColor: 'rgba(255,255,255,0.04)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {failed ? (
            <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <Ionicons name="cloud-offline-outline" size={28} color="rgba(255,255,255,0.7)" />
              <AppText
                variant="caption"
                color={SIGO_BRAND.white}
                style={{ textAlign: 'center' }}
              >
                {t('wallet.documents.openError')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAttempt((value) => value + 1)}
                style={({ pressed }) => ({
                  height: 40,
                  paddingHorizontal: spacing.lg,
                  borderRadius: radius.full,
                  backgroundColor: SIGO_BRAND.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <AppText
                  variant="caption"
                  color={SIGO_BRAND.white}
                  style={{ fontWeight: '700' }}
                >
                  {t('common.retry')}
                </AppText>
              </Pressable>
            </View>
          ) : !url ? (
            <ActivityIndicator color={SIGO_BRAND.white} />
          ) : (
            <Image
              source={{ uri: url }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
            />
          )}
        </View>

        {doc.note ? (
          <AppText
            variant="small"
            color="rgba(255,255,255,0.7)"
            style={{ marginTop: spacing.md }}
          >
            {doc.note}
          </AppText>
        ) : null}
      </View>
    </Modal>
  );
}
