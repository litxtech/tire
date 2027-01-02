import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { PublicProfile } from '../types';

interface OfficialSupportProfileProps {
  profile: PublicProfile;
  onMessage: () => void;
  onBuyCoins: () => void;
  onHelp: () => void;
  messaging?: boolean;
}

/**
 * Sigo resmî destek hesabının (@sigo) herkese açık profili. Standart profildeki
 * ülke/bayrak, karakter, dakika ücreti, arama, arkadaşlık ve istatistik gibi
 * kişisel alanlar bu hesaba ait olmadığı için hiçbiri çizilmez; yerine marka
 * kimliği ve iki ana eylem (destek mesajı + coin satın alma) öne çıkar.
 */
export function OfficialSupportProfile({
  profile,
  onMessage,
  onBuyCoins,
  onHelp,
  messaging = false,
}: OfficialSupportProfileProps) {
  const { t } = useI18n();

  return (
    <View style={{ marginTop: spacing.sm }}>
      <View
        style={{
          borderRadius: radius.xl,
          overflow: 'hidden',
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        {/* Marka kapağı: Sigo fuşyasından mora giden gradyan ve yumuşak halkalar. */}
        <LinearGradient
          colors={[SIGO_BRAND.primary, '#C13BD9', '#7C3AED']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            alignItems: 'center',
            paddingTop: spacing.xxl,
            paddingBottom: spacing.xl + 14,
            paddingHorizontal: spacing.lg,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -56,
              right: -40,
              width: 190,
              height: 190,
              borderRadius: 95,
              backgroundColor: 'rgba(255,255,255,0.12)',
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: -70,
              left: -50,
              width: 170,
              height: 170,
              borderRadius: 85,
              backgroundColor: 'rgba(255,255,255,0.1)',
            }}
          />

          <View
            style={{
              width: 104,
              height: 104,
              borderRadius: 52,
              padding: 4,
              backgroundColor: 'rgba(255,255,255,0.28)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: 96,
                height: 96,
                borderRadius: 48,
                padding: 4,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#3A0019',
                shadowOpacity: 0.28,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 6 },
                elevation: 8,
              }}
            >
              <Avatar
                uri={profile.avatarUrl}
                name={t('officialProfile.name')}
                size={88}
                userId={profile.id}
                storyRing={false}
              />
            </View>
            <View
              accessibilityLabel={t('officialProfile.badge')}
              style={{
                position: 'absolute',
                right: -2,
                bottom: -2,
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: '#FFFFFF',
                borderWidth: 2,
                borderColor: SIGO_BRAND.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="shield-checkmark" size={18} color={SIGO_BRAND.primary} />
            </View>
          </View>

          <AppText
            style={{
              marginTop: spacing.md,
              fontSize: 24,
              fontWeight: '800',
              letterSpacing: -0.4,
              color: '#FFFFFF',
              textAlign: 'center',
            }}
            numberOfLines={1}
          >
            {t('officialProfile.name')}
          </AppText>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: 6,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: radius.full,
                backgroundColor: 'rgba(255,255,255,0.22)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.32)',
              }}
            >
              <Ionicons name="shield-checkmark" size={12} color="#FFFFFF" />
              <AppText style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>
                {t('officialProfile.badge')}
              </AppText>
            </View>
            <AppText
              style={{ fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.88)' }}
              numberOfLines={1}
            >
              @{profile.username}
            </AppText>
          </View>

          <AppText
            style={{
              marginTop: spacing.md,
              fontSize: 13.5,
              lineHeight: 19,
              color: 'rgba(255,255,255,0.94)',
              textAlign: 'center',
            }}
          >
            {t('officialProfile.tagline')}
          </AppText>
        </LinearGradient>

        {/* Eylemler kapağın üzerine taşan beyaz panelde alt alta durur. */}
        <View
          style={{
            marginTop: -18,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            backgroundColor: colors.surface,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.lg,
            paddingBottom: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('messages.startChat')}
            accessibilityState={{ disabled: messaging, busy: messaging }}
            disabled={messaging}
            onPress={onMessage}
            style={({ pressed }) => ({
              borderRadius: radius.lg,
              overflow: 'hidden',
              opacity: pressed ? 0.9 : 1,
            })}
          >
            <LinearGradient
              colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {messaging ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="chatbubble-ellipses" size={19} color="#FFFFFF" />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={{ fontSize: 15, fontWeight: '800', color: '#FFFFFF' }}>
                  {t('messages.startChat')}
                </AppText>
                <AppText style={{ fontSize: 11.5, fontWeight: '600', color: 'rgba(255,255,255,0.86)' }}>
                  {t('officialProfile.messageSub')}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.85)" />
            </LinearGradient>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('officialProfile.buyCoins')}
            onPress={onBuyCoins}
            style={({ pressed }) => ({
              borderRadius: radius.lg,
              overflow: 'hidden',
              opacity: pressed ? 0.9 : 1,
            })}
          >
            <LinearGradient
              colors={['#FFB300', '#FFD34D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: 'rgba(255,255,255,0.35)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="logo-bitcoin" size={19} color="#3A2200" />
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={{ fontSize: 15, fontWeight: '800', color: '#3A2200' }}>
                  {t('officialProfile.buyCoins')}
                </AppText>
                <AppText style={{ fontSize: 11.5, fontWeight: '600', color: 'rgba(58,34,0,0.78)' }}>
                  {t('officialProfile.buyCoinsSub')}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color="rgba(58,34,0,0.65)" />
            </LinearGradient>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('support.title')}
            onPress={onHelp}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
              borderRadius: radius.lg,
              backgroundColor: colors.surfaceStrong,
              borderWidth: 1,
              borderColor: colors.border,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="help-buoy-outline" size={19} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }}>
                {t('support.title')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('support.helpCenterSub')}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.muted} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
