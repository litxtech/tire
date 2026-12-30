import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, Empty, ErrorBox, InfoBanner, Loading, PageHeader, Tabs } from '../components/ui';
import { Icon } from '../components/icons';
import { AppSimulator, type SimulatorPending } from '../components/AppSimulator';
import { LAYOUT_SCREENS, EMPTY_LAYOUT_DOC, parseDoc, type LayoutDoc, type LayoutScreen } from '../lib/layoutCatalog';
import { buildSimDoc, featureKeyForElement, screenForFeatureTab, simElements } from '../lib/featureSim';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, relativeTime } from '../lib/format';
import type { Paged } from '../lib/types';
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

/** Denetim kaydından gelen ham satır: her özellik değişikliği bir satırdır. */
interface AuditFeatureRow {
  id: number;
  entity_id: string | null;
  actor_username: string | null;
  before_data: { enabled?: boolean } | null;
  after_data: { enabled?: boolean } | null;
  created_at: string | null;
}

/** Arayüzün geri alma satırı: "bu değişiklik geri alınırsa X olur". */
interface HistoryEntry {
  id: number;
  featureKey: string;
  label: string;
  /** Geri alma hedefi: değişmeden önceki değer. */
  restore: boolean;
  /** Anahtar için en son değişiklik bu mu (eskiler "o değere döndür"ür). */
  newest: boolean;
  actor: string | null;
  at: string | null;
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
  const [tab, setTab] = useTabParam<TabId>(['sim', 'on', 'off'], 'sim');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const needle = normalize(debouncedSearch.trim());

  const list = useAsync<FeatureControlsResponse>(
    () => rpc<FeatureControlsResponse>('admin_feature_controls_list'),
    []
  );
  const { data, loading, error, reload } = list;

  /** Simülasyon, uygulamanın okuduğu YAYINLANMIŞ yerleşimi çizer. */
  const layout = useAsync<{ live: unknown }>(() => rpc<{ live: unknown }>('admin_layout_get'), []);
  const liveDoc: LayoutDoc = useMemo(() => {
    if (!layout.data) return EMPTY_LAYOUT_DOC;
    try {
      return parseDoc(layout.data.live);
    } catch {
      return EMPTY_LAYOUT_DOC;
    }
  }, [layout.data]);

  /**
   * Geri alma listesi sunucudan gelir: böylece sayfayı yeniledikten ya da
   * başka bir yönetici dokunduktan sonra da "son değişiklikler" erişilebilir
   * kalır. Geçmişi okuma yetkisi yoksa panel sessizce kalkır.
   */
  const canAudit = hasPermission('audit.view');
  const history = useAsync<Paged<AuditFeatureRow> | null>(
    () =>
      canAudit
        ? rpc<Paged<AuditFeatureRow>>('admin_list_audit', {
            p_action: 'feature_control.set',
            p_entity: 'feature_control',
            p_limit: 40,
          })
        : Promise.resolve(null),
    [canAudit]
  );

  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [simGroupId, setSimGroupId] = useState<string>('discover');
  const [simScreen, setSimScreen] = useState<LayoutScreen>('discover');
  /** Simülatörde seçili, henüz onaylanmamış öğe (yanlış dokunuş kalkanı). */
  const [pending, setPending] = useState<SimulatorPending | null>(null);
  /** Son canlı değişiklik: tek tıkla eski değerine döndürme. */
  const [undo, setUndo] = useState<{ featureKey: string; label: string; previous: boolean } | null>(
    null
  );

  useEffect(() => {
    setLocal({});
  }, [data]);

