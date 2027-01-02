import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { LayoutCanvas } from '../components/LayoutCanvas';
import { Icon } from '../components/icons';
import { Badge, ErrorBox, InfoBanner, Loading, Modal, PageHeader } from '../components/ui';
import { formatDateTime } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import {
  ELEMENT_BY_KEY,
  LAYOUT_ELEMENTS,
  LAYOUT_SCREENS,
  LAYOUT_ZONES,
  SHAPE_LABELS,
  SIZE_LABELS,
  canMoveTo,
  canPlaceIn,
  diffDocs,
  elementLabel,
  flowZones,
  indexDoc,
  parseDoc,
  resetElement,
  reorderInZone,
  resolveElement,
  screenLabel,
  serializeDoc,
  setFloatPosition,
  setPlace,
  setVariant,
  setVisibility,
  transferElement,
  zoneElements,
  zoneLabel,
} from '../lib/layoutCatalog';
import type {
  LayoutDoc,
  LayoutElementDef,
  LayoutScreen,
  LayoutShape,
  LayoutSize,
  ResolvedElement,
} from '../lib/layoutCatalog';

/**
 * Yerleşim Stüdyosu.
 *
 * Solda katalog, ortada canlı simülasyon, sağda denetçi. Her değişiklik önce
 * TASLAĞA yazılır (sunucuda tek satır, otomatik kaydedilir); "Yayınla"
 * dokunulmadıkça uygulamada hiçbir şey değişmez. Yayın anında uygulama
 * Realtime ile görür — cihazda yeniden başlatma gerekmez.
 */

interface LayoutGetResponse {
  draft: unknown;
  draft_updated_at: string | null;
  live: unknown;
  live_version: number;
  live_published_at: string | null;
  dirty: boolean;
}

