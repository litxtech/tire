import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { View } from 'react-native';
import { colors, radius } from '@/constants/theme';
import { AppText } from './AppText';

interface AvatarProps {
  uri?: string | null;
  /** Avatar yoksa gösterilecek baş harfler için ad. */
  name?: string | null;
  size?: number;
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ uri, name, size = 52 }: AvatarProps) {
  const initials = initialsOf(name);

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius.full, backgroundColor: colors.surfaceStrong }}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={120}
      />
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.full,
        backgroundColor: colors.surfaceStrong,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {initials ? (
        <AppText variant="heading">{initials}</AppText>
      ) : (
        <Ionicons name="person" size={size * 0.42} color={colors.muted} />
      )}
    </View>
  );
}
