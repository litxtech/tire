import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Eski @sigo gelen kutusu adresi. Destek kutusu yönetim panelinden kaldırıldı;
 * artık uygulama içi Mesajlar > Destek ekranındadır. ?conversation= taşınırsa
 * doğrudan o sohbet açılır.
 * Toplu mesaj gönderimi /admin/official/broadcast ekranında duruyor.
 */
export default function LegacyOfficialInboxRedirect() {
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
