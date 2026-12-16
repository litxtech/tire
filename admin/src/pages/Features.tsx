import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, Empty, ErrorBox, InfoBanner, Loading, PageHeader, Tabs } from '../components/ui';
import { Icon } from '../components/icons';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime } from '../lib/format';
import {
  ALL_FEATURES,
  FEATURE_GROUPS,
  FEATURE_KIND_LABELS,
  MAIN_TABS,
  type FeatureDef,
  type FeatureGroup,
  type FeatureTab,
  type FlatFeature,
} from '../lib/featureCatalog';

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

const ADMIN_TAB_BY_FEATURE_TAB: Record<Exclude<FeatureTab, 'other'>, string> = {
  discover: 'discover',
  messages: 'messages',
  notifications: 'notifications',
  profile: 'profile',
};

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

export function Features() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('features.manage');
  const [tab, setTab] = useState<TabId>('sim');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const needle = normalize(debouncedSearch.trim());

  const list = useAsync<FeatureControlsResponse>(
    () => rpc<FeatureControlsResponse>('admin_feature_controls_list'),
    []
  );
  const { data, loading, error, reload } = list;

  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [simGroupId, setSimGroupId] = useState<string>('discover');

  useEffect(() => {
    setLocal({});
  }, [data]);

  const rowByKey = useMemo(() => {
    const map = new Map<string, FeatureControlRow>();
    for (const row of data?.controls ?? []) map.set(row.feature_key, row);
    return map;
  }, [data]);

  const isEnabled = (key: string): boolean => {
    if (key in local) return local[key];
    const row = rowByKey.get(key);
    return row ? row.enabled : true;
  };

  const stats = useMemo(() => {
    let open = 0;
    let closed = 0;
    for (const feature of ALL_FEATURES) {
      if (isEnabled(feature.key)) open += 1;
      else closed += 1;
    }
    return { open, closed, total: ALL_FEATURES.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local, rowByKey]);

  async function toggle(key: string, next: boolean) {
    if (!canManage || busyKey) return;
    const feature = ALL_FEATURES.find((item) => item.key === key);
    setBusyKey(key);
    setActionError(null);
    setLocal((previous) => ({ ...previous, [key]: next }));
    try {
      await rpc('admin_set_feature_control', { p_feature_key: key, p_enabled: next });
      setNotice(
        `${feature?.label ?? key} ${next ? 'açıldı' : 'kapatıldı'} — değişiklik anında canlıya yansıdı.`
      );
      reload();
    } catch (caught) {
      setLocal((previous) => {
        const copy = { ...previous };
        delete copy[key];
        return copy;
      });
      setActionError(friendlyError(caught));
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
    () => ALL_FEATURES.filter((feature) => isEnabled(feature.key) && matchesNeedle(feature, needle, feature.groupTitle)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [local, rowByKey, needle]
  );
  const closedFeatures = useMemo(
    () => ALL_FEATURES.filter((feature) => !isEnabled(feature.key) && matchesNeedle(feature, needle, feature.groupTitle)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [local, rowByKey, needle]
  );

  const activeSimTabKey = simItems.find(
    (item) => isEnabled(item.feature.key) && (item.feature.kind === 'tab' || item.feature.kind === 'segment')
  )?.feature.key;

  const enabledMainTabs = MAIN_TABS.filter((item) => isEnabled(item.key));

  function pickMainTab(tabKey: string) {
    const target = FEATURE_GROUPS.find((group) => group.tab === tabKey);
    if (target) setSimGroupId(target.id);
  }

  function renderSwitch(feature: FeatureDef) {
    const enabled = isEnabled(feature.key);
    const busy = busyKey === feature.key;
    return (
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={`${feature.label} özelliğini ${enabled ? 'kapat' : 'aç'}`}
        title={canManage ? (enabled ? 'Kapat' : 'Aç') : 'Değiştirmek için features.manage yetkisi gerekir'}
        className={`feature-switch ${enabled ? 'on' : ''}`}
        disabled={!canManage || busyKey !== null}
        onClick={() => void toggle(feature.key, !enabled)}
      >
        <span className="feature-switch-knob" />
        {busy ? <span className="feature-switch-busy">…</span> : null}
      </button>
    );
  }

  function renderFeatureRow(feature: FeatureDef, groupTitle?: string, showDate = false) {
    const enabled = isEnabled(feature.key);
    const row = rowByKey.get(feature.key);
    return (
      <div key={feature.key} className={`feature-row ${enabled ? '' : 'off'}`}>
        <div className="feature-row-icon">
          <Icon
            name={
              feature.kind === 'reward'
                ? 'gift'
                : feature.kind === 'button'
                  ? 'toggle'
                  : feature.kind === 'screen'
                    ? 'external'
                    : 'settings'
            }
            size={16}
          />
        </div>
        <div className="feature-row-main">
          <div className="feature-row-title">
            <strong>{feature.label}</strong>
            <Badge tone={enabled ? 'green' : 'gray'}>{enabled ? 'Açık' : 'Kapalı'}</Badge>
            <Badge tone="blue">{FEATURE_KIND_LABELS[feature.kind]}</Badge>
            {groupTitle ? <Badge tone="slate">{groupTitle}</Badge> : null}
          </div>
          <div className="feature-row-meta">
            <code>{feature.key}</code>
            {feature.route ? <span>· {feature.route}</span> : null}
            {feature.description ? <span>· {feature.description}</span> : null}
            {showDate && row?.updated_at ? <span>· Güncellendi: {formatDateTime(row.updated_at)}</span> : null}
          </div>
        </div>
        {renderSwitch(feature)}
      </div>
    );
  }

  function renderSimElement(feature: FeatureDef) {
    const enabled = isEnabled(feature.key);
    const active = enabled && activeSimTabKey === feature.key;
    const buttonLike = feature.kind === 'button' || feature.kind === 'reward';
    const clickable = canManage && busyKey === null;
    const className =
      feature.kind === 'screen'
        ? `feature-sim-screen ${enabled ? '' : 'ghost'}`
        : buttonLike
          ? `feature-sim-btn ${enabled ? '' : 'ghost'} ${active ? 'active' : ''}`
          : `feature-sim-pill ${enabled ? '' : 'ghost'} ${active ? 'active' : ''}`;
    return (
      <button
        type="button"
        key={feature.key}
        className={className}
        disabled={!clickable}
        title={enabled ? `${feature.label} — gizlemek için tıkla` : `${feature.label} — göstermek için tıkla`}
        onClick={() => void toggle(feature.key, !enabled)}
      >
        {feature.kind === 'screen' ? (
          <>
            <span>{feature.label}</span>
            <span className="feature-sim-chevron">›</span>
          </>
        ) : (
          <span>{feature.label}</span>
        )}
        {!enabled ? <span className="feature-sim-hidden-tag">gizli</span> : null}
      </button>
    );
  }

  const simGroupsForItems = needle
    ? Array.from(new Set(simItems.map((item) => item.groupTitle)))
    : [];

  return (
    <>
      <PageHeader
        title="Özellik Kontrolü"
        subtitle="Uygulamadaki tüm sekmeler, alt sekmeler, ekranlar ve ana butonlar. Kapattığınız özellik uygulamada anında gizlenir ve devre dışı kalır."
        actions={
          <div className="feature-legend">
            <span>
              <strong>{stats.open}</strong> açık
            </span>
            <span>
              <strong>{stats.closed}</strong> kapalı
            </span>
            <span>Toplam {stats.total}</span>
          </div>
        }
      />

      {!canManage && (
        <InfoBanner tone="warning" title="Salt görünüm">
          Özellikleri açıp kapatmak için <code>features.manage</code> yetkisi gerekir. Yalnızca mevcut durumu
          görüntülüyorsunuz.
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner tone="info" title="Canlı güncelleme">
          {notice}
        </InfoBanner>
      )}
      {actionError && (
        <InfoBanner tone="danger" title="İşlem başarısız">
          {actionError}
        </InfoBanner>
      )}

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Özellik, anahtar veya ekran ara… (örn. hediye, call.gift, Ayarlar)"
            aria-label="Özellik ara"
          />
        </div>
      </div>

      <Tabs
        tabs={[
          { id: 'sim', label: 'Simülasyon' },
          { id: 'on', label: 'Açık Özellikler', count: stats.open },
          { id: 'off', label: 'Kapalı Özellikler', count: stats.closed },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}

      {data && tab === 'sim' && (
        <div className="feature-sim-grid">
          <Card
            title="Uygulama Simülasyonu"
            subtitle={
              needle
                ? `Arama sonuçları · ${simItems.length} özellik`
                : `${selectedGroup.title}${selectedGroup.subtitle ? ` · ${selectedGroup.subtitle}` : ''}`
            }
          >
            <div className="feature-sim-groups">
              {GROUPS.map((group) => (
                <button
                  type="button"
                  key={group.id}
                  className={`feature-group-chip ${selectedGroup.id === group.id && !needle ? 'active' : ''}`}
                  onClick={() => {
                    setSimGroupId(group.id);
                    if (needle) setSearch('');
                  }}
                >
                  <Icon name={group.icon} size={14} />
                  <span>{group.title}</span>
                  <em>{group.features.length}</em>
                </button>
              ))}
            </div>

            <div className="feature-phone-wrap">
              <div className="feature-phone">
                <div className="feature-phone-speaker" />
                <div className="feature-phone-screen">
                  <div className="feature-phone-head">
                    <strong>Sigo</strong>
                    <span>{needle ? 'Arama' : selectedGroup.title}</span>
                  </div>
                  <div className="feature-phone-body">
                    {simItems.length === 0 ? (
                      <div className="feature-phone-empty">Bu filtreyle eşleşen özellik yok.</div>
                    ) : needle ? (
                      simGroupsForItems.map((groupTitle) => (
                        <div key={groupTitle} className="feature-phone-section">
                          <small>{groupTitle}</small>
                          <div className="feature-sim-items">
                            {simItems
                              .filter((item) => item.groupTitle === groupTitle)
                              .map((item) => renderSimElement(item.feature))}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="feature-sim-items">
                        {simItems.map((item) => renderSimElement(item.feature))}
                      </div>
                    )}
                  </div>
                  <div className="feature-phone-nav">
                    {enabledMainTabs.length === 0 ? (
                      <span className="feature-phone-fallback">Görünür sekme yok · Keşfet'e düşülür</span>
                    ) : (
                      enabledMainTabs.map((mainTab) => {
                        const tabKey = mainTab.key.replace('tab.', '') as keyof typeof ADMIN_TAB_BY_FEATURE_TAB;
                        const active =
                          !needle &&
                          selectedGroup.tab !== 'other' &&
                          selectedGroup.tab === (tabKey as FeatureTab);
                        return (
                          <button
                            type="button"
                            key={mainTab.key}
                            className={`feature-phone-tab ${active ? 'active' : ''}`}
                            onClick={() => pickMainTab(tabKey)}
                          >
                            <span className="feature-phone-tab-dot" />
                            {mainTab.label}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
              <div className="feature-phone-hint">
                <strong>Canlı önizleme</strong>
                <span>
                  {needle
                    ? 'Arama sonuçları tüm ekranlardan süzülür.'
                    : 'Açık özellikler uygulamadaki gibi görünür; soluk kesikli öğeler uygulamada tamamen gizlenir.'}
                </span>
                <span>Bir öğeye tıklayarak doğrudan açıp kapatabilirsiniz.</span>
              </div>
            </div>
          </Card>

          <Card
            title={needle ? 'Arama Sonuçları — Kontroller' : `${selectedGroup.title} Kontrolleri`}
            subtitle={
              needle
                ? `${simItems.length} eşleşen özellik`
                : `${selectedGroup.features.length} özellik · ${selectedGroup.features.filter((f) => isEnabled(f.key)).length} açık`
            }
          >
            {simItems.length === 0 ? (
              <Empty title="Eşleşen özellik yok" hint="Farklı bir anahtar veya adla aramayı deneyin." />
            ) : (
              <div className="feature-list">
                {simItems.map((item) => renderFeatureRow(item.feature, needle ? item.groupTitle : undefined))}
              </div>
            )}
          </Card>
        </div>
      )}

      {data && tab === 'on' && (
        <Card
          title={`Açık Özellikler (${openFeatures.length})`}
          subtitle="Uygulamada şu anda görünen ve çalışan özellikler. Kapatmak için anahtarı kullanın."
        >
          {openFeatures.length === 0 ? (
            <Empty title="Açık özellik yok" hint="Aramayı temizleyin veya Kapalı Özellikler sekmesinden bir özelliği açın." />
          ) : (
            <div className="feature-list">{openFeatures.map((feature: FlatFeature) => renderFeatureRow(feature, feature.groupTitle))}</div>
          )}
        </Card>
      )}

      {data && tab === 'off' && (
        <Card
          title={`Kapalı Özellikler (${closedFeatures.length})`}
          subtitle="Uygulamada gizlenen ve devre dışı bırakılan özellikler. Tekrar açmak için anahtarı kullanın."
        >
          {closedFeatures.length === 0 ? (
            <Empty title="Kapalı özellik yok" hint="Tüm özellikler şu anda açık." />
          ) : (
            <div className="feature-list">
              {closedFeatures.map((feature: FlatFeature) => renderFeatureRow(feature, feature.groupTitle, true))}
            </div>
          )}
          {rowByKey.size > 0 && (
            <div className="feature-footnote">
              Son değişiklikler: {Array.from(rowByKey.values()).filter((row) => !row.enabled).length} kayıtlı kapatma
            </div>
          )}
        </Card>
      )}
    </>
  );
}