  // Seçim geçici bir niyettir: Escape ile, ekran değişince ve liste tazelenince
  // kaybolur; aksi hâlde yönetici ekrandan ayrılırken yarım bir onay bırakır.
  useEffect(() => {
    if (!pending) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPending(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending]);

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

  /**
   * Geri alma listesi denetim kaydından kurulur. Anahtar başına ilk satır en
   * son değişikliktir ve "Geri al"dır; daha eski satırlar o anahtarı eski bir
   * değerine döndürür. Önce/sonra değeri aynı olan (boşa yazılmış) satırlar
   * gösterilmez çünkü geri alınacak bir şeyleri yoktur.
   */
  const historyEntries = useMemo<HistoryEntry[]>(() => {
    const touched = new Set<string>();
    const out: HistoryEntry[] = [];
    for (const row of history.data?.rows ?? []) {
      const key = row.entity_id;
      const after = row.after_data?.enabled;
      if (!key || typeof after !== 'boolean') continue;
      // Kayıt yoksa özellik varsayılanında, yani açıktı.
      const restore = row.before_data?.enabled ?? true;
      if (restore === after) continue;
      const label = ALL_FEATURES.find((item) => item.key === key)?.label ?? key;
      if (needle && !normalize(`${label} ${key}`).includes(needle)) continue;
      if (out.length >= 14) break;
      const newest = !touched.has(key);
      touched.add(key);
      out.push({
        id: row.id,
        featureKey: key,
        label,
        restore,
        newest,
        actor: row.actor_username,
        at: row.created_at,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.data, needle]);

  /** Üstteki "Geri al" düğmesi ve Ctrl+Z bunu uygular. */
  const latestUndo =
    historyEntries.find((entry) => entry.newest && entry.restore !== isEnabled(entry.featureKey)) ??
    null;

  async function toggle(key: string, next: boolean) {
    if (!canManage || busyKey) return;
    const feature = ALL_FEATURES.find((item) => item.key === key);
    // Geri alma, değerin bu tıklamadan ÖNCEKI hâlini tutar.
    const before = isEnabled(key);
    setBusyKey(key);
    setActionError(null);
    setPending(null);
    setLocal((previous) => ({ ...previous, [key]: next }));
    try {
      await rpc('admin_set_feature_control', { p_feature_key: key, p_enabled: next });
      setNotice(
        `${feature?.label ?? key} ${next ? 'açıldı' : 'kapatıldı'} — değişiklik anında canlıya yansıdı.`
      );
      setUndo({ featureKey: key, label: feature?.label ?? key, previous: before });
      reload();
      if (canAudit) history.reload();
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

  /**
   * Geri alma, hedefi belli tek bir anahtar için ikinci bir onay istemez:
   * listeye zaten ancak değiştirilebilir bir satır giriyor.
   */
  async function revert(entry: HistoryEntry) {
    await toggle(entry.featureKey, entry.restore);
  }

  /**
   * Ctrl/⌘+Z en son değişikliği geri alır. Yazı alanındaki geri alma
   * davranışını çalmamak için imleç bir input/textarea iken çalışmaz.
   */
  const undoRef = useRef<{ target: HistoryEntry | null; run: (entry: HistoryEntry) => void }>({
    target: null,
    run: () => {},
  });
  undoRef.current = { target: latestUndo, run: (entry) => void revert(entry) };
  useEffect(() => {
    if (!canManage) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() !== 'z') return;
      const field = document.activeElement as HTMLElement | null;
      if (field && (field.tagName === 'INPUT' || field.tagName === 'TEXTAREA' || field.isContentEditable)) return;
      const { target, run } = undoRef.current;
      if (!target) return;
      event.preventDefault();
      run(target);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canManage]);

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

  /** Simülasyon belgesi: yayınlanmış yerleşim - kapalı özellikler. */
  const simDoc = useMemo(
    () => buildSimDoc(liveDoc, isEnabled),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveDoc, local, rowByKey]
  );
  const simRows = useMemo(
    () => simElements(liveDoc, isEnabled),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveDoc, local, rowByKey]
  );
  const simScreenRows = simRows.filter((row) => row.screen === simScreen);
  const simHidden = simScreenRows.filter((row) => !row.enabled && !row.hiddenInLayout);

  /**
   * Simülatörde tek dokunuş öğeyi YALNIZCA seçer; aynı öğeye ikinci dokunuş
   * veya onay kartındaki düğme değişikliği uygular. Yanlışlıkla kapatmanın
   * tek gerçek yolu buydu, bu yüzden dokunma hassasiyeti burada sıkılaştı.
   */
  function touchElement(elementKey: string) {
    if (!canManage) return;
    const featureKey = featureKeyForElement(elementKey);
    if (!featureKey) return;
    const next = !isEnabled(featureKey);
    if (pending?.elementKey === elementKey) {
      void toggle(featureKey, next);
      return;
    }
    const row = simRows.find((item) => item.elementKey === elementKey);
    setPending({ elementKey, label: row?.label ?? elementKey, next });
  }

  function confirmPending() {
    if (!pending) return;
    const featureKey = featureKeyForElement(pending.elementKey);
    setPending(null);
    if (featureKey) void toggle(featureKey, !isEnabled(featureKey));
  }

  function pickGroup(group: FeatureGroup) {
    setSimGroupId(group.id);
    setSimScreen(screenForFeatureTab(group.tab));
    setPending(null);
    if (needle) setSearch('');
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

  function renderHistoryRow(entry: HistoryEntry) {
    const current = isEnabled(entry.featureKey);
    const revertible = entry.restore !== current;
    return (
      <div key={entry.id} className={`feature-row feature-hist-row ${revertible ? '' : 'idle'}`}>
        <div className="feature-row-icon">
          <Icon name="restore" size={16} />
        </div>
        <div className="feature-row-main">
          <div className="feature-row-title">
            <strong>{entry.label}</strong>
            <span className="feature-hist-flow">
              <em className={entry.restore ? 'was-on' : 'was-off'}>
                {entry.restore ? 'Açıktı' : 'Kapalıydı'}
              </em>
              <Icon name="chevronRight" size={12} />
              <em className={entry.restore ? 'was-off' : 'was-on'}>
                {entry.restore ? 'Kapalı' : 'Açık'}
              </em>
            </span>
            {!entry.newest ? <Badge tone="slate">daha eski</Badge> : null}
          </div>
          <div className="feature-row-meta">
            <code>{entry.featureKey}</code>
            <span>· {relativeTime(entry.at)}</span>
            <span>· {formatDateTime(entry.at)}</span>
            {entry.actor ? <span>· {entry.actor}</span> : null}
          </div>
        </div>
        {revertible ? (
          <button
            type="button"
            className="feature-revert"
            disabled={!canManage || busyKey !== null}
            title={`${entry.label} özelliğini ${entry.restore ? 'Açık' : 'Kapalı'} durumuna döndür`}
            onClick={() => void revert(entry)}
          >
            <Icon name="restore" size={13} />
            {entry.newest ? 'Geri al' : 'Döndür'}
            <span className={`feature-revert-state ${entry.restore ? 'on' : 'off'}`}>
              {entry.restore ? 'Açık' : 'Kapalı'}
            </span>
          </button>
        ) : (
          <span
            className="feature-hist-done"
            title={`${entry.label} zaten ${entry.restore ? 'açık' : 'kapalı'} — bu satırda geri alınacak bir şey yok`}
          >
            gerek yok
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Özellik Kontrolü"
        subtitle="Uygulamadaki tüm sekmeler, alt sekmeler, ekranlar ve ana butonlar. Kapattığınız özellik uygulamada anında gizlenir ve devre dışı kalır."
        actions={
          <div className="feature-head-actions">
            <div className="feature-legend">
              <span>
                <strong>{stats.open}</strong> açık
              </span>
              <span>
                <strong>{stats.closed}</strong> kapalı
              </span>
              <span>Toplam {stats.total}</span>
            </div>
            <button
              type="button"
              className={`btn subtle small feature-undo-main ${latestUndo && !latestUndo.restore ? 'to-off' : ''}`}
              disabled={!latestUndo || !canManage || busyKey !== null}
              title={
                latestUndo
                  ? `${latestUndo.label} — ${formatDateTime(latestUndo.at)} değişikliğini geri al ve ${
                      latestUndo.restore ? 'Açık' : 'Kapalı'
                    } yap (Ctrl+Z)`
                  : 'Geri alınacak bir özellik değişikliği yok'
              }
              onClick={() => latestUndo && void revert(latestUndo)}
            >
              <Icon name="restore" size={14} />
              {latestUndo ? (
                <>
                  Geri al: {latestUndo.label}
                  <span className={`feature-revert-state ${latestUndo.restore ? 'on' : 'off'}`}>
                    {latestUndo.restore ? 'Açık' : 'Kapalı'}
                  </span>
                </>
              ) : (
                'Geri alınacak değişiklik yok'
              )}
            </button>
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
          <span className="feature-notice-line">
            {notice}
            {undo ? (
              <button
                type="button"
                className="feature-undo"
                disabled={!canManage || busyKey !== null}
                title={`${undo.label} özelliğini ${undo.previous ? 'açık' : 'kapalı'} hâline geri döndür`}
                onClick={() => void toggle(undo.featureKey, undo.previous)}
              >
                <Icon name="restore" size={13} />
                Geri al
              </button>
            ) : null}
          </span>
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
            title="Canlı Uygulama Simülasyonu"
            subtitle="Yerleşim Stüdyosunda yayınlanmış gerçek düzen. Öğeye dokun, özelliği kapat veya aç."
          >
            <div className="feature-sim-groups">
              {GROUPS.map((group) => (
                <button
                  type="button"
                  key={group.id}
                  className={`feature-group-chip ${selectedGroup.id === group.id && !needle ? 'active' : ''}`}
                  onClick={() => pickGroup(group)}
                >
                  <Icon name={group.icon} size={14} />
                  <span>{group.title}</span>
                  <em>{group.features.length}</em>
                </button>
              ))}
            </div>

            <div className="feature-sim-screens">
              {LAYOUT_SCREENS.map((screen) => (
                <button
                  type="button"
                  key={screen.id}
                  className={`feature-screen-chip ${simScreen === screen.id ? 'active' : ''}`}
                  title={screen.hint}
                  onClick={() => {
                    setPending(null);
                    setSimScreen(screen.id);
                  }}
                >
                  {screen.label}
                  <em>{simRows.filter((row) => row.screen === screen.id).length}</em>
                </button>
              ))}
            </div>

            <div className="feature-phone-wrap">
              <AppSimulator
                doc={simDoc}
                screen={simScreen}
                onPick={touchElement}
                pending={pending}
                onConfirm={confirmPending}
                onCancel={() => setPending(null)}
              />
              <div className="feature-phone-hint">
                <strong>Uygulamanın çizdiği ekran</strong>
                <span>
                  Öğeye ilk dokunuş onu seçer, ikinci dokunuş ya da ekranda beliren onay kartı
                  uygular. Kapalı özellik öğeyi tamamen kaldırır; açınca yerleşimdeki yerine döner.
                  Düzen sabit — sırayı ve konumu <Link to="/designer">Yerleşim Stüdyosu</Link>{' '}
                  değiştirir.
                </span>
                <span>
                  Yanlışlıkla mı kapattın? Alttaki <strong>Son Değişiklikler</strong> listesinden
                  tek tıkla geri al; kısayol <kbd>Ctrl</kbd>+<kbd>Z</kbd>.
                </span>
                {simScreenRows.length === 0 ? (
                  <span>Bu ekranda denetlenen özellik yok; gruptaki diğer öğeler alt menüde.</span>
                ) : (
                  <span>
                    {simScreenRows.filter((row) => row.enabled).length}/{simScreenRows.length} öğe açık
                  </span>
                )}
                {layout.error ? (
                  <span className="warn">Yerleşim okunamadı, uygulamanın varsayılan düzeni çiziliyor.</span>
                ) : null}
                {simHidden.length > 0 ? (
                  <div className="feature-sim-off">
                    <span>Kapalı — dokununca açılır:</span>
                    {simHidden.map((row) => (
                      <button
                        type="button"
                        key={row.elementKey}
                        className="feature-off-chip"
                        title={`${row.featureKey} özelliğini aç`}
                        onClick={() => void toggle(row.featureKey, true)}
                      >
                        {row.label}
                      </button>
                    ))}
                  </div>
                ) : null}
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

      <Card
        title="Son Değişiklikler — Geri Al"
        subtitle="Kapattığın veya açtığın her özellik burada. “Geri al” o andaki önceki değeri uygular; düğmenin yanındaki etiket hangi duruma döneceğini söyler. Kısayol Ctrl + Z."
      >
        {!canAudit ? (
          <Empty
            title="Geçmiş görünmüyor"
            hint="Bu liste denetim kaydını okur; görebilmek için audit.view yetkisi gerekir."
          />
        ) : history.error ? (
          <Empty title="Geçmiş okunamadı" hint={friendlyError(history.error)} />
        ) : historyEntries.length === 0 ? (
          <Empty
            title="Geri alınacak değişiklik yok"
            hint="Liste yalnızca aç/kapa durumu gerçekten değişen işlemleri gösterir. Aramayı temizlemeyi dene."
          />
        ) : (
          <div className="feature-list feature-history">{historyEntries.map(renderHistoryRow)}</div>
        )}
        <div className="feature-footnote">
          <Link to="/audit">Tüm denetim kayıtları</Link> · geri alma da yeni bir kayıt yazar; geçmiş
          silinmez veya değiştirilemez.
        </div>
      </Card>
    </>
  );
}
