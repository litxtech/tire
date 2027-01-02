import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import type { SuggestRow } from '@/features/admin/command/types';
import { fmtCoins, shortId } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  fetchPublisherCandidates,
  type PublisherCandidateRow,
} from '@/features/admin/publisherCandidates';
import { personSubtitle, usePersonSearch } from '@/features/admin/quick/usePersonSearch';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  InfoBanner,
  SearchField,
} from '@/features/admin/ui';

interface SelectedPerson {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar: string | null;
  subtitle: string;
  earnedCoins: number | null;
  rank: number | null;
}

function fromSuggestRow(row: SuggestRow): SelectedPerson {
  return {
    user_id: row.user_id,
    name: row.name,
    username: row.username,
    avatar: row.avatar,
    subtitle: personSubtitle(row),
    earnedCoins: null,
    rank: null,
  };
}

function fromCandidateRow(row: PublisherCandidateRow): SelectedPerson {
  const subtitle =
    [
      row.username ? `@${row.username}` : null,
      row.public_id ? `No ${row.public_id}` : null,
      row.country ?? row.country_code,
    ]
      .filter(Boolean)
      .join(' · ') || '—';
  const earned = row.coins == null ? null : Number(row.coins);
  return {
    user_id: row.user_id,
    name: row.name,
    username: row.username,
    avatar: row.avatar ?? row.avatar_url ?? null,
    subtitle,
    earnedCoins: earned != null && Number.isFinite(earned) ? earned : null,
    rank: row.rank == null ? null : Number(row.rank),
  };
}

function candidateSubtitle(row: PublisherCandidateRow): string {
  return (
    [
      row.username ? `@${row.username}` : null,
      row.public_id ? `No ${row.public_id}` : null,
      row.country ?? row.country_code,
    ]
      .filter(Boolean)
      .join(' · ') || '—'
  );
}

function introTemplate(username: string | null, userId: string): string {
  const handle = username ? `@${username}` : shortId(userId);
  return `${handle} — Sigo Yayıncılar grubunun yeni yetkili moderatörü. Soru, öneri ve taleplerinizi kendisine iletebilirsiniz.`;
}

/**
 * Sigo Yayıncıları > Yetkili moderatör ekle: temiz, tam sayfa akış.
 * Öneriler yalnızca arama kutusuna dokununca açılır; en çok kazanan yayıncı
 * olmayan hesaplar büyükten küçüğe, ekranı kaplamayan kısa bir listede gelir.
 */
