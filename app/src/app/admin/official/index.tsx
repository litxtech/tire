import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * @sigo gelen kutusu artık birleşik Destek ekranının içinde: resmî hesaba
 * yazılan sohbetler ve destek talepleri aynı listede açılır (20270228710000).
 * Eski bağlantılar — bildirim derin bağlantıları dâhil — burada yönlenir;
 * ?conversation= taşınırsa doğrudan o sohbet açılır.
 * Toplu mesaj gönderimi /admin/official/broadcast ekranında duruyor.
 */
export default function AdminOfficialInboxRedirect() {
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
