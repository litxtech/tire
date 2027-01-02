import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { updateAgencySettings } from '@/features/agency/api';
import { useDirection } from '@/features/agency/dir';
import { applyToAgency, cancelAgencyJoinRequest, clearAgencyLeaderboardCache } from '@/features/agencies/api';
import {
  AgencyConditionsSection,
  AgencyLifetimeSection,
  AgencyOwnerSection,
  AgencyPowerSection,
  AgencyStaffSection,
} from '@/features/agencies/components/AgencyProfileSections';
import type { AgencyPublicProfile, AgencyRosterMember } from '@/features/agencies/types';
import { useAgencyProfile } from '@/features/agencies/useAgencyProfile';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { fetchPublicProfileDeduped } from '@/features/profile/publicProfileCache';
import { profileVisuals, type ProfileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { DataError } from '@/services/dataErrors';
import { useI18n, type AppLanguage, type TranslationKey } from '@/i18n';

/**
 * Kamuya açık ajans sayfası.
 *
 * Kişisel profil ekranı ajans kimliğinin kapak/avatar/gönderilerini zaten
 * çiziyor; bu ekran ise ajansın *ticari* yüzünü topluyor: kim olduğu, ne
 * yaptığı, rakamları, ekibi ve katılma başvurusu. Verinin tamamı tek RPC'den
 * (agency_public_profile) gelir; sunucu kapıları aynen geçerlidir — ekip,
 * fiyat ve hacim ajansın kendi anahtarlarıyla kapalıysa alan payload'da hiç
 * yoktur ve burada da gizli kalır. Net kazanç, komisyon, bakiye veya USD
 * gösterilmez.
 *
 * Sayfa üç sekmeletilmiştir ki hiçbir bölüm tek başına uzun bir duvar olmasın:
 * Genel (tanıtım, sahip, sıralama şartları, nasıl katılınır), Ekip (ekip
 * üyeleri + yaratıcılar), Rakamlar (metrik, tüm zamanlar ve son 30 gün hacim).
 */

const TABS = ['overview', 'team', 'numbers'] as const;
type TabKey = (typeof TABS)[number];

const TAB_ICON: Record<TabKey, 'information-circle-outline' | 'people-outline' | 'bar-chart-outline'> = {
  overview: 'information-circle-outline',
  team: 'people-outline',
  numbers: 'bar-chart-outline',
};

const TAB_LABEL: Record<TabKey, TranslationKey> = {
  overview: 'agencyPage.tabOverview',
  team: 'agencyPage.tabTeam',
  numbers: 'agencyPage.tabNumbers',
};

/** Kullanıcı adı → uuid çözümünün sonucu; hangi ad için üretildiği birlikte taşınır. */
interface Lookup {
  username: string;
  id: string | null;
}

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}K`;
  return String(value);
}

/**
 * Aktif temanın marka yüzeyleri. Profil ekranıyla aynı sözlük kullanılır ki
 * ajans vitrini uygulamadan kopuk, ayrı bir tema gibi durmasın.
 */
function useVisual(): ProfileVisuals {
  const { mode } = useTheme();
  return profileVisuals(mode);
}

export default function AgencyPublicProfileScreen() {
  return (
    <FeatureGuard feature="agency.public_profile" fallback="/">
      <AgencyPublicProfileScreenInner />
    </FeatureGuard>
  );
}

function AgencyPublicProfileScreenInner() {
  const { t, language } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ username: string; id?: string }>();
  const username = typeof params.username === 'string' ? params.username : '';
  const paramId = typeof params.id === 'string' ? params.id.trim() : '';

  const enabled = useFeature('profile.agency_panel');
  const dir = useDirection();

  // Ajans paneli kimlik (uuid) ile açılır. Profilden gelirken id birlikte taşınır;
  // doğrudan bağlantıda önce profil satırı çözülür (önbellekli tek istek). paramId
  // effect yerine türetilerek okunur, yalnız kullanıcı adı çözümünün sonucu state'te
  // durur ve hangi ad için geçerli olduğu taşınan username ile ayırt edilir.
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const settled = lookup?.username === username ? lookup : null;
  const resolvedId = paramId || settled?.id || null;
  const resolving = enabled && !paramId && Boolean(username) && !settled;

  useEffect(() => {
    if (!resolving) return;
    let alive = true;
    void fetchPublicProfileDeduped({ username })
      .then((profile) => {
        if (alive) setLookup({ username, id: profile?.id ?? null });
      })
      .catch(() => {
        if (alive) setLookup({ username, id: null });
      });
    return () => {
      alive = false;
    };
  }, [resolving, username]);

  const { agency, loading, refresh } = useAgencyProfile(enabled ? resolvedId : null, {
    enabled: enabled && Boolean(resolvedId),
  });

  const [tab, setTab] = useState<TabKey>('overview');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);

  if (!enabled) {
    return (
      <ScreenShell reserve={insets.bottom + spacing.xl}>
        <BackHeader title={t('agencyPage.title')} />
        <Notice tone="info" message={t('agencyPage.notFound')} />
      </ScreenShell>
    );
  }

  const data = agency;
  const title = data?.name?.trim() || (username ? `@${username}` : data?.slug ?? '');

  // useAgencyProfile.refresh zaten modül önbelleğini temizleyip zorla tazeler.
  const reload = () => refresh();

  const submitApplication = async () => {
    if (!data) return;
    setBusy(true);
    setErrorKey(null);
    try {
      await applyToAgency(data.agencyId, message);
      setMessage('');
      setSheetOpen(false);
      setNotice('agencyJoin.submitted');
      reload();
    } catch (err) {
      setErrorKey(err instanceof DataError ? err.messageKey : 'agencyJoin.errors.generic');
    } finally {
      setBusy(false);
    }
  };

  const withdrawApplication = async () => {
    const requestId = data?.viewer.pendingRequestId;
    if (!requestId) {
      setErrorKey('agencyJoin.errors.notFound');
      return;
    }
    setBusy(true);
    setErrorKey(null);
    try {
      await cancelAgencyJoinRequest(requestId);
      setNotice('agencyJoin.withdrawn');
      reload();
    } catch (err) {
      setErrorKey(err instanceof DataError ? err.messageKey : 'agencyJoin.errors.generic');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Lider, vitrinden çıkmadan portal ayarlarına gitmek zorunda kalmadan ajansın
   * adını değiştirebilir. Yazım agency_update_settings üzerinden yapılır ve
   * kapısı (owner/admin) `viewer.can_manage` ile aynı rol listesidir; adın ajans
   * hesabının görünen adına ve birincil ajans grubunun başlığına yansıması
   * sunucudaki tetikleyicilerin işidir — istemci yalnızca kendi önbelleklerini
   * düşürür. Kuralları portal ayarlarıyla birebir aynıdır (2-120 karakter).
   */
  const saveAgencyName = async () => {
    if (!data) return;
    const next = renameValue.trim();
    if (next.length < 2 || next.length > 120) {
      setErrorKey('agency.errors.invalidName');
      return;
    }
    setRenameBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      await updateAgencySettings(data.agencyId, { name: next });
      setRenameOpen(false);
      setNotice('agencyPage.renamed');
      clearAgencyLeaderboardCache();
      reload();
    } catch (err) {
      setErrorKey(err instanceof DataError ? err.messageKey : 'agency.errors.generic');
    } finally {
      setRenameBusy(false);
    }
  };

  const openMember = (memberUsername: string) => {
    if (!memberUsername) return;
    router.push({ pathname: '/u/[username]', params: { username: memberUsername } });
  };

  // Vitrin ajansın ticari yüzüdür; ajans kimliğinin kişisel profili (kapak
  // resmi, gönderiler) burada değil bir alt katmanda durur.
  const openPerson = () => {
    if (!data?.username) return;
    router.push({
      pathname: '/u/[username]',
      params: { username: data.username, id: data.agencyUserId },
    });
  };

  return (
    <ScreenShell
      reserve={insets.bottom + (data ? CTA_RESERVE : spacing.xl)}
      footer={
        data ? (
          <View style={[styles.ctaBand, { paddingBottom: insets.bottom + spacing.md }]}>
            <Cta
              data={data}
              busy={busy}
              onApply={() => {
                setErrorKey(null);
                setNotice(null);
                setSheetOpen(true);
              }}
              onWithdraw={() => void withdrawApplication()}
              onReview={() =>
                router.push({
                  pathname: '/agency/applications',
                  params: { agencyId: data.agencyId },
                })
              }
              onOpenPerson={openPerson}
            />
          </View>
        ) : undefined
      }
    >
      <BackHeader title={t('agencyPage.title')} />

      {loading || resolving ? <Skeleton /> : null}

      {!loading && !resolving && !data ? (
        <Notice tone="info" message={t('agencyPage.notFound')} />
      ) : null}

      {data ? (
        <>
          <Hero
            data={data}
            title={title}
            language={language}
            canRename={data.viewer.canManage}
            onRename={() => {
              setRenameValue(data.name ?? '');
              setErrorKey(null);
              setNotice(null);
              setRenameOpen(true);
            }}
          />

          {data.username ? (
            <Pressable
              accessibilityRole="link"
              onPress={openPerson}
              style={({ pressed }) => [styles.personRow, pressed ? { opacity: 0.8 } : null]}
            >
              <View style={styles.personIcon}>
                <Ionicons name="person-circle-outline" size={16} color={colors.accent} />
              </View>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                numberOfLines={1}
                style={{ flex: 1, fontWeight: '600' }}
              >
                {`${t('agencyPage.personProfile')} · @${data.username}`}
              </AppText>
              <Ionicons
                name={dir.isRTL ? 'chevron-back' : 'chevron-forward'}
                size={14}
                color={colors.muted}
              />
            </Pressable>
          ) : null}

          {notice || errorKey ? (
            <View style={styles.noticeWrap}>
              <Notice tone={errorKey ? 'error' : 'success'} message={t(errorKey ?? notice!)} />
            </View>
          ) : null}

          <TabRail active={tab} onSelect={setTab} />

          {tab === 'overview' ? (
            <OverviewPane data={data} title={title} onOpenMember={openMember} />
          ) : null}
          {tab === 'team' ? <TeamPane data={data} onOpenMember={openMember} /> : null}
          {tab === 'numbers' ? <NumbersPane data={data} /> : null}
        </>
      ) : null}

      {data ? (
        <BottomSheet visible={sheetOpen} title={t('agencyJoin.sheetTitle')} onClose={() => setSheetOpen(false)}>
          <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
            {t('agencyJoin.sheetBody', { name: title })}
          </AppText>
          {data.viewer.willTransfer ? (
            <View style={styles.transferNote}>
              <Ionicons name="swap-horizontal-outline" size={16} color={colors.accent} />
              <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1, lineHeight: 18 }}>
                {t('agencyJoin.transferSheetNote', { name: title })}
              </AppText>
            </View>
          ) : null}
          <Input
            label={t('agencyJoin.messageLabel')}
            value={message}
            onChangeText={setMessage}
            placeholder={t('agencyJoin.messagePlaceholder')}
            multiline
            maxLength={500}
            style={{ height: 108, paddingTop: spacing.md, textAlignVertical: 'top' }}
          />
          <Button
            label={t('agencyJoin.submit')}
            loading={busy}
            disabled={busy}
            onPress={() => void submitApplication()}
          />
          <Button variant="ghost" label={t('common.cancel')} onPress={() => setSheetOpen(false)} />
        </BottomSheet>
      ) : null}

      {/* Lider için vitrin üstünden ad değişikliği: portal ayarlarına giden yolu
          kısaltır, aynı RPC'yi (agency_update_settings) kullanır. */}
      {data?.viewer.canManage ? (
        <BottomSheet
          visible={renameOpen}
          title={t('agencyPage.renameTitle')}
          onClose={() => setRenameOpen(false)}
        >
          <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
            {t('agencyPage.renameHint')}
          </AppText>
          <Input
            label={t('agency.settings.name')}
            value={renameValue}
            onChangeText={setRenameValue}
            maxLength={120}
            autoCapitalize="words"
            style={{ height: 46 }}
          />
          <Button
            label={t('common.save')}
            loading={renameBusy}
            disabled={renameBusy || renameValue.trim().length < 2}
            onPress={() => void saveAgencyName()}
          />
          <Button variant="ghost" label={t('common.cancel')} onPress={() => setRenameOpen(false)} />
        </BottomSheet>
      ) : null}
    </ScreenShell>
  );
}

/** Sabit aksiyon bandının yüksekliği kadar kayan içerik boşluğu. */
const CTA_RESERVE = 96;

/**
 * Sekme rayı. Seçili sekme markanın gradyanıyla dolar; etiket beyaz olduğu
 * için okunurluk temadan bağımsız kalır. Gradyan çocuk olarak önce çizilir,
 * ikon ve etiket üstünde kalır.
 */
function TabRail({
  active,
  onSelect,
}: {
  active: TabKey;
  onSelect: (key: TabKey) => void;
}) {
  const { t } = useI18n();
  const visual = useVisual();
  return (
    <View style={styles.tabRail}>
      {TABS.map((key) => {
        const on = key === active;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(key)}
            style={({ pressed }) => [
              styles.tab,
              on ? styles.tabActive : pressed ? { opacity: 0.7 } : null,
            ]}
          >
            {on ? (
              <LinearGradient
                colors={visual.brandGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <Ionicons
              name={TAB_ICON[key]}
              size={14}
              color={on ? colors.onPrimary : colors.muted}
            />
            <AppText
              variant="caption"
              color={on ? colors.onPrimary : colors.textSecondary}
              style={styles.tabLabel}
            >
              {t(TAB_LABEL[key])}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Sayfa gövdesi: üstte güvenli alan, ortada kayan içerik, altta sabit band.
 * Bandı ScrollView'ın DIŞINDA çizmek şart: içeride kalırsa `position: absolute`
 * kayan içeriğin dibine yapışır ve ekranın altında görünmez olur.
 */
function ScreenShell({
  children,
  footer,
  reserve,
}: {
  children: ReactNode;
  footer?: ReactNode;
  reserve: number;
}) {
  const { isRTL } = useI18n();
  return (
    <SafeAreaView
      edges={['top']}
      style={{
        flex: 1,
        backgroundColor: colors.background,
        direction: isRTL ? 'rtl' : 'ltr',
      }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.page, { paddingBottom: reserve }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Skeleton() {
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
      {/* Karta denk düşen iskelet: kapak bandı, kimlik satırı, rakam şeridi. */}
      <View style={styles.skeletonCard}>
        <View style={styles.skeletonCover} />
        <View style={styles.skeletonIdentity}>
          <View style={styles.skeletonLogo} />
          <View style={{ flex: 1, gap: 7 }}>
            <View style={styles.skeletonLineWide} />
            <View style={styles.skeletonLineNarrow} />
          </View>
        </View>
        <View style={styles.skeletonStrip}>
          {[0, 1, 2].map((slot) => (
            <View key={slot} style={styles.skeletonStripCell} />
          ))}
        </View>
      </View>
      <View style={{ height: 48, borderRadius: radius.full, backgroundColor: colors.surface }} />
      {[0, 1, 2].map((slot) => (
        <View key={slot} style={{ height: 66, borderRadius: radius.lg, backgroundColor: colors.surface }} />
      ))}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Kapak + kimlik                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Vitrin başlığı: tek kartta kapak, kimlik ve canlı rakam şeridi.
 *
 * Kapak resmi yoksa marka geçişinin üstüne iki yumuşak parlama biner; bandın
 * düz renk kalması yerine profil ekranındaki kapak dokusuyla aynı hissi verir.
 * Rakam şeridi ajansın ölçeğini ilk bakışta söyler, böylece sayfanın üstü
 * boşlukta kalmaz. Şeritteki sayılar Rakamlar sekmesindeki kartlarla aynı
 * kaynaktan gelir; biri gizlense de diğerleri payload'da hep vardır.
 */
function Hero({
  data,
  title,
  language,
  canRename,
  onRename,
}: {
  data: AgencyPublicProfile;
  title: string;
  language: AppLanguage;
  /** Yalnız viewer.can_manage olan izleyicide (owner/admin) kalem belirir. */
  canRename?: boolean;
  onRename?: () => void;
}) {
  const { t } = useI18n();
  const dir = useDirection();
  const visual = useVisual();
  const country = getCountry(data.countryCode);
  const verified = data.verificationStatus === 'verified';

  return (
    <View style={styles.hero}>
      <View style={styles.coverWrap}>
        {data.coverUrl ? (
          <Image
            source={{ uri: data.coverUrl }}
            style={styles.cover}
            contentFit="cover"
            contentPosition="center"
            cachePolicy="memory-disk"
            transition={160}
          />
        ) : (
          <LinearGradient
            colors={visual.brandGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cover}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.36)', 'rgba(255,255,255,0)']}
              start={{ x: 0.05, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.coverBlob, styles.coverBlobTop, dir.end(-46)]} />
            <View style={[styles.coverBlob, styles.coverBlobBottom, dir.start(-30)]} />
          </LinearGradient>
        )}

        {/* Üstten koyu, alttan koyu: rozetler ve kimlik fotoğrafın üstünde okunur. */}
        <LinearGradient
          colors={['rgba(10,6,14,0.5)', 'rgba(10,6,14,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={styles.scrimTop}
        />
        <LinearGradient
          colors={['rgba(10,6,14,0)', 'rgba(10,6,14,0.74)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={styles.scrimBottom}
        />

        <View style={styles.coverTopRow}>
          <View style={styles.pill}>
            <Ionicons name="business-outline" size={11} color="#FFFFFF" />
            <AppText variant="small" color="#FFFFFF" style={styles.pillText}>
              {t('discover.agencyBadge')}
            </AppText>
            {verified ? <VerifiedBadge size={12} /> : null}
          </View>
          {data.agencyLevel && data.agencyLevel !== 'bronze' ? (
            <LinearGradient
              colors={['#FFE7A3', '#E0A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.pillGold}
            >
              <Ionicons name="ribbon" size={11} color="#4A2C00" />
              <AppText variant="small" color="#4A2C00" style={styles.pillText}>
                {t('agencyPage.level', { level: data.agencyLevel })}
              </AppText>
            </LinearGradient>
          ) : null}
          {/* Sıralamadaki yer: tüm zamanlar şart sıralaması, sunucudan gelir. */}
          {data.rank !== null ? (
            <View style={styles.pill}>
              <Ionicons name="trophy-outline" size={11} color="#FFFFFF" />
              <AppText variant="small" color="#FFFFFF" style={styles.pillText}>
                {data.rankTotal !== null && data.rankTotal > 0
                  ? t('agencyPage.rankPill', { rank: data.rank, total: data.rankTotal })
                  : `#${data.rank}`}
              </AppText>
            </View>
          ) : null}
          {/* Güç puanı (0-100, son 30 gün): varsayılan sıralamanın ölçütü. */}
          {data.powerScore !== null ? (
            <View style={styles.pill}>
              <Ionicons name="flash-outline" size={11} color="#FFFFFF" />
              <AppText variant="small" color="#FFFFFF" style={styles.pillText}>
                {t('agencyPage.powerPill', { score: data.powerScore })}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.coverBottom}>
          {data.logoUrl ? (
            <LinearGradient
              colors={visual.ringGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoRing}
            >
              <Image
                source={{ uri: data.logoUrl }}
                style={styles.logo}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={160}
              />
            </LinearGradient>
          ) : (
            <LinearGradient
              colors={visual.ringGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoRing}
            >
              <View style={[styles.logo, styles.logoFallback]}>
                <Ionicons name="business-outline" size={22} color={colors.muted} />
              </View>
            </LinearGradient>
          )}

          <View style={{ flex: 1, gap: 3 }}>
            <View style={styles.nameRow}>
              <AppText variant="title" color="#FFFFFF" numberOfLines={1} style={styles.heroName}>
                {title}
              </AppText>
              {verified ? <VerifiedBadge size={15} /> : null}
              {canRename && onRename ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('agencyPage.renameAction')}
                  onPress={onRename}
                  hitSlop={10}
                  style={({ pressed }) => [styles.renameChip, pressed ? { opacity: 0.72 } : null]}
                >
                  <Ionicons name="create-outline" size={13} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
            <View style={styles.metaRow}>
              {data.username ? (
                <AppText variant="small" color="rgba(255,255,255,0.9)" numberOfLines={1}>
                  @{data.username}
                </AppText>
              ) : null}
              {country ? (
                <>
                  {data.username ? (
                    <AppText variant="small" color="rgba(255,255,255,0.55)">
                      ·
                    </AppText>
                  ) : null}
                  <AppText variant="small" color="rgba(255,255,255,0.9)">
                    {flagEmoji(country.code)}
                  </AppText>
                  <AppText variant="small" color="rgba(255,255,255,0.9)" numberOfLines={1}>
                    {countryName(country, language)}
                  </AppText>
                </>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.statStrip}>
        <StripCell
          icon="people-outline"
          value={data.metrics.activeCreators}
          label={t('discover.agencies.creators')}
        />
        <View style={styles.stripDivider} />
        <StripCell
          icon="radio-outline"
          value={data.metrics.onlineCreators}
          label={t('agencyJoin.online')}
          live={data.metrics.onlineCreators > 0}
        />
        <View style={styles.stripDivider} />
        <StripCell
          icon="briefcase-outline"
          value={data.metrics.teamSize}
          label={t('discover.agencies.team')}
        />
      </View>
    </View>
  );
}

