import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { rankAdminSearch } from '@/features/admin/search';
import { adminSearchEntries } from '@/features/admin/modules';
import { LoadingBlock } from '@/features/admin/ui';
import { AdminEntryCard, AdminEntryRow } from '../AdminEntryRow';
import { openCoinSend } from './coinSend';
import { PersonRow } from './PersonRow';
import { usePersonSearch } from './usePersonSearch';

/**
 * Yönetim merkezinin tek arama kutusu.
 *
 * Eskiden iki ayrı kutu vardı: biri yalnızca sayfa ve sekmeleri, diğeri
 * Komuta Merkezi'nin içinde kullanıcıları arıyordu. Artık tek kutu ikisini
 * birlikte çözer: yazdığın an sunucuda isim, kullanıcı adı, e-posta, hesap
 * numarası (No) ve UUID ile eşleşen kişiler avatarlarıyla gelir; eşleşen
 * yönetim ekranları hemen altında listelenir.
 */

export function AdminSearchBar({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (value: string) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        height: 50,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
      }}
    >
      <Ionicons name="search" size={19} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Kişi, sayfa veya sekme ara…"
        placeholderTextColor={colors.muted}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={{ flex: 1, fontSize: 16, color: colors.text, paddingVertical: 0 }}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Aramayı temizle"
          hitSlop={10}
          onPress={() => onChangeText('')}
        >
          <Ionicons name="close-circle" size={19} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Tam hesap kimliği girildiğinde kişi dosyası arama yanıtı beklenmeden açılır. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Uygulamada görünen 10 haneli hesap numarası. */
const PUBLIC_ID_PATTERN = /^[0-9]{6,12}$/;

const MAX_PEOPLE = 6;

export function AdminSearchResults({ query }: { query: string }) {
  const { has, me } = useAdmin();
  const router = useRouter();
  const term = query.trim();

  const people = usePersonSearch(term, { limit: MAX_PEOPLE, enabled: has('users.view') });
  const entries = adminSearchEntries(has, me?.role);
  const ranked = rankAdminSearch(entries, term);
  const pageResults = ranked.filter((entry) => entry.kind === 'page');
  const tabResults = ranked.filter((entry) => entry.kind === 'tab');

  const directUuid = UUID_PATTERN.test(term) ? term.toLowerCase() : null;
  const total = people.rows.length + (directUuid ? 1 : 0) + pageResults.length + tabResults.length;

  if (total === 0) {
    return (
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          padding: spacing.lg,
          alignItems: 'center',
          gap: spacing.xs,
        }}
      >
        <Ionicons name="search-outline" size={22} color={colors.muted} />
        <AppText variant="heading">Sonuç bulunamadı</AppText>
        <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {`“${term}” ile eşleşen ne hesap ne de yönetim ekranı var. Hesap numarasını (No 10 hane) veya UUID’yi tam yazmayı dene.`}
        </AppText>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {has('users.view') ? (
        <View style={{ gap: spacing.sm }}>
          <SectionLabel icon="people-outline" title="Kişiler" count={people.rows.length + (directUuid ? 1 : 0)} />
          {directUuid ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/admin/person/${directUuid}` as Href)}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  padding: spacing.md,
                  minHeight: 58,
                },
                pressed ? { opacity: 0.75 } : null,
              ]}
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
                <Ionicons name="finger-print" size={19} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="body" style={{ fontWeight: '700' }}>
                  ID ile aç
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {directUuid}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={17} color={colors.muted} />
            </Pressable>
          ) : null}
          {people.loading && people.rows.length === 0 ? <LoadingBlock label="Hesaplar aranıyor…" /> : null}
          {people.error ? (
            <AppText variant="small" color={colors.danger}>
              {people.error}
            </AppText>
          ) : null}
          {people.rows.map((row, index) => (
            <PersonRow
              key={`${row.user_id}-${index}`}
              row={row}
              muted={row.deleted}
              onPress={() => router.push(`/admin/person/${row.user_id}` as Href)}
              onSendCoins={
                row.deleted || !has('finance.adjust')
                  ? undefined
                  : () =>
                      openCoinSend({
                        user_id: row.user_id,
                        name: row.name,
                        username: row.username,
                        avatar: row.avatar,
                        public_id: row.public_id ?? null,
                        coins: row.coins ?? null,
                        deleted: row.deleted,
                      })
              }
            />
          ))}
          {PUBLIC_ID_PATTERN.test(term) && people.rows.length === 0 && !people.loading ? (
            <AppText variant="small" color={colors.muted}>
              Bu hesap numarası şu an kayıtlı görünmüyor; silinmiş hesap arşivinde kalmış olabilir.
            </AppText>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/admin/users?search=${encodeURIComponent(term)}` as Href)}
            style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.xs }}
          >
            <AppText variant="caption" color={colors.accent}>
              Kullanıcı listesinde {term} için tüm filtreleri aç
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {pageResults.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionLabel icon="grid-outline" title="Sayfalar" count={pageResults.length} />
          <AdminEntryCard>
            {pageResults.map((entry, index) => (
              <AdminEntryRow
                key={entry.id}
                icon={entry.icon}
                title={entry.title}
                description={entry.description}
                showDivider={index > 0}
                onPress={() => router.push(entry.href as Href)}
              />
            ))}
          </AdminEntryCard>
        </View>
      ) : null}

      {tabResults.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionLabel icon="albums-outline" title="Sekmeler" count={tabResults.length} />
          <AdminEntryCard>
            {tabResults.map((entry, index) => (
              <AdminEntryRow
                key={entry.id}
                icon={entry.icon}
                title={entry.title}
                description={entry.description}
                showDivider={index > 0}
                onPress={() => router.push(entry.href as Href)}
              />
            ))}
          </AdminEntryCard>
        </View>
      ) : null}
    </View>
  );
}

function SectionLabel({
  icon,
  title,
  count,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  count: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      <Ionicons name={icon} size={14} color={colors.muted} />
      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.4 }}>
        {title.toUpperCase()}
      </AppText>
      {count > 0 ? (
        <AppText variant="small" color={colors.muted}>
          {count}
        </AppText>
      ) : null}
    </View>
  );
}
