import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  listSearchItems,
  searchCatalog,
  splitHighlight,
  type GlobalSearchItem,
} from '../lib/globalSearch';
import { Icon } from './icons';

const RECENT_KEY = 'sigo_admin_recent_pages_v1';
const MAX_RECENT = 5;

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is string => typeof value === 'string')
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function writeRecent(ids: string[]) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
  } catch {
    // Depolama kapalıysa son ziyaretler yalnızca oturum boyunca tutulur.
  }
}

function shortcutLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl K';
  const platform = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘K' : 'Ctrl K';
}

interface SearchGroup {
  id: string;
  label: string;
  items: GlobalSearchItem[];
}

function optionElementId(itemId: string): string {
  return `global-search-option-${itemId}`;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const parts = splitHighlight(text, query);
  return (
    <>
      {parts.map((part, index) =>
        part.match ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </>
  );
}

export function GlobalSearch() {
  const { hasPermission, me } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecent());
  const recentRef = useRef<string[]>(recentIds);
  const shortcut = useMemo(() => shortcutLabel(), []);

  const role = me?.role ?? '';
  const items = useMemo(() => listSearchItems(hasPermission, role), [hasPermission, role]);

  const remember = useCallback((id: string) => {
    const next = [id, ...recentRef.current.filter((value) => value !== id)].slice(0, MAX_RECENT);
    recentRef.current = next;
    setRecentIds(next);
    writeRecent(next);
  }, []);

  // Rota değişince paneli kapat ve aramayı sıfırla.
  useEffect(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
  }, [location.pathname, location.search]);

  // Bulunulan sayfa veya sekmeyi son ziyaretlere ekle.
  useEffect(() => {
    const fullPath = `${location.pathname}${location.search}`;
    const match =
      items.find((item) => item.path === fullPath) ??
      items.find((item) => item.kind === 'page' && item.path === location.pathname);
    if (match) remember(match.id);
  }, [location.pathname, location.search, items, remember]);

  // Ctrl/Cmd + K kısayolu ile aramaya odaklan.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.key === 'k' || event.key === 'K') && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Panel açıkken dışarı tıklama veya odak değişiminde kapat.
  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleFocus = (event: FocusEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('focusin', handleFocus);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('focusin', handleFocus);
    };
  }, [open]);

  const trimmedQuery = query.trim();
  const browsing = trimmedQuery.length === 0;

  const ranked = useMemo(
    () => (browsing ? [] : searchCatalog(items, trimmedQuery)),
    [browsing, items, trimmedQuery],
  );
  const pageResults = useMemo(
    () => ranked.filter((entry) => entry.item.kind === 'page').map((entry) => entry.item),
    [ranked],
  );
  const tabResults = useMemo(
    () => ranked.filter((entry) => entry.item.kind === 'tab').map((entry) => entry.item),
    [ranked],
  );

  const allPages = useMemo(() => items.filter((item) => item.kind === 'page'), [items]);
  const recentItems = useMemo(() => {
    if (!browsing) return [];
    const list: GlobalSearchItem[] = [];
    for (const id of recentIds) {
      const item = items.find((candidate) => candidate.id === id);
      if (item && !list.some((existing) => existing.id === item.id)) list.push(item);
    }
    return list.slice(0, MAX_RECENT);
  }, [browsing, items, recentIds]);

  const groups = useMemo<SearchGroup[]>(() => {
    const next: SearchGroup[] = [];
    if (browsing) {
      if (recentItems.length > 0) {
        next.push({ id: 'recent', label: 'Son ziyaretler', items: recentItems });
      }
      const recentSet = new Set(recentItems.map((item) => item.id));
      const remaining = allPages.filter((item) => !recentSet.has(item.id));
      if (remaining.length > 0) {
        next.push({
          id: 'pages',
          label: recentItems.length > 0 ? 'Sayfalar' : 'Tüm sayfalar',
          items: remaining,
        });
      }
      return next;
    }
    if (pageResults.length > 0) next.push({ id: 'pages', label: 'Sayfalar', items: pageResults });
    if (tabResults.length > 0) next.push({ id: 'tabs', label: 'Sekmeler', items: tabResults });
    return next;
  }, [browsing, recentItems, allPages, pageResults, tabResults]);

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const indexById = useMemo(() => {
    const map = new Map<string, number>();
    flat.forEach((item, index) => map.set(item.id, index));
    return map;
  }, [flat]);

  const safeIndex = flat.length === 0 ? -1 : Math.min(Math.max(activeIndex, 0), flat.length - 1);
  const activeItem = safeIndex >= 0 ? flat[safeIndex] : undefined;
  const activeId = activeItem?.id;

  useEffect(() => {
    if (!open || !activeId) return;
    optionRefs.current[activeId]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeId]);

  const openItem = useCallback(
    (item: GlobalSearchItem) => {
      remember(item.id);
      setOpen(false);
      setQuery('');
      setActiveIndex(0);
      inputRef.current?.blur();
      navigate(item.path);
    },
    [navigate, remember],
  );

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) setOpen(true);
      if (flat.length > 0) setActiveIndex((safeIndex + 1) % flat.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      if (flat.length > 0) setActiveIndex((safeIndex - 1 + flat.length) % flat.length);
      return;
    }
    if (event.key === 'Enter') {
      if (open && activeItem) {
        event.preventDefault();
        openItem(activeItem);
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      setQuery('');
      setActiveIndex(0);
      inputRef.current?.blur();
    }
  };

  const clearQuery = () => {
    setQuery('');
    setActiveIndex(0);
    setOpen(true);
    inputRef.current?.focus();
  };

  const panelVisible = open && me != null;
  const totalPages = allPages.length;

  return (
    <div className="global-search" ref={rootRef}>
      <div
        className={`global-search-box ${panelVisible ? 'open' : ''}`}
        onClick={() => inputRef.current?.focus()}
      >
        <span className="global-search-icon">
          <Icon name="search" size={17} />
        </span>
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Sayfa, sekme ara…"
          aria-label="Yönetim panelinde sayfa veya sekme ara"
          role="combobox"
          aria-expanded={panelVisible}
          aria-controls="global-search-listbox"
          aria-autocomplete="list"
          aria-activedescendant={panelVisible && activeId ? optionElementId(activeId) : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {query ? (
          <button
            type="button"
            className="global-search-clear"
            aria-label="Aramayı temizle"
            title="Temizle"
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              clearQuery();
            }}
          >
            <Icon name="close" size={14} />
          </button>
        ) : (
          <kbd className="global-search-kbd" title="Aramaya odaklan">
            {shortcut}
          </kbd>
        )}
      </div>

      {panelVisible && (
        <div className="global-search-panel">
          <div
            className="global-search-scroll"
            id="global-search-listbox"
            role="listbox"
            aria-label="Arama sonuçları"
          >
            {flat.length === 0 ? (
              <div className="global-search-empty">
                <Icon name="search" size={22} />
                <strong>Sonuç bulunamadı</strong>
                <span>
                  {browsing
                    ? 'Erişebileceğiniz sayfa bulunamadı.'
                    : `“${trimmedQuery}” ile eşleşen sayfa veya sekme yok.`}
                </span>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.id} className="global-search-group" role="group" aria-label={group.label}>
                  <div className="global-search-group-label">
                    <span>{group.label}</span>
                    <span>{group.items.length}</span>
                  </div>
                  {group.items.map((item) => {
                    const index = indexById.get(item.id) ?? -1;
                    const active = index === safeIndex;
                    const tag = item.kind === 'tab' ? 'Sekme' : item.group;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        id={optionElementId(item.id)}
                        ref={(node) => {
                          optionRefs.current[item.id] = node;
                        }}
                        role="option"
                        aria-selected={active}
                        className={`global-search-item ${active ? 'active' : ''}`}
                        tabIndex={-1}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => openItem(item)}
                      >
                        <span className="global-search-item-icon">
                          <Icon name={item.icon} size={17} />
                        </span>
                        <span className="global-search-item-main">
                          <span className="global-search-item-title">
                            <HighlightedText text={item.label} query={trimmedQuery} />
                          </span>
                          <span className="global-search-item-desc">
                            <HighlightedText text={item.description} query={trimmedQuery} />
                          </span>
                        </span>
                        <span className="global-search-item-meta">
                          <span className="global-search-tag">{tag}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <div className="global-search-foot">
            {flat.length > 0 ? (
              <span className="global-search-hints">
                <kbd>↑</kbd>
                <kbd>↓</kbd>
                <span>gezin</span>
                <span className="global-search-sep">·</span>
                <kbd>↵</kbd>
                <span>aç</span>
                <span className="global-search-sep">·</span>
                <kbd>Esc</kbd>
                <span>kapat</span>
              </span>
            ) : (
              <span className="global-search-hints">
                <kbd>Esc</kbd>
                <span>kapat</span>
              </span>
            )}
            <span className="global-search-count">
              {browsing
                ? `${totalPages} sayfa`
                : `${pageResults.length} sayfa · ${tabResults.length} sekme`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
