import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { AdminSearchBar, AdminSearchResults } from './AdminSearchBar';
import { CoinSendCard } from './CoinSendCard';

/**
 * Admin panelinin en üstüne yerleşen hızlı şerit.
 *
 * Yönetici panele girdiği anda iki şeyi yapabilmelidir: bir kişiyi bulmak ve
 * o kişiye coin göndermek. Arama kutusu boşken coin gönderme kartı görünür;
 * yazmaya başladığın an kutu geniş sonuç listesine dönüşür.
 *
 * CoinSendCard burada her durumda durur: arama sırasında yalnız tetik kartı
 * gizlenir, sheet bağlı kalır. Böylece sonuç listesindeki "coin gönder"
 * düğmesine dokunmak da aynı hızlı akışı açar.
 */

const SEARCH_HINTS = ['isim', '@kullanıcı adı', 'e-posta', 'hesap no', 'uuid'];

export function AdminQuickPanel() {
  const [query, setQuery] = useState('');
  const term = query.trim();
  const searching = term.length > 0;

  return (
    <View style={{ gap: spacing.md }}>
      <AdminSearchBar value={query} onChangeText={setQuery} />
      <CoinSendCard hidden={searching} />

      {searching ? (
        <AdminSearchResults query={term} />
      ) : (
        <AppText variant="small" color={colors.muted}>
          Aramak için yaz: {SEARCH_HINTS.join(' · ')}
        </AppText>
      )}
    </View>
  );
}