export function Designer() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('layout.manage');

  const state = useAsyncLayout();
  const { loading, error, reload } = state;

  const [doc, setDoc] = useState<LayoutDoc>({ version: 1, nodes: [] });
  const [live, setLive] = useState<LayoutDoc>({ version: 1, nodes: [] });
  const [liveVersion, setLiveVersion] = useState(0);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [active, setActive] = useState<LayoutScreen>('discover');
  const [mode, setMode] = useState<'edit' | 'use'>('edit');
  const [selected, setSelected] = useState<string | null>(null);
  // Dokunmatik yerleştirme: katalogdaki "yerleştir"e basıldığında öğe buraya
  // alınır; sonraki dokunuş (bölge zemini veya boş alan) onu konuşturur.
  const [armed, setArmed] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [grid, setGrid] = useState(true);
  const [labels, setLabels] = useState(false);
  const [past, setPast] = useState<LayoutDoc[]>([]);
  const [future, setFuture] = useState<LayoutDoc[]>([]);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revertOpen, setRevertOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragHoverScreen, setDragHoverScreen] = useState<LayoutScreen | null>(null);
  const [appToast, setAppToast] = useState<string | null>(null);
  const appToastTimer = useRef<number | null>(null);
  const saved = useRef<string>(JSON.stringify(serializeDoc({ version: 1, nodes: [] })));
  const lastCommit = useRef<{ tag: string; at: number }>({ tag: '', at: 0 });
  const timer = useRef<number | null>(null);

  const showAppToast = useCallback((message: string) => {
    setAppToast(message);
    if (appToastTimer.current !== null) window.clearTimeout(appToastTimer.current);
    appToastTimer.current = window.setTimeout(() => {
      appToastTimer.current = null;
      setAppToast(null);
    }, 1700);
  }, []);

  useEffect(
    () => () => {
      if (appToastTimer.current !== null) window.clearTimeout(appToastTimer.current);
    },
    []
  );

  const switchMode = useCallback((next: 'edit' | 'use') => {
    setMode(next);
    if (next === 'use') {
      setArmed(null);
      setDragKey(null);
      setDragHoverScreen(null);
    } else {
      setAppToast(null);
    }
  }, []);

  const handleDragActive = useCallback((key: string | null) => {
    setDragKey(key);
    if (!key) setDragHoverScreen(null);
  }, []);

  useEffect(() => {
    const data = state.data;
    if (!data) return;
    const nextDraft = parseDoc(data.draft);
    const nextLive = parseDoc(data.live);
    setDoc(nextDraft);
    setLive(nextLive);
    setLiveVersion(data.live_version ?? 0);
    setPublishedAt(data.live_published_at ?? null);
    setPast([]);
    setFuture([]);
    saved.current = JSON.stringify(serializeDoc(nextDraft));
  }, [state.data]);

  const fingerprint = JSON.stringify(serializeDoc(doc));
  const dirty = fingerprint !== saved.current;
  const changes = useMemo(() => diffDocs(live, doc), [live, doc]);

  /** Sürükleme/ok tuğlaları geçmişi boğmasın: aynı etiket kısa sürede tek adımda birikir. */
  const commit = useCallback(
    (next: LayoutDoc, tag = '') => {
      const now = Date.now();
      const coalesce =
        Boolean(tag) && lastCommit.current.tag === tag && now - lastCommit.current.at < 900;
      if (!coalesce) {
        setPast((items) => [...items.slice(-59), doc]);
        setFuture([]);
      }
      lastCommit.current = { tag, at: now };
      setDoc(next);
    },
    [doc]
  );

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture([doc, ...future].slice(0, 60));
    setDoc(previous);
    lastCommit.current = { tag: '', at: 0 };
  }, [past, future, doc]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setPast([...past, doc].slice(-60));
    setFuture(future.slice(1));
    setDoc(next);
    lastCommit.current = { tag: '', at: 0 };
  }, [past, future, doc]);

  // Otomatik taslak kaydı: yayından bağımsız, 1,2 saniyelik birikmeli.
  useEffect(() => {
    if (!canManage || !dirty || saving) return undefined;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void (async () => {
        setSaving(true);
        try {
          await rpc<{ updated_at: string }>('admin_layout_save_draft', { p_doc: serializeDoc(doc) });
          saved.current = JSON.stringify(serializeDoc(doc));
          setActionError(null);
        } catch (caught) {
          setActionError(friendlyError(caught));
        } finally {
          setSaving(false);
        }
      })();
    }, 1200);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [canManage, dirty, doc, saving]);

  async function publish() {
    setPublishing(true);
    setActionError(null);
    try {
      if (dirty) {
        await rpc('admin_layout_save_draft', { p_doc: serializeDoc(doc) });
        saved.current = JSON.stringify(serializeDoc(doc));
      }
      const result = await rpc<{ version: number; published_at: string; doc: unknown }>(
        'admin_layout_publish'
      );
      setLive(parseDoc(result.doc));
      setDoc(parseDoc(result.doc));
      saved.current = JSON.stringify(serializeDoc(parseDoc(result.doc)));
      setLiveVersion(result.version);
      setPublishedAt(result.published_at);
      setConfirmOpen(false);
      setArmed(null);
      setNotice(
        `Yayınlandı (sürüm ${result.version}). Uygulama anında aldı; cihazlarda sayfayı yenilemek gerekmez.`
      );
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setPublishing(false);
    }
  }

  async function revert() {
    setPublishing(true);
    setActionError(null);
    try {
      const result = await rpc<{ doc: unknown }>('admin_layout_revert_draft');
      const back = parseDoc(result.doc);
      // Önceki taslağı geçmişe at: yanlışlıkla çevrilirse "Geri Al" ile dönülebilsin.
      setPast((items) => [...items.slice(-58), doc]);
      setFuture([]);
      setDoc(back);
      saved.current = JSON.stringify(serializeDoc(back));
      setArmed(null);
      setNotice(
        'Taslak, yayındaki haline çevrildi. İstersen "Geri Al" ile önceki taslağına dönebilirsin.'
      );
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setPublishing(false);
      setRevertOpen(false);
    }
  }

  const index = useMemo(() => indexDoc(doc), [doc]);
  const resolved = useMemo(
    () => LAYOUT_ELEMENTS.map((element) => resolveElement(element, index)),
    [index]
  );
  const selectedElement = selected ? resolved.find((item) => item.element.key === selected) ?? null : null;
  const avatarElement = selected === 'profile.avatar' ? resolveElement(ELEMENT_BY_KEY.get('profile.avatar')!, index) : null;
  const target = selectedElement ?? avatarElement;
  const armedElement = armed ? ELEMENT_BY_KEY.get(armed) ?? null : null;
  const draggedElement = dragKey ? ELEMENT_BY_KEY.get(dragKey) ?? null : null;
  const dragSourceScreen = draggedElement ? resolveElement(draggedElement, index).screen : null;

  const needle = search.trim().toLocaleLowerCase('tr-TR');
  const palette = useMemo(() => {
    const groups: { screen: LayoutScreen; zone: string; items: ResolvedElement[] }[] = [];
    for (const screen of LAYOUT_SCREENS) {
      for (const zone of LAYOUT_ZONES[screen.id]) {
        const items = resolved
          .filter((item) => item.element.screen === screen.id && item.element.zone === zone.id)
          .filter((item) => (needle ? matches(item, needle) : true));
        if (items.length) groups.push({ screen: screen.id, zone: zone.id, items });
      }
    }
    const moved = resolved.filter(
      (item) =>
        (item.screen !== item.element.screen || item.place === 'float' || !item.visible) &&
        (needle ? matches(item, needle) : true) &&
        !groups.some((group) => group.items.includes(item))
    );
    if (moved.length) {
      for (const screen of LAYOUT_SCREENS) {
        const items = moved.filter((item) => item.screen === screen.id);
        if (items.length) groups.push({ screen: screen.id, zone: 'moved', items });
      }
      const orphan = moved.filter((item) => !LAYOUT_SCREENS.some((screen) => screen.id === item.screen));
      if (orphan.length) groups.push({ screen: LAYOUT_SCREENS[0].id, zone: 'moved', items: orphan });
    }
    return groups;
  }, [needle, resolved]);

  const hidden = resolved.filter((item) => !item.visible);
  const floating = resolved.filter((item) => item.place === 'float' && item.element.key !== 'profile.avatar');

  // Ok tuşları: seçili serbest öğeyi 1 puan (Shift ile 5) kaydırır.
  useEffect(() => {
    if (!canManage) return undefined;
    const onKey = (event: KeyboardEvent) => {
      const node = document.activeElement;
      if (node && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.tagName === 'SELECT')) {
        return;
      }
      if (event.key === 'Escape') {
        setSelected(null);
        setArmed(null);
        return;
      }
      const combo = event.ctrlKey || event.metaKey;
      if (combo && event.key.toLocaleLowerCase('en-US') === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (combo && event.key.toLocaleLowerCase('en-US') === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (!selected || !event.key.startsWith('Arrow')) return;
      const element = ELEMENT_BY_KEY.get(selected);
      if (!element) return;
      const item = resolveElement(element, index);
      const step = event.shiftKey ? 5 : 1;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      if (!dx && !dy) return;
      if (item.place !== 'float') {
        // Akıştaki bir öğe ok tuşuna basıldığı anda serbest kata geçer;
        // sürüklemeye gerek kalmaz, ince ayar klavyeyle de yapılabilir.
        if (!element.floatable) return;
        event.preventDefault();
        const placed = setPlace(doc, selected, 'float', item.screen);
        const pos = placed.nodes.find((node) => node.key === selected)?.float ?? { x: 24, y: 24 };
        commit(setFloatPosition(placed, selected, pos, item.screen), `nudge:${selected}`);
        return;
      }
      if (!item.node?.float) return;
      event.preventDefault();
      commit(
        setFloatPosition(doc, selected, { x: (item.node.float.x ?? 0) + dx, y: (item.node.float.y ?? 0) + dy }, item.screen),
        `nudge:${selected}`
      );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canManage, commit, doc, index, redo, selected, undo]);

  if (loading && !state.data) return <Loading label="Yerleşim belgesi yükleniyor…" />;
  if (error && !state.data) return <ErrorBox error={friendlyError(error)} onRetry={reload} />;

  function onPaletteDrop(key: string, screen: LayoutScreen, zone: string, position: number) {
    const element = ELEMENT_BY_KEY.get(key);
    if (!element || !canManage) return;
    if (!canMoveTo(element, screen)) {
      setActionError(`${element.labelTr} bu ekrana taşınamıyor.`);
      setArmed(null);
      return;
    }
    if (!canPlaceIn(element, screen, zone)) {
      setActionError(`${element.labelTr} yalnızca kendi bölgesinde çizilebilir.`);
      setArmed(null);
      return;
    }
    const moved = transferElement(doc, key, screen, zone);
    const ordered = zoneElements(moved, screen, zone)
      .map((item) => item.element.key)
      .filter((item) => item !== key);
    ordered.splice(Math.min(position, ordered.length), 0, key);
    setSelected(key);
    setArmed(null);
    commit(reorderInZone(moved, ordered, screen, zone), `drop:${key}`);
  }

  /** Boş alana dokunarak bırakma: öğe serbest pencere olur ve hedef ekrana geçer. */
  function onArmedFloatDrop(key: string, pos: { x: number; y: number }) {
    const element = ELEMENT_BY_KEY.get(key);
    if (!element || !canManage) return;
    setArmed(null);
    if (!element.floatable) {
      setActionError(`${element.labelTr} ekranın sabit bir parçası; serbest kata alınamıyor.`);
      return;
    }
    if (!canMoveTo(element, active)) {
      setActionError(`${element.labelTr} bu ekrana taşınamıyor.`);
      return;
    }
    setSelected(key);
    commit(setFloatPosition(doc, key, pos, active), `drop:${key}`);
  }

  return (
    <>
      <PageHeader
        title="Yerleşim Stüdyosu"
        subtitle="Butonları basılı tutup sürükle, ekran sekmeleri arasında taşı; ince ayar denetçide. Yayınlayana kadar hiçbir şey canlıya çıkmaz."
        actions={
          <div className="ld-actions">
            <span className={`ld-state ${dirty ? 'dirty' : ''}`}>
              <Icon name={dirty ? 'clock' : 'check'} size={14} />
              {saving ? 'Taslak kaydediliyor…' : dirty ? 'Kaydedilmemiş değişiklik' : 'Taslak kayıtlı'}
            </span>
            <Badge tone={liveVersion ? 'green' : 'gray'}>
              Canlı sürüm {liveVersion || '—'}
              {publishedAt ? ` · ${formatDateTime(publishedAt)}` : ''}
            </Badge>
          </div>
        }
      />

      {!canManage && (
        <InfoBanner tone="warning" title="Salt görünüm">
          Düzenlemek ve yayınlamak için <code>layout.manage</code> yetkisi gerekir. Mevcut tasarımı
          inceleyebilirsin.
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner tone="info" title="Canlı">
          {notice}
        </InfoBanner>
      )}
      {actionError && (
        <InfoBanner tone="danger" title="İşlem başarısız">
          {actionError}
        </InfoBanner>
      )}

      <div className="ld-grid">
        <aside className="ld-panel ld-palette">
          <div className="search-box">
            <Icon name="search" size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Öğe, anahtar veya bölge ara…"
              aria-label="Yerleşim öğesi ara"
            />
          </div>

          <p className="ld-tip">
            Simülasyonda öğeyi <strong>basılı tutup sürükle</strong>; tutarken ekran sekmelerine ya da
            alttaki sekmeye götürüp bekle. Masaüstünde satırı telefonun içine <strong>sürükle</strong>;
            telefon/tablette <strong>yerleştir</strong>e basıp hedefe dokun.
          </p>

          {palette.map((group) => (
            <div className="ld-group" key={`${group.screen}-${group.zone}`}>
              <h4>
                {group.zone === 'moved'
                  ? 'Taşınmış / serbest'
                  : `${screenLabel(group.screen)} · ${zoneLabel(group.screen, group.zone)}`}
                <em>{group.items.length}</em>
              </h4>
              {group.items.map((item) => (
                <PaletteRow
                  key={item.element.key}
                  item={item}
                  selected={selected === item.element.key}
                  armed={armed === item.element.key}
                  onSelect={() => {
                    switchMode('edit');
                    setSelected(item.element.key);
                    setActive(item.screen);
                  }}
                  onArm={() => {
                    if (armed === item.element.key) {
                      setArmed(null);
                      return;
                    }
                    switchMode('edit');
                    setArmed(item.element.key);
                    setSelected(item.element.key);
                    setActive(item.screen);
                  }}
                  canManage={canManage}
                  onToggleVisible={() => commit(setVisibility(doc, item.element.key, !item.visible))}
                />
              ))}
            </div>
          ))}

          {palette.length === 0 ? <p className="ld-empty">Eşleşen öğe yok.</p> : null}
        </aside>

        <section className="ld-panel ld-stage">
          <div className="ld-commandbar">
            <div className="ld-mode-switch" role="group" aria-label="Simülasyon kipi">
              <button
                type="button"
                className={mode === 'edit' ? 'on' : ''}
                aria-pressed={mode === 'edit'}
                onClick={() => switchMode('edit')}
              >
                <Icon name="edit" size={14} /> Düzenle
              </button>
              <button
                type="button"
                className={mode === 'use' ? 'on' : ''}
                aria-pressed={mode === 'use'}
                onClick={() => switchMode('use')}
              >
                <Icon name="eye" size={14} /> Canlı Kullan
              </button>
            </div>
            <div className="ld-command-actions">
              <button
                type="button"
                className="btn small ld-cmd"
                onClick={undo}
                disabled={!canManage || past.length === 0}
                title="Son değişikliği geri al (Ctrl+Z)"
              >
                <Icon name="restore" size={15} /> Geri Al
              </button>
              <button
                type="button"
                className="btn small ld-cmd"
                onClick={redo}
                disabled={!canManage || future.length === 0}
                title="Yinele (Ctrl+Y)"
              >
                <Icon name="refresh" size={15} /> İleri
              </button>
              <button
                type="button"
                className="btn small ld-cmd"
                onClick={() => setRevertOpen(true)}
                disabled={!canManage || publishing || changes.length === 0}
                title={
                  changes.length === 0
                    ? 'Taslak zaten yayındaki halinde'
                    : 'Taslağı yayındaki (önceki) haline çevir'
                }
              >
                <Icon name="history" size={15} /> Önceki Haline Çevir
              </button>
              <button
                type="button"
                className="btn small primary ld-cmd"
                onClick={() => setConfirmOpen(true)}
                disabled={!canManage || publishing || changes.length === 0}
                title={changes.length === 0 ? 'Yayınlanacak değişiklik yok' : undefined}
              >
                <Icon name="check" size={15} /> Yayınla ({changes.length})
              </button>
            </div>
          </div>

          <div className="ld-mode-hint" role="status">
            {mode === 'edit' ? (
              <>
                Öğeyi <strong>basılı tutup sürükle</strong>; tutarken üstteki ekran sekmesine ya da
                alttaki sekmeye getirip bekle — ekran değişir, istediğin yere bırak. Kısa dokunuş
                yalnızca seçer.
              </>
            ) : (
              <>
                Canlı kullanım: sekmelere ve butonlara normal uygulamadaki gibi dokunabilirsin.
                Düzenlemek için <strong>Düzenle</strong>&apos;ye geç.
              </>
            )}
          </div>

          <div className="ld-stage-head">
            <div className="seg ld-screen-seg" role="group" aria-label="Düzenlenen ekran">
              {LAYOUT_SCREENS.map((screen) => {
                const isSource = dragSourceScreen === screen.id;
                const droppable = Boolean(
                  draggedElement && !isSource && canMoveTo(draggedElement, screen.id)
                );
                const blocked = Boolean(draggedElement && !droppable && !isSource);
                const hovered = dragHoverScreen === screen.id;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    data-screen-jump={screen.id}
                    className={`seg-item${active === screen.id ? ' active' : ''}${
                      draggedElement
                        ? droppable
                          ? ` drop-ok${hovered ? ' drop-over' : ''}`
                          : blocked
                            ? ' drop-no'
                            : ' drop-source'
                        : ''
                    }`}
                    aria-pressed={active === screen.id}
                    onClick={() => setActive(screen.id)}
                    title={
                      draggedElement
                        ? droppable
                          ? `${screen.label} ekranına bırak`
                          : isSource
                            ? `${screen.label} (taşınan öğenin ekranı)`
                            : `${screen.label} — bu öğe buraya taşınamıyor`
                        : screen.hint
                    }
                  >
                    {screen.label}
                  </button>
                );
              })}
            </div>
            {mode === 'edit' ? (
              <>
                <button
                  type="button"
                  className={`chip ${grid ? 'active' : ''}`}
                  onClick={() => setGrid((value) => !value)}
                  title="Serbest öğeler için 8px hizalama ızgarası"
                >
                  Hizalama ızgarası
                </button>
                <button
                  type="button"
                  className={`chip ${labels ? 'active' : ''}`}
                  onClick={() => setLabels((value) => !value)}
                  title="Bölge adlarını kalıcı göster (kapalıyken yalnızca üzerine gelince görünür)"
                >
                  Bölge adları
                </button>
                {target ? (
                  <button
                    type="button"
                    className="chip ld-jump"
                    onClick={() =>
                      document
                        .getElementById('ld-inspector')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    title="Seçili öğenin ayarlarına in"
                  >
                    <Icon name="settings" size={13} /> Denetçi
                  </button>
                ) : null}
              </>
            ) : null}
            <span className="ld-count">
              {hidden.length} gizli · {floating.length} serbest · {changes.length} değişiklik
            </span>
          </div>

          {armedElement && mode === 'edit' ? (
            <div className="ld-arm" role="status">
              <Icon name="drag" size={15} />
              <span>
                <strong>{armedElement.labelTr}</strong> konacak. Simülasyonda bir <strong>bölgeye</strong>{' '}
                dokun → oraya sıralanır; <strong>boş alana</strong> dokun → serbest pencere olur.
              </span>
              <button type="button" className="btn small ghost" onClick={() => setArmed(null)}>
                <Icon name="close" size={14} /> Vazgeç
              </button>
            </div>
          ) : null}

          <div className="ld-canvas-wrap">
            <LayoutCanvas
              doc={doc}
              active={active}
              selected={selected}
              onSelect={(key) => {
                setSelected(key);
                if (!key) setArmed(null);
              }}
              onCommit={(next) => commit(next)}
              grid={grid && mode === 'edit'}
              labels={labels && mode === 'edit'}
              onPaletteDrop={canManage ? onPaletteDrop : undefined}
              armedKey={canManage ? armed : null}
              onArmedFloat={canManage ? onArmedFloatDrop : undefined}
              mode={mode}
              canEdit={canManage}
              onScreenChange={setActive}
              onDragActive={handleDragActive}
              onDragHoverScreen={setDragHoverScreen}
              onAppAction={(key, label) => showAppToast(`${label} — canlı uygulamada açılır`)}
            />
            {appToast ? (
              <div className="ld-use-toast" role="status">
                {appToast}
              </div>
            ) : null}
          </div>

          <div className="ld-legend">
            <span>
              <strong>Basılı tut & sürükle</strong> — öğe kalkar, ekran sekmelerine götürünce geçiş
              yapar; bırakınca uygulamadaki gibi oturur.
            </span>
            <span>
              <strong>Canlı Kullan</strong> — simülasyonda sekmelere ve butonlara normal uygulamadaki
              gibi dokun.
            </span>
            <span>
              <strong>Geri Al / Önceki Haline Çevir</strong> — son hamleyi geri al ya da taslağı
              yayındaki haline döndür.
            </span>
          </div>
        </section>

        <aside className="ld-panel ld-inspector" id="ld-inspector">
          {target ? (
            <Inspector
              item={target}
              canManage={canManage}
              onRename={(labelTr, labelEn) =>
                commit(setVariant(doc, target.element.key, { labelTr, labelEn }), `rename:${target.element.key}`)
              }
              onToggleVisible={() => commit(setVisibility(doc, target.element.key, !target.visible))}
              onPlace={(place) =>
                commit(
                  place === 'float'
                    ? setPlace(doc, target.element.key, 'float', target.screen)
                    : setPlace(doc, target.element.key, 'flow', target.screen),
                  `place:${target.element.key}`
                )
              }
              onVariant={(patch) => commit(setVariant(doc, target.element.key, patch), `variant:${target.element.key}`)}
              onZone={(screen, zone) => {
                if (!canPlaceIn(target.element, screen, zone)) {
                  setActionError(`${target.element.labelTr} bu bölgede çizilemiyor.`);
                  return;
                }
                commit(transferElement(doc, target.element.key, screen, zone), `zone:${target.element.key}`);
              }}
              onPosition={(x, y) =>
                commit(setFloatPosition(doc, target.element.key, { x, y }, target.screen), `pos:${target.element.key}`)
              }
              onReset={() => {
                commit(resetElement(doc, target.element.key));
                setNotice(`${elementLabel(target.element, target.node)} varsayılan yerine döndü.`);
              }}
            />
          ) : (
            <div className="ld-diff">
              <h4>Yayınlanacak değişiklikler</h4>
              {changes.length === 0 ? (
                <p className="ld-empty">
                  Taslak, yayındaki belgeyle aynı. Simülasyondan bir öğe seçip sürükleyerek, ya da
                  katalogdan <strong>yerleştir</strong>e dokunarak başlayabilirsin.
                </p>
              ) : (
                <ul>
                  {changes.map((row) => (
                    <li key={row.key}>
                      <strong>{row.label}</strong>
                      <span>{row.change}</span>
                      <button type="button" onClick={() => setSelected(row.key)}>
                        bul
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <h4>Yayınlandıktan sonra</h4>
              <p className="ld-note">
                Belge tek satırda tutulur; uygulama önbellekten anında çizer ve Realtime ile yayını
                görür. Akışta hiçbir sorgu çalışmaz, bu yüzden ek maliyet veya ısınma üretmez.
              </p>
            </div>
          )}
        </aside>
      </div>

      <Modal
        open={confirmOpen}
        title="Tasarımı yayınla"
        subtitle={`${changes.length} değişiklik tüm kullanıcılara anında yansır.`}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <button className="btn ghost" onClick={() => setConfirmOpen(false)}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void publish()} disabled={publishing}>
              {publishing ? 'Yayınlanıyor…' : 'Yayınla'}
            </button>
          </>
        }
      >
        <ul className="ld-diff-list">
          {changes.map((row) => (
            <li key={row.key}>
              <strong>{row.label}</strong>
              <span>{row.change}</span>
            </li>
          ))}
        </ul>
        <p className="ld-note">
          Uygulama bu belgeyi <code>app_layout_live</code> üzerinden okur. Sürüm numarası arttığı
          için açık oturumlarda dahi yerleşim tazelenir.
        </p>
      </Modal>

      <Modal
        open={revertOpen}
        title="Önceki haline çevir"
        subtitle="Taslak, yayındaki (canlı) yerleşimle değiştirilecek."
        onClose={() => setRevertOpen(false)}
        footer={
          <>
            <button className="btn ghost" onClick={() => setRevertOpen(false)}>
              Vazgeç
            </button>
            <button className="btn danger" onClick={() => void revert()} disabled={publishing}>
              {publishing ? 'Çevriliyor…' : 'Önceki Haline Çevir'}
            </button>
          </>
        }
      >
        <p className="ld-note">
          Taslaktaki kaydedilmemiş farklar silinir ve taslak canlıdaki son yayınlanmış haline döner.
          Bu işlemden hemen sonra <strong>Geri Al</strong> ile önceki taslağına dönebilirsin.
        </p>
      </Modal>
    </>
  );
}

function PaletteRow({
  item,
  selected,
  armed,
  onSelect,
  onArm,
  canManage,
  onToggleVisible,
}: {
  item: ResolvedElement;
  selected: boolean;
  armed: boolean;
  onSelect: () => void;
  onArm: () => void;
  canManage: boolean;
  onToggleVisible: () => void;
}) {
  const { element } = item;
  return (
    <div
      className={`ld-row${selected ? ' active' : ''}${armed ? ' armed' : ''}${item.visible ? '' : ' off'}`}
      draggable={canManage}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', element.key);
        event.dataTransfer.effectAllowed = 'move';
        onSelect();
      }}
      onClick={onSelect}
      title={element.hint ?? `${screenLabel(element.screen)} · ${zoneLabel(element.screen, element.zone)}`}
    >
      <span className="ld-row-glyph">{element.glyph}</span>
      <span className="ld-row-main">
        <strong>{elementLabel(element, item.node)}</strong>
        <code>{element.key}</code>
      </span>
      {!item.visible ? <Badge tone="gray">gizli</Badge> : null}
      {item.place === 'float' ? <Badge tone="blue">serbest</Badge> : null}
      {item.screen !== element.screen ? <Badge tone="amber">{screenLabel(item.screen)}</Badge> : null}
      {item.shape ? <Badge tone="slate">{SHAPE_LABELS[item.shape]}</Badge> : null}
      <button
        type="button"
        className="ld-arm-btn"
        disabled={!canManage}
        title={armed ? 'Yerleştirmeyi bırak' : 'Seç: sonra simülasyonda yerine dokun'}
        aria-label={`${elementLabel(element, item.node)} öğesini yerleştirmek için seç`}
        aria-pressed={armed}
        onClick={(event) => {
          event.stopPropagation();
          onArm();
        }}
      >
        <Icon name="drag" size={14} />
      </button>
      <button
        type="button"
        className="ld-eye"
        disabled={!canManage}
        title={item.visible ? 'Gizle' : 'Göster'}
        onClick={(event) => {
          event.stopPropagation();
          if (element.hideable === false) return;
          onToggleVisible();
        }}
      >
        <Icon name={item.visible ? 'eye' : 'lock'} size={14} />
      </button>
    </div>
  );
}

function Inspector({
  item,
  canManage,
  onRename,
  onToggleVisible,
  onPlace,
  onVariant,
  onZone,
  onPosition,
  onReset,
}: {
  item: ResolvedElement;
  canManage: boolean;
  onRename: (labelTr: string, labelEn: string) => void;
  onToggleVisible: () => void;
  onPlace: (place: 'flow' | 'float') => void;
  onVariant: (patch: { size?: LayoutSize; shape?: LayoutShape; labelTr?: string; labelEn?: string }) => void;
  onZone: (screen: LayoutScreen, zone: string) => void;
  onPosition: (x: number, y: number) => void;
  onReset: () => void;
}) {
  const { element } = item;
  const [labelTr, setLabelTr] = useState(elementLabel(element, item.node));
  const [labelEn, setLabelEn] = useState(item.node?.labelEn ?? element.labelEn);
  const isFloat = item.place === 'float';

  useEffect(() => {
    setLabelTr(elementLabel(element, item.node));
    setLabelEn(item.node?.labelEn ?? element.labelEn);
    // Seçili öğe veya belge kaydı değiştiğinde alanlar tazelenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [element.key, item.node?.labelTr, item.node?.labelEn]);

  // Yalnızca uygulamanın akış kabı çizdiği bölgeler: Kapak gibi akış hedefi
  // olmayan bir bölgeye alınan öğe uygulamada hiçbir yere çizilmez.
  const zones = flowZones(item.screen).filter((zone) => canPlaceIn(element, item.screen, zone.id));
  const screens = LAYOUT_SCREENS.filter((screen) => canMoveTo(element, screen.id));

  return (
    <div className="ld-insp">
      <div className="ld-insp-head">
        <span className="ld-row-glyph">{element.glyph}</span>
        <div>
          <h4>{elementLabel(element, item.node)}</h4>
          <code>{element.key}</code>
        </div>
      </div>

      {element.hint ? <p className="ld-note">{element.hint}</p> : null}

      <div className="ld-field">
        <span>Yer</span>
        <div className="ld-seg2">
          <button
            type="button"
            className={isFloat ? '' : 'on'}
            disabled={!canManage || element.kind === 'tab'}
            onClick={() => onPlace('flow')}
          >
            Akış (bölge içinde)
          </button>
          <button
            type="button"
            className={isFloat ? 'on' : ''}
            disabled={!canManage || !element.floatable}
            onClick={() => onPlace('float')}
          >
            Serbest
          </button>
        </div>
        {!element.floatable ? <small>Bu öğe akış dışına alınamaz (ekranın sabit parçası).</small> : null}
      </div>

      {!isFloat ? (
        <>
          <label className="ld-field">
            <span>Ekran</span>
            <select
              value={item.screen}
              disabled={!canManage || screens.length === 1}
              onChange={(event) => {
                const screen = event.target.value as LayoutScreen;
                onZone(screen, pickZone(element, item.zone, screen));
              }}
            >
              {screens.map((screen) => (
                <option key={screen.id} value={screen.id}>
                  {screenLabel(screen.id)}
                </option>
              ))}
            </select>
            {screens.length === 1 ? (
              <small>Bu öğe yalnızca {screenLabel(element.screen)} ekranında çizilebilir.</small>
            ) : null}
          </label>

          <label className="ld-field">
            <span>Bölge</span>
            <select
              value={item.zone}
              disabled={!canManage}
              onChange={(event) => onZone(item.screen, event.target.value)}
            >
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label}
                </option>
              ))}
              {!zones.some((zone) => zone.id === item.zone) ? (
                <option value={item.zone}>{zoneLabel(item.screen, item.zone)} — uygulamada çizilmez</option>
              ) : null}
            </select>
          </label>

          <div className="ld-field">
            <span>Sıra</span>
            <div className="ld-order">
              <code>{item.order}</code>
              <span>{zoneLabel(item.screen, item.zone)} içindeki yer</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <label className="ld-field">
            <span>Yatay — {Math.round(item.node?.float?.x ?? 0)}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(item.node?.float?.x ?? 0)}
              disabled={!canManage}
              onChange={(event) => onPosition(Number(event.target.value), item.node?.float?.y ?? 0)}
            />
          </label>
          <label className="ld-field">
            <span>Dikey — {Math.round(item.node?.float?.y ?? 0)}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(item.node?.float?.y ?? 0)}
              disabled={!canManage}
              onChange={(event) => onPosition(item.node?.float?.x ?? 0, Number(event.target.value))}
            />
          </label>
          <p className="ld-note">Ok tuşlarıyla 1 puan, Shift ile 5 puan kaydır. Izgara 8px'e yapışır.</p>
        </>
      )}

      <div className="ld-field">
        <span>Türkçe ad</span>
        <input
          value={labelTr}
          disabled={!canManage || !element.renamable}
          onChange={(event) => {
            const value = event.target.value.slice(0, 40);
            setLabelTr(value);
            onRename(value, labelEn);
          }}
          placeholder={element.labelTr}
        />
        {!element.renamable ? (
          <small>Bu öğenin ekran üzerinde yazan bir etiketi yok; ad, ekran okuyucu etiketi olur.</small>
        ) : null}
      </div>

      <div className="ld-field">
        <span>İngilizce ad</span>
        <input
          value={labelEn}
          disabled={!canManage || !element.renamable}
          onChange={(event) => {
            const value = event.target.value.slice(0, 40);
            setLabelEn(value);
            onVariant({ labelEn: value });
          }}
          placeholder={element.labelEn}
        />
      </div>

      {element.sizes?.length ? (
        <label className="ld-field">
          <span>Boyut</span>
          <select
            value={item.size ?? ''}
            disabled={!canManage}
            onChange={(event) => onVariant({ size: (event.target.value || undefined) as LayoutSize | undefined })}
          >
            <option value="">Varsayılan</option>
            {element.sizes.map((size) => (
              <option key={size} value={size}>
                {SIZE_LABELS[size]}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {element.shapes?.length ? (
        <label className="ld-field">
          <span>Şekil</span>
          <select
            value={item.shape ?? ''}
            disabled={!canManage}
            onChange={(event) => onVariant({ shape: (event.target.value || undefined) as LayoutShape | undefined })}
          >
            <option value="">Varsayılan</option>
            {element.shapes.map((shape) => (
              <option key={shape} value={shape}>
                {SHAPE_LABELS[shape]}
              </option>
            ))}
          </select>
          {element.kind === 'banner' || element.kind === 'strip' || element.kind === 'card' ? (
            <small>Pencere/karo seçilince geniş banner dar bir karta dönüşür; ölçü otomatik optimize edilir.</small>
          ) : null}
        </label>
      ) : null}

      <div className="ld-insp-foot">
        <button
          type="button"
          className="btn small ghost"
          disabled={!canManage || element.hideable === false}
          onClick={onToggleVisible}
        >
          <Icon name={item.visible ? 'eye' : 'lock'} size={14} />
          {item.visible ? 'Gizle' : 'Göster'}
        </button>
        <button type="button" className="btn small ghost" disabled={!canManage} onClick={onReset}>
          <Icon name="restore" size={14} /> Varsayılana dön
        </button>
      </div>
    </div>
  );
}

/**
 * Ekran değişiminde düşülecek bölge.
 *
 * Önce aynı bölge adı hedef ekranda varsa onu korur (ör. profil bölge
 * şeridi), yoksa uygulama tarafının hedef bölgesini, o da yoksa hedef
 * ekranın ilk bölgesini kullanır.
 */
function pickZone(element: LayoutElementDef, currentZone: string, screen: LayoutScreen): string {
  const zones = flowZones(screen).filter((zone) => canPlaceIn(element, screen, zone.id));
  if (zones.some((zone) => zone.id === currentZone)) return currentZone;
  if (element.moveToZone && zones.some((zone) => zone.id === element.moveToZone)) {
    return element.moveToZone;
  }
  if (element.zone && zones.some((zone) => zone.id === element.zone)) return element.zone;
  return zones[0]?.id ?? currentZone;
}

function matches(item: ResolvedElement, needle: string): boolean {
  const { element } = item;
  return (
    element.key.toLowerCase().includes(needle) ||
    element.labelTr.toLocaleLowerCase('tr-TR').includes(needle) ||
    element.labelEn.toLocaleLowerCase('tr-TR').includes(needle) ||
    zoneLabel(element.screen, element.zone).toLocaleLowerCase('tr-TR').includes(needle)
  );
}

function useAsyncLayout() {
  const [data, setData] = useState<LayoutGetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    rpc<LayoutGetResponse>('admin_layout_get')
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((caught) => {
        if (alive) setError(caught);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonce]);

  return { data, loading, error, reload: () => setNonce((value) => value + 1) };
}
