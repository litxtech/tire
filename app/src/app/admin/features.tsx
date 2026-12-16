import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SearchField,
  SectionCard,
  SectionTitle,
  TabsBar,
} from '@/features/admin/ui';
import {
  ALL_FEATURES,
  FEATURE_GROUPS,
  FEATURE_KIND_LABELS,
  MAIN_TABS,
  type FeatureDef,
  type FeatureGroup,
  type FeatureTab,
  type FlatFeature,
} from '@/features/featureControls/catalog';

interface FeatureControlRow {
  feature_key: string;
  enabled: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

interface FeatureControlsResponse {
  controls: FeatureControlRow[];
}

type TabId = 'sim' | 'on' | 'off';

const MAIN_GROUP: FeatureGroup = {
  id: 'main-tabs',
  tab: 'discover',
  title: 'Alt Menü Sekmeleri',
  subtitle: 'Uygulamanın alt sekme çubuğu',
  icon: 'dashboard',
  features: MAIN_TABS,
};

const GROUPS: FeatureGroup[] = [MAIN_GROUP, ...FEATURE_GROUPS];

function normalize(value: string): string {
  return value.toLocaleLowerCase('tr-TR');
}

function matchesNeedle(feature: FeatureDef, needle: string, groupTitle?: string): boolean {
  if (!needle) return true;
  const haystack = normalize(
    `${feature.label} ${feature.key} ${feature.description ?? ''} ${feature.route ?? ''} ${groupTitle ?? ''}`
  );
  return haystack.includes(needle);
}

export default function AdminFeaturesScreen() {
  const { has } = useAdmin();
  const canView = has('settings.view');
  const canManage = has('features.manage');

  const [tab, setTab] = useState<TabId>('sim');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const needle = normalize(debouncedSearch.trim());
  const [simGroupId, setSimGroupId] = useState('discover');

  const query = useAdminQuery(
    useCallback(() => adminRpc<FeatureControlsResponse>('admin_feature_controls_list'), []),
    canView
  );
  const data = query.data;

  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setLocal({});
  }, [data]);

  const rowByKey = useMemo(() => {
    const map = new Map<string, FeatureControlRow>();
    for (const row of data?.controls ?? []) map.set(row.feature_key, row);
    return map;
  }, [data]);

  const isEnabled = useCallback(
    (key: string): boolean => {
      if (key in local) return local[key];
      const row = rowByKey.get(key);
      return row ? row.enabled : true;
    },
    [local, rowByKey]
  );

  const openCount = useMemo(
    () => ALL_FEATURES.filter((feature) => isEnabled(feature.key)).length,
    [isEnabled]
  );
  const closedCount = ALL_FEATURES.length - openCount;

  async function toggle(key: string, next: boolean) {
    if (!canManage || busyKey) return;
    const feature = ALL_FEATURES.find((item) => item.key === key);
    setBusyKey(key);
    setActionError(null);
    setLocal((previous) => ({ ...previous, [key]: next }));
    try {
      await adminRpc('admin_set_feature_control', { p_feature_key: key, p_enabled: next });
      setNotice(
        `${feature?.label ?? key} ${next ? 'açıldı' : 'kapatıldı'} — değişiklik anında canlıya yansıdı.`
      );
      query.reload();
    } catch (caught) {
      setLocal((previous) => {
        const copy = { ...previous };
        delete copy[key];
        return copy;
      });
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusyKey(null);
    }
  }

  const selectedGroup = useMemo(
    () => GROUPS.find((group) => group.id === simGroupId) ?? FEATURE_GROUPS[0],
    [simGroupId]
  );

  const simItems = useMemo(() => {
    if (needle) {
      return ALL_FEATURES.filter((feature) => matchesNeedle(feature, needle)).map((feature) => ({
        feature,
        groupTitle: feature.groupTitle,
      }));
    }
    return selectedGroup.features.map((feature) => ({
      feature,
      groupTitle: selectedGroup.title,
    }));
  }, [needle, selectedGroup]);

  const openFeatures = useMemo(
    () =>
      ALL_FEATURES.filter(
        (feature) => isEnabled(feature.key) && matchesNeedle(feature, needle, feature.groupTitle)
      ),
    [isEnabled, needle]
  );
  const closedFeatures = useMemo(
    () =>
      ALL_FEATURES.filter(
        (feature) => !isEnabled(feature.key) && matchesNeedle(feature, needle, feature.groupTitle)
      ),
    [isEnabled, needle]
  );

  const activeSimTabKey = simItems.find(
    (item) => isEnabled(item.feature.key) && (item.feature.kind === 'tab' || item.feature.kind === 'segment')
  )?.feature.key;

  const enabledMainTabs = MAIN_TABS.filter((item) => isEnabled(item.key));

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Özellik Kontrolü" subtitle="Uygulama özelliklerini canlı aç / kapat" />
        <InfoBanner>Özellik kontrolü için settings.view yetkisi gerekir.</InfoBanner>
      </AdminPage>
    );
  }

  function renderSwitch(feature: FeatureDef) {
    const enabled = isEnabled(feature.key);
    const busy = busyKey === feature.key;
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: enabled, disabled: !canManage || busyKey !== null }}
        accessibilityLabel={`${feature.label} özelliğini ${enabled ? 'kapat' : 'aç'}`}
        disabled={!canManage || busyKey !== null}
        onPress={() => void toggle(feature.key, !enabled)}
        style={[styles.switch, enabled ? styles.switchOn : null, !canManage ? { opacity: 0.5 } : null]}
      >
        <View style={[styles.switchKnob, enabled ? styles.switchKnobOn : null]} />
      </Pressable>
    );
  }

  function renderRow(feature: FeatureDef, groupTitle?: string) {
    const enabled = isEnabled(feature.key);
    return (
      <View key={feature.key} style={[styles.row, enabled ? null : styles.rowOff]}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
              {feature.label}
            </AppText>
            <View style={[styles.tag, enabled ? styles.tagOn : styles.tagOff]}>
              <AppText variant="small" color={enabled ? colors.success : colors.muted}>
                {enabled ? 'Açık' : 'Kapalı'}
              </AppText>
            </View>
            <View style={styles.tagKind}>
              <AppText variant="small" color={colors.textSecondary}>
                {FEATURE_KIND_LABELS[feature.kind]}
              </AppText>
            </View>
          </View>
          {groupTitle ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {groupTitle}
            </AppText>
          ) : null}
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {feature.key}
            {feature.route ? ` · ${feature.route}` : ''}
          </AppText>
        </View>
        {renderSwitch(feature)}
      </View>
    );
  }

  function renderSimElement(feature: FeatureDef) {
    const enabled = isEnabled(feature.key);
    const active = enabled && activeSimTabKey === feature.key;
    const buttonLike = feature.kind === 'button' || feature.kind === 'reward';
    const clickable = canManage && busyKey === null;
    return (
      <Pressable
        key={feature.key}
        disabled={!clickable}
        onPress={() => void toggle(feature.key, !enabled)}
        style={[
          feature.kind === 'screen' ? styles.simScreen : buttonLike ? styles.simBtn : styles.simPill,
          buttonLike && enabled ? styles.simBtnOn : null,
          active ? styles.simActive : null,
          !enabled ? styles.simGhost : null,
        ]}
      >
        <AppText
          variant="small"
          color={active || (buttonLike && enabled) ? '#FFFFFF' : enabled ? colors.text : colors.muted}
          style={{ fontWeight: '600' }}
        >
          {feature.label}
          {!enabled ? ' · gizli' : ''}
        </AppText>
        {feature.kind === 'screen' ? (
          <Ionicons name="chevron-forward" size={15} color={enabled ? colors.textSecondary : colors.muted} />
        ) : null}
      </Pressable>
    );
  }

  const simGroupsForItems = needle ? Array.from(new Set(simItems.map((item) => item.groupTitle))) : [];
  const tabs = [
    { key: 'sim', label: 'Simülasyon' },
    { key: 'on', label: `Açık (${openCount})` },
    { key: 'off', label: `Kapalı (${closedCount})` },
  ];

  return (
    <AdminPage>
      <AdminHeader title="Özellik Kontrolü" subtitle="Tüm sekmeler, alt sekmeler ve butonlar" />
      <TabsBar tabs={tabs} value={tab} onChange={(key) => setTab(key as TabId)} />
      <View style={{ marginBottom: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Özellik, anahtar veya ekran ara…"
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        {!canManage ? (
          <InfoBanner tone="warning">
            Salt görünüm: açıp kapatmak için features.manage yetkisi gerekir.
          </InfoBanner>
        ) : null}
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {actionError ? <InfoBanner tone="danger">{actionError}</InfoBanner> : null}

        {query.loading && !data ? <LoadingBlock /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

        {data && tab === 'sim' ? (
          <>
            <SectionTitle
              right={
                <AppText variant="small" color={colors.textSecondary}>
                  {openCount} açık · {closedCount} kapalı
                </AppText>
              }
            >
              Ekran Seç
            </SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              <View style={{ flexDirection: 'row', gap: spacing.xs, paddingRight: spacing.lg }}>
                {GROUPS.map((group) => {
                  const active = selectedGroup.id === group.id && !needle;
                  return (
                    <Pressable
                      key={group.id}
                      onPress={() => {
                        setSimGroupId(group.id);
                        if (needle) setSearch('');
                      }}
                      style={[styles.groupChip, active ? styles.groupChipActive : null]}
                    >
                      <AppText
                        variant="small"
                        color={active ? colors.accent : colors.textSecondary}
                        style={{ fontWeight: active ? '700' : '500' }}
                      >
                        {group.title}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <SectionCard
              title={needle ? `Arama · ${simItems.length} sonuç` : selectedGroup.title}
              subtitle={needle ? 'Tüm ekranlardan süzüldü' : selectedGroup.subtitle}
            >
              <View style={styles.phone}>
                <View style={styles.phoneHead}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>
                    Sigo
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {needle ? 'Arama' : selectedGroup.title}
                  </AppText>
                </View>
                <View style={styles.phoneBody}>
                  {simItems.length === 0 ? (
                    <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center', paddingVertical: spacing.lg }}>
                      Bu filtreyle eşleşen özellik yok.
                    </AppText>
                  ) : needle ? (
                    simGroupsForItems.map((groupTitle) => (
                      <View key={groupTitle} style={{ gap: 6 }}>
                        <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                          {groupTitle}
                        </AppText>
                        <View style={styles.simWrap}>
                          {simItems
                            .filter((item) => item.groupTitle === groupTitle)
                            .map((item) => renderSimElement(item.feature))}
                        </View>
                      </View>
                    ))
                  ) : (
                    <View style={styles.simWrap}>{simItems.map((item) => renderSimElement(item.feature))}</View>
                  )}
                </View>
                <View style={styles.phoneNav}>
                  {enabledMainTabs.length === 0 ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      Görünür sekme yok · Keşfet'e düşülür
                    </AppText>
                  ) : (
                    enabledMainTabs.map((mainTab) => {
                      const tabKey = mainTab.key.replace('tab.', '') as FeatureTab;
                      const active =
                        !needle && selectedGroup.tab !== 'other' && selectedGroup.tab === tabKey;
                      return (
                        <Pressable
                          key={mainTab.key}
                          onPress={() => {
                            const target = FEATURE_GROUPS.find((group) => group.tab === tabKey);
                            if (target) setSimGroupId(target.id);
                          }}
                          style={{ alignItems: 'center', gap: 3, minWidth: 52 }}
                        >
                          <View style={[styles.navDot, active ? styles.navDotActive : null]} />
                          <AppText
                            variant="small"
                            color={active ? colors.accent : colors.textSecondary}
                            style={{ fontWeight: active ? '700' : '500' }}
                          >
                            {mainTab.label}
                          </AppText>
                        </Pressable>
                      );
                    })
                  )}
                </View>
              </View>
              <AppText variant="small" color={colors.textSecondary}>
                Açık özellikler uygulamadaki gibi görünür; soluk kesikli öğeler uygulamada tamamen gizlenir. Öğeye dokunarak açıp kapatabilirsiniz.
              </AppText>
            </SectionCard>

            <SectionCard
              title={needle ? 'Arama Sonuçları — Kontroller' : `${selectedGroup.title} Kontrolleri`}
              subtitle={
                needle
                  ? `${simItems.length} eşleşen özellik`
                  : `${selectedGroup.features.length} özellik`
              }
            >
              {simItems.length === 0 ? (
                <EmptyBlock title="Eşleşen özellik yok" hint="Farklı bir anahtar veya adla aramayı deneyin." />
              ) : (
                <View style={{ gap: spacing.xs }}>
                  {simItems.map((item) => renderRow(item.feature, needle ? item.groupTitle : undefined))}
                </View>
              )}
            </SectionCard>
          </>
        ) : null}

        {data && tab === 'on' ? (
          <SectionCard
            title={`Açık Özellikler (${openFeatures.length})`}
            subtitle="Uygulamada görünen ve çalışan özellikler"
          >
            {openFeatures.length === 0 ? (
              <EmptyBlock title="Açık özellik yok" hint="Aramayı temizleyin veya Kapalı sekmesinden bir özelliği açın." />
            ) : (
              <View style={{ gap: spacing.xs }}>
                {openFeatures.map((feature: FlatFeature) => renderRow(feature, feature.groupTitle))}
              </View>
            )}
          </SectionCard>
        ) : null}

        {data && tab === 'off' ? (
          <SectionCard
            title={`Kapalı Özellikler (${closedFeatures.length})`}
            subtitle="Uygulamada gizlenen ve devre dışı bırakılan özellikler"
          >
            {closedFeatures.length === 0 ? (
              <EmptyBlock title="Kapalı özellik yok" hint="Tüm özellikler şu anda açık." />
            ) : (
              <View style={{ gap: spacing.xs }}>
                {closedFeatures.map((feature: FlatFeature) => renderRow(feature, feature.groupTitle))}
              </View>
            )}
          </SectionCard>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  groupChip: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  phone: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  phoneHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  phoneBody: {
    padding: spacing.md,
    gap: spacing.sm,
    minHeight: 180,
  },
  phoneNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  navDot: {
    width: 16,
    height: 16,
    borderRadius: 6,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navDotActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  simWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  simPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  simBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  simBtnOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  simScreen: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  simActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  simGhost: {
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
    opacity: 0.62,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowOff: {
    backgroundColor: colors.surfaceStrong,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.full,
  },
  tagOn: {
    backgroundColor: colors.successSoft,
  },
  tagOff: {
    backgroundColor: colors.surfaceStrong,
  },
  tagKind: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  switch: {
    width: 44,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.border,
    padding: 2,
    justifyContent: 'center',
  },
  switchOn: {
    backgroundColor: colors.accent,
  },
  switchKnob: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  switchKnobOn: {
    alignSelf: 'flex-end',
  },
});