export default function AdminPublisherModeratorScreen() {
  const router = useRouter();
  const { has } = useAdmin();
  const canManage = has('publishers.manage');
  const canSearch = has('users.view');
  const { height } = useWindowDimensions();
  const panelMaxHeight = Math.min(360, Math.max(220, height * 0.4));

  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(false);
  const [selected, setSelected] = useState<SelectedPerson | null>(null);
  const [intro, setIntro] = useState('');
  const [introTouched, setIntroTouched] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCandidates = useCallback(() => fetchPublisherCandidates(12), []);
  const suggestions = useAdminQuery(loadCandidates, canManage && suggestionsEnabled);
  const people = usePersonSearch(search, {
    limit: 10,
    enabled: canSearch && !selected && searchOpen && search.trim().length >= 1,
  });

  const openSearch = () => {
    setSearchOpen(true);
    setSuggestionsEnabled(true);
    setError(null);
  };

  const choosePerson = (person: SelectedPerson) => {
    setSelected(person);
    setSearch('');
    setSearchOpen(false);
    setError(null);
    if (!introTouched) setIntro(introTemplate(person.username, person.user_id));
    Keyboard.dismiss();
  };

  const changePerson = () => {
    if (busy) return;
    setSelected(null);
    setSearch('');
    setError(null);
    setSearchOpen(false);
  };

  const run = async () => {
    if (!selected || !canManage) return;
    if (reason.trim().length < 3) {
      setError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await adminRpc<{
        ok?: boolean;
        state?: string;
        intro_sent?: boolean;
        username?: string | null;
      }>('admin_publishers_room_add_moderator', {
        p_user_id: selected.user_id,
        p_reason: reason.trim(),
        p_intro: intro.trim() || null,
      });
      const handle = result?.username
        ? `@${result.username}`
        : selected.username
          ? `@${selected.username}`
          : shortId(selected.user_id);
      const already = result?.state === 'existing';
      const introSent = result?.intro_sent === true;
      setNotice(
        already
          ? `${handle} zaten “Sigo Yayıncılar” grubunun moderatörüydü${
              introSent ? '; tanıtım mesajı gruba gönderildi.' : '.'
            }`
          : `${handle} “Sigo Yayıncılar” grubuna yetkili moderatör olarak eklendi${
              introSent ? ' ve tanıtım mesajı gruba gönderildi.' : '.'
            }`
      );
      setSelected(null);
      setSearch('');
      setSearchOpen(false);
      setIntro('');
      setIntroTouched(false);
      setReason('');
      Keyboard.dismiss();
      suggestions.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage>
      <AdminHeader
        title="Yetkili moderatör ekle"
        subtitle="Yayıncı olmayan en çok kazananlardan öneri seç veya kullanıcı ara"
        fallbackHref="/admin/publishers"
      />

      {!canManage ? (
        <InfoBanner tone="danger">
          Bu işlem için yayıncı yönetme yetkisi gerekir.
        </InfoBanner>
      ) : notice ? (
        <View style={{ flex: 1, justifyContent: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: colors.successSoft,
              alignItems: 'center',
              justifyContent: 'center',
              alignSelf: 'center',
            }}
          >
            <Ionicons name="checkmark-circle" size={34} color={colors.success} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            İşlem tamamlandı
          </AppText>
          <InfoBanner>{notice}</InfoBanner>
          <Button
            label="Yayıncılara dön"
            variant="primary"
            onPress={() => router.back()}
            style={{ alignSelf: 'stretch' }}
          />
          <Button
            label="Yeni moderatör ekle"
            variant="secondary"
            onPress={() => setNotice(null)}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {selected ? (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
              keyboardShouldPersistTaps="handled"
            >
              {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}

              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  padding: spacing.lg,
                  gap: spacing.sm,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Avatar
                    uri={selected.avatar}
                    name={selected.name ?? selected.username}
                    userId={selected.user_id}
                    size={52}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="heading" numberOfLines={1}>
                      {selected.name ?? selected.username ?? 'Adsız hesap'}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                      {selected.subtitle || '—'}
                    </AppText>
                    {selected.earnedCoins != null ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          marginTop: 3,
                        }}
                      >
                        <Ionicons name="trophy-outline" size={13} color={colors.coin} />
                        <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }} numberOfLines={1}>
                          {selected.rank ? `#${selected.rank} · ` : ''}
                          {fmtCoins(selected.earnedCoins)} toplam kazanç
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  <ActionPill
                    label="Değiştir"
                    icon="swap-horizontal-outline"
                    tone="neutral"
                    disabled={busy}
                    onPress={changePerson}
                  />
                </View>
              </View>

              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  padding: spacing.lg,
                  gap: spacing.md,
                }}
              >
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Gruba tanıtım mesajı (boş bırakırsan mesaj gönderilmez)
                  </AppText>
                  <TextInput
                    value={intro}
                    onChangeText={(value) => {
                      setIntro(value);
                      setIntroTouched(true);
                    }}
                    placeholder="Ör. @kullanici — Sigo Yayıncılar grubunun yeni yetkili moderatörü."
                    placeholderTextColor={colors.muted}
                    multiline
                    maxLength={4000}
                    editable={!busy}
                    style={{
                      minHeight: 92,
                      textAlignVertical: 'top',
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      fontSize: 15,
                      color: colors.text,
                    }}
                  />
                </View>

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Gerekçe (zorunlu, en az 3 karakter)
                  </AppText>
                  <TextInput
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Ör. Grup düzeni ve yayıncı soruları için yetkili atandı"
                    placeholderTextColor={colors.muted}
                    multiline
                    maxLength={500}
                    editable={!busy}
                    style={{
                      minHeight: 68,
                      textAlignVertical: 'top',
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      fontSize: 15,
                      color: colors.text,
                    }}
                  />
                </View>
              </View>

              <View style={{ gap: spacing.sm }}>
                <Button
                  label={busy ? 'Ekleniyor…' : 'Moderatör yap ve tanıt'}
                  variant="primary"
                  loading={busy}
                  disabled={busy || !selected || reason.trim().length < 3}
                  onPress={() => void run()}
                  style={{ alignSelf: 'stretch' }}
                />
                <Button
                  label="Vazgeç"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => router.back()}
                  style={{ alignSelf: 'stretch' }}
                />
              </View>

              <AppText variant="small" color={colors.muted}>
                Kişi gruba “Moderatör” rolüyle eklenir; mesajları silebilir, üye susturabilir ve
                gerektiğinde çıkarabilir. Yayıncı olmayan (dışarıdan) bir hesap da eklenebilir; oda
                içinde etkin moderatör olduğu için grup kuralları ona açılır. İşlem yönetici işlem
                geçmişine gerekçesiyle yazılır.
              </AppText>
            </ScrollView>
          ) : (
            <View style={{ flex: 1, gap: spacing.md }}>
              {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
              <SearchField
                value={search}
                onChangeText={(value) => {
                  setSearch(value);
                  setError(null);
                }}
                placeholder="Kullanıcı adı, ad veya hesap numarası"
                onFocus={openSearch}
              />

              {!searchOpen ? (
                <View
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: spacing.xl,
                    gap: spacing.sm,
                  }}
                >
                  <View
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 29,
                      backgroundColor: colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="person-add-outline" size={25} color={colors.accent} />
                  </View>
                  <AppText variant="heading" style={{ textAlign: 'center' }}>
                    Hesap seç
                  </AppText>
                  <AppText
                    variant="caption"
                    color={colors.textSecondary}
                    style={{ textAlign: 'center' }}
                  >
                    Arama kutusuna dokun; en çok kazanan yayıncı olmayan hesaplar önerilir.
                    Dilersen kullanıcı adı, ad veya hesap numarasıyla ara.
                  </AppText>
                </View>
              ) : search.trim().length === 0 ? (
                <View
                  style={{
                    maxHeight: panelMaxHeight,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.border,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      padding: spacing.md,
                      paddingBottom: spacing.sm,
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: colors.coinSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="trophy-outline" size={17} color={colors.coin} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="caption" style={{ fontWeight: '700' }}>
                        En çok kazanan yayıncı olmayanlar
                      </AppText>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                        Kazancı en yüksekten aşağıya sıralı
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Önerileri yenile"
                      hitSlop={10}
                      disabled={suggestions.loading}
                      onPress={() => suggestions.reload()}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: colors.surfaceStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: suggestions.loading ? 0.5 : 1,
                      }}
                    >
                      <Ionicons name="refresh-outline" size={17} color={colors.textSecondary} />
                    </Pressable>
                  </View>

                  {suggestions.loading && !suggestions.data ? (
                    <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                      <ActivityIndicator color={colors.accent} />
                    </View>
                  ) : suggestions.error ? (
                    <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
                      <InfoBanner tone="danger">{suggestions.error}</InfoBanner>
                    </View>
                  ) : (suggestions.data?.rows.length ?? 0) === 0 ? (
                    <AppText
                      variant="caption"
                      color={colors.textSecondary}
                      style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}
                    >
                      Yayıncı olmayan kazanan hesap bulunamadı.
                    </AppText>
                  ) : (
                    <ScrollView
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                    >
                      {suggestions.data?.rows.map((row, index) => (
                        <Pressable
                          key={row.user_id}
                          accessibilityRole="button"
                          accessibilityLabel={`${row.name ?? row.username ?? 'Hesap'} seç`}
                          onPress={() => choosePerson(fromCandidateRow(row))}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingVertical: spacing.sm,
                            paddingHorizontal: spacing.md,
                            borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                            borderTopColor: colors.border,
                            opacity: pressed ? 0.72 : 1,
                          })}
                        >
                          <View
                            style={{
                              minWidth: 28,
                              height: 26,
                              borderRadius: 13,
                              paddingHorizontal: 4,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor:
                                (row.rank ?? 99) <= 3 ? colors.coinSoft : colors.surfaceStrong,
                            }}
                          >
                            <AppText
                              variant="small"
                              color={(row.rank ?? 99) <= 3 ? colors.coin : colors.textSecondary}
                              style={{ fontWeight: '700' }}
                            >
                              {row.rank != null ? `#${row.rank}` : '—'}
                            </AppText>
                          </View>
                          <Avatar
                            uri={row.avatar ?? row.avatar_url}
                            name={row.name ?? row.username}
                            userId={row.user_id}
                            size={40}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <AppText
                              variant="body"
                              numberOfLines={1}
                              style={{ fontWeight: '700' }}
                            >
                              {row.name ?? row.username ?? 'Adsız hesap'}
                            </AppText>
                            <AppText
                              variant="small"
                              color={colors.textSecondary}
                              numberOfLines={1}
                            >
                              {candidateSubtitle(row)}
                            </AppText>
                          </View>
                          <View style={{ alignItems: 'flex-end', maxWidth: 104 }}>
                            <AppText
                              variant="small"
                              color={colors.coin}
                              numberOfLines={1}
                              style={{ fontWeight: '700' }}
                            >
                              {fmtCoins(row.coins)}
                            </AppText>
                            <AppText variant="small" color={colors.muted} numberOfLines={1}>
                              toplam kazanç
                            </AppText>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}
                </View>
              ) : (
                <View
                  style={{
                    maxHeight: panelMaxHeight,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.border,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      padding: spacing.md,
                      paddingBottom: spacing.sm,
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: colors.surfaceStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="caption" style={{ fontWeight: '700' }}>
                        Arama sonuçları
                      </AppText>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                        Yayıncı olmayan hesaplar dahil
                      </AppText>
                    </View>
                  </View>

                  {!canSearch ? (
                    <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
                      <InfoBanner tone="warning">
                        Kullanıcı aramak için “kullanıcıları görüntüle” yetkisi gerekir.
                      </InfoBanner>
                    </View>
                  ) : (!people.active || people.loading) && people.rows.length === 0 ? (
                    <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                      <ActivityIndicator color={colors.accent} />
                    </View>
                  ) : people.error ? (
                    <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
                      <InfoBanner tone="danger">{people.error}</InfoBanner>
                    </View>
                  ) : people.rows.length === 0 ? (
                    <AppText
                      variant="caption"
                      color={colors.textSecondary}
                      style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}
                    >
                      Eşleşen kullanıcı bulunamadı.
                    </AppText>
                  ) : (
                    <ScrollView
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                    >
                      {people.rows.map((person, index) => (
                        <Pressable
                          key={person.user_id}
                          accessibilityRole="button"
                          accessibilityLabel={`${person.name ?? person.username ?? 'Hesap'} seç`}
                          onPress={() => choosePerson(fromSuggestRow(person))}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingVertical: spacing.sm,
                            paddingHorizontal: spacing.md,
                            borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                            borderTopColor: colors.border,
                            opacity: pressed ? 0.72 : 1,
                          })}
                        >
                          <Avatar
                            uri={person.avatar}
                            name={person.name ?? person.username}
                            userId={person.user_id}
                            size={40}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <AppText
                              variant="body"
                              numberOfLines={1}
                              style={{ fontWeight: '700' }}
                            >
                              {person.name ?? person.username ?? 'Adsız hesap'}
                            </AppText>
                            <AppText
                              variant="small"
                              color={colors.textSecondary}
                              numberOfLines={1}
                            >
                              {personSubtitle(person)}
                            </AppText>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}
                </View>
              )}

              <AppText variant="small" color={colors.muted}>
                Yayıncı olmayan (dışarıdan) bir hesap da eklenebilir; oda içinde etkin moderatör
                olduğu için grup kuralları ona açılır. İşlem yönetici işlem geçmişine gerekçesiyle
                yazılır.
              </AppText>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </AdminPage>
  );
}
