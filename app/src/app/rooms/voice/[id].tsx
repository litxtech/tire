import { StatusBar } from 'expo-status-bar';
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { useLayoutEffect } from 'react';
import { View } from 'react-native';
import { FeatureGuard } from '@/features/featureControls';
import { useRoomVoiceSession } from '@/features/roomVoice/RoomVoiceSession';
import { isRoomVoiceConversationId } from '@/features/roomVoice/api';
import { colors, isDarkTheme } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';

/**
 * Grup sesli sohbet salonu rotası: `/rooms/voice/[id]` (id = conversation_id).
 *
 * Ekran yalnızca `chat.room_voice` özelliği açıkken erişilebilir; kapalıysa
 * kullanıcı grubun sohbet ekranına geri döner. Geçersiz kimlikte odalar
 * listesine düşer. Sesli sohbet bağlantısı `RoomVoiceSessionProvider`
 * içinde yaşar; bu rota yalnızca tam ekran görünümü açar.
 */
export default function RoomVoiceScreen() {
  const { mode } = useTheme();
  const params = useLocalSearchParams<{ id?: string | string[]; title?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const rawTitle = Array.isArray(params.title) ? params.title[0] : params.title;
  const conversationId = isRoomVoiceConversationId(id) ? id : null;
  const fallback: Href = conversationId
    ? { pathname: '/rooms/[id]', params: { id: conversationId } }
    : '/rooms';

  if (!conversationId) return <Redirect href="/rooms" />;

  return (
    <FeatureGuard feature="chat.room_voice" fallback={fallback}>
      <FeatureGuard feature="chat.room_voice_screen" fallback={fallback}>
        <StatusBar style={isDarkTheme(mode) ? 'light' : 'dark'} />
        <RoomVoiceRoute
          conversationId={conversationId}
          title={typeof rawTitle === 'string' ? rawTitle : null}
        />
      </FeatureGuard>
    </FeatureGuard>
  );
}

function RoomVoiceRoute({
  conversationId,
  title,
}: {
  conversationId: string;
  title: string | null;
}) {
  const { openSession } = useRoomVoiceSession();

  // Çizimden önce oturumu aç: rota animasyonsuz geldiği için boş zemin bir
  // kare bile görünmesin (doğrudan bağlantı/geri açılış yolu).
  useLayoutEffect(() => {
    openSession(conversationId, title);
  }, [conversationId, openSession, title]);

  return <View style={{ flex: 1, backgroundColor: colors.background }} />;
}