/** Şerit hücresi: ikon + sayı + etiket. Üç hücre aynı ölçüde dizilir. */
function StripCell({
  icon,
  value,
  label,
  live,
}: {
  icon: 'people-outline' | 'radio-outline' | 'briefcase-outline';
  value: number;
  label: string;
  live?: boolean;
}) {
  const dir = useDirection();
  return (
    <View style={styles.stripCell}>
      <View style={styles.stripIcon}>
        {live ? (
          <View style={{ position: 'absolute', top: 4, ...dir.end(4) }}>
            <PulseDot size={5} color={colors.success} />
          </View>
        ) : null}
        <Ionicons name={icon} size={13} color={colors.accent} />
      </View>
      <AppText variant="heading" numberOfLines={1} style={styles.stripValue}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Genel                                                                      */
/* -------------------------------------------------------------------------- */

function OverviewPane({
  data,
  title,
  onOpenMember,
}: {
  data: AgencyPublicProfile;
  title: string;
  onOpenMember: (username: string) => void;
}) {
  const { t } = useI18n();
  const visual = useVisual();
  const dir = useDirection();
  const site = data.websiteUrl?.trim() || null;
  const steps: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
    { icon: 'paper-plane-outline', text: t('agencyPage.step1') },
    { icon: 'clipboard-outline', text: t('agencyPage.step2') },
    { icon: 'person-add-outline', text: t('agencyPage.step3') },
  ];

  return (
    <View style={{ gap: spacing.md }}>
      <Section icon="text-outline" title={t('agencyPage.about')}>
        {data.publicBio ? (
          <View style={styles.bioRow}>
            {/* Biyografinin akış başındaki ince marka çizgisi, metni bir
                alıntı gibi çerçeveler. Dikey olduğu için yönle taşınmaz. */}
            <LinearGradient colors={visual.brandGradient} style={styles.bioAccent} />
            <AppText variant="body" color={colors.textSecondary} style={{ flex: 1, lineHeight: 22 }}>
              {data.publicBio}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={colors.muted} style={{ lineHeight: 19 }}>
            {t('agencyPage.aboutEmpty', { name: title })}
          </AppText>
        )}
        {site ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(site).catch(() => undefined)}
            style={({ pressed }) => [styles.linkRow, pressed ? { opacity: 0.75 } : null]}
          >
            <Ionicons name="globe-outline" size={15} color={colors.accent} />
            <AppText
              variant="caption"
              color={colors.accent}
              numberOfLines={1}
              style={{ flex: 1, fontWeight: '700' }}
            >
              {site.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
            </AppText>
            <Ionicons name="open-outline" size={14} color={colors.accent} />
          </Pressable>
        ) : null}
      </Section>

      {data.owner ? (
        <AgencyOwnerSection
          owner={data.owner}
          showRates={data.visibility.showRates}
          showVolume={data.visibility.showVolume}
          onOpen={onOpenMember}
        />
      ) : null}

      <AgencyConditionsSection
        conditions={data.conditions}
        conditionsMet={data.conditionsMet}
        conditionsTotal={data.conditionsTotal}
      />

      {data.power ? <AgencyPowerSection power={data.power} /> : null}

      {data.highlights.length > 0 ? (
        <Section icon="sparkles-outline" title={t('agencyPage.highlights')}>
          <View style={styles.highlightGrid}>
            {data.highlights.map((item, index) => (
              <View key={`${item.label}-${index}`} style={styles.highlight}>
                <LinearGradient
                  colors={visual.brandGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.highlightBar}
                />
                <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.highlightLabel}>
                  {item.label}
                </AppText>
                <AppText variant="caption" numberOfLines={2} style={styles.highlightValue}>
                  {item.value}
                </AppText>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      <Section icon="git-branch-outline" title={t('agencyPage.howTitle')}>
        {/* Adımlar tek bir kolonda durur: numaraların altındaki bağlantı
            çizgisi satırın kendisinde durur, böylece metin kaç satır olursa
            olsun çizgi bir sonraki noktaya kadar kesintisiz iner. Sıra akışın
            içinde kurulduğu için yön değişiminde ray karşı tarafa geçer. */}
        <View>
          {steps.map((step, index) => {
            const open = index < steps.length - 1;
            return (
              <View key={step.icon} style={[styles.stepRow, open ? styles.stepRowOpen : null]}>
                {open ? <View style={[styles.stepLine, dir.start(12)]} /> : null}
                <View style={styles.stepRail}>
                  <LinearGradient
                    colors={visual.brandGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.stepDot}
                  >
                    <AppText variant="small" color={colors.onPrimary} style={styles.stepNumber}>
                      {index + 1}
                    </AppText>
                  </LinearGradient>
                </View>
                <View style={[styles.stepHead, dir.paddingStart(spacing.md)]}>
                  <View style={styles.stepIcon}>
                    <Ionicons name={step.icon} size={14} color={colors.accent} />
                  </View>
                  <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1, lineHeight: 19 }}>
                    {step.text}
                  </AppText>
                </View>
              </View>
            );
          })}
        </View>
      </Section>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Ekip                                                                       */
/* -------------------------------------------------------------------------- */

function TeamPane({
  data,
  onOpenMember,
}: {
  data: AgencyPublicProfile;
  onOpenMember: (username: string) => void;
}) {
  const { t } = useI18n();
  const roster = data.creators ?? [];
  const staff = data.staff ?? [];

  if (!data.visibility.showTeam) {
    return (
      <EmptyBlock
        icon="eye-off-outline"
        title={t('agencyPage.teamHiddenTitle')}
        body={t('agencyPage.teamHiddenBody')}
      />
    );
  }

  if (roster.length === 0 && staff.length === 0) {
    return (
      <EmptyBlock
        icon="people-outline"
        title={t('agencyJoin.teamEmpty')}
        body={t('agencyPage.teamEmptyBody')}
      />
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <AgencyStaffSection
        staff={staff}
        showRates={data.visibility.showRates}
        showVolume={data.visibility.showVolume}
        onOpen={onOpenMember}
      />
      {roster.length > 0 ? (
        <>
          <View style={styles.rosterHead}>
            <View style={styles.rosterChip}>
              <Ionicons name="people-outline" size={12} color={colors.accent} />
              <AppText variant="small" color={colors.textSecondary} style={styles.rosterCount}>
                {t('agencyPage.rosterCount', { n: roster.length })}
              </AppText>
            </View>
            {!data.visibility.showRates ? (
              <View style={styles.rosterNote}>
                <Ionicons name="lock-closed-outline" size={11} color={colors.muted} />
                <AppText variant="small" color={colors.muted}>
                  {t('agencyPage.ratesHidden')}
                </AppText>
              </View>
            ) : null}
          </View>
          <View style={styles.rosterGrid}>
            {roster.map((member) => (
              <MemberCard key={member.userId} member={member} showRates={data.visibility.showRates} onOpen={onOpenMember} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * Ekip üyesi: halkalı avatar, canlı durum noktası, dakika fiyatı ve tüm
 * zamanların dakika/coin toplamı. Eski sunucuda tüm zamanlar alanı gelmezse
 * son 30 günlük dakikaya düşer.
 */
function MemberCard({
  member,
  showRates,
  onOpen,
}: {
  member: AgencyRosterMember;
  showRates: boolean;
  onOpen: (username: string) => void;
}) {
  const { t } = useI18n();
  const dir = useDirection();
  const visual = useVisual();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={member.displayName || member.username}
      onPress={() => onOpen(member.username)}
      style={({ pressed }) => [styles.member, pressed ? { transform: [{ scale: 0.98 }] } : null]}
    >
      <View style={styles.memberTop}>
        <View style={styles.memberAvatarWrap}>
          <View
            style={[
              styles.memberAvatarRing,
              { borderColor: member.isOnline ? colors.success : visual.brandBorder },
            ]}
          >
            {member.avatarUrl ? (
              <Image
                source={{ uri: member.avatarUrl }}
                style={styles.memberAvatar}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={120}
              />
            ) : (
              <View style={[styles.memberAvatar, styles.logoFallback]}>
                <Ionicons name="person-outline" size={16} color={colors.muted} />
              </View>
            )}
          </View>
          <View style={[styles.dotWrap, dir.end(-2)]}>
            {member.isOnline ? (
              <PulseDot size={7} color={colors.success} />
            ) : (
              <View style={styles.dotIdle} />
            )}
          </View>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
            {member.displayName || member.username}
          </AppText>
          <AppText
            variant="small"
            color={member.isOnline ? colors.success : colors.muted}
            numberOfLines={1}
          >
            {member.isOnline ? t('agencyJoin.online') : `@${member.username}`}
          </AppText>
        </View>
      </View>
      <View style={styles.memberFoot}>
        {showRates && member.pricePerMinute !== null ? (
          <LinearGradient
            colors={['#FFEBAF', '#F2B84B']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.memberChip}
          >
            <Ionicons name="logo-bitcoin" size={10} color="#4A2C00" />
            <AppText variant="small" style={styles.memberChipText}>
              {member.pricePerMinute} {t('agencyJoin.coinsPerMinute')}
            </AppText>
          </LinearGradient>
        ) : null}
        {member.minutesAll !== null ? (
          <View style={styles.memberMinutes}>
            <Ionicons name="time-outline" size={11} color={colors.muted} />
            <AppText variant="small" color={colors.muted}>
              {compact(member.minutesAll)} {t('agencyJoin.minutes')}
            </AppText>
          </View>
        ) : member.minutes30d !== null ? (
          <View style={styles.memberMinutes}>
            <Ionicons name="time-outline" size={11} color={colors.muted} />
            <AppText variant="small" color={colors.muted}>
              {compact(member.minutes30d)} {t('agencyJoin.minutes')}
            </AppText>
          </View>
        ) : null}
        {member.coinsAll !== null ? (
          <View style={styles.memberMinutes}>
            <Ionicons name="logo-bitcoin" size={11} color={colors.coin} />
            <AppText variant="small" color={colors.muted}>
              {compact(member.coinsAll)} {t('agencyJoin.coins')}
            </AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Rakamlar                                                                   */
/* -------------------------------------------------------------------------- */

function NumbersPane({ data }: { data: AgencyPublicProfile }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.statGrid}>
        <StatCard
          tone="accent"
          icon="people-outline"
          value={data.metrics.activeCreators}
          label={t('discover.agencies.creators')}
          hint={t('agencyPage.hintCreators')}
        />
        <StatCard
          tone="warning"
          icon="pulse-outline"
          value={data.metrics.recentCreators}
          label={t('discover.agencies.recent')}
          hint={t('agencyPage.hintRecent')}
        />
        <StatCard
          tone="success"
          icon="radio-outline"
          value={data.metrics.onlineCreators}
          label={t('agencyJoin.online')}
          hint={t('agencyPage.hintOnline')}
        />
        <StatCard
          tone="coin"
          icon="briefcase-outline"
          value={data.metrics.teamSize}
          label={t('discover.agencies.team')}
          hint={t('agencyPage.hintTeam')}
        />
      </View>

      {data.lifetime ? <AgencyLifetimeSection lifetime={data.lifetime} /> : null}

      <Section icon="bar-chart-outline" title={t('agencyJoin.volumeTitle')}>
        {data.volume ? (
          <>
            <View style={styles.volumeRow}>
              <Volume value={compact(data.volume.minutes30d)} label={t('agencyJoin.minutes')} icon="time-outline" />
              <View style={styles.volumeDivider} />
              <Volume value={compact(data.volume.calls30d)} label={t('agencyJoin.calls')} icon="call-outline" />
              <View style={styles.volumeDivider} />
              <Volume value={compact(data.volume.coins30d)} label={t('agencyJoin.coins')} icon="logo-bitcoin" coin />
            </View>
            <AppText variant="small" color={colors.muted} style={{ lineHeight: 17 }}>
              {t('agencyPage.volumeHint')}
            </AppText>
          </>
        ) : (
          <AppText variant="caption" color={colors.muted} style={{ lineHeight: 19 }}>
            {t('agencyPage.volumeHidden')}
          </AppText>
        )}
      </Section>
    </View>
  );
}

/** Kartın kendi rengi: ikon, sayı ve çerçeve aynı tondan beslenir. */
type StatTone = 'accent' | 'success' | 'warning' | 'coin';

function toneInk(tone: StatTone): { fg: string; bg: string } {
  switch (tone) {
    case 'accent':
      return { fg: colors.accent, bg: colors.accentSoft };
    case 'success':
      return { fg: colors.success, bg: colors.successSoft };
    case 'warning':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'coin':
      // Ekip kartı altın tonunu taşır: mavi/turuncu/yeşil yanındaki dördüncü
      // kart temanın vurgu rengiyle birebir aynı kalmasın.
      return { fg: colors.coin, bg: colors.coinSoft };
  }
}

function StatCard({
  icon,
  value,
  label,
  hint,
  tone,
}: {
  icon: 'people-outline' | 'pulse-outline' | 'radio-outline' | 'briefcase-outline';
  value: number;
  label: string;
  hint: string;
  tone: StatTone;
}) {
  const ink = toneInk(tone);
  return (
    <View style={[styles.stat, { borderColor: ink.bg }]}>
      <View style={[styles.statIcon, { backgroundColor: ink.bg }]}>
        <Ionicons name={icon} size={14} color={ink.fg} />
      </View>
      <AppText variant="title" style={[styles.statValue, { color: ink.fg }]}>
        {value}
      </AppText>
      <AppText variant="caption" numberOfLines={1} style={styles.statLabel}>
        {label}
      </AppText>
      <AppText variant="small" color={colors.muted} style={{ lineHeight: 15 }}>
        {hint}
      </AppText>
    </View>
  );
}

function Volume({
  value,
  label,
  icon,
  coin,
}: {
  value: string;
  label: string;
  icon: 'time-outline' | 'call-outline' | 'logo-bitcoin';
  coin?: boolean;
}) {
  return (
    <View style={styles.volume}>
      <View style={[styles.volumeIcon, coin ? { backgroundColor: colors.coinSoft } : null]}>
        <Ionicons name={icon} size={13} color={coin ? colors.coin : colors.accent} />
      </View>
      <AppText variant="heading" style={styles.volumeValue}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Yardımcı yüzeyler                                                          */
/* -------------------------------------------------------------------------- */

function Section({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: ReactNode;
}) {
  const visual = useVisual();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <LinearGradient
          colors={visual.brandGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.sectionIcon}
        >
          <Ionicons name={icon} size={12} color="#FFFFFF" />
        </LinearGradient>
        <AppText variant="caption" style={styles.sectionTitle}>
          {title}
        </AppText>
        <View style={styles.sectionRule} />
      </View>
      {children}
    </View>
  );
}

function EmptyBlock({ icon, title, body }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }) {
  return (
    <View style={styles.emptyBlock}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={20} color={colors.accent} />
      </View>
      <AppText variant="caption" style={{ fontWeight: '700', textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="small" color={colors.muted} style={{ lineHeight: 17, textAlign: 'center', maxWidth: 280 }}>
        {body}
      </AppText>
    </View>
  );
}

/**
 * Birincil çağrı düğmesi: düz dolgu yerine markanın gradyanı ve üstüne binen
 * beyaz parlama. Geri bildirim ölçekle verilir, renkli gölge birikmez.
 */
function GradientPill({
  label,
  onPress,
  loading = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const visual = useVisual();
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        { transform: [{ scale: pressed && !inactive ? 0.98 : 1 }], opacity: inactive ? 0.6 : 1 },
        style,
      ]}
    >
      <LinearGradient
        colors={visual.brandGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradientPill}
      >
        <LinearGradient
          colors={['rgba(255,255,255,0.26)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <AppText variant="heading" color="#FFFFFF">
            {label}
          </AppText>
        )}
      </LinearGradient>
    </Pressable>
  );
}

/** Sayfanın altına sabitlenen aksiyon bandı: durum neyse onu anlatır. */
function Cta({
  data,
  busy,
  onApply,
  onWithdraw,
  onReview,
  onOpenPerson,
}: {
  data: AgencyPublicProfile;
  busy: boolean;
  onApply: () => void;
  onWithdraw: () => void;
  onReview: () => void;
  onOpenPerson: () => void;
}) {
  const { t } = useI18n();

  if (data.viewer.isSelf) {
    return (
      <View style={styles.ctaRow}>
        <GradientPill label={t('agencyJoin.review')} onPress={onReview} style={{ flex: 1 }} />
        {data.username ? (
          <Button pill variant="secondary" label={t('agencyPage.personProfile')} onPress={onOpenPerson} />
        ) : null}
      </View>
    );
  }

  if (data.viewer.hasPendingRequest) {
    return (
      <View style={{ gap: spacing.sm }}>
        <View style={styles.statusRow}>
          <Ionicons name="hourglass-outline" size={15} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ fontWeight: '700' }}>
              {t('agencyJoin.pending')}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {t('agencyJoin.pendingHint')}
            </AppText>
          </View>
        </View>
        <Button
          pill
          variant="ghost"
          label={t('agencyJoin.withdraw')}
          loading={busy}
          disabled={busy}
          onPress={onWithdraw}
        />
      </View>
    );
  }

  if (data.viewer.isMember) {
    return (
      <View style={styles.ctaRow}>
        <View style={styles.statusRow}>
          <View style={styles.memberMark}>
            <PulseDot size={6} color={colors.success} />
          </View>
          <AppText variant="caption" style={{ fontWeight: '700' }}>
            {t('agencyJoin.member')}
          </AppText>
        </View>
        {data.username ? (
          <Button pill variant="secondary" label={t('agencyPage.personProfile')} onPress={onOpenPerson} />
        ) : null}
      </View>
    );
  }

  if (data.viewer.canApply) {
    return (
      <View style={{ gap: 6 }}>
        <GradientPill label={t('agencyJoin.cta')} onPress={onApply} />
        <AppText
          variant="small"
          color={data.viewer.willTransfer ? colors.accent : colors.muted}
          style={{ textAlign: 'center' }}
        >
          {data.viewer.willTransfer ? t('agencyJoin.transferHint') : t('agencyPage.ctaHint')}
        </AppText>
      </View>
    );
  }

  // Başka bir ajansın ekibinde/temsilcisi olan kullanıcı başka ajansa
  // başvuramaz: çağrı düğmesi kaybolmaz, kilitli halde nedenini söyler.
  // Üretici üyeliği ise kilit değildir; kabul edilince eski ajans ortaklığı
  // otomatik kapanır (willTransfer bilgisi başvuru öncesinde gösterilir).
  if (data.viewer.inAgency) {
    return (
      <View style={{ gap: 6 }}>
        <View
          accessibilityRole="button"
          accessibilityState={{ disabled: true }}
          accessibilityLabel={t('agencyJoin.inAgencyCta')}
          style={styles.blockedPill}
        >
          <Ionicons name="lock-closed-outline" size={16} color={colors.textSecondary} />
          <AppText
            variant="heading"
            color={colors.textSecondary}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {t('agencyJoin.inAgencyCta')}
          </AppText>
        </View>
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('agencyJoin.inAgencyHint')}
        </AppText>
      </View>
    );
  }

  return (
    <View style={styles.statusRow}>
      <Ionicons name="lock-closed-outline" size={15} color={colors.muted} />
      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
        {t('agencyJoin.closed')}
      </AppText>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    page: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xs,
      gap: spacing.md,
    },
    noticeWrap: { marginTop: spacing.xs },
    transferNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
      padding: spacing.sm,
    },
    /* --- iskelet --- */
    skeletonCard: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    skeletonCover: { height: 168, backgroundColor: colors.surfaceStrong },
    skeletonIdentity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      paddingBottom: spacing.md,
    },
    skeletonLogo: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.surfaceStrong },
    skeletonLineWide: { height: 14, width: '68%', borderRadius: 7, backgroundColor: colors.surfaceStrong },
    skeletonLineNarrow: { height: 11, width: '42%', borderRadius: 6, backgroundColor: colors.surfaceStrong },
    skeletonStrip: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
    },
    skeletonStripCell: { flex: 1, height: 40, borderRadius: radius.md, backgroundColor: colors.surfaceStrong },
    /* --- kapak --- */
    hero: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    coverWrap: {
      height: 168,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
    },
    cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
    /* Kapağın köşelerindeki iki yumuşak disk: düz gradyanı ışık gibi kırar.
       Simetrik değil ama akış kenarına taşındığı için yön ofsetiyle verilir. */
    coverBlob: { position: 'absolute', width: 150, height: 150, borderRadius: 75 },
    coverBlobTop: { top: -58, backgroundColor: 'rgba(255,255,255,0.20)' },
    coverBlobBottom: {
      bottom: -74,
      width: 190,
      height: 190,
      borderRadius: 95,
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    scrimTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 104 },
    scrimBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 150 },
    coverTopRow: {
      position: 'absolute',
      top: spacing.md,
      left: spacing.md,
      right: spacing.md,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(12,8,16,0.38)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.42)',
    },
    pillGold: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.full,
    },
    pillText: { fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
    coverBottom: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.md,
      bottom: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    logoRing: {
      width: 64,
      height: 64,
      borderRadius: radius.lg,
      padding: 3,
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    logo: {
      width: 58,
      height: 58,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
    },
    logoFallback: { alignItems: 'center', justifyContent: 'center' },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    heroName: { fontWeight: '800', letterSpacing: -0.2, flexShrink: 1 },
    /* Kalem rozeti: kapak fotoğrafının üstünde beyaz yazıyla aynı dili konuşur. */
    renameChip: {
      width: 24,
      height: 24,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.22)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.34)',
    },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    /* --- kapağın altındaki canlı rakam şeridi --- */
    statStrip: {
      flexDirection: 'row',
      alignItems: 'stretch',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingVertical: spacing.md,
    },
    stripCell: {
      flex: 1,
      alignItems: 'center',
      gap: 1,
      paddingHorizontal: spacing.xs,
    },
    stripDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    stripIcon: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      marginBottom: 2,
    },
    stripValue: { fontWeight: '800', letterSpacing: -0.3 },
    /* --- sekmeler --- */
    tabRail: {
      flexDirection: 'row',
      gap: 4,
      padding: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 8,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    tabActive: { backgroundColor: colors.surfaceStrong },
    tabLabel: { fontWeight: '800' },
    /* --- bölümler --- */
    section: {
      gap: spacing.sm,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionIcon: {
      width: 22,
      height: 22,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: { fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
    sectionRule: { flex: 1, height: 1, backgroundColor: colors.border, marginHorizontal: spacing.xs },
    personRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    personIcon: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    linkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      padding: spacing.md,
      marginTop: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
    },
    bioRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.md },
    bioAccent: { width: 3, borderRadius: 2, minHeight: 26, alignSelf: 'stretch' },
    highlightGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    highlight: {
      flexGrow: 1,
      flexBasis: '45%',
      gap: 3,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surfaceStrong,
    },
    highlightBar: { width: 18, height: 3, borderRadius: 2 },
    highlightLabel: { textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: '700' },
    highlightValue: { fontWeight: '700', lineHeight: 18 },
    stepRow: { flexDirection: 'row', alignItems: 'stretch' },
    stepRowOpen: { paddingBottom: spacing.lg },
    stepRail: { width: 26, alignItems: 'center' },
    stepDot: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNumber: { fontWeight: '800', color: colors.onPrimary },
    stepLine: {
      position: 'absolute',
      top: 30,
      bottom: 6,
      width: 2,
      borderRadius: 1,
      backgroundColor: colors.borderStrong,
    },
    stepHead: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingTop: 3 },
    stepIcon: {
      width: 26,
      height: 26,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    /* --- rakamlar --- */
    statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    stat: {
      flexGrow: 1,
      flexBasis: '45%',
      gap: 1,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    statIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    statValue: { fontWeight: '800', letterSpacing: -0.5 },
    statLabel: { fontWeight: '700' },
    volumeRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
    volumeDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    volume: {
      flex: 1,
      alignItems: 'center',
      gap: 1,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
    },
    volumeIcon: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      marginBottom: 2,
    },
    volumeValue: { fontWeight: '800' },
    /* --- ekip --- */
    rosterHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    rosterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    rosterCount: { fontWeight: '700' },
    rosterNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    rosterGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    member: {
      flexGrow: 1,
      flexBasis: '46%',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    memberTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    memberAvatarWrap: { width: 42, height: 42 },
    memberAvatarRing: {
      width: 42,
      height: 42,
      borderRadius: 21,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    memberAvatar: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceStrong,
    },
    dotWrap: {
      position: 'absolute',
      bottom: -1,
      width: 12,
      height: 12,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dotIdle: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted },
    memberFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    memberChip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
    memberChipText: { fontSize: 10, fontWeight: '800', color: '#4A2C00' },
    memberMinutes: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    emptyBlock: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xxl,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    emptyIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    /* --- aksiyon bandı --- */
    ctaBand: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      gap: spacing.sm,
      backgroundColor: colors.background,
      shadowColor: '#000',
      shadowOpacity: 0.07,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: -4 },
      elevation: 14,
    },
    ctaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    statusRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    memberMark: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.successSoft,
    },
    gradientPill: {
      alignSelf: 'stretch',
      height: 50,
      borderRadius: 25,
      paddingHorizontal: spacing.xl,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      overflow: 'hidden',
    },
    blockedPill: {
      alignSelf: 'stretch',
      height: 50,
      borderRadius: 25,
      paddingHorizontal: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.borderStrong,
    },
  })
);
