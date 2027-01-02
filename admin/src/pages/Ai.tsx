import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Tabs,
} from '../components/ui';
import { useAsync, useTabParam } from '../lib/hooks';
import { formatDateTime, formatNumber } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import {
  AI_ACTION_RPCS,
  aiErrorMessage,
  chatWithAi,
  fetchAiStatus,
  fetchAiTraining,
  saveAiTraining,
  loadTranslationDraft,
  saveAiConfig,
  saveTranslationDraft,
  testAiConnection,
  translateWithAi,
  type AiAction,
  type AiChatMessage,
  type AiStatus,
} from '../lib/ai';
import localeBundle from '../generated/locales.json';

interface LanguageMeta {
  code: string;
  nativeName: string;
  englishName: string;
  locale: string;
  rtl: boolean;
  label: string;
  tone: string;
}

interface LocaleBundle {
  generated_at: string;
  english: Record<string, string>;
  languages: LanguageMeta[];
  locales: Record<string, Record<string, string>>;
}

const bundle = localeBundle as LocaleBundle;
const TARGET_LANGUAGES = bundle.languages.filter((language) => language.code !== 'en');
const EN_KEYS = Object.keys(bundle.english);

type TabId = 'assistant' | 'training' | 'translation' | 'match' | 'connection';

const AUTO_MATCH_FEATURE_KEY = 'messages.auto_match';

const QUICK_PROMPTS = [
  'Günlük durum özeti çıkar',
  'Bekleyen KYC, çekim ve şikayetleri özetle',
  'Bugün kim kiminle en çok konuştu?',
  'Son 24 saatteki yönetici işlemlerinde risk var mı?',
  'Fastcoin satıcısının güncel durumu nedir?',
  'Bir kullanıcının tüm hareketlerini nasıl incelersin?',
];

const CHAT_STORAGE_KEY = 'sigo.admin.ai.chat.v2';

function loadStoredChat(): AiChatMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AiChatMessage =>
          Boolean(item) &&
          typeof item === 'object' &&
          (item as AiChatMessage).role !== undefined &&
          (item as AiChatMessage).role !== ('system' as string) &&
          typeof (item as AiChatMessage).content === 'string',
      )
      .map((item) => ({ role: item.role, content: item.content.slice(0, 12000) }))
      .slice(-40);
  } catch {
    return [];
  }
}

