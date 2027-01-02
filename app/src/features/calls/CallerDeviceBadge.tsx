import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { fetchCallCallerDevice, type CallCallerDevice } from './api';
import type { CallRecord } from './types';

const deviceCache = new Map<string, CallCallerDevice | null>();
const pendingRequests = new Map<string, Promise<CallCallerDevice | null>>();

function loadCallerDevice(callId: string): Promise<CallCallerDevice | null> {
  if (deviceCache.has(callId)) return Promise.resolve(deviceCache.get(callId) ?? null);
  const pending = pendingRequests.get(callId);
  if (pending) return pending;
  const request: Promise<CallCallerDevice | null> = fetchCallCallerDevice(callId)
    .then((device) => {
      deviceCache.set(callId, device);
      return device;
    })
    .catch(() => null)
    .finally(() => {
      pendingRequests.delete(callId);
    });
  pendingRequests.set(callId, request);
  return request;
}

/** Cihaz modeli yoksa işletim sistemi/tarayıcı, o da yoksa platform adı. */
export function formatCallerDevice(device: CallCallerDevice | null | undefined): string | null {
  if (!device) return null;
  const model = device.deviceModel?.trim();
  if (model) return model;
  const osName = device.osName?.trim();
  if (osName) return osName;
  const browser = device.browser?.trim();
  if (browser) return browser;
  switch (device.platform) {
    case 'ios':
      return 'iOS';
    case 'android':
      return 'Android';
    case 'web':
      return 'Web';
    default:
      return null;
  }
}

function useCallerDevice(callId: string | null, enabled: boolean): CallCallerDevice | null {
  const [result, setResult] = useState<{
    callId: string;
    device: CallCallerDevice | null;
  } | null>(null);

  useEffect(() => {
    if (!callId || !enabled) return undefined;
    let active = true;
    void loadCallerDevice(callId).then((device) => {
      if (active) setResult({ callId, device });
    });
    return () => {
      active = false;
    };
  }, [callId, enabled]);

  if (!callId || !enabled) return null;
  return result && result.callId === callId ? result.device : null;
}

/**
 * Aranan kişinin çağrı ekranında arayanın kullandığı cihazı gösteren rozet.
 * Arayan tarafta çizilmez; bilgi sunucudaki `user_client_info` kaydından,
 * yalnızca çağrı taraflarına yetkili RPC ile okunur.
 */
export function CallerDeviceBadge({
  call,
  dark = false,
  style,
}: {
  call: CallRecord | null;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const isCallee = Boolean(
    call && user?.id && call.calleeId === user.id && call.callerId !== user.id
  );
  const device = useCallerDevice(call?.id ?? null, isCallee);
  const label = formatCallerDevice(device);
  if (!isCallee || !label) return null;

  const text = t('calls.callerDevice', { device: label });
  return (
    <View
      accessibilityLabel={text}
      style={[styles.badge, dark ? styles.badgeDark : null, style]}
    >
      <Ionicons
        name="phone-portrait-outline"
        size={13}
        color={dark ? colors.lobbyText : colors.accent}
      />
      <AppText
        variant="small"
        color={dark ? colors.lobbyText : colors.textSecondary}
        numberOfLines={1}
        style={styles.text}
      >
        {text}
      </AppText>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    badge: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      maxWidth: '100%',
      paddingHorizontal: spacing.md,
      paddingVertical: 4,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    badgeDark: {
      borderColor: colors.lobbyBorder,
      backgroundColor: colors.lobbySurface,
    },
    text: {
      flexShrink: 1,
      fontWeight: '700',
    },
  })
);
