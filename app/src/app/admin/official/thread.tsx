import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Eski @sigo sohbet adresi. Sohbet balonları artık birleşik Destek ekranının
 * @sigo akışında; bildirimlerdeki /admin/official/thread?conversation=…
 * bağlantıları olduğu gibi kalır, burada yönlenir (20270228710000).
 */
export default function AdminOfficialThreadRedirect() {
  const params = useLocalSearchParams<{ conversation?: string }>();
  const conversationId = params.conversation ?? '';

  if (conversationId) {
    return (
      <Redirect
        href={{ pathname: '/admin/support/official', params: { conversation: conversationId } }}
      />
    );
  }

  return <Redirect href="/admin/support" />;
}