export function Ai() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useTabParam<TabId>(
    ['assistant', 'training', 'translation', 'match', 'connection'],
    'assistant'
  );

  return (
    <>
      <PageHeader
        title="Yapay Zekâ"
        subtitle="Canlı yönetim asistanı, çeviri stüdyosu ve otomatik eşleştirme. Bağlantı bilgileri yalnızca sunucuda saklanır."
      />

      <Tabs
        tabs={[
          { id: 'assistant', label: 'Asistan' },
          { id: 'training', label: 'Eğitim / Hafıza' },
          { id: 'translation', label: 'Çeviri' },
          { id: 'match', label: 'Eşleştirme' },
          { id: 'connection', label: 'Bağlantı' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'assistant' && (
        <AssistantTab canUse={hasPermission('dashboard.view')} onOpenTraining={() => setTab('training')} />
      )}
      {tab === 'training' && (
        <TrainingTab canUse={hasPermission('dashboard.view')} canManage={hasPermission('settings.manage')} />
      )}
      {tab === 'translation' && (
        <TranslationTab canManage={hasPermission('localization.manage')} />
      )}
      {tab === 'match' && (
        <MatchTab
          canView={hasPermission('settings.view')}
          canManage={hasPermission('features.manage')}
        />
      )}
      {tab === 'connection' && <ConnectionTab />}
    </>
  );
}

/* ------------------------------- Asistan ------------------------------- */

function AssistantTab({ canUse, onOpenTraining }: { canUse: boolean; onOpenTraining: () => void }) {
  const [messages, setMessages] = useState<AiChatMessage[]>(() => loadStoredChat());
  const [actions, setActions] = useState<AiAction[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<AiAction | null>(null);
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [executing, setExecuting] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Depolama kapalıysa sohbet yalnızca oturum boyunca yaşar.
    }
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy, actions]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy || !canUse) return;
    const next: AiChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setBusy(true);
    setError(null);
    setNotice(null);
    setActions([]);
    try {
      const reply = await chatWithAi(next);
      setMessages([...next, { role: 'assistant', content: reply.reply }]);
      setActions(reply.actions ?? []);
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function clearChat() {
    setMessages([]);
    setActions([]);
    setError(null);
    setNotice(null);
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // yoksay
    }
  }

  function startAction(action: AiAction) {
    if (!AI_ACTION_RPCS.has(action.rpc)) {
      setError('Bu işlem güvenli işlem listesinde değil.');
      return;
    }
    setModalError(null);
    setReason(action.reason || '');
    setPending(action);
  }

  async function applyAction() {
    if (!pending) return;
    if (reason.trim().length < 3) {
      setModalError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setExecuting(true);
    setModalError(null);
    try {
      await rpc(pending.rpc, { ...pending.args, p_reason: reason.trim() });
      setNotice(`İşlem uygulandı: ${pending.summary}`);
      setActions((current) => current.filter((item) => item !== pending));
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: `İşlem uygulandı ve denetim kaydına yazıldı: ${pending.summary}`,
        },
      ]);
      setPending(null);
    } catch (caught) {
      setModalError(friendlyError(caught));
    } finally {
      setExecuting(false);
    }
  }

  if (!canUse) {
    return (
      <InfoBanner tone="warning">
        Yönetim asistanını kullanmak için dashboard görüntüleme yetkisi gerekir.
      </InfoBanner>
    );
  }

  return (
    <>
      <div className="ai-shell">
        <Card
          title="DeepSeek · Sigo Asistanı"
          subtitle="Tüm yetkili verilerine erişir; kişi, sohbet, çağrı ve yönetici işlemlerini analiz eder. İşlemleri sizin onayınızla uygular."
          actions={
            <div className="row gap">
              <button className="btn tiny subtle" onClick={onOpenTraining}>
                Eğitim
              </button>
              {messages.length > 0 && (
                <button className="btn tiny subtle" onClick={clearChat} disabled={busy}>
                  Yeni sohbet
                </button>
              )}
            </div>
          }
        >
          <div className="ai-quick">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                className="btn tiny subtle"
                onClick={() => void send(prompt)}
                disabled={busy}
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="ai-chat ai-chat--clean">
            {messages.length === 0 && (
              <div className="ai-empty">
                <div className="ai-orb">S</div>
                <strong>Merhaba, ben Sigo asistanınım.</strong>
                <p>
                  Bir kullanıcının tüm hareketlerini, kimin kiminle ne konuştuğunu, canlı görüşme
                  kayıtlarının analizini, destek yanıtı önerilerini ve platform durumunu sorabilirsin.
                  Bir değişiklik istediğinde önce öneri sunar, onayın olmadan uygulamam.
                </p>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={`${message.role}-${index}`} className={`ai-msg ${message.role}`}>
                {message.role === 'assistant' && <div className="ai-avatar">S</div>}
                <div className="ai-bubble">{message.content}</div>
              </div>
            ))}
            {busy && (
              <div className="ai-msg assistant">
                <div className="ai-avatar">S</div>
                <div className="ai-bubble ai-bubble--typing">
                  <span className="spinner" /> Verileri inceliyor…
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}

          <div className="ai-compose ai-compose--clean">
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              placeholder="Bir kişi, sohbet, çağrı, işlem veya platform durumu sor…"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void send(input);
                }
              }}
              disabled={busy}
            />
            <button
              className="btn primary"
              onClick={() => void send(input)}
              disabled={busy || !input.trim()}
            >
              {busy ? 'Düşünüyor…' : 'Gönder'}
            </button>
          </div>
          <p className="muted small ai-footnote">
            Yanıtlar canlı Supabase verileri ve kayıtlı eğitim notlarıyla üretilir. Tehlikeli işlemler
            gerekçe ve onay ister.
          </p>
        </Card>

        {actions.length > 0 && (
          <Card
            title="Önerilen işlemler"
            subtitle="Onaylamadan önce parametreleri inceleyin. Her işlem gerekçesiyle denetim kaydına yazılır."
          >
            <div className="ai-actions">
              {actions.map((action, index) => (
                <div
                  key={`${action.rpc}-${index}`}
                  className={`ai-action ai-action--card ${action.danger ? 'danger' : ''}`}
                >
                  <div className="ai-action-head">
                    <div className="row gap">
                      <Badge tone={action.danger ? 'red' : 'blue'}>{action.label}</Badge>
                      {action.danger && <Badge tone="amber">yüksek risk</Badge>}
                    </div>
                    <button className="btn tiny primary" onClick={() => startAction(action)}>
                      İncele
                    </button>
                  </div>
                  <p>{action.summary}</p>
                  <p className="muted small mono">{action.rpc}</p>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <Modal
        open={Boolean(pending)}
        wide
        title={pending?.summary ?? 'İşlemi uygula'}
        subtitle="İşlem, oturumunuzdaki yetkilerle ve denetim kaydıyla uygulanır."
        onClose={() => {
          if (!executing) setPending(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setPending(null)} disabled={executing}>
              Vazgeç
            </button>
            <button
              className={`btn ${pending?.danger ? 'danger' : 'primary'}`}
              onClick={() => void applyAction()}
              disabled={executing}
            >
              {executing ? 'Uygulanıyor…' : 'Onayla ve uygula'}
            </button>
          </div>
        }
      >
        {pending && (
          <>
            {pending.danger && (
              <InfoBanner tone="danger">
                Bu işlem kullanıcı, para veya yetki durumunu değiştirebilir. Ayrıntıları kontrol
                edin.
              </InfoBanner>
            )}
            <Field label="İşlem" hint={pending.rpc}>
              <input value={pending.label} disabled />
            </Field>
            <Field label="Parametreler">
              <pre className="json">{JSON.stringify(pending.args, null, 2)}</pre>
            </Field>
            <Field label="Gerekçe" required hint="En az 3 karakter; denetim kaydına yazılır.">
              <textarea
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={executing}
              />
            </Field>
            {modalError && <div className="alert error">{modalError}</div>}
          </>
        )}
      </Modal>
    </>
  );
}

function TrainingTab({ canUse, canManage }: { canUse: boolean; canManage: boolean }) {
  const training = useAsync(() => (canUse ? fetchAiTraining() : Promise.resolve(null)), [canUse]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (training.data) setText(training.data.instructions ?? '');
  }, [training.data]);

  async function save() {
    if (busy || !canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveAiTraining(text);
      setText(saved.instructions);
      setNotice('Eğitim notları kaydedildi. Asistan bundan sonraki tüm yanıtlarında bu notları uygular.');
      training.reload();
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canUse) {
    return <InfoBanner tone="warning">Eğitim notlarını görmek için dashboard yetkisi gerekir.</InfoBanner>;
  }

  const maxChars = training.data?.max_chars ?? 12000;

  return (
    <Card
      title="Asistan eğitimi ve kalıcı hafıza"
      subtitle="Buraya yazdıklarınız tüm yönetici sohbetlerinde, yanıt önerilerinde ve görüşme analizlerinde sistem talimatı olarak kullanılır."
    >
      {training.loading && !training.data && <Loading label="Eğitim notları yükleniyor…" />}
      {training.error && <ErrorBox error={training.error} onRetry={training.reload} />}
      {training.data && (
        <div className="stack">
          <InfoBanner tone="info" title="Nasıl kullanılır?">
            Üslup, sık sorulan soruların cevapları, kampanya kuralları, yasaklı ifadeler, ekip
            tercihleri veya belirli kullanıcı/olay notlarını buraya ekleyin. Asistan güvenlik, izin ve
            onay kurallarını her zaman bu notların üstünde tutar.
          </InfoBanner>
          <Field
            label="Eğitim talimatları"
            hint={`${text.length} / ${maxChars} karakter · Son güncelleme: ${
              training.data.updated_at ? formatDateTime(training.data.updated_at) : '—'
            }`}
          >
            <textarea
              rows={14}
              value={text}
              maxLength={maxChars}
              onChange={(event) => setText(event.target.value)}
              disabled={!canManage || busy}
              placeholder="Örn. Destek yanıtlarında her zaman önce kullanıcının adıyla hitap et; iade taleplerinde 24 saat içinde dönüş sözü ver; kampanya adlarını İngilizce yazma…"
            />
          </Field>
          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}
          <div className="row gap end">
            {training.data.updated_at && (
              <span className="muted small">
                Son kayıt: {formatDateTime(training.data.updated_at)}
              </span>
            )}
            <button
              className="btn primary"
              onClick={() => void save()}
              disabled={!canManage || busy || text.trim() === (training.data.instructions ?? '').trim()}
            >
              {busy ? 'Kaydediliyor…' : 'Eğitimi kaydet'}
            </button>
          </div>
          {!canManage && (
            <InfoBanner tone="warning">
              Değişiklik yapmak için settings.manage yetkisi gerekir.
            </InfoBanner>
          )}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------ Eşleştirme ------------------------------ */

interface FeatureControlItem {
  feature_key: string;
  enabled: boolean;
  updated_at?: string;
  updated_by?: string | null;
}

interface FeatureControlsResponse {
  controls: FeatureControlItem[];
}

function MatchTab({ canView, canManage }: { canView: boolean; canManage: boolean }) {
  const status = useAsync<FeatureControlsResponse | null>(
    () =>
      canView
        ? rpc<FeatureControlsResponse>('admin_feature_controls_list')
        : Promise.resolve(null),
    [canView]
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!canView) {
    return (
      <InfoBanner tone="warning">
        Otomatik eşleştirme durumunu görmek için ayarları görüntüleme yetkisi gerekir.
      </InfoBanner>
    );
  }
  if (status.loading && !status.data) return <Loading label="Eşleştirme durumu yükleniyor…" />;
  if (status.error) return <ErrorBox error={status.error} onRetry={status.reload} />;
  if (!status.data) return null;

  const row = status.data.controls.find((item) => item.feature_key === AUTO_MATCH_FEATURE_KEY);
  const enabled = row ? row.enabled : true;

  async function toggle(next: boolean) {
    if (!canManage || busy) return;
    if (
      !next &&
      !window.confirm(
        'Otomatik eşleşme odaları kapatılsın mı? Zamanlanmış DeepSeek görevi yeni sohbet odası, sistem mesajı ve bildirim oluşturmayı durdurur.'
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await rpc<FeatureControlItem>('admin_set_feature_control', {
        p_feature_key: AUTO_MATCH_FEATURE_KEY,
        p_enabled: next,
      });
      status.setData((current) => {
        if (!current) return current;
        const others = current.controls.filter(
          (item) => item.feature_key !== AUTO_MATCH_FEATURE_KEY
        );
        return { controls: [...others, updated] };
      });
      setNotice(
        next
          ? 'Otomatik eşleşme odaları açıldı. Zamanlanmış görev yeniden oda oluşturabilir.'
          : 'Otomatik eşleşme odaları kapatıldı. Yeni oda, mesaj ve bildirim oluşmayacak.'
      );
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Otomatik eşleşme odaları"
      subtitle="DeepSeek, en aktif uygun kadın-erkek çifti için sohbet odası açar ve iki tarafa bildirim gönderir."
    >
      <div className="ai-stats">
        <Badge tone={enabled ? 'green' : 'gray'}>{enabled ? 'Açık' : 'Kapalı'}</Badge>
        <code>{AUTO_MATCH_FEATURE_KEY}</code>
        {row?.updated_at ? (
          <span className="muted small">Güncelleme: {formatDateTime(row.updated_at)}</span>
        ) : null}
      </div>

      <InfoBanner tone={enabled ? 'info' : 'warning'}>
        {enabled
          ? 'Zamanlanmış görev (5 ve 35. dakikalarda) uygun çift bulduğunda yeni oda, sistem mesajı ve bildirim üretebilir. Kapatınca mevcut odalar ve bildirimler silinmez; yalnızca yeni üretim durur.'
          : 'Özellik kapalı. Zamanlanmış görev ve iç uç nokta yeni sohbet odası, sistem mesajı veya bildirim oluşturmaz. Mevcut odalar korunur.'}
      </InfoBanner>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <div className="row gap">
        <button
          type="button"
          className={`btn ${enabled ? 'danger' : 'primary'}`}
          disabled={!canManage || busy}
          onClick={() => void toggle(!enabled)}
        >
          {busy ? 'Kaydediliyor…' : enabled ? 'Özelliği kapat' : 'Özelliği aç'}
        </button>
        <span className="muted small">
          {canManage
            ? 'Aynı anahtar Özellik Kontrolü > Mesajlar grubunda da görünür.'
            : 'Değiştirmek için features.manage yetkisi gerekir.'}
        </span>
      </div>
    </Card>
  );
}

/* ------------------------------- Bağlantı ------------------------------- */

function ConnectionTab() {
  const status = useAsync<AiStatus>(() => fetchAiStatus(), []);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    const patch: { apiKey?: string; baseUrl?: string; model?: string } = {};
    if (apiKey.trim()) patch.apiKey = apiKey.trim();
    if (model.trim()) patch.model = model.trim();
    if (baseUrl.trim()) patch.baseUrl = baseUrl.trim();
    if (Object.keys(patch).length === 0) {
      setError('Kaydetmek için yeni bir değer girin.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await saveAiConfig(patch);
      status.setData(next);
      setApiKey('');
      setNotice('Bağlantı ayarları sunucuda şifreli olarak kaydedildi.');
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await testAiConnection();
      setNotice(`Bağlantı başarılı · ${result.latency_ms} ms`);
      status.reload();
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setTesting(false);
    }
  }

  async function clearKey() {
    if (!window.confirm('Kayıtlı API anahtarı kaldırılsın mı? Sunucu anahtarı varsa o kullanılır.')) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await saveAiConfig({ apiKey: '' });
      status.setData(next);
      setNotice('Panel anahtarı kaldırıldı.');
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function resetAdvanced() {
    setBusy(true);
    setError(null);
    try {
      const next = await saveAiConfig({ baseUrl: '', model: '' });
      status.setData(next);
      setModel('');
      setBaseUrl('');
      setNotice('Gelişmiş ayarlar sunucu varsayılanına döndürüldü.');
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (status.loading && !status.data) return <Loading label="Bağlantı durumu yükleniyor…" />;
  if (status.error) return <ErrorBox error={status.error} onRetry={status.reload} />;
  if (!status.data) return null;

  const data = status.data;
  const canManage = data.can_manage;

  return (
    <div className="detail-grid">
      <Card title="Bağlantı durumu" subtitle="Sağlayıcı bilgisi arayüzde gösterilmez.">
        <div className="ai-stats">
          <Badge tone={data.configured ? 'green' : 'red'}>
            {data.configured ? 'Bağlı' : 'Yapılandırılmadı'}
          </Badge>
          <Badge tone="slate">
            {data.source === 'panel'
              ? 'Panel anahtarı'
              : data.source === 'server'
                ? 'Sunucu anahtarı'
                : 'Anahtar yok'}
          </Badge>
          <Badge tone={data.encryption_ready ? 'green' : 'amber'}>
            {data.encryption_ready ? 'Şifreleme hazır' : 'Şifreleme anahtarı yok'}
          </Badge>
          {data.last_test_ok !== null && (
            <Badge tone={data.last_test_ok ? 'green' : 'red'}>
              {data.last_test_ok ? 'Son test başarılı' : 'Son test başarısız'}
            </Badge>
          )}
        </div>

        <div className="ai-stats">
          <span className="muted small">Güncelleme: {formatDateTime(data.updated_at)}</span>
          <span className="muted small">Son test: {formatDateTime(data.last_test_at)}</span>
        </div>

        <InfoBanner tone={data.configured ? 'info' : 'warning'}>
          Anahtar tarayıcıya geri döndürülmez; sunucuda şifreli saklanır. Panel anahtarı yoksa
          sunucu tarafındaki anahtar kullanılır.
        </InfoBanner>

        {data.panel_key_saved && !data.encryption_ready && (
          <div className="alert error">
            Panel anahtarı kayıtlı ancak sunucu şifreleme anahtarı tanımlı değil. Anahtar
            çözülemiyor; sistem yöneticisinden şifreleme anahtarını tanımlamasını isteyin.
          </div>
        )}

        <div className="row gap">
          <button className="btn" onClick={() => void test()} disabled={testing || !data.configured}>
            {testing ? 'Test ediliyor…' : 'Bağlantıyı test et'}
          </button>
          {canManage && data.panel_key_saved && (
            <button className="btn subtle" onClick={() => void clearKey()} disabled={busy}>
              Kayıtlı anahtarı kaldır
            </button>
          )}
        </div>

        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}
      </Card>

      <Card
        title="Bağlantı ayarları"
        subtitle={
          canManage
            ? 'Yeni anahtar girin. Mevcut anahtar, yeni bir anahtar kaydedilene kadar korunur.'
            : 'Bu ayarları yalnızca süper admin değiştirebilir.'
        }
      >
        {!canManage && (
          <InfoBanner tone="warning">
            Bağlantıyı görüntüleyebilirsiniz; değiştirmek için yönetici yetkisi gerekir.
          </InfoBanner>
        )}

        <Field
          label="API anahtarı"
          hint="Anahtar yalnızca sunucuya gönderilir ve geri okunamaz."
        >
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={data.panel_key_saved ? 'Yeni anahtar (mevcut korunur)' : 'API anahtarını girin'}
            disabled={!canManage || busy}
          />
        </Field>

        <details className="ai-advanced">
          <summary>Gelişmiş ayarlar</summary>
          <div className="form-grid">
            <Field label="Model" hint="Boş bırakılırsa sunucu varsayılanı kullanılır.">
              <input
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="Varsayılan model"
                disabled={!canManage || busy}
              />
            </Field>
            <Field label="Sunucu adresi" hint="Sağlayıcıdan bağımsız API adresi; boşsa sunucu varsayılanı.">
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="Varsayılan sunucu"
                disabled={!canManage || busy}
              />
            </Field>
          </div>
          <div className="row gap">
            <button className="btn tiny subtle" onClick={() => void resetAdvanced()} disabled={!canManage || busy}>
              Varsayılana dön
            </button>
          </div>
        </details>

        {canManage && (
          <div className="row gap">
            <button className="btn primary" onClick={() => void save()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------- Çeviri -------------------------------- */

function TranslationTab({ canManage }: { canManage: boolean }) {
  const [lang, setLang] = useState('es');
  const meta = TARGET_LANGUAGES.find((language) => language.code === lang) ?? TARGET_LANGUAGES[0];
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showMissingOnly, setShowMissingOnly] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadingDraft(true);
    setError(null);
    setNotice(null);
    loadTranslationDraft(lang)
      .then((result) => {
        if (alive) setDraft(result.entries ?? {});
      })
      .catch((caught) => {
        if (alive) setError(aiErrorMessage(caught));
      })
      .finally(() => {
        if (alive) setLoadingDraft(false);
      });
    return () => {
      alive = false;
    };
  }, [lang]);

  const source = bundle.locales[lang] ?? {};
  const merged = useMemo(() => ({ ...source, ...draft }), [source, draft]);
  const missing = useMemo(
    () => EN_KEYS.filter((key) => !merged[key] || !String(merged[key]).trim()),
    [merged],
  );
  const translatedCount = EN_KEYS.length - missing.length;
  const draftCount = Object.keys(draft).length;

  const visibleKeys = useMemo(() => {
    const term = search.trim().toLowerCase();
    return EN_KEYS.filter((key) => {
      if (showMissingOnly && !missing.includes(key)) return false;
      if (!term) return true;
      return (
        key.toLowerCase().includes(term) ||
        bundle.english[key].toLowerCase().includes(term) ||
        String(merged[key] ?? '').toLowerCase().includes(term)
      );
    }).slice(0, 120);
  }, [search, showMissingOnly, missing, merged]);

  async function saveDraft() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await saveTranslationDraft(lang, draft);
      setNotice(`Taslak kaydedildi · ${formatNumber(result.count)} kayıt`);
    } catch (caught) {
      setError(aiErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function translateMissing() {
    if (!canManage || busy || missing.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const nextDraft = { ...draft };
    const pendingItems = missing.map((key) => [key, bundle.english[key]] as [string, string]);
    const batches: [string, string][][] = [];
    for (let index = 0; index < pendingItems.length; index += 30) {
      batches.push(pendingItems.slice(index, index + 30));
    }
    let done = 0;
    try {
      for (const batch of batches) {
        setProgress({ done, total: pendingItems.length });
        const result = await translateWithAi({
          lang,
          label: meta.label,
          tone: meta.tone,
          items: batch,
        });
        Object.assign(nextDraft, result.translations);
        setDraft({ ...nextDraft });
        done += batch.length;
        setProgress({ done, total: pendingItems.length });
      }
      await saveTranslationDraft(lang, nextDraft);
      setNotice('Eksik çeviriler üretildi ve taslak kaydedildi.');
    } catch (caught) {
      setError(aiErrorMessage(caught));
      try {
        await saveTranslationDraft(lang, nextDraft);
      } catch {
        // Kısmi taslak kaydedilemezse mevcut durum korunur.
      }
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }

  function buildFile(): string {
    const lines = EN_KEYS.map((key) => {
      const value = merged[key];
      if (!value || !String(value).trim()) return null;
      return `  '${key.replace(/'/g, "\\'")}': ${JSON.stringify(String(value))},`;
    }).filter((line): line is string => Boolean(line));
    return `import { makeLocale } from './makeLocale';\n\nexport const ${lang} = makeLocale({\n${lines.join('\n')}\n});\n`;
  }

  function downloadFile() {
    const content = buildFile();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${lang}.ts`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice(`${lang}.ts indirildi. Dosyayı app/src/i18n/locales/ klasörüne koyun.`);
  }

  async function copyFile() {
    try {
      await navigator.clipboard.writeText(buildFile());
      setNotice('Dosya içeriği panoya kopyalandı.');
    } catch {
      setError('Panoya kopyalama tarayıcı tarafından engellendi.');
    }
  }

  return (
    <>
      <Card title="Çeviri stüdyosu" subtitle="Kaynak metinler uygulamanın güncel dil paketinden gelir.">
        <div className="ai-stats">
          <Badge tone="slate">{formatNumber(EN_KEYS.length)} kaynak anahtar</Badge>
          <Badge tone={missing.length === 0 ? 'green' : 'amber'}>
            {formatNumber(translatedCount)} / {formatNumber(EN_KEYS.length)} çevrili
          </Badge>
          <Badge tone={missing.length === 0 ? 'green' : 'red'}>
            {formatNumber(missing.length)} eksik
          </Badge>
          <Badge tone="blue">{formatNumber(draftCount)} taslak kaydı</Badge>
        </div>

        <div className="form-grid two">
          <Field label="Dil" hint="Kaynak dil İngilizcedir.">
            <select value={lang} onChange={(event) => setLang(event.target.value)} disabled={busy}>
              {TARGET_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.nativeName} ({language.code})
                </option>
              ))}
            </select>
          </Field>
          <div className="field">
            <span>İşlem</span>
            <div className="row gap wrap">
              <button
                className="btn primary"
                onClick={() => void translateMissing()}
                disabled={!canManage || busy || missing.length === 0 || loadingDraft}
              >
                {busy ? 'Çeviriyor…' : `Eksikleri çevir (${formatNumber(missing.length)})`}
              </button>
              <button className="btn" onClick={() => void saveDraft()} disabled={!canManage || busy || loadingDraft}>
                Taslağı kaydet
              </button>
            </div>
          </div>
        </div>

        {progress && (
          <>
            <div className="ai-progress">
              <span style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
            </div>
            <p className="muted small">
              {formatNumber(progress.done)} / {formatNumber(progress.total)} anahtar işlendi
            </p>
          </>
        )}

        <div className="row gap wrap">
          <button className="btn subtle" onClick={() => void copyFile()} disabled={busy}>
            Panoya kopyala
          </button>
          <button className="btn subtle" onClick={downloadFile} disabled={busy}>
            {lang}.ts indir
          </button>
        </div>

        <InfoBanner tone="info">
          Taslaklar sunucuda saklanır. Uygulamaya almak için <code>{lang}.ts</code> dosyasını indirip{' '}
          <code>app/src/i18n/locales/{lang}.ts</code> olarak kaydedin; ardından{' '}
          <code>npm run i18n:verify</code> çalıştırın.
        </InfoBanner>

        {missing.length > 0 && (
          <InfoBanner tone="warning">
            Eksik anahtarlar uygulamada İngilizceye döner. Dosyayı indirmeden önce eksikleri
            tamamlayın.
          </InfoBanner>
        )}

        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}
        {loadingDraft && <Loading label="Taslak yükleniyor…" />}
      </Card>

      <Card
        title="Anahtarlar"
        subtitle={`${formatNumber(visibleKeys.length)} kayıt gösteriliyor. Düzenlemeler taslağa yazılır.`}
        actions={
          <div className="row gap">
            <label className="search-box">
              <input
                placeholder="Anahtar veya metin ara…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={showMissingOnly}
                onChange={(event) => setShowMissingOnly(event.target.checked)}
              />
              <span>Yalnızca eksikler</span>
            </label>
          </div>
        }
        padded={false}
      >
        <div className="table-wrap ai-table">
          <table>
            <thead>
              <tr>
                <th>Anahtar</th>
                <th>İngilizce</th>
                <th>Çeviri</th>
              </tr>
            </thead>
            <tbody>
              {visibleKeys.map((key) => {
                const value = draft[key] ?? source[key] ?? '';
                return (
                  <tr key={key}>
                    <td className="mono small">{key}</td>
                    <td>{bundle.english[key]}</td>
                    <td>
                      <input
                        value={value}
                        onChange={(event) =>
                          setDraft((current) => ({ ...current, [key]: event.target.value }))
                        }
                        disabled={!canManage || busy}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visibleKeys.length === 0 && <Empty title="Eşleşen anahtar yok" />}
        </div>
      </Card>
    </>
  );
}
