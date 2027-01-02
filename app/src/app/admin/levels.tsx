import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminRpc,
  type AdminBroadcasterLevelOverview,
  type AdminBroadcasterLevelRow,
  type AdminFrameRow,
  type AdminFramesData,
  type AdminLevelRow,
  type AdminLevelStats,
} from '@/features/admin/api';
import { fmtCoins, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'distribution', label: 'Dağılım' },
  { key: 'levels', label: 'Seviyeler' },
  { key: 'broadcaster', label: 'Yayıncı' },
  { key: 'frames', label: 'Çerçeveler' },
];

const RARITIES = [
  { value: 'common', label: 'Yaygın' },
  { value: 'rare', label: 'Nadir' },
  { value: 'epic', label: 'Epik' },
  { value: 'legendary', label: 'Efsanevi' },
  { value: 'mythic', label: 'Mitik' },
];

function localizedName(name: Record<string, string> | null | undefined, fallback: string): string {
  return name?.tr ?? name?.en ?? Object.values(name ?? {})[0] ?? fallback;
}

export default function AdminLevelsScreen() {
  const { has } = useAdmin();
  const [rawTab, setTab] = useState('distribution');
  const canTab = useAdminTabGate('levels');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);


  if (!has('frames.view')) return <InfoBanner>Seviye ve çerçeve yönetimi için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Seviyeler ve Çerçeveler" subtitle="Eşikler, seviye dağılımı ve çerçeve mağazası" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'distribution' ? (
          <Distribution />
        ) : tab === 'levels' ? (
          <Levels />
        ) : tab === 'broadcaster' ? (
          <BroadcasterLevels />
        ) : (
          <Frames />
        )}
      </View>
    </AdminPage>
  );
}

