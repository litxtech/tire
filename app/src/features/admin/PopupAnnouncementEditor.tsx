import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState, type ComponentProps } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { AnnouncementCards } from '@/features/announcements/AnnouncementCards';
import type {
  AdminPopupAnnouncement,
  AnnouncementAccent,
  AnnouncementCard,
  AnnouncementMediaKind,
  AnnouncementStatus,
} from '@/features/announcements/types';
import {
  adminErrorMessage,
  adminRpc,
} from '@/features/admin/api';
import { pickCampaignBannerImage, uploadCampaignBannerImage, bannerImageErrorMessage } from '@/features/campaigns/bannerImage';
import {
  campaignVideoErrorMessage,
  pickCampaignBannerVideo,
  uploadCampaignBannerVideo,
} from '@/features/campaigns/bannerVideo';
import { parseYouTubeId, youtubeThumbnailUrl } from '@/features/featureIntros/youtube';
import {
  ActionPill,
  AdminPage,
  ChipBar,
  InfoBanner,
  SectionCard,
  SegmentedControl,
} from '@/features/admin/ui';
import {
  ANNOUNCEMENT_ACCENT_META,
  ANNOUNCEMENT_MEDIA_OPTIONS,
  ANNOUNCEMENT_STATUS_OPTIONS,
  createDraftCard,
  createEmptyAnnouncementDraft,
  draftFromAnnouncement,
  previewCardsFromDraft,
  buildAnnouncementPayload,
  type DraftAnnouncement,
  type DraftAnnouncementCard,
} from './popupAnnouncements';

type IconName = ComponentProps<typeof Ionicons>['name'];

function MiniIconButton({
  icon,
  label,
  onPress,
  disabled = false,
  danger = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.miniButton,
        { backgroundColor: danger ? colors.dangerSoft : colors.surfaceStrong },
        disabled ? { opacity: 0.35 } : null,
        pressed && !disabled ? { opacity: 0.7 } : null,
      ]}
    >
      <Ionicons name={icon} size={17} color={danger ? colors.danger : colors.text} />
    </Pressable>
  );
}

/**
 * Tam ekran önizleme: kullanıcı kapısıyla birebir aynı `AnnouncementCards`
 * bileşeni gösterilir. Bağlantı düğmesine basınca yönlendirme yapılmaz,
 * hedef adres bilgi olarak gösterilir.
 */
export function AnnouncementPreviewModal({
  visible,
  eyebrow,
  cards,
  onClose,
}: {
  visible: boolean;
  eyebrow: string;
  cards: AnnouncementCard[];
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.previewRoot}>
        {cards.length > 0 ? (
          <AnnouncementCards
            eyebrow={eyebrow}
            cards={cards}
            onClose={onClose}
            onComplete={onClose}
            onLink={(url) =>
              Alert.alert('Bağlantı önizlemesi', `Kullanıcı bu adrese gidecek:\n${url}`, [
                { text: 'Tamam' },
              ])
            }
          />
        ) : null}
      </View>
    </Modal>
  );
}

/**
 * Yönetici duyuru düzenleyicisi: metin, resim/video (galeriden yükleme veya
 * https bağlantısı), YouTube ve bağlantı düğmesi ekler; istediği an aynı
 * bileşenle kullanıcının göreceği tam ekran önizlemeyi açar.
 */
