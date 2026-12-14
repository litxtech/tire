import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import type { SavedAccount } from '@/features/auth/savedAccounts';
import { useI18n } from '@/i18n';

const AVATAR_SIZE = 60;

function initialsOf(name: string | null | undefined): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function labelOf(account: SavedAccount): string {
  return account.displayName || account.username || account.email || '';
}

interface SavedAccountsLobbyProps {
  accounts: SavedAccount[];
  restoringUserId: string | null;
  onUse: (account: SavedAccount) => void;
  onRemove: (account: SavedAccount) => void;
}

/**
 * Giriş lobisindeki hesap avatarları: dokununca kayıtlı oturum geri yüklenir,
 * basılı tutunca (veya küçük × düğmesiyle) hesap bu cihazdan kaldırılır.
 */
export function SavedAccountsLobby({
  accounts,
  restoringUserId,
  onUse,
  onRemove,
}: SavedAccountsLobbyProps) {
  const { t } = useI18n();
  if (accounts.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText
        color="rgba(255,255,255,0.74)"
        style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.3 }}
      >
        {t('auth.saved.title')}
      </AppText>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.md, paddingRight: spacing.xs }}
      >
        {accounts.map((account) => {
          const label = labelOf(account);
          const restoring = restoringUserId === account.userId;
          const busy = restoringUserId !== null;
          return (
            <Pressable
              key={account.userId}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${t('auth.saved.title')}`}
              accessibilityState={{ busy: restoring, disabled: busy }}
              disabled={busy}
              onPress={() => onUse(account)}
              onLongPress={() => onRemove(account)}
              delayLongPress={450}
              style={{ width: 64, alignItems: 'center', gap: 6 }}
            >
              <View>
                <View
                  style={{
                    width: AVATAR_SIZE + 4,
                    height: AVATAR_SIZE + 4,
                    borderRadius: radius.full,
                    borderWidth: 2,
                    borderColor: restoring ? '#22D3EE' : 'rgba(255,255,255,0.18)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {account.avatarUrl ? (
                    <Image
                      source={{ uri: account.avatarUrl }}
                      style={{
                        width: AVATAR_SIZE,
                        height: AVATAR_SIZE,
                        borderRadius: radius.full,
                        backgroundColor: 'rgba(255,255,255,0.12)',
                      }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={120}
                    />
                  ) : (
                    <View
                      style={{
                        width: AVATAR_SIZE,
                        height: AVATAR_SIZE,
                        borderRadius: radius.full,
                        backgroundColor: 'rgba(255,255,255,0.14)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText
                        color="#FFFFFF"
                        style={{ fontSize: 18, fontWeight: '800', letterSpacing: 0.4 }}
                      >
                        {initialsOf(label)}
                      </AppText>
                    </View>
                  )}
                </View>

                {restoring ? (
                  <View
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      borderRadius: radius.full,
                      backgroundColor: 'rgba(5,6,12,0.55)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  </View>
                ) : null}

                {!busy ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('auth.saved.removeAction')}
                    hitSlop={10}
                    onPress={() => onRemove(account)}
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -4,
                      width: 22,
                      height: 22,
                      borderRadius: radius.full,
                      backgroundColor: '#1B1E2E',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.22)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="close" size={13} color="#FFFFFF" />
                  </Pressable>
                ) : null}
              </View>

              <AppText
                variant="small"
                color="rgba(255,255,255,0.86)"
                numberOfLines={1}
                style={{ maxWidth: 64, textAlign: 'center', fontWeight: '600' }}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <AppText variant="small" color="rgba(255,255,255,0.48)">
        {t('auth.saved.hint')}
      </AppText>
    </View>
  );
}
