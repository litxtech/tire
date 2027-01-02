import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AVATAR_KEY,
  AppDevice,
  AppFeed,
  AppPaint,
  AppStatusBar,
  appLabel,
} from './appPaint';
import {
  ELEMENT_BY_KEY,
  LAYOUT_ZONES,
  SNAP_PX,
  canMoveTo,
  canPlaceIn,
  floatBox,
  floatElements,
  flowBasis,
  flowZones,
  indexDoc,
  reorderInZone,
  resolveElement,
  setFloatPosition,
  setPlace,
  transferElement,
  zoneElements,
} from '../lib/layoutCatalog';
import type {
  LayoutDoc,
  LayoutElementDef,
  LayoutScreen,
  ResolvedElement,
} from '../lib/layoutCatalog';

/**
 * Yerleşim Stüdyosunun canlı simülasyonu.
 *
 * Kanvas, uygulamanın çizdiğinin aynısıdır: Özellik Kontrolündeki gerçekçi
 * telefonla aynı boya katmanı (AppPaint) kullanılır, sürükleme yalnızca şeffaf
 * bir kabuktur. Yönetici bu yüzden "şema" ile "uygulama" arasında çeviri yapmaz
 * — ekranda gördüğü, kullanıcının göreceğidir.
 *
 * Etkileşim gerçek uygulama gibidir:
 *  - Kısa dokunuş seçer (dokunur dokunmaz taşımaz).
 *  - Basılı tutunca öğe kalkar, parmağı/imleci takip eder; bırakınca yerine
 *    oturur. Akış bölgelerindeki komşular yumuşak bir FLIP animasyonuyla
 *    açılır/kapanır; serbest katmanda öğe 8px ızgaraya yapışarak kayar.
 *  - Tutarken üstteki ekran sekmelerine ya da alttaki uygulama sekmelerine
 *    getirip kısa bir süre bekleyince ekran değişir; böylece öğe sekmeler arası
 *    taşınabilir. Sekmenin üstüne bırakmak hedef ekranın varsayılan bölgesine
 *    taşır.
 *  - "Canlı Kullan" kipinde düzenleme kaplamaları kapanır; sekmeler ve
 *    butonlar normal uygulamadaki gibi dokunmaya cevap verir.
 *
 * Bölge adları ve boş bölge davetleri varsayılan olarak yalnızca imleç üzerine
 * gelince, sürükleme sırasında veya "yerleştir" beklerken görünür; "Bölge
 * adları" düğmesi hepsini kalıcı açar.
 */

export type LayoutCanvasMode = 'edit' | 'use';

interface PressState {
  key: string;
  resolved: ResolvedElement;
  pointerId: number;
  start: { x: number; y: number };
  grab: { dx: number; dy: number };
  rect: { left: number; top: number; width: number; height: number };
}

interface DragState {
  key: string;
  mode: 'flow' | 'float';
  pointerId: number;
  grab: { dx: number; dy: number };
  start: { x: number; y: number };
  sourceScreen: LayoutScreen;
  /** Basılı tutma eşiği aşıldı mı? (kısa dokunuştan ayrım) */
  moved: boolean;
  /** Tutulduktan sonra parmak/imleç kayda değer biçimde hareket etti mi? */
  traveled: boolean;
  over: { screen: LayoutScreen; zone: string; index: number } | null;
}

interface GhostState {
  resolved: ResolvedElement;
  width: number;
  grabX: number;
  grabY: number;
  activeTab: string;
}

export interface LayoutCanvasProps {
  doc: LayoutDoc;
  active: LayoutScreen;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onCommit: (doc: LayoutDoc) => void;
  grid: boolean;
  /** Bölge adlarını kalıcı göster (varsayılan: yalnız etkileşimde). */
  labels?: boolean;
  /** Palette'den (soldaki listeden) bölgeye bırakma. */
  onPaletteDrop?: (key: string, screen: LayoutScreen, zone: string, index: number) => void;
  /**
   * Dokunmatik yerleştirme: katalogda "yerleştir"e basılmış anahtar. Telefon ve
   * tablette HTML5 sürükleme çalışmadığı için aynı işi iki dokunuş yapar:
   * önce satır, sonra hedef bölge.
   */
  armedKey?: string | null;
  /** Serbest katmana dokunarak bırakma: kapsayıcıya göre yüzde üst-sol konum. */
  onArmedFloat?: (key: string, pos: { x: number; y: number }) => void;
  /** edit: basılı tut → taşı. use: normal uygulama gibi dokun. */
  mode?: LayoutCanvasMode;
  /** Yetki / salt görünüm: false iken düzenleme hareketleri başlamaz. */
  canEdit?: boolean;
  /** Sürükleme sırasında ekran değişimi (üst sekmeler / alt menü). */
  onScreenChange?: (screen: LayoutScreen) => void;
  /** Tutulan öğe değişince haber ver (üst sekmelerde hedef vurgusu için). */
  onDragActive?: (key: string | null) => void;
  /** Sürüklerken üzerinde beklenen hedef ekran. */
  onDragHoverScreen?: (screen: LayoutScreen | null) => void;
  /** Canlı kullanım kipinde önizlemesi olmayan bir butona dokunuldu. */
  onAppAction?: (key: string, label: string) => void;
}

