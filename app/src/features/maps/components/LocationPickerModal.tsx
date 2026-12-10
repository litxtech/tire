import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { reverseGeocode } from '../api';
import type { GeoPoint } from '../types';
import { MapboxView } from './MapboxView';

export interface LocationPickerResult {
  point: GeoPoint;
  label: string | null;
  share: boolean;
}

interface LocationPickerModalProps {
  visible: boolean;
  initialPoint: GeoPoint | null;
  initialLabel?: string | null;
  initialShare?: boolean;
  showShareToggle?: boolean;
  mode?: 'profile' | 'chat';
  onClose: () => void;
  onConfirm: (result: LocationPickerResult) => Promise<void> | void;
}

const WORLD_CENTER: GeoPoint = { latitude: 20, longitude: 0 };

type ContentProps = Omit<LocationPickerModalProps, 'visible'>;

function LocationPickerContent({
  initialPoint,
  initialLabel = null,
  initialShare = false,
  showShareToggle = false,
  mode = 'profile',
  onClose,
  onConfirm,
}: ContentProps) {
  const { t, language } = useI18n();
  const [point, setPoint] = useState<GeoPoint | null>(initialPoint);
  const [label, setLabel] = useState(initialLabel ?? '');
  const [share, setShare] = useState(initialShare);
  const [focusPoint, setFocusPoint] = useState<GeoPoint | null>(initialPoint);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const labelTouchedRef = useRef(false);

  const mapCenter = initialPoint ?? WORLD_CENTER;
  const pointLatitude = point?.latitude ?? null;
  const pointLongitude = point?.longitude ?? null;

  useEffect(() => {
    if (pointLatitude === null || pointLongitude === null) return;
    const latitude = pointLatitude;
    const longitude = pointLongitude;
    let active = true;
    const timer = setTimeout(() => {
      void reverseGeocode({ latitude, longitude }, language).then((next) => {
        if (active && next && !labelTouchedRef.current) setLabel(next);
      });
    }, 700);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pointLatitude, pointLongitude, language]);

  async function handleUseCurrent() {
    setError(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError('maps.permissionDenied');
        return;
      }
      const result = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const next = {
        latitude: result.coords.latitude,
        longitude: result.coords.longitude,
      };
      labelTouchedRef.current = false;
      setPoint(next);
      setFocusPoint(next);
    } catch {
      setError('maps.locationUnavailable');
    } finally {
      setLocating(false);
    }
  }

  async function handleConfirm() {
    if (!point) return;
    setError(null);
    setSaving(true);
    try {
      await onConfirm({
        point,
        label: label.trim() || null,
        share: showShareToggle ? share : false,
      });
      onClose();
    } catch {
      setError('maps.shareFailed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
        }}
      >
        <AppText variant="title" style={{ flex: 1 }}>
          {mode === 'chat' ? t('maps.shareLocation') : t('maps.pickTitle')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={10}
          onPress={onClose}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="close" size={20} color={colors.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1 }}>
          <MapboxView
            initialCenter={mapCenter}
            initialZoom={initialPoint ? 13 : 1.6}
            mode="picker"
            focusPoint={focusPoint}
            onCenterChange={(next, meta) => {
              if (!meta.initial || initialPoint) setPoint(next);
            }}
            style={{ borderRadius: 0 }}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleUseCurrent()}
            disabled={locating}
            style={({ pressed }) => ({
              position: 'absolute',
              top: spacing.md,
              left: spacing.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: colors.background,
              opacity: pressed || locating ? 0.7 : 1,
              shadowColor: colors.text,
              shadowOpacity: 0.16,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            })}
          >
            {locating ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="locate" size={16} color={colors.accent} />
            )}
            <AppText variant="caption" color={colors.accent}>
              {t('maps.currentLocation')}
            </AppText>
          </Pressable>
        </View>

        <View
          style={{
            gap: spacing.md,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.lg,
            paddingBottom: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          {error ? <Notice tone="error" message={t(error)} /> : null}
          <Input
            label={t('maps.label')}
            value={label}
            onChangeText={(value) => {
              labelTouchedRef.current = true;
              setLabel(value);
            }}
            placeholder={t('maps.labelPlaceholder')}
            maxLength={80}
          />
          {showShareToggle ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body">{t('maps.shareNearby')}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  {t('maps.shareNearbyHint')}
                </AppText>
              </View>
              <Switch
                value={share}
                onValueChange={setShare}
                trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
                thumbColor={colors.background}
                ios_backgroundColor={colors.surfaceStrong}
              />
            </View>
          ) : null}
          <AppText variant="small" color={colors.muted}>
            {mode === 'chat' ? t('maps.chatHint') : t('maps.profileHint')}
          </AppText>
          <Button
            label={t('maps.confirm')}
            onPress={() => void handleConfirm()}
            loading={saving}
            disabled={!point}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function LocationPickerModal({ visible, ...rest }: LocationPickerModalProps) {
  if (!visible) return null;
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={rest.onClose}>
      <LocationPickerContent {...rest} />
    </Modal>
  );
}
