import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { friendlyError, rpc } from '../lib/rpc';
import { useAsync } from '../lib/hooks';
import { formatCoins, formatDateTime, formatMoneyMinor, formatNumber, shortId } from '../lib/format';
import { Badge, Card, Empty, ErrorBox, Field, InfoBanner, Loading, Stat } from './ui';

/**
 * Yeni üye hoş geldin arama hakkı (20270501000000_welcome_call_allowance.sql).
 *
 * Sunucu tarafında üç şey yönetilir: ücretsiz dakika sayısı, aranan kişiye
 * yazılan cevap hediyesi ve aynı cihazdan hak devşirmeyi engelleyen limitler.
 * PARA BİRİMİ: bonus_minor ve daily_budget_minor ABD senti'dir (50 = 0,50 $);
 * arayüzde Dolar olarak gösterilir ve Dolar olarak girilir.
 *
 * Kart kendi verisini çeker; migration henüz uygulanmamışsa sunucu fonksiyonu
 * bulunamaz ve kart hata bannerı yerine tamamen gizlenir.
 */

interface WelcomeCallSettings {
  enabled: boolean;
  free_minutes: number;
  bonus_minor: number;
  max_account_age_hours: number;
  max_install_grants: number;
  max_cluster_per_day: number;
  max_risk_score: number;
  daily_budget_minor: number;
  /** Kartın kayıttan itibaren geçerlilik süresi (saat); dolunca geri alınır. */
  card_valid_hours?: number;
  updated_at: string | null;
}

interface WelcomeCallSummary {
  settings: WelcomeCallSettings | null;
  feature_enabled: boolean | null;
  grants_total: number;
  grants_reserved: number;
  grants_available: number;
  grants_consumed: number;
  grants_expired?: number;
  expired_24h?: number;
  card_users_total?: number;
  card_users_24h?: number;
  flagged_users?: number;
  bonus_minor_total: number;
  bonus_minor_today: number;
  platform_coins_total: number;
  covered_calls_7d: number;
  answered_welcome_calls_7d: number;
}

/** Kartı kullanan (attığı aramada hoş geldin dakikası harcanan) hesap. */
interface WelcomeCardUserRow {
  user_id: string;
  username: string | null;
  email: string | null;
  account_status: string | null;
  account_created_at: string | null;
  used_at: string | null;
  age_at_use_minutes: number | null;
  minutes: number;
  bonus_minor: number;
  bonus_paid: boolean;
  welcome_coins: number;
  charged_coins: number;
  end_reason: string | null;
  call_id: string | null;
  callee_id: string | null;
  callee_username: string | null;
  callee_welcome_calls: number;
  device_shared_accounts: number;
  cluster_shared_accounts: number;
  same_device_callee: boolean;
  risk_score: number;
  flags: string[] | null;
}

interface WelcomeGrantRow {
  user_id: string;
  username: string | null;
  email: string | null;
  status: string;
  minutes: number;
  bonus_minor: number;
  install_key: string | null;
  device_count: number;
  risk_score: number;
  reasons: string[] | null;
  call_id: string | null;
  call_status: string | null;
  answered_at: string | null;
  charged_coins: number | null;
  welcome_coins: number | null;
  granted_at: string | null;
  used_at: string | null;
}

/** Migration uygulanmadıysa PGRST202 döner; kart o durumda gösterilmez. */
function isMissingRail(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.includes('Could not find the function') || raw.includes('schema cache');
}

function usdInput(minor: number | null | undefined): string {
  return ((minor ?? 0) / 100).toFixed(2);
}