function Distribution() {
  const stats = useAdminQuery(useCallback(() => adminRpc<AdminLevelStats>('admin_level_stats'), []));
  const data = stats.data;
  const maxReached = Math.max(1, ...(data?.levels.map((level) => level.reached_count ?? 0) ?? [0]));

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      {stats.loading && !data ? <LoadingBlock /> : null}
      {stats.error && !data ? <ErrorBlock message={stats.error} onRetry={stats.reload} /> : null}
      {data ? (
        <>
          <StatGrid>
            <StatTile label="Toplam kullanıcı" value={fmtNumber(data.total_users)} />
            <StatTile label="Satın alma yapan" value={fmtNumber(data.purchaser_count)} tone="accent" />
            <StatTile label="Toplam satın alınan" value={fmtCoins(data.total_purchased_coins)} tone="success" />
            <StatTile label="Seviyesiz" value={fmtNumber(data.unranked_count)} hint="Bronz eşiğinin altında" />
          </StatGrid>
          <SectionTitle>Seviye dağılımı</SectionTitle>
          {data.levels.map((level) => {
            const reached = level.reached_count ?? 0;
            const current = level.current_count ?? 0;
            return (
              <SectionCard
                key={level.code}
                title={localizedName(level.name, level.code)}
                subtitle={`${fmtCoins(level.min_total_coins)} coin eşiği`}
                right={<StatusBadge label={`${fmtNumber(current)} kişi bu seviyede`} tone="accent" />}
              >
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
                  <View
                    style={{
                      height: 8,
                      width: `${Math.round((reached / maxReached) * 100)}%`,
                      borderRadius: 4,
                      backgroundColor: colors.accent,
                    }}
                  />
                </View>
                <AppText variant="small" color={colors.textSecondary}>
                  Bu seviyeye ulaşan toplam {fmtNumber(reached)} · şu an bu seviyede {fmtNumber(current)} kullanıcı
                </AppText>
              </SectionCard>
            );
          })}
          {data.levels.length === 0 ? <EmptyBlock title="Aktif seviye yok" /> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

interface LevelDraft {
  code: string;
  nameTr: string;
  nameEn: string;
  minTotal: string;
  sort: string;
  active: boolean;
  isNew: boolean;
}

function toLevelDraft(level: AdminLevelRow): LevelDraft {
  return {
    code: level.code,
    nameTr: level.name?.tr ?? '',
    nameEn: level.name?.en ?? '',
    minTotal: String(level.min_total_coins),
    sort: String(level.sort_order),
    active: level.is_active,
    isNew: false,
  };
}

function Levels() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<AdminFramesData>('admin_list_avatar_frames'), []));
  const [draft, setDraft] = useState<LevelDraft | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canManage = has('frames.manage');

  const save = async () => {
    if (!draft) return;
    const min = Number.parseInt(draft.minTotal, 10);
    const sort = Number.parseInt(draft.sort, 10);
    if (Number.isNaN(min) || min < 0 || Number.isNaN(sort)) {
      setError('Eşik ve sıra geçerli sayı olmalı.');
      return;
    }
    if (!draft.nameEn.trim()) {
      setError('İngilizce ad zorunlu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_avatar_level', {
        p_code: draft.code.trim(),
        p_name: { tr: draft.nameTr.trim() || draft.nameEn.trim(), en: draft.nameEn.trim() },
        p_min_total_coins: min,
        p_sort_order: sort,
        p_is_active: draft.active,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setDraft(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const levels = query.data?.levels ?? [];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {canManage ? (
          <ActionPill
            label="Yeni seviye"
            icon="add-circle"
            onPress={() => {
              setError(null);
              setReason('');
              setDraft({ code: '', nameTr: '', nameEn: '', minTotal: '', sort: '100', active: true, isNew: true });
            }}
          />
        ) : null}
        {levels.map((level) => (
          <SectionCard
            key={level.code}
            title={localizedName(level.name, level.code)}
            subtitle={`${level.code} · sıra ${level.sort_order}`}
            right={<StatusBadge label={level.is_active ? 'Aktif' : 'Pasif'} tone={level.is_active ? 'success' : 'neutral'} />}
          >
            <AppText variant="small" color={colors.textSecondary}>
              Eşik {fmtCoins(level.min_total_coins)} satın alınan coin
            </AppText>
            {canManage ? (
              <ActionPill
                label="Düzenle"
                icon="create"
                onPress={() => {
                  setError(null);
                  setReason('');
                  setDraft(toLevelDraft(level));
                }}
              />
            ) : null}
          </SectionCard>
        ))}
        {query.data && levels.length === 0 ? <EmptyBlock title="Seviye bulunamadı" /> : null}
      </ScrollView>

      <ReasonSheet
        visible={draft !== null}
        title={draft?.isNew ? 'Yeni seviye' : 'Seviyeyi düzenle'}
        description="Eşik değişince mevcut satın alımlara göre seviye çerçeveleri yeniden hesaplanır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || !draft?.code.trim()}
        onCancel={() => {
          if (!busy) {
            setDraft(null);
            setReason('');
          }
        }}
        onConfirm={save}
      >
        {draft ? (
          <>
            <Field label="Kod (küçük harf)">
              <TextInput
                value={draft.code}
                onChangeText={(value) => setDraft({ ...draft, code: value.toLowerCase() })}
                editable={draft.isNew}
                autoCapitalize="none"
                placeholder="orn: elite_plus"
                placeholderTextColor={colors.muted}
                style={[styles.field, !draft.isNew ? { opacity: 0.6 } : null]}
              />
            </Field>
            <Field label="Ad (Türkçe)">
              <TextInput value={draft.nameTr} onChangeText={(value) => setDraft({ ...draft, nameTr: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Ad (İngilizce)">
              <TextInput value={draft.nameEn} onChangeText={(value) => setDraft({ ...draft, nameEn: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Eşik (satın alınan coin)">
              <TextInput value={draft.minTotal} onChangeText={(value) => setDraft({ ...draft, minTotal: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Sıra">
              <TextInput value={draft.sort} onChangeText={(value) => setDraft({ ...draft, sort: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill label={draft.active ? 'Aktif ✓' : 'Aktif yap'} tone={draft.active ? 'accent' : 'neutral'} onPress={() => setDraft({ ...draft, active: true })} />
              <ActionPill label={draft.active ? 'Pasif yap' : 'Pasif ✓'} tone={draft.active ? 'neutral' : 'danger'} onPress={() => setDraft({ ...draft, active: false })} />
            </View>
          </>
        ) : null}
      </ReasonSheet>
    </View>
  );
}

interface BroadcasterLevelDraft {
  code: string;
  nameTr: string;
  nameEn: string;
  minMinutes: string;
  minDays: string;
  sort: string;
  active: boolean;
  isNew: boolean;
}

function toBroadcasterLevelDraft(level: AdminBroadcasterLevelRow): BroadcasterLevelDraft {
  return {
    code: level.code,
    nameTr: level.name?.tr ?? '',
    nameEn: level.name?.en ?? '',
    minMinutes: String(level.min_call_minutes),
    minDays: String(level.min_active_days),
    sort: String(level.sort_order),
    active: level.is_active,
    isNew: false,
  };
}

/**
 * Kadın yayıncı seviyeleri: görüşme dakikası ve aktif gün eşiklerine dayalı
 * kademeler. Kişi kartı pencerelerinin modern çerçeveleri bu kademelere göre
 * çizilir; eşik değişiklikleri anında yeni seviye hesabına yansır.
 */
function BroadcasterLevels() {
  const { has } = useAdmin();
  const query = useAdminQuery(
    useCallback(() => adminRpc<AdminBroadcasterLevelOverview>('admin_broadcaster_level_overview'), [])
  );
  const [draft, setDraft] = useState<BroadcasterLevelDraft | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canManage = has('frames.manage');
  const data = query.data;
  const levels = data?.levels ?? [];
  const maxReached = Math.max(1, ...levels.map((level) => level.reached_count ?? 0));

  const save = async () => {
    if (!draft) return;
    const minutes = Number.parseInt(draft.minMinutes, 10);
    const days = Number.parseInt(draft.minDays, 10);
    const sort = Number.parseInt(draft.sort, 10);
    if (Number.isNaN(minutes) || minutes < 0 || Number.isNaN(days) || days < 0) {
      setError('Dakika ve aktif gün eşikleri 0 veya üzeri tam sayı olmalı.');
      return;
    }
    if (minutes === 0 && days === 0) {
      setError('Dakika ve aktif gün eşiklerinden en az biri 0’dan büyük olmalı.');
      return;
    }
    if (Number.isNaN(sort) || sort < 1 || sort > 1000) {
      setError('Sıra 1 ile 1000 arasında tam sayı olmalı.');
      return;
    }
    if (!draft.nameEn.trim()) {
      setError('İngilizce ad zorunlu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_broadcaster_level', {
        p_code: draft.code.trim(),
        p_name: { tr: draft.nameTr.trim() || draft.nameEn.trim(), en: draft.nameEn.trim() },
        p_min_call_minutes: minutes,
        p_min_active_days: days,
        p_sort_order: sort,
        p_is_active: draft.active,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setDraft(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !data ? <LoadingBlock /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {data ? (
          <StatGrid>
            <StatTile label="Kadın yayıncı" value={fmtNumber(data.broadcaster_count)} />
            <StatTile label="Seviyeli" value={fmtNumber(data.leveled_count)} tone="accent" />
            <StatTile label="Toplam dakika" value={fmtNumber(data.total_minutes)} tone="success" />
            <StatTile label="Toplam aktif gün" value={fmtNumber(data.total_active_days)} />
          </StatGrid>
        ) : null}
        {canManage ? (
          <ActionPill
            label="Yeni yayıncı seviyesi"
            icon="add-circle"
            onPress={() => {
              setError(null);
              setReason('');
              setDraft({
                code: '',
                nameTr: '',
                nameEn: '',
                minMinutes: '',
                minDays: '',
                sort: '100',
                active: true,
                isNew: true,
              });
            }}
          />
        ) : null}
        {levels.map((level) => {
          const reached = level.reached_count ?? 0;
          const current = level.current_count ?? 0;
          return (
            <SectionCard
              key={level.code}
              title={localizedName(level.name, level.code)}
              subtitle={`${level.code} · sıra ${level.sort_order} · ${fmtNumber(level.min_call_minutes)} dk + ${fmtNumber(level.min_active_days)} gün`}
              right={
                <StatusBadge
                  label={level.is_active ? 'Aktif' : 'Pasif'}
                  tone={level.is_active ? 'success' : 'neutral'}
                />
              }
            >
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.surfaceStrong,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    height: 8,
                    width: `${Math.round((reached / maxReached) * 100)}%`,
                    borderRadius: 4,
                    backgroundColor: colors.accent,
                  }}
                />
              </View>
              <AppText variant="small" color={colors.textSecondary}>
                Bu seviyeye ulaşan {fmtNumber(reached)} · şu an bu seviyede {fmtNumber(current)} yayıncı
              </AppText>
              {canManage ? (
                <ActionPill
                  label="Düzenle"
                  icon="create"
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setDraft(toBroadcasterLevelDraft(level));
                  }}
                />
              ) : null}
            </SectionCard>
          );
        })}
        {data && levels.length === 0 ? <EmptyBlock title="Yayıncı seviyesi bulunamadı" /> : null}
      </ScrollView>

      <ReasonSheet
        visible={draft !== null}
        title={draft?.isNew ? 'Yeni yayıncı seviyesi' : 'Yayıncı seviyesini düzenle'}
        description="Eşikler görüşme dakikası ve aktif gün sayısına göre hesaplanır; iki koşul birlikte sağlanmalıdır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || !draft?.code.trim()}
        onCancel={() => {
          if (!busy) {
            setDraft(null);
            setReason('');
          }
        }}
        onConfirm={save}
      >
        {draft ? (
          <>
            <Field label="Kod (küçük harf)">
              <TextInput
                value={draft.code}
                onChangeText={(value) => setDraft({ ...draft, code: value.toLowerCase() })}
                editable={draft.isNew}
                autoCapitalize="none"
                placeholder="orn: rising"
                placeholderTextColor={colors.muted}
                style={[styles.field, !draft.isNew ? { opacity: 0.6 } : null]}
              />
            </Field>
            <Field label="Ad (Türkçe)">
              <TextInput
                value={draft.nameTr}
                onChangeText={(value) => setDraft({ ...draft, nameTr: value })}
                style={styles.field}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Ad (İngilizce)">
              <TextInput
                value={draft.nameEn}
                onChangeText={(value) => setDraft({ ...draft, nameEn: value })}
                style={styles.field}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Gerekli görüşme dakikası">
              <TextInput
                value={draft.minMinutes}
                onChangeText={(value) => setDraft({ ...draft, minMinutes: value })}
                keyboardType="number-pad"
                style={styles.field}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Gerekli aktif gün">
              <TextInput
                value={draft.minDays}
                onChangeText={(value) => setDraft({ ...draft, minDays: value })}
                keyboardType="number-pad"
                style={styles.field}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Sıra">
              <TextInput
                value={draft.sort}
                onChangeText={(value) => setDraft({ ...draft, sort: value })}
                keyboardType="number-pad"
                style={styles.field}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label={draft.active ? 'Aktif ✓' : 'Aktif yap'}
                tone={draft.active ? 'accent' : 'neutral'}
                onPress={() => setDraft({ ...draft, active: true })}
              />
              <ActionPill
                label={draft.active ? 'Pasif yap' : 'Pasif ✓'}
                tone={draft.active ? 'neutral' : 'danger'}
                onPress={() => setDraft({ ...draft, active: false })}
              />
            </View>
          </>
        ) : null}
      </ReasonSheet>
    </View>
  );
}

interface FrameDraft {
  id: string;
  code: string;
  nameTr: string;
  nameEn: string;
  descTr: string;
  descEn: string;
  rarity: string;
  design: string;
  collection: string;
  price: string;
  levelCode: string;
  active: boolean;
  sort: string;
  imageUrl: string;
}

function toFrameDraft(frame: AdminFrameRow): FrameDraft {
  return {
    id: frame.id,
    code: frame.code,
    nameTr: frame.name?.tr ?? '',
    nameEn: frame.name?.en ?? '',
    descTr: frame.description?.tr ?? '',
    descEn: frame.description?.en ?? '',
    rarity: frame.rarity,
    design: frame.design,
    collection: frame.collection ?? '',
    price: frame.price_coins === null ? '' : String(frame.price_coins),
    levelCode: frame.level_code ?? '',
    active: frame.is_active,
    sort: String(frame.sort_order),
    imageUrl: frame.image_url ?? '',
  };
}

function Frames() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<AdminFramesData>('admin_list_avatar_frames'), []));
  const [draft, setDraft] = useState<FrameDraft | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canManage = has('frames.manage');
  const levels = query.data?.levels ?? [];

  const save = async () => {
    if (!draft) return;
    const price = draft.price.trim() ? Number.parseInt(draft.price, 10) : null;
    const sort = Number.parseInt(draft.sort, 10);
    if (price !== null && (Number.isNaN(price) || price < 0)) {
      setError('Fiyat geçerli sayı olmalı.');
      return;
    }
    if (Number.isNaN(sort)) {
      setError('Sıra geçerli sayı olmalı.');
      return;
    }
    if (!draft.nameEn.trim()) {
      setError('İngilizce ad zorunlu.');
      return;
    }
    if (price !== null && draft.levelCode) {
      setError('Bir çerçeve ya seviye ödülü ya da satın alınabilir olabilir.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_avatar_frame', {
        p_id: draft.id || null,
        p_code: draft.code.trim(),
        p_name: { tr: draft.nameTr.trim() || draft.nameEn.trim(), en: draft.nameEn.trim() },
        p_description: {
          tr: draft.descTr.trim() || draft.descEn.trim(),
          en: draft.descEn.trim() || draft.descTr.trim(),
        },
        p_rarity: draft.rarity,
        p_collection: draft.collection.trim() || null,
        p_design: draft.design.trim() || 'classic',
        p_image_url: draft.imageUrl.trim() || null,
        p_price_coins: price,
        p_level_code: draft.levelCode || null,
        p_is_active: draft.active,
        p_sort_order: sort,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setDraft(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {canManage ? (
          <ActionPill
            label="Yeni çerçeve"
            icon="add-circle"
            onPress={() => {
              setError(null);
              setReason('');
              setDraft({
                id: '',
                code: '',
                nameTr: '',
                nameEn: '',
                descTr: '',
                descEn: '',
                rarity: 'common',
                design: 'classic',
                collection: '',
                price: '',
                levelCode: '',
                active: true,
                sort: '100',
                imageUrl: '',
              });
            }}
          />
        ) : null}
        {query.data?.frames.map((frame) => (
          <SectionCard
            key={frame.id}
            title={localizedName(frame.name, frame.code)}
            subtitle={`${frame.code} · ${frame.level_code ? `seviye: ${frame.level_code}` : frame.price_coins !== null ? `${fmtCoins(frame.price_coins)} coin` : 'ücretsiz'}`}
            right={<StatusBadge label={frame.is_active ? 'Aktif' : 'Pasif'} tone={frame.is_active ? 'success' : 'neutral'} />}
          >
            <AppText variant="small" color={colors.textSecondary}>
              {RARITIES.find((item) => item.value === frame.rarity)?.label ?? frame.rarity} · {frame.design}
              {frame.collection ? ` · ${frame.collection}` : ''} · {fmtNumber(frame.owned_count)} kullanıcıda
            </AppText>
            {canManage ? (
              <ActionPill
                label="Düzenle"
                icon="create"
                onPress={() => {
                  setError(null);
                  setReason('');
                  setDraft(toFrameDraft(frame));
                }}
              />
            ) : null}
          </SectionCard>
        ))}
        {query.data && query.data.frames.length === 0 ? <EmptyBlock title="Çerçeve bulunamadı" /> : null}
      </ScrollView>

      <ReasonSheet
        visible={draft !== null}
        title={draft?.id ? 'Çerçeveyi düzenle' : 'Yeni çerçeve'}
        description="Seviye çerçeveleri ücretsiz verilir; fiyatı olan çerçeveler mağazada satılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || !draft?.code.trim()}
        onCancel={() => {
          if (!busy) {
            setDraft(null);
            setReason('');
          }
        }}
        onConfirm={save}
      >
        {draft ? (
          <>
            <Field label="Kod (küçük harf)">
              <TextInput
                value={draft.code}
                onChangeText={(value) => setDraft({ ...draft, code: value.toLowerCase() })}
                editable={!draft.id}
                autoCapitalize="none"
                placeholder="orn: aurora"
                placeholderTextColor={colors.muted}
                style={[styles.field, draft.id ? { opacity: 0.6 } : null]}
              />
            </Field>
            <Field label="Ad (Türkçe)">
              <TextInput value={draft.nameTr} onChangeText={(value) => setDraft({ ...draft, nameTr: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Ad (İngilizce)">
              <TextInput value={draft.nameEn} onChangeText={(value) => setDraft({ ...draft, nameEn: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Açıklama (Türkçe)">
              <TextInput value={draft.descTr} onChangeText={(value) => setDraft({ ...draft, descTr: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Açıklama (İngilizce)">
              <TextInput value={draft.descEn} onChangeText={(value) => setDraft({ ...draft, descEn: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <AppText variant="caption" color={colors.textSecondary}>
              Nadirlik
            </AppText>
            <ChipBar options={RARITIES} value={draft.rarity} onChange={(value) => setDraft({ ...draft, rarity: value })} />
            <Field label="Tasarım anahtarı (renk paleti)">
              <TextInput value={draft.design} onChangeText={(value) => setDraft({ ...draft, design: value.toLowerCase() })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Koleksiyon (opsiyonel)">
              <TextInput value={draft.collection} onChangeText={(value) => setDraft({ ...draft, collection: value.toLowerCase() })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Fiyat (coin, boş = ücretsiz/seviye)">
              <TextInput value={draft.price} onChangeText={(value) => setDraft({ ...draft, price: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <AppText variant="caption" color={colors.textSecondary}>
              Seviye ödülü (fiyat girilirse boş kalmalı)
            </AppText>
            <ChipBar
              options={[{ value: '', label: 'Yok' }, ...levels.map((level) => ({ value: level.code, label: localizedName(level.name, level.code) }))]}
              value={draft.levelCode}
              onChange={(value) => setDraft({ ...draft, levelCode: value })}
            />
            <Field label="Sıra">
              <TextInput value={draft.sort} onChangeText={(value) => setDraft({ ...draft, sort: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <Field label="Görsel URL (opsiyonel)">
              <TextInput value={draft.imageUrl} onChangeText={(value) => setDraft({ ...draft, imageUrl: value })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
            </Field>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill label={draft.active ? 'Aktif ✓' : 'Aktif yap'} tone={draft.active ? 'accent' : 'neutral'} onPress={() => setDraft({ ...draft, active: true })} />
              <ActionPill label={draft.active ? 'Pasif yap' : 'Pasif ✓'} tone={draft.active ? 'neutral' : 'danger'} onPress={() => setDraft({ ...draft, active: false })} />
            </View>
          </>
        ) : null}
      </ReasonSheet>
    </View>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
}));
