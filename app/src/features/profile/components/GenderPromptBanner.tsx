import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { clearDiscoverCache } from '@/features/discover/cache';
import { markDiscoverDirty } from '@/features/discover/refreshFlag';
import { clearFeedPaneCache } from '@/features/feed/paneCache';
import { markFeedReset } from '@/features/feed/refreshFlag';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { fetchProfileGender, updateProfileGender } from '../api';
import { markProfileDirty } from '../refreshFlag';
import type { Gender } from '../types';

/** Kalıcı vazgeçme ("Bu kartı daha görmek istemiyorum") anahtarı; eski sürümle aynı. */
const NEVER_SHOW_KEY_PREFIX = 'sigo.gender.prompt.dismissed.v1.';
/** Kartın en son gösterildiği an; "bazen çıksın" bekleme süresi buradan hesaplanır. */
const LAST_SHOWN_KEY_PREFIX = 'sigo.gender.prompt.shown.v1.';
/** Kart en fazla 72 saatte bir gösterilir; "Kapat" da yalnızca bu süre erteler. */
const SHOW_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;

// Depolama yazımı gecikse bile aynı oturumda kartın üst üste açılmasını önler.
const memoryLastShown = new Map<string, number>();

const QUICK_GENDERS: { value: Gender; labelKey: TranslationKey; icon: 'female' | 'male' }[] = [
  { value: 'female', labelKey: 'gender.female', icon: 'female' },
  { value: 'male', labelKey: 'gender.male', icon: 'male' },
];

/**
 * Cinsiyetini hiç belirtmemiş kullanıcılara Keşfet ve Akış üstünde seyrek
 * aralıklarla gösterilen kart. Kullanıcı tek dokunuşla cinsiyetini seçer;
 * kart kendiliğinden kapanır ve keşfet karşı cinsten kişileri listeler.
 * "Kapat" yalnızca erteler; "Bu kartı daha görmek istemiyorum" kalıcıdır.
 */
export function GenderPromptBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [visible, setVisible] = useState(false);
  const [savingGender, setSavingGender] = useState<Gender | null>(null);
  const [saveError, setSaveError] = useState<TranslationKey | null>(null);
  const busyRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!userId) {
        setVisible(false);
        return undefined;
      }
      const neverKey = `${NEVER_SHOW_KEY_PREFIX}${userId}`;
      const shownKey = `${LAST_SHOWN_KEY_PREFIX}${userId}`;
      void (async () => {
        try {
          const [neverRaw, shownRaw, gender] = await Promise.all([
            AsyncStorage.getItem(neverKey),
            AsyncStorage.getItem(shownKey),
            fetchProfileGender(userId),
          ]);
          if (!active) return;
          if (gender !== null || neverRaw === '1') {
            setVisible(false);
            return;
          }
          const stored = Number(shownRaw);
          const lastShown = Math.max(
            Number.isFinite(stored) ? stored : 0,
            memoryLastShown.get(userId) ?? 0
          );
          // "Bazen": son gösterimden bu yana bekleme süresi dolmadıysa gösterme.
          if (lastShown > 0 && Date.now() - lastShown < SHOW_COOLDOWN_MS) {
            setVisible(false);
            return;
          }
          const now = Date.now();
          memoryLastShown.set(userId, now);
          setSaveError(null);
          setVisible(true);
          void AsyncStorage.setItem(shownKey, String(now)).catch(() => undefined);
        } catch {
          if (active) setVisible(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [userId])
  );

  const rememberShown = useCallback(() => {
    if (!userId) return;
    const now = Date.now();
    memoryLastShown.set(userId, now);
    void AsyncStorage.setItem(`${LAST_SHOWN_KEY_PREFIX}${userId}`, String(now)).catch(
      () => undefined
    );
  }, [userId]);

  // "Kapat": kalıcı değil; bekleme süresi dolunca kart yeniden çıkabilir.
  const close = useCallback(() => {
    if (busyRef.current) return;
    setVisible(false);
    rememberShown();
  }, [rememberShown]);

  // "Bu kartı daha görmek istemiyorum": bir daha hiç gösterilmez.
  const neverShow = useCallback(() => {
    if (!userId || busyRef.current) return;
    setVisible(false);
    memoryLastShown.delete(userId);
    void AsyncStorage.setItem(`${NEVER_SHOW_KEY_PREFIX}${userId}`, '1').catch(() => undefined);
  }, [userId]);

  const chooseGender = useCallback(
    async (gender: Gender) => {
      if (!userId || busyRef.current) return;
      busyRef.current = true;
      setSavingGender(gender);
      setSaveError(null);
      try {
        await updateProfileGender(userId, gender);
        // Cinsiyet seçildi: kart kendiliğinden kapanır, keşfet ve akış karşı
        // cinsten kişilere döner.
        setVisible(false);
        markProfileDirty();
        clearDiscoverCache();
        markDiscoverDirty();
        clearFeedPaneCache();
        markFeedReset();
      } catch (err) {
        setSaveError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
      } finally {
        busyRef.current = false;
        setSavingGender(null);
      }
    },
    [userId]
  );

  const openEditor = useCallback(() => {
    if (busyRef.current) return;
    router.push('/profile/edit');
  }, [router]);

  if (!visible || !userId) return null;

  const busy = savingGender !== null;

  return (
    <View
      style={[
        {
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.accent + '33',
          backgroundColor: colors.accentSoft,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
          }}
        >
          <Ionicons name="sparkles" size={17} color={colors.onPrimary} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>
            {t('gender.promptTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('gender.promptBody')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('gender.bannerDismiss')}
          accessibilityState={{ disabled: busy }}
          hitSlop={10}
          disabled={busy}
          onPress={close}
          style={({ pressed }) => ({ padding: 2, opacity: pressed ? 0.6 : busy ? 0.4 : 1 })}
        >
          <Ionicons name="close" size={18} color={colors.muted} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {QUICK_GENDERS.map((option) => {
          const selected = savingGender === option.value;
          const label = t(option.labelKey);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled: busy, busy: selected }}
              disabled={busy}
              onPress={() => void chooseGender(option.value)}
              style={({ pressed }) => ({
                flex: 1,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 6,
                opacity: pressed ? 0.85 : busy && !selected ? 0.5 : 1,
              })}
            >
              {selected ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <>
                  <Ionicons name={option.icon} size={15} color={colors.onPrimary} />
                  <AppText
                    variant="caption"
                    color={colors.onPrimary}
                    style={{ fontWeight: '700', fontSize: 13 }}
                  >
                    {label}
                  </AppText>
                </>
              )}
            </Pressable>
          );
        })}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing.xs,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('gender.promptOther')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          hitSlop={6}
          onPress={openEditor}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            opacity: pressed ? 0.6 : busy ? 0.4 : 1,
          })}
        >
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {t('gender.promptOther')}
          </AppText>
          <Ionicons name="chevron-forward" size={13} color={colors.accent} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('gender.promptNever')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          hitSlop={6}
          onPress={neverShow}
          style={({ pressed }) => ({
            flexShrink: 1,
            opacity: pressed ? 0.6 : busy ? 0.4 : 1,
          })}
        >
          <AppText
            variant="small"
            color={colors.textSecondary}
            style={{ fontSize: 11, fontWeight: '600' }}
          >
            {t('gender.promptNever')}
          </AppText>
        </Pressable>
      </View>

      {saveError ? <Notice tone="error" message={t(saveError)} /> : null}
    </View>
  );
}