export function PopupAnnouncementEditor({
  initial,
  onCancel,
  onSaved,
}: {
  initial: AdminPopupAnnouncement | null;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const [draft, setDraft] = useState<DraftAnnouncement>(() =>
    initial ? draftFromAnnouncement(initial) : createEmptyAnnouncementDraft()
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ eyebrow: string; cards: AnnouncementCard[] } | null>(
    null
  );
  const [mediaBusyKey, setMediaBusyKey] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);

  const updateCard = (key: string, patch: Partial<DraftAnnouncementCard>) => {
    setDraft((previous) => ({
      ...previous,
      cards: previous.cards.map((card) => (card.key === key ? { ...card, ...patch } : card)),
    }));
  };

  const moveCard = (index: number, delta: number) => {
    setDraft((previous) => {
      const target = index + delta;
      if (target < 0 || target >= previous.cards.length) return previous;
      const cards = [...previous.cards];
      const current = cards[index];
      cards[index] = cards[target];
      cards[target] = current;
      return { ...previous, cards };
    });
  };

  const removeCard = (key: string) => {
    setDraft((previous) => {
      if (previous.cards.length <= 1) return previous;
      return { ...previous, cards: previous.cards.filter((card) => card.key !== key) };
    });
  };

  const addCard = () => {
    setDraft((previous) => {
      if (previous.cards.length >= 12) return previous;
      const last = previous.cards[previous.cards.length - 1];
      const accentOrder: AnnouncementAccent[] = ['pink', 'violet', 'mint', 'gold', 'cyan'];
      const nextAccent =
        accentOrder[(accentOrder.indexOf(last?.accent ?? 'pink') + 1) % accentOrder.length];
      return { ...previous, cards: [...previous.cards, createDraftCard(nextAccent)] };
    });
  };

  const pickImageForCard = async (card: DraftAnnouncementCard) => {
    if (mediaBusyKey) return;
    setMediaBusyKey(card.key);
    setError(null);
    try {
      const file = await pickCampaignBannerImage();
      if (!file) return;
      const url = await uploadCampaignBannerImage(file);
      updateCard(card.key, { mediaInput: url });
    } catch (caught) {
      setError(bannerImageErrorMessage(caught));
    } finally {
      setMediaBusyKey(null);
    }
  };

  const pickVideoForCard = async (card: DraftAnnouncementCard) => {
    if (mediaBusyKey) return;
    setMediaBusyKey(card.key);
    setVideoProgress(null);
    setError(null);
    try {
      const file = await pickCampaignBannerVideo();
      if (!file) return;
      const url = await uploadCampaignBannerVideo(file, (ratio) => {
        setVideoProgress(Math.max(0, Math.min(1, ratio)));
      });
      updateCard(card.key, { mediaInput: url });
    } catch (caught) {
      setError(campaignVideoErrorMessage(caught));
    } finally {
      setMediaBusyKey(null);
      setVideoProgress(null);
    }
  };

  const openPreview = () => {
    setError(null);
    try {
      setPreview(previewCardsFromDraft(draft));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Duyuru içeriği geçersiz.');
    }
  };

  const save = async () => {
    if (saving) return;
    setError(null);
    let payload: ReturnType<typeof buildAnnouncementPayload>;
    try {
      payload = buildAnnouncementPayload(draft);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Duyuru içeriği geçersiz.');
      return;
    }
    setSaving(true);
    try {
      await adminRpc<unknown>('admin_save_popup_announcement', {
        p_id: initial?.id ?? null,
        p_eyebrow: payload.eyebrow,
        p_cards: payload.cards,
        p_status: payload.status,
        p_priority: payload.priority,
        p_reason: null,
      });
      const message =
        payload.status === 'published'
          ? `“${payload.eyebrow}” yayınlandı. Kullanıcılar kartı kapatana kadar güncel sürümü bir kez görür.`
          : payload.status === 'hidden'
            ? `“${payload.eyebrow}” gizli olarak kaydedildi; yeni kullanıcılara gösterilmez.`
            : `“${payload.eyebrow}” taslak olarak kaydedildi.`;
      onSaved(message);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const saveLabel =
    draft.status === 'published'
      ? 'Yayınla ve kaydet'
      : draft.status === 'hidden'
        ? 'Gizli olarak kaydet'
        : 'Taslağı kaydet';

  return (
    <AdminPage>
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          hitSlop={10}
          onPress={onCancel}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <AppText variant="title" numberOfLines={1}>
            {initial ? 'Duyuruyu düzenle' : 'Yeni duyuru'}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            Kullanıcının göreceği kartları hazırla ve önizle
          </AppText>
        </View>
        <ActionPill label="Önizle" icon="eye-outline" tone="neutral" onPress={openPreview} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        <InfoBanner>
          Duyuru, kullanıcı uygulamayı açtığında komisyon tanıtım kartlarıyla aynı tasarımda tam
          ekran gösterilir. Kullanıcı kartı hangi adımda kapatırsa kapatsın (X, geri tuşu, son
          karttaki “Anladım” ya da bağlantı düğmesi) aynı sürüm bir daha gösterilmez. İçeriği
          değiştirip yeniden yayınladığınızda güncel hâli bir kez daha gösterilir.
        </InfoBanner>

        {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}

        <SectionCard title="Duyuru bilgileri">
          <Input
            label="Üst etiket"
            value={draft.eyebrow}
            onChangeText={(eyebrow) => setDraft((previous) => ({ ...previous, eyebrow }))}
            placeholder="Örn. SİGO DUYURU"
            maxLength={80}
          />
          <Input
            label="Öncelik (yüksek olan önce gösterilir)"
            value={draft.priority}
            onChangeText={(priority) => setDraft((previous) => ({ ...previous, priority }))}
            placeholder="0"
            autoCorrect={false}
          />
          <AppText variant="small" color={colors.textSecondary}>
            Aynı anda birden fazla duyuru yayındaysa önceliği yüksek olan önce gösterilir; varsayılan
            0 kabul edilir.
          </AppText>
        </SectionCard>

        <SectionCard title="Yayın durumu">
          <SegmentedControl
            options={ANNOUNCEMENT_STATUS_OPTIONS}
            value={draft.status}
            onChange={(value) =>
              setDraft((previous) => ({
                ...previous,
                status: value as AnnouncementStatus,
              }))
            }
          />
          <AppText variant="small" color={colors.textSecondary}>
            {draft.status === 'published'
              ? 'Yayında: kullanıcılar duyuruyu bir kez tam ekran görür. İçerik değiştirilip yeniden kaydedilirse sürüm artar ve bir kez daha gösterilir.'
              : draft.status === 'hidden'
                ? 'Gizli: duyuru yeni kullanıcılara gösterilmez; kapatmış kullanıcıların kaydı korunur.'
                : 'Taslak: yalnızca yönetim panelinde görünür, kullanıcılara gösterilmez.'}
          </AppText>
        </SectionCard>

        {draft.cards.map((card, index) => {
          const accent = ANNOUNCEMENT_ACCENT_META[card.accent];
          const youtubeId =
            card.mediaKind === 'youtube' ? parseYouTubeId(card.mediaInput) : null;
          const isBusy = mediaBusyKey === card.key;
          const mediaUrl = card.mediaInput.trim();
          return (
            <SectionCard
              key={card.key}
              title={`Kart ${index + 1}`}
              subtitle={`${index + 1} / ${draft.cards.length}`}
              right={
                <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                  <MiniIconButton
                    icon="chevron-up"
                    label="Kartı yukarı taşı"
                    disabled={index === 0}
                    onPress={() => moveCard(index, -1)}
                  />
                  <MiniIconButton
                    icon="chevron-down"
                    label="Kartı aşağı taşı"
                    disabled={index === draft.cards.length - 1}
                    onPress={() => moveCard(index, 1)}
                  />
                  <MiniIconButton
                    icon="trash-outline"
                    label="Kartı sil"
                    danger
                    disabled={draft.cards.length <= 1}
                    onPress={() => removeCard(card.key)}
                  />
                </View>
              }
            >
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Vurgu rengi: {accent.label}
                </AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
                  {(Object.keys(ANNOUNCEMENT_ACCENT_META) as AnnouncementAccent[]).map((key) => {
                    const meta = ANNOUNCEMENT_ACCENT_META[key];
                    const selected = card.accent === key;
                    return (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        accessibilityLabel={`Vurgu rengi: ${meta.label}`}
                        accessibilityState={{ selected }}
                        onPress={() => updateCard(card.key, { accent: key })}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: meta.color,
                          borderWidth: selected ? 2 : 0,
                          borderColor: '#FFFFFF',
                        }}
                      >
                        {selected ? (
                          <Ionicons name="checkmark" size={18} color="#0B0C12" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Input
                label="Başlık"
                value={card.title}
                onChangeText={(title) => updateCard(card.key, { title })}
                placeholder="Kısa ve net başlık"
                maxLength={120}
              />
              <Input
                label="Metin (isteğe bağlı)"
                value={card.body}
                onChangeText={(body) => updateCard(card.key, { body })}
                placeholder="Kullanıcıya görünecek açıklama"
                maxLength={2000}
                multiline
                style={{ height: 110, paddingTop: 12, textAlignVertical: 'top' }}
              />

              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Medya
                </AppText>
                <ChipBar
                  options={ANNOUNCEMENT_MEDIA_OPTIONS}
                  value={card.mediaKind}
                  onChange={(value) =>
                    updateCard(card.key, {
                      mediaKind: value as AnnouncementMediaKind,
                      mediaInput: '',
                    })
                  }
                />
              </View>

              {card.mediaKind === 'image' ? (
                <>
                  <Input
                    label="Resim bağlantısı (https://)"
                    value={card.mediaInput}
                    onChangeText={(mediaInput) => updateCard(card.key, { mediaInput })}
                    placeholder="https://..."
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={1000}
                  />
                  <Button
                    label="Galeriden resim yükle"
                    variant="secondary"
                    loading={isBusy}
                    disabled={Boolean(mediaBusyKey) && !isBusy}
                    onPress={() => void pickImageForCard(card)}
                  />
                  {mediaUrl.startsWith('https://') ? (
                    <Image
                      source={{ uri: mediaUrl }}
                      style={styles.mediaPreview}
                      contentFit="cover"
                      transition={120}
                    />
                  ) : null}
                </>
              ) : null}

              {card.mediaKind === 'video' ? (
                <>
                  <Input
                    label="Video bağlantısı (https://)"
                    value={card.mediaInput}
                    onChangeText={(mediaInput) => updateCard(card.key, { mediaInput })}
                    placeholder="https://..."
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={1000}
                  />
                  <Button
                    label="Galeriden video yükle"
                    variant="secondary"
                    loading={isBusy && videoProgress === null}
                    disabled={Boolean(mediaBusyKey) && !isBusy}
                    onPress={() => void pickVideoForCard(card)}
                  />
                  {isBusy && videoProgress !== null ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      Video hazırlanıyor ve yükleniyor: %{Math.round(videoProgress * 100)}
                    </AppText>
                  ) : null}
                  {mediaUrl.startsWith('https://') ? (
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                      Seçilen video önizlemede oynatılır.
                    </AppText>
                  ) : null}
                </>
              ) : null}

              {card.mediaKind === 'youtube' ? (
                <>
                  <Input
                    label="YouTube bağlantısı veya video kimliği"
                    value={card.mediaInput}
                    onChangeText={(mediaInput) => updateCard(card.key, { mediaInput })}
                    placeholder="https://youtu.be/..."
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={1000}
                  />
                  {card.mediaInput.trim() && !youtubeId ? (
                    <AppText variant="caption" color={colors.danger}>
                      YouTube bağlantısı tanınamadı.
                    </AppText>
                  ) : null}
                  {youtubeId ? (
                    <Image
                      source={{ uri: youtubeThumbnailUrl(youtubeId) }}
                      style={styles.mediaPreview}
                      contentFit="cover"
                      transition={120}
                    />
                  ) : null}
                </>
              ) : null}

              <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Bağlantı düğmesi (isteğe bağlı)
                </AppText>
                <Input
                  label="Düğme etiketi"
                  value={card.linkLabel}
                  onChangeText={(linkLabel) => updateCard(card.key, { linkLabel })}
                  placeholder="Örn. Cüzdanı aç"
                  maxLength={60}
                />
                <Input
                  label="Bağlantı adresi"
                  value={card.linkUrl}
                  onChangeText={(linkUrl) => updateCard(card.key, { linkUrl })}
                  placeholder="/wallet veya https://..."
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={400}
                />
                <AppText variant="small" color={colors.textSecondary}>
                  Uygulama içi sayfa için /wallet, /guide gibi yazın; dış bağlantı için https://...
                  kullanın.
                </AppText>
                {Boolean(card.linkLabel.trim()) !== Boolean(card.linkUrl.trim()) ? (
                  <AppText variant="caption" color={colors.danger}>
                    Etiket ve adres birlikte girilmelidir.
                  </AppText>
                ) : null}
              </View>
            </SectionCard>
          );
        })}

        <Button
          label={draft.cards.length >= 12 ? 'En fazla 12 kart eklenebilir' : 'Kart ekle'}
          variant="secondary"
          disabled={draft.cards.length >= 12}
          onPress={addCard}
        />

        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          <Button
            label={saving ? 'Kaydediliyor…' : saveLabel}
            loading={saving}
            disabled={Boolean(mediaBusyKey)}
            onPress={() => void save()}
          />
          <Button label="Vazgeç" variant="ghost" disabled={saving} onPress={onCancel} />
        </View>
      </ScrollView>

      <AnnouncementPreviewModal
        visible={preview !== null}
        eyebrow={preview?.eyebrow ?? ''}
        cards={preview?.cards ?? []}
        onClose={() => setPreview(null)}
      />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  previewRoot: {
    flex: 1,
    backgroundColor: '#0B0C12',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaPreview: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
});
