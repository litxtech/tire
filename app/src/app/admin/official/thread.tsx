import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Eski @sigo sohbet adresi. Sohbet artık uygulama içi /destek/official
 * ekranında normal mesaj olarak açılır; bildirimlerdeki
 * /admin/official/thread?conversation=… bağlantıları burada yönlenir.
 */
export default function LegacyOfficialThreadRedirect() {
  const params = useLocalSearchParams<{ conversation?: string }>();
  const conversationId = params.conversation ?? '';

  if (conversationId) {
    return (
      <Redirect
        href={{ pathname: '/destek/official', params: { conversation: conversationId } }}
      />
    );
  }

  return <Redirect href="/destek" />;
}