function toMinor(usd: string): number | null {
  const value = Number(usd);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

const STATUS_TONES: Record<string, 'green' | 'blue' | 'gray' | 'amber' | 'red'> = {
  available: 'blue',
  reserved: 'amber',
  consumed: 'green',
  expired: 'red',
  yok: 'gray',
};

const STATUS_LABELS: Record<string, string> = {
  available: 'hazır',
  reserved: 'askıda',
  consumed: 'kullanıldı',
  expired: 'geri alındı',
  yok: 'yok',
};

/** Kötüye kullanım işaretleri (admin_list_welcome_card_users). */
const FLAG_META: Record<string, { label: string; hint: string }> = {
  'ayni-cihaz': { label: 'Aynı cihaz', hint: 'Aynı kurulumda başka hesapla birlikte kart kullanılmış.' },
  'ayni-cihaz-cevapci': { label: 'Aynı cihazdaki cevaplayan', hint: 'Arandığı kişi de aynı cihazdan.' },
  'ayni-cevapci': { label: 'Tekrarlayan cevaplayan', hint: 'Aynı kişi 3+ farklı hesaptan hoş geldin araması almış.' },
  riskli: { label: 'Riskli kayıt', hint: 'Kayıt risk puanı tavanı aşılmış.' },
  'cihaz-kumesi': { label: 'Cihaz kümesi', hint: 'Aynı cihaz izini çok sayıda hesapla paylaşıyor.' },
};

function ageAtUseLabel(minutes: number | null): string {
  if (minutes == null) return '—';
  if (minutes < 60) return `${minutes} dk`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
  return `${Math.floor(minutes / 1440)} gün ${Math.floor((minutes % 1440) / 60)} sa`;
}

export function WelcomeCallCard({ canManage }: { canManage: boolean }) {
  const { hasPermission } = useAuth();
  const canRead = hasPermission('finance.view') || hasPermission('calls.view');
  const showEmails = hasPermission('users.email.view');

  const summary = useAsync<WelcomeCallSummary>(
    () => rpc<WelcomeCallSummary>('admin_welcome_call_summary'),
    [],
  );
  const grants = useAsync<WelcomeGrantRow[]>(
    () => rpc<WelcomeGrantRow[]>('admin_list_welcome_grants', { p_limit: 25 }),
    [],
  );
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const cardUsers = useAsync<WelcomeCardUserRow[]>(
    () =>
      rpc<WelcomeCardUserRow[]>('admin_list_welcome_card_users', {
        p_limit: 50,
        p_only_flagged: flaggedOnly,
      }),
    [flaggedOnly],
  );

  const settings = summary.data?.settings ?? null;
  const [enabled, setEnabled] = useState(true);
  const [minutes, setMinutes] = useState('2');
  const [bonusUsd, setBonusUsd] = useState('0.50');
  const [cardHours, setCardHours] = useState('2');
  const [ageHours, setAgeHours] = useState('72');
  const [installGrants, setInstallGrants] = useState('1');
  const [clusterPerDay, setClusterPerDay] = useState('4');
  const [maxRisk, setMaxRisk] = useState('55');
  const [budgetUsd, setBudgetUsd] = useState('0');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!settings) return;
    setEnabled(Boolean(settings.enabled));
    setMinutes(String(settings.free_minutes ?? 0));
    setBonusUsd(usdInput(settings.bonus_minor));
    setAgeHours(String(settings.max_account_age_hours ?? 0));
    setInstallGrants(String(settings.max_install_grants ?? 0));
    setClusterPerDay(String(settings.max_cluster_per_day ?? 0));
    setMaxRisk(String(settings.max_risk_score ?? 0));
    setBudgetUsd(usdInput(settings.daily_budget_minor));
    setCardHours(String(settings.card_valid_hours ?? 2));
    setReason('');
  }, [settings]);

  const dirty = useMemo(() => {
    if (!settings) return false;
    return (
      enabled !== Boolean(settings.enabled) ||
      minutes !== String(settings.free_minutes ?? 0) ||
      bonusUsd !== usdInput(settings.bonus_minor) ||
      ageHours !== String(settings.max_account_age_hours ?? 0) ||
      installGrants !== String(settings.max_install_grants ?? 0) ||
      clusterPerDay !== String(settings.max_cluster_per_day ?? 0) ||
      maxRisk !== String(settings.max_risk_score ?? 0) ||
      budgetUsd !== usdInput(settings.daily_budget_minor) ||
      cardHours !== String(settings.card_valid_hours ?? 2)
    );
  }, [bonusUsd, budgetUsd, cardHours, clusterPerDay, enabled, installGrants, maxRisk, minutes, settings, ageHours]);

  async function save() {
    if (!canManage || busy) return;
    const bonusMinor = toMinor(bonusUsd);
    const budgetMinor = toMinor(budgetUsd);
    const checks: [boolean, string][] = [
      [reason.trim().length >= 3, 'Gerekçe en az 3 karakter olmalıdır.'],
      [Number(minutes) >= 1 && Number(minutes) <= 10, 'Ücretsiz dakika 1 ile 10 arasında olmalıdır.'],
      [Number(cardHours) >= 1 && Number(cardHours) <= 72, 'Kart geçerlilik süresi 1 ile 72 saat arasında olmalıdır.'],
      [bonusMinor != null && bonusMinor >= 0 && bonusMinor <= 100000, 'Cevap hediyesi 0 ile 1000 $ arasında olmalıdır.'],
      [Number(ageHours) >= 1 && Number(ageHours) <= 720, 'Hesap yaşı penceresi 1 ile 720 saat arasında olmalıdır.'],
      [Number(installGrants) >= 0 && Number(installGrants) <= 10, 'Kurulum başına hak 0 ile 10 arasında olmalıdır.'],
      [Number(clusterPerDay) >= 0 && Number(clusterPerDay) <= 100, 'Cihaz kümesi günlük hakkı 0 ile 100 arasında olmalıdır.'],
      [Number(maxRisk) >= 0 && Number(maxRisk) <= 100, 'Risk tavanı 0 ile 100 arasında olmalıdır.'],
      [budgetMinor != null && budgetMinor >= 0 && budgetMinor <= 100000000, 'Günlük bütçe 0 (sınırsız) ile 1.000.000 $ arasında olmalıdır.'],
    ];
    const failed = checks.find(([ok]) => !ok);
    if (failed) {
      setFormError(failed[1]);
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await rpc('admin_update_welcome_call_settings', {
        p_enabled: enabled,
        p_free_minutes: Number(minutes),
        p_bonus_minor: bonusMinor,
        p_max_account_age_hours: Number(ageHours),
        p_max_install_grants: Number(installGrants),
        p_max_cluster_per_day: Number(clusterPerDay),
        p_max_risk_score: Number(maxRisk),
        p_daily_budget_minor: budgetMinor,
        p_reason: reason.trim(),
        p_card_valid_hours: Number(cardHours),
      });
      setNotice('Hoş geldin arama ayarları güncellendi ve denetim kaydına yazıldı.');
      summary.reload();
      grants.reload();
      cardUsers.reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canRead) return null;

  if (summary.loading && !summary.data) {
    return (
      <Card title="Hoş geldin arama hakkı" subtitle="Yeni üyenin ilk dakikaları.">
        <Loading />
      </Card>
    );
  }

  if (!summary.data) {
    if (summary.error && isMissingRail(summary.error)) return null;
    return (
      <Card title="Hoş geldin arama hakkı" subtitle="Yeni üyenin ilk dakikaları.">
        {summary.error && <ErrorBox error={friendlyError(summary.error)} onRetry={summary.reload} />}
      </Card>
    );
  }

  const data = summary.data;
  const answeredRate =
    data.covered_calls_7d > 0
      ? Math.round((data.answered_welcome_calls_7d / data.covered_calls_7d) * 100)
      : null;

  return (
    <Card
      title="Hoş geldin arama hakkı"
      subtitle="Yeni üyenin ilk dakikalarını platform karşılar; aranan kişi normal kazancına ek olarak cevap hediyesi alır."
    >
      <div className="stats-grid tight">
        <Stat
          label="Ayrılmış hak"
          value={formatNumber(data.grants_total)}
          hint={`kullanıldı ${formatNumber(data.grants_consumed)} · askıda ${formatNumber(data.grants_reserved)} · hazır ${formatNumber(data.grants_available)}${
            (data.grants_expired ?? 0) > 0 ? ` · geri alındı ${formatNumber(data.grants_expired)}` : ''
          }`}
        />
        <Stat
          label="Kartı kullanan hesap"
          value={formatNumber(data.card_users_total ?? data.grants_consumed)}
          hint={`son 24 saatte ${formatNumber(data.card_users_24h ?? 0)} · işaretli ${formatNumber(data.flagged_users ?? 0)}`}
          tone={(data.flagged_users ?? 0) > 0 ? 'warning' : 'default'}
        />
        <Stat
          label="Süresi dolup geri alınan kart"
          value={formatNumber(data.expired_24h ?? 0)}
          hint={`son 24 saat · toplam ${formatNumber(data.grants_expired ?? 0)}`}
        />
        <Stat
          label="Bugün ödenen hediye"
          value={formatMoneyMinor(data.bonus_minor_today)}
          hint={`toplam ${formatMoneyMinor(data.bonus_minor_total)}`}
        />
        <Stat
          label="Platformun karşıladığı coin"
          value={formatCoins(data.platform_coins_total)}
          hint="hoş geldin dakikalarında arayanın cüzdanı düşmez"
        />
        <Stat
          label="Son 7 gün"
          value={formatNumber(data.covered_calls_7d)}
          hint={
            answeredRate == null
              ? 'hoş geldin dakikalı arama'
              : `cevaplanan %${answeredRate} · ${formatNumber(data.answered_welcome_calls_7d)} arama`
          }
          tone={answeredRate != null && answeredRate < 40 ? 'warning' : 'default'}
        />
      </div>

      <InfoBanner title="Uygulama tarafı" tone={data.feature_enabled === false ? 'warning' : 'info'}>
        {data.feature_enabled
          ? `Özellik bayrağı açık: Keşfet ve arama geçmişi ekranlarındaki hoş geldin kartı ve rozetler görünür. Kart, kayıttan itibaren ${data.settings?.card_valid_hours ?? 2} saat içinde kullanılmazsa geri alınır ve sahibine uygulama içi + push bildirim gider.`
          : 'Özellik bayrağı kapalı: yeni karta hak tanınmaz, uygulamadaki hoş geldin kartı ve rozetler çizilmez, süre dolumu işi de çalışmaz. Açmak için “Özellik Kontrolü” ekranını kullan.'}
      </InfoBanner>

      <div className="form-grid two">
        <Field label="Hoş geldin dakikası açık" hint="Kapatınca yeni hesaplara hak tanınmaz; yürüyen görüşmeler bakiye kuralıyla devam eder.">
          <select
            value={enabled ? '1' : '0'}
            disabled={!canManage || busy}
            onChange={(event) => setEnabled(event.target.value === '1')}
          >
            <option value="1">Açık</option>
            <option value="0">Kapalı</option>
          </select>
        </Field>
        <Field label="Ücretsiz dakika" hint="Hakka bağlanan dakikanın üst sınırı (1-10).">
          <input
            type="number"
            min={1}
            max={10}
            value={minutes}
            disabled={!canManage || busy}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </Field>
        <Field
          label="Kart geçerlilik süresi (saat)"
          hint="Kart kayıttan itibaren bu süre içinde harcanmazsa geri alınır; sahibine 'kartın geri alındı' bildirimi gider (1-72). 5 dakikada bir kontrol edilir."
        >
          <input
            type="number"
            min={1}
            max={72}
            value={cardHours}
            disabled={!canManage || busy}
            onChange={(event) => setCardHours(event.target.value)}
          />
        </Field>
        <Field label="Cevap hediyesi (USD)" hint="Aramayı cevaplayan kişiye kazanç olarak yazılır. 0,50 $ = 50 senti.">
          <input
            type="number"
            min={0}
            max={1000}
            step={0.01}
            value={bonusUsd}
            disabled={!canManage || busy}
            onChange={(event) => setBonusUsd(event.target.value)}
          />
        </Field>
        <Field label="Günlük bütçe (USD)" hint="0 = sınırsız. Bütçe dolunca o gün yeni hak tanınmaz.">
          <input
            type="number"
            min={0}
            step={0.01}
            value={budgetUsd}
            disabled={!canManage || busy}
            onChange={(event) => setBudgetUsd(event.target.value)}
          />
        </Field>
        <Field label="Hesap yaşı penceresi (saat)" hint="Kayıttan kaç saat sonrasına kadar hak verilir.">
          <input
            type="number"
            min={1}
            max={720}
            value={ageHours}
            disabled={!canManage || busy}
            onChange={(event) => setAgeHours(event.target.value)}
          />
        </Field>
        <Field label="Kurulum başına hak" hint="Aynı uygulama kurulumunda kaç hesap hakkı kullanabilir.">
          <input
            type="number"
            min={0}
            max={10}
            value={installGrants}
            disabled={!canManage || busy}
            onChange={(event) => setInstallGrants(event.target.value)}
          />
        </Field>
        <Field label="Cihaz kümesi / gün" hint="Aynı cihaz izinden günde en fazla kaç hak kullanılır.">
          <input
            type="number"
            min={0}
            max={100}
            value={clusterPerDay}
            disabled={!canManage || busy}
            onChange={(event) => setClusterPerDay(event.target.value)}
          />
        </Field>
        <Field label="Risk tavanı" hint="Kayıt risk puanı bu değeri aşan hesap hak alamaz.">
          <input
            type="number"
            min={0}
            max={100}
            value={maxRisk}
            disabled={!canManage || busy}
            onChange={(event) => setMaxRisk(event.target.value)}
          />
        </Field>
      </div>

      {formError && <div className="alert error">{formError}</div>}
      {notice && <div className="alert success">{notice}</div>}
      {settings?.updated_at ? (
        <p className="muted small">Son ayar güncellemesi: {formatDateTime(settings.updated_at)}</p>
      ) : null}

      {canManage ? (
        <>
          <Field label="Gerekçe" required hint="Denetim kaydına yazılır.">
            <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <button className="btn primary" onClick={save} disabled={busy || !dirty}>
            {busy ? 'Kaydediliyor…' : dirty ? 'Hoş geldin ayarlarını kaydet' : 'Değişiklik yok'}
          </button>
        </>
      ) : (
        <p className="muted small">Değiştirmek için finans ayarı yetkisi gerekir.</p>
      )}

      <h4>Son hak kayıtları</h4>
      {grants.loading && !grants.data && <Loading />}
      {grants.error && !grants.data && (
        <ErrorBox error={friendlyError(grants.error)} onRetry={grants.reload} />
      )}
      {grants.data && grants.data.length === 0 && (
        <Empty title="Henüz hak tanınmamış" hint="Yeni kayıt oldukça haklar burada listelenir." />
      )}
      {grants.data && grants.data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Hesap</th>
                <th>Durum</th>
                <th>Dakika</th>
                <th>Hediye</th>
                <th>Cihaz</th>
                <th>Görüşme</th>
                <th>Kullanım</th>
              </tr>
            </thead>
            <tbody>
              {grants.data.map((row) => (
                <tr key={row.user_id}>
                  <td>
                    <strong>{row.username ? `@${row.username}` : shortId(row.user_id)}</strong>
                    {showEmails && row.email ? (
                      <span className="muted small"> · {row.email}</span>
                    ) : null}
                    <span className="muted small">
                      {' '}
                      · {row.install_key ? shortId(row.install_key) : 'anahtar yok'} · risk {row.risk_score}
                    </span>
                    {row.reasons && row.reasons.length > 0 ? (
                      <span className="muted small"> · {row.reasons.join(', ')}</span>
                    ) : null}
                  </td>
                  <td>
                    <Badge tone={STATUS_TONES[row.status] ?? 'gray'}>
                      {STATUS_LABELS[row.status] ?? row.status}
                    </Badge>
                  </td>
                  <td>{row.minutes}</td>
                  <td>{formatMoneyMinor(row.bonus_minor)}</td>
                  <td>{row.device_count}</td>
                  <td>
                    {row.call_status ? (
                      <>
                        {row.call_status}
                        <span className="muted small">
                          {' '}
                          · ücretli {formatCoins(row.charged_coins)} · karşalanan {formatCoins(row.welcome_coins)}
                        </span>
                      </>
                    ) : (
                      <span className="muted small">arama yok</span>
                    )}
                  </td>
                  <td>
                    <span className="muted small">{row.used_at ? formatDateTime(row.used_at) : '—'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {grants.data && grants.data.length > 0 && (
        <p className="muted small">
          Yalnızca son 25 kayıt listelenir. Cihaz anahtarı hash olarak saklanır; aynı anahtarı paylaşan
          hesaplar tek kurulum sayılır.
        </p>
      )}

      <h4>Kartı kullanan hesaplar</h4>
      <p className="muted small">
        Hoş geldin kartını gerçekten harcayan (arama başlatan) hesaplar. İşaretli satırlar kötüye kullanım
        şüphelisidir; incelemek için hesaba bak. İşaretler: aynı cihazda başka hesapla kart kullanımı, aranan
        kişinin aynı cihazda olması, aynı kişinin 3+ hesaptan aranması, risk tavanı aşımı, cihaz kümesi.
      </p>
      <label className="muted small" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={flaggedOnly}
          onChange={(event) => setFlaggedOnly(event.target.checked)}
        />
        Yalnızca işaretliler
      </label>
      {cardUsers.loading && !cardUsers.data && <Loading />}
      {cardUsers.error && !cardUsers.data && (
        <ErrorBox error={friendlyError(cardUsers.error)} onRetry={cardUsers.reload} />
      )}
      {cardUsers.data && cardUsers.data.length === 0 && (
        <Empty
          title={flaggedOnly ? 'İşaretli hesap yok' : 'Henüz kartı kullanan hesap yok'}
          hint={
            flaggedOnly
              ? 'Şu an kötüye kullanım işareti taşıyan hesap bulunmuyor.'
              : 'Kart bir aramada harcandığında hesap burada listelenir.'
          }
        />
      )}
      {cardUsers.data && cardUsers.data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Hesap</th>
                <th>Kullanım</th>
                <th>Hediye</th>
                <th>Aranan kişi</th>
                <th>Görüşme</th>
                <th>Kötüye kullanım</th>
              </tr>
            </thead>
            <tbody>
              {cardUsers.data.map((row) => (
                <tr key={`${row.user_id}-${row.call_id ?? 'x'}`}>
                  <td>
                    <strong>{row.username ? `@${row.username}` : shortId(row.user_id)}</strong>
                    {showEmails && row.email ? <span className="muted small"> · {row.email}</span> : null}
                    <span className="muted small">
                      {' '}
                      · risk {row.risk_score} · hesap {ageAtUseLabel(row.age_at_use_minutes)} yaşındaydı
                    </span>
                    {row.account_status && row.account_status !== 'active' ? (
                      <span className="muted small"> · durum {row.account_status}</span>
                    ) : null}
                  </td>
                  <td>
                    <span className="muted small">
                      {row.used_at ? formatDateTime(row.used_at) : '—'} · {row.minutes} dk
                    </span>
                  </td>
                  <td>
                    {formatMoneyMinor(row.bonus_minor)}
                    <span className="muted small"> · {row.bonus_paid ? 'ödendi' : 'ödenmedi'}</span>
                  </td>
                  <td>
                    {row.callee_id ? (
                      <>
                        <strong>{row.callee_username ? `@${row.callee_username}` : shortId(row.callee_id)}</strong>
                        {row.callee_welcome_calls > 1 ? (
                          <span className="muted small"> · {row.callee_welcome_calls} hesap</span>
                        ) : null}
                      </>
                    ) : (
                      <span className="muted small">—</span>
                    )}
                  </td>
                  <td>
                    <span className="muted small">
                      karşılanan {formatCoins(row.welcome_coins)} · ücretli {formatCoins(row.charged_coins)}
                      {row.end_reason ? ` · ${row.end_reason}` : ''}
                    </span>
                  </td>
                  <td>
                    {row.flags && row.flags.length > 0 ? (
                      row.flags.map((flag) => (
                        <span key={flag} title={FLAG_META[flag]?.hint ?? flag}>
                          <Badge tone="red">{FLAG_META[flag]?.label ?? flag}</Badge>{' '}
                        </span>
                      ))
                    ) : (
                      <Badge tone="gray">işaret yok</Badge>
                    )}
                    {row.device_shared_accounts > 0 ? (
                      <span className="muted small"> · aynı kurulumda {row.device_shared_accounts} hesap</span>
                    ) : null}
                    {row.cluster_shared_accounts > 0 ? (
                      <span className="muted small"> · cihaz izi {row.cluster_shared_accounts} hesap</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cardUsers.data && cardUsers.data.length > 0 && (
        <p className="muted small">
          En fazla 50 kayıt listelenir; işaretli satırlar en üstte. Kullanım anındaki hesap yaşı, aynı cihazdan
          dakikalar içinde kart harcandığını gösterir.
        </p>
      )}
    </Card>
  );
}
