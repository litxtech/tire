import { useEffect, useRef } from 'react';
import {
  AVATAR_KEY,
  AppDevice,
  AppFeed,
  AppPaint,
  AppStatusBar,
  appLabel,
} from './appPaint';
import {
  floatBox,
  floatElements,
  indexDoc,
  zoneElements,
  type LayoutDoc,
  type LayoutScreen,
} from '../lib/layoutCatalog';

/**
 * Özellik Kontrolünün gerçekçi telefonu.
 *
 * Boya katmanı (LOOK, AppPaint, AppFeed) Yerleşim Stüdyosuyla ortaktır; burada
 * yalnız dokunma akışı yaşar: tek dokunuş öğeyi SEÇER, kapatma/açma seçili
 * öğenin üstünde beliren onay kartından ya da aynı öğeye ikinci dokunuşla
 * yapılır. Böylece kaydırma sırasında ya da yanlış hedefe değince canlı
 * uygulamada bir şey değişmez.
 */

export interface SimulatorPending {
  elementKey: string;
  label: string;
  /** true → özellik açılacak (öğe görünecek), false → kapatılacak. */
  next: boolean;
}

export interface AppSimulatorProps {
  doc: LayoutDoc;
  screen: LayoutScreen;
  /** Öğeye dokunma: ya seçer ya da seçili öğeyi onaylar. */
  onPick: (elementKey: string) => void;
  /** Dokunulabilen öğeler için ipucu son eki. */
  pickHint?: string;
  /** Seçili (henüz onaylanmamış) öğe. */
  pending?: SimulatorPending | null;
  /** Onay kartındaki "yap" düğmesi. */
  onConfirm?: () => void;
  /** Onay kartından vazgeçme. */
  onCancel?: () => void;
}