const HOLD_MS = 320;
const CANCEL_MOVE_PX = 8;
const TRAVEL_PX = 4;
const DWELL_MS = 320;
const AXIS_PAD = 4;

export function LayoutCanvas({
  doc,
  active,
  selected,
  onSelect,
  onCommit,
  grid,
  labels = false,
  onPaletteDrop,
  armedKey,
  onArmedFloat,
  mode = 'edit',
  canEdit = true,
  onScreenChange,
  onDragActive,
  onDragHoverScreen,
  onAppAction,
}: LayoutCanvasProps) {
  const [pressingKey, setPressingKey] = useState<string | null>(null);
  const pressRef = useRef<PressState | null>(null);
  const pressTimerRef = useRef<number | null>(null);

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [draft, setDraft] = useState<LayoutDoc | null>(null);
  const draftRef = useRef<LayoutDoc | null>(null);
  const view = draft ?? doc;

  const frameRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pointRef = useRef<{ x: number; y: number } | null>(null);

  const [ghost, setGhost] = useState<GhostState | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const ghostStateRef = useRef<GhostState | null>(null);
  const ghostDropTimerRef = useRef<number | null>(null);
  const [ghostDropping, setGhostDropping] = useState(false);

  const hoverScreenRef = useRef<LayoutScreen | null>(null);
  const screenTimerRef = useRef<number | null>(null);

  const [paletteOver, setPaletteOver] = useState<{
    screen: LayoutScreen;
    zone: string;
    index: number;
  } | null>(null);

  const prevRectsRef = useRef<Map<string, { rect: DOMRect; el: HTMLElement }> | null>(null);
  const prevActiveRef = useRef<LayoutScreen>(active);

  /** Olay dinleyicileri yeniden bağlanmasın diye güncel değerler tek ref'te. */
  const latestRef = useRef({
    doc,
    active,
    mode,
    labels,
    canEdit,
    onSelect,
    onCommit,
    onScreenChange,
    onDragActive,
    onDragHoverScreen,
    onAppAction,
  });
  latestRef.current = {
    doc,
    active,
    mode,
    labels,
    canEdit,
    onSelect,
    onCommit,
    onScreenChange,
    onDragActive,
    onDragHoverScreen,
    onAppAction,
  };

  const activeTab = active === 'profile' ? 'tab.profile' : 'tab.discover';
  const arming = Boolean(armedKey && onPaletteDrop) && mode === 'edit';

  const captureRects = useCallback(() => {
    const map = new Map<string, { rect: DOMRect; el: HTMLElement }>();
    frameRef.current?.querySelectorAll<HTMLElement>('.lc-screen [data-key]').forEach((el) => {
      const key = el.dataset.key;
      if (key) map.set(key, { rect: el.getBoundingClientRect(), el });
    });
    return map;
  }, []);

  const clearGhostDrop = useCallback(() => {
    if (ghostDropTimerRef.current !== null) {
      window.clearTimeout(ghostDropTimerRef.current);
      ghostDropTimerRef.current = null;
    }
    ghostStateRef.current = null;
    setGhostDropping(false);
    setGhost(null);
  }, []);

  const dropGhost = useCallback(() => {
    if (ghostDropTimerRef.current !== null) {
      window.clearTimeout(ghostDropTimerRef.current);
      ghostDropTimerRef.current = null;
    }
    if (!ghostStateRef.current) {
      setGhost(null);
      return;
    }
    // Hayaleti bırakma noktasında kısa bir "oturma" animasyonuyla söndür.
    ghostStateRef.current = null;
    setGhostDropping(true);
    ghostDropTimerRef.current = window.setTimeout(() => {
      ghostDropTimerRef.current = null;
      setGhost(null);
      setGhostDropping(false);
    }, 170);
  }, []);

  const updateGhostTransform = useCallback((x: number, y: number) => {
    const g = ghostStateRef.current;
    const el = ghostRef.current;
    if (!g || !el) return;
    el.style.transform = `translate3d(${x - g.grabX}px, ${y - g.grabY}px, 0)`;
  }, []);

  const clearPress = useCallback((select = false) => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    const state = pressRef.current;
    pressRef.current = null;
    setPressingKey(null);
    if (select && state) latestRef.current.onSelect(state.key);
  }, []);

  const clearScreenHover = useCallback(() => {
    if (screenTimerRef.current !== null) {
      window.clearTimeout(screenTimerRef.current);
      screenTimerRef.current = null;
    }
    if (hoverScreenRef.current !== null) {
      hoverScreenRef.current = null;
      latestRef.current.onDragHoverScreen?.(null);
    }
  }, []);

  const requestScreenHover = useCallback((screen: LayoutScreen) => {
    if (hoverScreenRef.current === screen) return;
    if (screenTimerRef.current !== null) {
      window.clearTimeout(screenTimerRef.current);
      screenTimerRef.current = null;
    }
    hoverScreenRef.current = screen;
    latestRef.current.onDragHoverScreen?.(screen);
    screenTimerRef.current = window.setTimeout(() => {
      screenTimerRef.current = null;
      if (!dragRef.current || hoverScreenRef.current !== screen) return;
      hoverScreenRef.current = null;
      latestRef.current.onDragHoverScreen?.(null);
      latestRef.current.onScreenChange?.(screen);
    }, DWELL_MS);
  }, []);

  /** Basılı tutma süresi dolunca: öğeyi kaldır, sürüklemeyi başlat. */
  const activateHold = useCallback(() => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    const state = pressRef.current;
    if (!state) return;
    pressRef.current = null;
    setPressingKey(null);

    const live = latestRef.current;
    live.onSelect(state.key);
    const dragMode: DragState['mode'] =
      state.key === AVATAR_KEY ? 'float' : state.resolved.place;
    const next: DragState = {
      key: state.key,
      mode: dragMode,
      pointerId: state.pointerId,
      grab: state.grab,
      start: state.start,
      sourceScreen: state.resolved.screen,
      moved: true,
      traveled: false,
      over: null,
    };
    dragRef.current = next;
    setDrag(next);
    pointRef.current = state.start;
    draftRef.current = null;
    setDraft(null);
    prevRectsRef.current = captureRects();
    prevActiveRef.current = live.active;
    live.onDragActive?.(state.key);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
    if (dragMode === 'flow') {
      const g: GhostState = {
        resolved: state.resolved,
        width: state.rect.width,
        grabX: state.grab.dx,
        grabY: state.grab.dy,
        activeTab: live.active === 'profile' ? 'tab.profile' : 'tab.discover',
      };
      ghostStateRef.current = g;
      setGhostDropping(false);
      setGhost(g);
    }
  }, [captureRects]);

  const beginPress = useCallback(
    (event: ReactPointerEvent<HTMLElement>, resolved: ResolvedElement) => {
      const live = latestRef.current;
      if (live.mode !== 'edit' || !live.canEdit) return;
      if (event.button !== 0 || event.isPrimary === false) return;
      event.stopPropagation();
      if (dragRef.current || pressRef.current) return;
      event.preventDefault();
      clearGhostDrop();
      clearScreenHover();
      clearPress(false);
      const rect = event.currentTarget.getBoundingClientRect();
      pressRef.current = {
        key: resolved.element.key,
        resolved,
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        grab: { dx: event.clientX - rect.left, dy: event.clientY - rect.top },
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      };
      setPressingKey(resolved.element.key);
    },
    [clearGhostDrop, clearPress, clearScreenHover]
  );

  // Kısa dokunuş / basılı tutma ayrımı. Parmak 8px'ten fazla kayarsa tutma
  // iptal olur; öğe taşınmaz. Kısa dokunuş bırakıldığında yalnızca seçer.
  useEffect(() => {
    if (!pressingKey) return undefined;
    const state = pressRef.current;
    if (!state) return undefined;
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      activateHold();
    }, HOLD_MS);

    const onMove = (event: PointerEvent) => {
      const live = pressRef.current;
      if (!live || event.pointerId !== live.pointerId) return;
      if (Math.hypot(event.clientX - live.start.x, event.clientY - live.start.y) > CANCEL_MOVE_PX) {
        clearPress(false);
      }
    };
    const onUp = (event: PointerEvent) => {
      const live = pressRef.current;
      if (!live || event.pointerId !== live.pointerId) return;
      clearPress(true);
    };
    const onCancel = (event: PointerEvent) => {
      const live = pressRef.current;
      if (!live || event.pointerId !== live.pointerId) return;
      clearPress(false);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
        pressTimerRef.current = null;
      }
    };
  }, [pressingKey, activateHold, clearPress]);

  /** Sürükleme hedefini: imlecin altındaki bölge kutusunu bulur. */
  const flowTarget = useCallback(
    (x: number, y: number): { screen: LayoutScreen; zone: string; index: number } | null => {
      const node = document.elementFromPoint(x, y);
      const zone = node?.closest<HTMLElement>('[data-zone]');
      if (!zone) return null;
      const screen = zone.dataset.screen as LayoutScreen | undefined;
      const zoneId = zone.dataset.zone;
      if (!screen || !zoneId) return null;
      const axis = zone.dataset.axis === 'column' ? 'y' : 'x';
      const children = Array.from(zone.querySelectorAll<HTMLElement>('.lc-slot > [data-key]'));
      let index = children.length;
      for (let i = 0; i < children.length; i += 1) {
        const rect = children[i].getBoundingClientRect();
        const mid = axis === 'y' ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
        if ((axis === 'y' ? y : x) < mid + AXIS_PAD) {
          index = i;
          break;
        }
      }
      return { screen, zone: zoneId, index };
    },
    []
  );

  const applyFloat = useCallback(
    (
      base: LayoutDoc,
      key: string,
      x: number,
      y: number,
      grab: { dx: number; dy: number },
      screen: LayoutScreen
    ) => {
      const hostScreen = key === AVATAR_KEY ? 'avatar' : screen;
      const host = frameRef.current?.querySelector<HTMLElement>(
        `[data-floathost="${hostScreen}"]`
      );
      const rect = host?.getBoundingClientRect();
      if (!rect || !rect.width) return base;
      const leftPx = snap(x - rect.left - grab.dx);
      const topPx = snap(y - rect.top - grab.dy);
      return setFloatPosition(
        base,
        key,
        { x: (leftPx / rect.width) * 100, y: (topPx / rect.height) * 100 },
        screen
      );
    },
    []
  );

  /**
   * Sürüklenen öğenin altındaki ekran hedefi: üstteki ekran sekmeleri ya da
   * (sekme öğesi değilse) alttaki uygulama sekmesi. Alttaki sekmeye geçiş
   * gerçek uygulamadaki "sekmeden sekmeye taşıma" hissini verir.
   */
  const screenJumpAt = useCallback(
    (x: number, y: number, moving?: LayoutElementDef | null): LayoutScreen | null => {
      const node = document.elementFromPoint(x, y);
      if (!node) return null;
      const top = node.closest<HTMLElement>('[data-screen-jump]');
      const topScreen = top?.dataset.screenJump as LayoutScreen | undefined;
      if (topScreen) return topScreen;

      if (!moving || moving.screen === 'tabs' || moving.kind === 'tab') return null;
      const barItem = node.closest<HTMLElement>('.lc-tabbar [data-key]');
      const key = barItem?.dataset.key;
      if (key === 'tab.profile') return 'profile';
      if (key === 'tab.discover' || key === 'discover.tab_feed') return 'discover';
      return null;
    },
    []
  );

  // Sürükleme: hayalet/imleç takibi, bölge yeniden sıralama, ekran değiştirme.
  const dragOpen = Boolean(drag);
  useEffect(() => {
    if (!dragOpen) return undefined;

    const endDrag = (event: PointerEvent, cancelled: boolean) => {
      const state = dragRef.current;
      if (!state || event.pointerId !== state.pointerId) return;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      clearScreenHover();

      const point = { x: event.clientX, y: event.clientY };
      const latest = latestRef.current;
      const element = ELEMENT_BY_KEY.get(state.key);
      const base = draftRef.current ?? latest.doc;
      let next = base;
      let commit = false;
      let nextScreen: LayoutScreen | null = null;
      let handled = false;

      const jump = cancelled ? null : screenJumpAt(point.x, point.y, element);
      if (jump) {
        handled = true;
        if (element && canMoveTo(element, jump) && jump !== state.sourceScreen) {
          // Sekmenin üstüne bırakma: canlı belgeden temiz biçimde hedef ekranın
          // varsayılan bölgesine taşı. Önceki deneme sıralaması kalmasın.
          next = moveElementToScreen(latest.doc, state.key, element, jump, state.mode);
          commit = true;
          nextScreen = jump;
        } else {
          // Kendi ekranının sekmesi ya da izin verilmeyen bir hedef: vazgeç.
          next = latest.doc;
        }
      }

      if (!handled && !cancelled) {
        if (state.mode === 'flow') {
          if (!state.over && state.traveled && element?.floatable) {
            // Bölge dışına bırakıldı: öğe serbest katmana düşer ve şekli hemen
            // pencere olur — kullanıcının "banner'ı pencere alanına atınca
            // otomatik pencere olur" dediği davranış budur.
            next = setPlace(base, state.key, 'float', latest.active);
            next = applyFloat(next, state.key, point.x, point.y, state.grab, latest.active);
            commit = true;
          } else if (draftRef.current) {
            commit = true;
          }
        } else if (draftRef.current) {
          commit = true;
        }
      }

      if (commit && !cancelled && JSON.stringify(next) !== JSON.stringify(latest.doc)) {
        latest.onCommit(next);
      }
      if (nextScreen) latest.onScreenChange?.(nextScreen);

      dragRef.current = null;
      draftRef.current = null;
      pointRef.current = null;
      prevRectsRef.current = null;
      setDrag(null);
      setDraft(null);
      latest.onDragActive?.(null);
      latest.onDragHoverScreen?.(null);

      if (state.mode === 'flow' && !cancelled) dropGhost();
      else clearGhostDrop();
    };

    const onMove = (event: PointerEvent) => {
      const state = dragRef.current;
      if (!state || event.pointerId !== state.pointerId) return;
      pointRef.current = { x: event.clientX, y: event.clientY };

      if (!state.traveled) {
        const distance = Math.hypot(event.clientX - state.start.x, event.clientY - state.start.y);
        if (distance > TRAVEL_PX) {
          const traveled = { ...state, traveled: true };
          dragRef.current = traveled;
        }
      }

      if (state.mode === 'flow') updateGhostTransform(event.clientX, event.clientY);
      if (rafRef.current !== null) return;

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const live = dragRef.current;
        const point = pointRef.current;
        if (!live || !point) return;
        const latest = latestRef.current;
        updateGhostTransform(point.x, point.y);
        const moving = ELEMENT_BY_KEY.get(live.key);
        const jumpScreen = screenJumpAt(point.x, point.y, moving);

        if (jumpScreen) {
          if (moving && canMoveTo(moving, jumpScreen) && jumpScreen !== latest.active) {
            requestScreenHover(jumpScreen);
          } else {
            clearScreenHover();
          }
          return;
        }
        clearScreenHover();

        const base = draftRef.current ?? latest.doc;
        let next = base;

        if (live.mode === 'float') {
          next = applyFloat(base, live.key, point.x, point.y, live.grab, latest.active);
        } else {
          const target = flowTarget(point.x, point.y);
          const allowed = Boolean(
            target && (!moving || canPlaceIn(moving, target.screen, target.zone))
          );
          if (!target || !allowed) {
            if (live.over !== null) {
              const cleared = { ...live, over: null };
              dragRef.current = cleared;
              setDrag(cleared);
            }
            return;
          }
          const previous = live.over;
          if (
            previous &&
            previous.screen === target.screen &&
            previous.zone === target.zone &&
            previous.index === target.index
          ) {
            return;
          }
          const ordered = zoneOrder(base, target.screen, target.zone, live.key);
          ordered.splice(Math.min(target.index, ordered.length), 0, live.key);
          next = reorderInZone(base, ordered, target.screen, target.zone);
          const stamped = { ...live, over: target };
          dragRef.current = stamped;
          setDrag(stamped);
        }

        if (next !== base) {
          draftRef.current = next;
          setDraft(next);
        }
      });
    };

    const onUp = (event: PointerEvent) => endDrag(event, false);
    const onCancel = (event: PointerEvent) => endDrag(event, true);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [
    dragOpen,
    applyFloat,
    clearGhostDrop,
    clearScreenHover,
    dropGhost,
    flowTarget,
    requestScreenHover,
    screenJumpAt,
    updateGhostTransform,
  ]);

  // Akış sırası değiştiğinde komşu öğeler eski konumlarından yeni yerlerine
  // yumuşakça kayar (gerçek uygulamadaki liste animasyonu hissi).
  useLayoutEffect(() => {
    const liveDrag = dragRef.current;
    if (!liveDrag || liveDrag.mode !== 'flow') {
      prevRectsRef.current = null;
      prevActiveRef.current = active;
      return;
    }
    const current = captureRects();
    const previous = prevRectsRef.current;
    if (previous && prevActiveRef.current === active) {
      current.forEach(({ rect, el }, key) => {
        if (key === liveDrag.key) return;
        if (!el.classList.contains('lc-el')) return;
        const before = previous.get(key)?.rect;
        if (!before) return;
        const dx = before.left - rect.left;
        const dy = before.top - rect.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        if (typeof el.animate !== 'function') return;
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 190, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
        );
      });
    }
    prevRectsRef.current = current;
    prevActiveRef.current = active;
  }, [view, active, captureRects]);

  useLayoutEffect(() => {
    if (!ghost) return;
    ghostStateRef.current = ghost;
    const point = pointRef.current;
    if (point) updateGhostTransform(point.x, point.y);
  }, [ghost, updateGhostTransform]);

  useEffect(
    () => () => {
      if (pressTimerRef.current !== null) window.clearTimeout(pressTimerRef.current);
      if (screenTimerRef.current !== null) window.clearTimeout(screenTimerRef.current);
      if (ghostDropTimerRef.current !== null) window.clearTimeout(ghostDropTimerRef.current);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    },
    []
  );

  /** Canlı kullanım: sekme öğeleri gerçek ekran değiştirir, diğerleri bildirir. */
  const navigateTab = useCallback((key: string) => {
    const latest = latestRef.current;
    const target = tabScreenFor(key);
    if (target) {
      if (target !== latest.active) latest.onScreenChange?.(target);
      return;
    }
    if (latest.mode !== 'use') return;
    const element = ELEMENT_BY_KEY.get(key);
    if (!element) return;
    const resolved = resolveElement(element, indexDoc(latest.doc));
    latest.onAppAction?.(key, appLabel(resolved));
  }, []);

  const handleUseClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const latest = latestRef.current;
      if (latest.mode !== 'use') return;
      const target = event.target as HTMLElement | null;
      const node = target?.closest<HTMLElement>('[data-key]');
      const key = node?.dataset.key;
      if (!key) return;
      navigateTab(key);
    },
    [navigateTab]
  );

  /**
   * Boş alana dokunma = serbest pencere. Sürükleyip bölge dışına bırakmanın
   * dokunmatik karşılığı; konum kutunun ortalanmasıyla bulunur. Olay pointerdown
   * ile alınır: sürüklemeye başlayan parmak bölgeyi taramaya devam etmesin.
   */
  function armedFloatAt(event: ReactPointerEvent<HTMLElement>) {
    if (!arming || !armedKey || !onArmedFloat || latestRef.current.mode !== 'edit') return;
    const host = frameRef.current?.querySelector<HTMLElement>(`[data-floathost="${active}"]`);
    const rect = host?.getBoundingClientRect();
    const element = ELEMENT_BY_KEY.get(armedKey);
    if (!rect || !rect.width || !element) return;
    event.stopPropagation();
    const resolved = resolveElement(element, indexDoc(view));
    const box = floatBox(element, resolved.shape, resolved.size);
    onArmedFloat(armedKey, {
      x: ((event.clientX - rect.left) / rect.width) * 100 - box.w / 2,
      y: ((event.clientY - rect.top) / rect.height) * 100 - box.h / 2,
    });
  }

  const floats = floatElements(view, active).filter(
    (resolved) => resolved.element.key !== AVATAR_KEY
  );

  function renderFlowItem(resolved: ResolvedElement, editable = true) {
    const key = resolved.element.key;
    const isPlaceholder = drag?.key === key && drag.mode === 'flow';
    const isPressing = pressingKey === key;
    const canDrag = mode === 'edit' && editable && canEdit;
    const ghostTab = mode === 'edit' && !editable;
    const basis = flowBasis(resolved.shape, resolved.size);
    const label = appLabel(resolved);
    return (
      <div
        key={key}
        data-key={key}
        className={`lc-el lc-kind-${resolved.element.kind}${
          resolved.shape ? ` is-${resolved.shape}` : ''
        }${selected === key && mode === 'edit' ? ' is-sel' : ''}${
          isPlaceholder ? ' is-placeholder' : ''
        }${isPressing ? ' is-pressing' : ''}`}
        style={basis ? { width: `${basis}%` } : undefined}
        onPointerDown={canDrag ? (event) => beginPress(event, resolved) : undefined}
        onClick={
          ghostTab
            ? (event) => {
                event.stopPropagation();
                navigateTab(key);
              }
            : undefined
        }
        title={
          mode === 'use'
            ? `${label} — dokun`
            : canDrag
              ? `${label} — basılı tut, sürükle`
              : label
        }
      >
        <AppPaint
          resolved={resolved}
          activeTab={activeTab}
          labels={labels && mode === 'edit'}
        />
      </div>
    );
  }

  function renderZone(screen: LayoutScreen, zoneId: string, extra = '') {
    const zone = LAYOUT_ZONES[screen].find((item) => item.id === zoneId);
    if (!zone) return null;
    const items = zoneElements(view, screen, zoneId);
    const editing = screen === active;
    const editable = editing && mode === 'edit';
    const isOver =
      mode === 'edit' &&
      editing &&
      Boolean(drag?.moved && drag.over?.screen === screen && drag.over.zone === zoneId);
    const isPaletteOver =
      mode === 'edit' && editing && paletteOver?.screen === screen && paletteOver.zone === zoneId;
    const armedElement = armedKey ? ELEMENT_BY_KEY.get(armedKey) : undefined;
    const isArm =
      mode === 'edit' &&
      editing &&
      arming &&
      screen === active &&
      (!armedElement || canPlaceIn(armedElement, screen, zoneId));
    const isEmpty = mode === 'edit' && editing && items.length === 0;

    return (
      <div
        className={`lc-zone ${extra}${editing ? ' editable' : ' ghost'}${
          isOver || isPaletteOver ? ' is-over' : ''
        }${isArm ? ' is-arm' : ''}${isEmpty ? ' is-empty' : ''}${labels ? ' show-tags' : ''}`}
        data-zone={zoneId}
        data-screen={screen}
        data-axis={zone.axis}
        title={
          mode === 'use'
            ? zone.label
            : editing
              ? `${zone.label} — ${zone.hint}`
              : `${zone.label} (bu ekran düzenlenmiyor)`
        }
        onPointerDown={
          isArm
            ? (event) => {
                // Bölge zeminine dokunmak, seçili katalog öğesini buraya koyar.
                // Öğelerin üstüne dokunuş (beginPress) yayılmayı kestiği için
                // burada yalnız boş bölge alanı kalır; sürükleme davranışı bozulmaz.
                event.stopPropagation();
                const hit = flowTarget(event.clientX, event.clientY);
                onPaletteDrop?.(
                  armedKey as string,
                  hit?.screen ?? screen,
                  hit?.zone ?? zoneId,
                  hit?.index ?? items.length
                );
              }
            : undefined
        }
        onDragOver={(event) => {
          if (!editable || !onPaletteDrop) return;
          event.preventDefault();
          const target = flowTarget(event.clientX, event.clientY);
          setPaletteOver(target ? { screen, zone: zoneId, index: target.index } : null);
        }}
        onDragLeave={() => setPaletteOver(null)}
        onDrop={(event) => {
          if (!editable || !onPaletteDrop) return;
          event.preventDefault();
          const target = flowTarget(event.clientX, event.clientY);
          const key = event.dataTransfer.getData('text/plain');
          if (key) onPaletteDrop(key, screen, zoneId, target?.index ?? items.length);
          setPaletteOver(null);
        }}
      >
        {mode === 'edit' && editing ? <span className="lc-zone-tag">{zone.label}</span> : null}
        {items.map((resolved) => (
          <div key={resolved.element.key} className="lc-slot">
            {renderFlowItem(resolved, editing)}
          </div>
        ))}
        {isEmpty ? (
          <span className="lc-zone-empty">
            {arming ? 'boş — buraya dokun' : 'boş — buraya sürükle'}
          </span>
        ) : null}
      </div>
    );
  }

  function renderFloatItem(resolved: ResolvedElement) {
    const node = resolved.node;
    if (!node?.float) return null;
    const box = floatBox(resolved.element, resolved.shape, resolved.size, node.float);
    const key = resolved.element.key;
    const isDragging = drag?.key === key && drag.mode === 'float';
    const isPressing = pressingKey === key;
    const canDrag = mode === 'edit' && canEdit;
    const label = appLabel(resolved);
    return (
      <div
        key={key}
        data-key={key}
        className={`lc-float lc-kind-${resolved.element.kind}${
          resolved.shape ? ` is-${resolved.shape}` : ' is-window'
        }${selected === key && mode === 'edit' ? ' is-sel' : ''}${
          isDragging ? ' is-drag' : ''
        }${isPressing ? ' is-pressing' : ''}`}
        style={{
          left: `${node.float.x}%`,
          top: `${node.float.y}%`,
          width: `${box.w}%`,
        }}
        onPointerDown={canDrag ? (event) => beginPress(event, resolved) : undefined}
        title={
          mode === 'use'
            ? `${label} — dokun`
            : `${label} — serbest konum · ${Math.round(node.float.x)}% / ${Math.round(node.float.y)}%`
        }
      >
        <AppPaint resolved={resolved} boxed activeTab={activeTab} labels={labels && mode === 'edit'} />
        {selected === key && mode === 'edit' ? (
          <span className="lc-el-pos">
            {Math.round(node.float.x)}% · {Math.round(node.float.y)}%
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <AppDevice
        className={`lc-phone is-${mode}${grid && mode === 'edit' ? ' show-grid' : ''}`}
        screenClassName="lc-screen"
        hostRef={frameRef}
        phoneProps={{
          onPointerDown: mode === 'edit' ? () => onSelect(null) : undefined,
          onContextMenu: (event) => event.preventDefault(),
        }}
        screenProps={{
          onPointerDown: (event) => armedFloatAt(event),
          onClick: mode === 'use' ? handleUseClick : undefined,
          onContextMenu: (event) => event.preventDefault(),
        }}
      >
        <div className="as-island" />
        <AppStatusBar />

        {active === 'discover' ? (
          <div className="as-scroll">
            {/* Uygulamanın başlık iskeleti: satır 1 marka + üst aksiyonlar,
                satır 2 kampanya (esneyen) + hızlı kısayollar, sonra şeritler ve
                ülke çipleri. Bölge sürüklemeleri bu kabın içinde kalır. */}
            <div className="as-top">
              <div className="as-top-row split">
                {renderZone('discover', 'brand', 'grow')}
                {renderZone('discover', 'top_actions')}
              </div>
              <div className="as-top-row split">
                {renderZone('discover', 'hero', 'grow')}
                {renderZone('discover', 'quick')}
              </div>
            </div>
            <div className="as-block">{renderZone('discover', 'strip')}</div>
            <div className="as-block">{renderZone('discover', 'filters', 'grow')}</div>
            <div className="as-block feed">{renderZone('discover', 'feed', 'grow')}</div>
            <div className="as-block categories">{renderZone('discover', 'categories', 'grow')}</div>
            <AppFeed />
          </div>
        ) : null}

        {active === 'profile' ? (
          <div className="as-scroll">
            <div className="as-cover" data-floathost="avatar">
              <div className="as-cover-buttons">{renderZone('profile', 'header')}</div>
              <AvatarHandle
                doc={view}
                selected={selected}
                drag={drag}
                pressingKey={pressingKey}
                mode={mode}
                canEdit={canEdit}
                beginPress={beginPress}
              />
            </div>
            <div className="as-identity">
              <strong>
                Sigo <em className="as-verified">✓</em>
              </strong>
              <span className="as-handle">@sigo · ID 482190</span>
              <span className="as-online">
                <i /> Çevrimiçi · 1.234 takipçi
              </span>
            </div>
            <div className="as-block stack">{renderZone('profile', 'sections')}</div>
          </div>
        ) : null}

        {active === 'call' ? (
          <div className="as-call">
            <div className="as-call-topbar">
              <div className="as-call-left">
                <div className="as-call-peer">
                  <span className="as-call-avatar">A</span>
                  <span className="as-call-peer-text">
                    <strong>
                      Ayşe <em>✓</em>
                    </strong>
                    <span>
                      <i /> Görüşmede · 03:24
                    </span>
                  </span>
                </div>
                <div className="as-call-coin-zone">{renderZone('call', 'header')}</div>
                <span className="as-call-minute">120 coin/dk · kalan 03:12</span>
              </div>
              <div className="as-call-topcontrols">{renderZone('call', 'top')}</div>
            </div>
            <div className="as-call-spacer" />
            <div className="as-call-bottom">{renderZone('call', 'bottom')}</div>
          </div>
        ) : null}

        {active === 'tabs' ? (
          <div className="as-scroll as-tabs-stage">
            <div className="as-stage-note">
              <strong>Alt menü kapsülü</strong>
              <span>
                {mode === 'use'
                  ? 'Keşfet veya Profil sekmesine dokunarak o ekrana geçebilirsin.'
                  : 'Bir sekmeyi basılı tutup sürükleyerek sırayı değiştir, adlarını yeniden yaz, gizle. Kapsül uygulamanın buzlu cam kapsülüdür; altındaki ekran değişmez.'}
              </span>
            </div>
            <div className="as-stage-capsule">{renderZone('tabs', 'bar')}</div>
          </div>
        ) : null}

        {active !== 'tabs' ? (
          <div
            className={`lc-floathost${active === 'call' ? ' is-call' : ''}`}
            data-floathost={active}
          >
            {floats.map((resolved) => renderFloatItem(resolved))}
          </div>
        ) : null}

        {active !== 'tabs' && active !== 'call' ? (
          <div className="as-tabbar lc-tabbar">{renderZone('tabs', 'bar')}</div>
        ) : null}
      </AppDevice>

      {ghost
        ? createPortal(
            <div
              ref={ghostRef}
              className={`lc-ghost${ghostDropping ? ' is-dropping' : ''}`}
              style={{ width: ghost.width }}
              aria-hidden="true"
            >
              <div className="lc-ghost-inner">
                <AppPaint
                  resolved={ghost.resolved}
                  activeTab={ghost.activeTab}
                  labels={labels && mode === 'edit'}
                />
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}

/** Avatar: kapağın içinde serbest dolaşan tek özel öğe. */
function AvatarHandle({
  doc,
  selected,
  drag,
  pressingKey,
  mode,
  canEdit,
  beginPress,
}: {
  doc: LayoutDoc;
  selected: string | null;
  drag: DragState | null;
  pressingKey: string | null;
  mode: LayoutCanvasMode;
  canEdit: boolean;
  beginPress: (event: ReactPointerEvent<HTMLElement>, resolved: ResolvedElement) => void;
}) {
  const element = ELEMENT_BY_KEY.get(AVATAR_KEY);
  if (!element) return <div className="as-avatar">SI</div>;
  const resolved = resolveElement(element, indexDoc(doc));
  const float = resolved.place === 'float' && resolved.node?.float ? resolved.node.float : null;
  const canDrag = mode === 'edit' && canEdit;
  const isDragging = drag?.key === AVATAR_KEY && drag.mode === 'float';
  const isPressing = pressingKey === AVATAR_KEY;
  return (
    <div
      className={`as-avatar lc-avatar${float ? ' is-float' : ''}${
        selected === AVATAR_KEY && mode === 'edit' ? ' is-sel' : ''
      }${isDragging ? ' is-drag' : ''}${isPressing ? ' is-pressing' : ''}`}
      data-key={AVATAR_KEY}
      style={float ? { left: `${float.x}%`, top: `${float.y}%` } : undefined}
      onPointerDown={canDrag ? (event) => beginPress(event, resolved) : undefined}
      title={
        mode === 'use'
          ? 'Avatar — dokun'
          : canDrag
            ? 'Avatar — basılı tut, kapakta istediğin yere taşı'
            : 'Avatar'
      }
    >
      SI
    </div>
  );
}

/** Akış öğesini başka ekranın varsayılan bölgesine (ya da serbest konumuna) taşır. */
function moveElementToScreen(
  doc: LayoutDoc,
  key: string,
  element: LayoutElementDef,
  screen: LayoutScreen,
  mode: DragState['mode']
): LayoutDoc {
  if (mode === 'float') {
    const placed = setPlace(doc, key, 'float', screen);
    return setFloatPosition(placed, key, { x: 24, y: 24 }, screen);
  }
  const zone = defaultZoneFor(element, screen);
  if (!zone) return doc;
  return transferElement(doc, key, screen, zone);
}

function defaultZoneFor(element: LayoutElementDef, screen: LayoutScreen): string | null {
  const zones = flowZones(screen).filter((zone) => canPlaceIn(element, screen, zone.id));
  if (element.moveToZone && zones.some((zone) => zone.id === element.moveToZone)) {
    return element.moveToZone;
  }
  if (element.zone && zones.some((zone) => zone.id === element.zone)) return element.zone;
  return zones[0]?.id ?? null;
}

/** Sekme anahtarı → önizlenen ekran. Mesaj/oluşturma gibi ekranlar sahnede yoktur. */
function tabScreenFor(key: string): LayoutScreen | null {
  if (key === 'tab.profile') return 'profile';
  if (key === 'tab.discover' || key === 'discover.tab_feed') return 'discover';
  return null;
}

/** Sürüklenen öğeyi listeden çıkarılmış varsayarak bölge sırasını döndürür. */
function zoneOrder(
  doc: LayoutDoc,
  screen: LayoutScreen,
  zone: string,
  movingKey: string
): string[] {
  return zoneElements(doc, screen, zone)
    .map((resolved) => resolved.element.key)
    .filter((key) => key !== movingKey);
}

function snap(px: number): number {
  return Math.round(px / SNAP_PX) * SNAP_PX;
}