export function AppSimulator({
  doc,
  screen,
  onPick,
  pickHint = 'dokun',
  pending = null,
  onConfirm,
  onCancel,
}: AppSimulatorProps) {
  const index = indexDoc(doc);
  const zone = (target: LayoutScreen, zoneId: string) => zoneElements(doc, target, zoneId, index);
  const floats = (target: LayoutScreen) =>
    floatElements(doc, target, index).filter((resolved) => resolved.element.key !== AVATAR_KEY);

  /** Uygulama hangi sekmeyi aktif çizerdi: simülasyon da aynısını gösterir. */
  const activeTab = screen === 'profile' ? 'tab.profile' : 'tab.discover';

  /** Bir bölgedeki öğeleri, uygulamanın sırasıyla çizer. */
  function paintZone(target: LayoutScreen, zoneId: string) {
    return zone(target, zoneId).map((resolved) => (
      <AppPaint
        key={resolved.element.key}
        resolved={resolved}
        activeTab={activeTab}
        selected={pending?.elementKey === resolved.element.key}
        onPick={onPick}
        hint={`${appLabel(resolved)} — ${
          pending?.elementKey === resolved.element.key ? 'onaylamak için tekrar dokun' : pickHint
        }`}
      />
    ));
  }

  /** Serbest katman: uygulamanın LayoutFloatLayer'ı gibi ekranı oranlar. */
  function paintFloats(target: LayoutScreen) {
    return floats(target).map((resolved) => {
      const box = floatBox(resolved.element, resolved.shape, resolved.size, resolved.node?.float);
      return (
        <div
          key={resolved.element.key}
          className="as-float"
          style={{
            left: `${resolved.node?.float?.x ?? 8}%`,
            top: `${resolved.node?.float?.y ?? 8}%`,
            width: `${box.w}%`,
            height: `${box.h}%`,
          }}
        >
          <AppPaint
            resolved={resolved}
            boxed
            activeTab={activeTab}
            selected={pending?.elementKey === resolved.element.key}
            onPick={onPick}
            hint={`${appLabel(resolved)} — ${
              pending?.elementKey === resolved.element.key ? 'onaylamak için tekrar dokun' : pickHint
            }`}
          />
        </div>
      );
    });
  }

  const avatar = index.get(AVATAR_KEY);
  const avatarFloat = avatar?.place === 'float' ? avatar.float : null;

  // Onay kartı modal perde DEĞİLDİR: seçili öğe altta kalıp ikinci dokunuşla
  // onaylanabilsin. Telefonun dışına her dokunuş seçimi iptal eder.
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pending || !onCancel) return;
    const onDown = (event: PointerEvent) => {
      const host = hostRef.current;
      if (host && !host.contains(event.target as Node)) onCancel();
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [pending, onCancel]);

  return (
    <AppDevice hostRef={hostRef}>
      <div className="as-island" />
      <AppStatusBar />

      {screen === 'discover' ? (
        <div className="as-scroll">
          <div className="as-top">
            <div className="as-top-row split">
              {paintZone('discover', 'brand')}
              {paintZone('discover', 'top_actions')}
            </div>
            <div className="as-top-row split">
              {paintZone('discover', 'hero')}
              {paintZone('discover', 'quick')}
            </div>
          </div>
          <div className="as-block">{paintZone('discover', 'strip')}</div>
          <div className="as-block">{paintZone('discover', 'filters')}</div>
          <div className="as-block feed">{paintZone('discover', 'feed')}</div>
          <div className="as-block categories">{paintZone('discover', 'categories')}</div>
          <AppFeed />
        </div>
      ) : null}

      {screen === 'profile' ? (
        <div className="as-scroll">
          <div className="as-cover">
            <div className="as-cover-buttons">{paintZone('profile', 'header')}</div>
            <div
              className={`as-avatar${avatarFloat ? ' is-float' : ''}`}
              style={
                avatarFloat ? { left: `${avatarFloat.x}%`, top: `${avatarFloat.y}%` } : undefined
              }
            >
              SI
            </div>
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
          <div className="as-block stack">{paintZone('profile', 'sections')}</div>
        </div>
      ) : null}

      {screen === 'call' ? (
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
              <div className="as-call-coin-zone">{paintZone('call', 'header')}</div>
              <span className="as-call-minute">120 coin/dk · kalan 03:12</span>
            </div>
            <div className="as-call-topcontrols">{paintZone('call', 'top')}</div>
          </div>
          <div className="as-call-spacer" />
          <div className="as-call-bottom">{paintZone('call', 'bottom')}</div>
        </div>
      ) : null}

      {screen === 'tabs' ? (
        <div className="as-scroll as-tabs-stage">
          <div className="as-stage-note">
            <strong>Alt menü</strong>
            <span>
              Uygulamanın tüm ekranlarının altında yüzen kapsül. Öğeye dokun, onay kartından
              özelliği kapat ya da aç.
            </span>
          </div>
          <div className="as-stage-capsule">{paintZone('tabs', 'bar')}</div>
        </div>
      ) : null}

      {screen !== 'tabs' ? (
        <div
          className={`as-floatlayer${screen === 'call' ? ' is-call' : ''}`}
          data-floathost={screen}
        >
          {paintFloats(screen)}
        </div>
      ) : null}

      {screen !== 'tabs' && screen !== 'call' ? (
        <div className="as-tabbar">{paintZone('tabs', 'bar')}</div>
      ) : null}

      {pending ? (
        <div
          className="as-sheet"
          role="dialog"
          aria-label={`${pending.label} için onay`}
          onClick={(event) => event.stopPropagation()}
        >
          <strong>{pending.label}</strong>
          <p>
            {pending.next
              ? 'Öğe uygulamada yeniden görünecek; değişiklik anında canlıya yansır.'
              : 'Öğe uygulamada anında gizlenecek. Yanlışsa üstteki banttan geri alabilirsin.'}
          </p>
          <div className="as-sheet-actions">
            <button
              type="button"
              className={`as-sheet-btn ${pending.next ? 'primary' : 'danger'}`}
              onClick={onConfirm}
            >
              {pending.next ? 'Göster' : 'Gizle'}
            </button>
            <button type="button" className="as-sheet-btn quiet" onClick={onCancel}>
              Vazgeç
            </button>
          </div>
        </div>
      ) : null}
    </AppDevice>
  );
}
