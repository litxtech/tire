import { useState } from 'react';
import {
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  ReasonModal,
} from '../../components/ui';
import { useAsync } from '../../lib/hooks';
import { friendlyError, rpc } from '../../lib/rpc';
import type { ContentModule } from './shared';

export function NumbersTab({
  module,
  hasPermission,
}: {
  module: ContentModule;
  hasPermission: (permission: string) => boolean;
}) {
  if (module === 'wallet') return <WalletNumbers hasPermission={hasPermission} />;
  if (module === 'invite') return <InviteNumbers hasPermission={hasPermission} />;
  return <AgencyNumbers hasPermission={hasPermission} />;
}

function minorToUsd(minor: number | null | undefined): string {
  if (minor == null) return '';
  return String(Number((minor / 100).toFixed(2)));
}

function usdToMinor(value: string): number | null {
  const parsed = Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100);
}

function microsToUsd(micros: number | null | undefined): string {
  if (micros == null) return '';
  return String(Number((micros / 1_000_000).toFixed(6)));
}

function secondsToHours(seconds: number | null | undefined): string {
  if (seconds == null) return '';
  return String(Number((seconds / 3600).toFixed(2)));
}

function hoursToSeconds(value: string): number | null {
  const parsed = Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 3600);
}

function toInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

function minorInput(minor: number | null | undefined): string {
  return (Number(minor ?? 0) / 100).toFixed(2);
}

/** Dolar girişini (0.05, 0,05, 1) cent değerine çevirir; 0 kabul edilir. */
function parseRewardMinor(input: string): number | null {
  const value = input.trim().replace(',', '.');
  if (value === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const cents = `${fraction}00`.slice(0, 2);
  const minor = Number(whole) * 100 + Number(cents);
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > 100000) return null;
  return minor;
}

/* ------------------------------------------------------------------ */
/* Cüzdan: çekim parametreleri + coin USD değeri                     */
/* ------------------------------------------------------------------ */

interface PlatformResponse {
  platform: Record<string, unknown>;
  finance: {
    commission_rate_bps: number | null;
    usd_per_coin_micros: number | null;
    min_withdrawal_minor: number;
    max_withdrawal_minor: number | null;
    earnings_hold_hours: number | null;
    payout_provider: string | null;
    payout_cadence: string;
    payout_weekday: number;
    payout_batch_day: number;
  };
}

interface WalletForm {
  minWithdrawal: string;
  maxWithdrawal: string;
  holdHours: string;
  provider: string;
  usdPerCoin: string;
}

function WalletNumbers({ hasPermission }: { hasPermission: (permission: string) => boolean }) {
  const canView = hasPermission('settings.view');
  const canEdit = hasPermission('finance.settings');
  const { data, loading, error, reload } = useAsync<PlatformResponse | null>(
    () => (canView ? rpc<PlatformResponse>('admin_get_platform_settings') : Promise.resolve(null)),
    [canView],
  );
  const [form, setForm] = useState<WalletForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);

  const current: WalletForm | null =
    data && !form
      ? {
          minWithdrawal: minorToUsd(data.finance.min_withdrawal_minor),
          maxWithdrawal: minorToUsd(data.finance.max_withdrawal_minor),
          holdHours:
            data.finance.earnings_hold_hours == null
              ? ''
              : String(data.finance.earnings_hold_hours),
          provider: data.finance.payout_provider ?? '',
          usdPerCoin: microsToUsd(data.finance.usd_per_coin_micros),
        }
      : null;
  const model = form ?? current;

  function requestSave() {
    if (!model || !data) return;
    setActionError(null);
    const minMinor = usdToMinor(model.minWithdrawal);
    if (minMinor == null || minMinor < 2000) {
      setActionError('Minimum çekim tutarı en az 20 USD olmalıdır (platform alt sınırı).');
      return;
    }
    const maxMinor = model.maxWithdrawal.trim() === '' ? null : usdToMinor(model.maxWithdrawal);
    if (model.maxWithdrawal.trim() !== '' && maxMinor == null) {
      setActionError('Maksimum çekim tutarı geçerli bir sayı olmalıdır.');
      return;
    }
    if (maxMinor != null && maxMinor < minMinor) {
      setActionError('Maksimum tutar minimumdan küçük olamaz.');
      return;
    }
    const hold = model.holdHours.trim() === '' ? null : toInt(model.holdHours);
    if (model.holdHours.trim() !== '' && (hold == null || hold < 0 || hold > 720)) {
      setActionError('Bekleme süresi 0-720 saat arasında tam sayı olmalıdır.');
      return;
    }
    if (model.provider.trim().length > 40) {
      setActionError('Ödeme sağlayıcı notu en fazla 40 karakter olabilir.');
      return;
    }
    const usd = Number(model.usdPerCoin.replace(',', '.'));
    if (!(usd > 0)) {
      setActionError('Coin başına USD değeri sıfırdan büyük olmalıdır.');
      return;
    }
    setReasonOpen(true);
  }

  async function confirmSave(reason: string) {
    if (!model || !data) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_payout_settings', {
        p_payout_provider: model.provider.trim() || null,
        p_earnings_hold_hours:
          model.holdHours.trim() === '' ? null : toInt(model.holdHours),
        p_min_withdrawal_minor: usdToMinor(model.minWithdrawal),
        p_max_withdrawal_minor:
          model.maxWithdrawal.trim() === '' ? null : usdToMinor(model.maxWithdrawal),
        p_reason: reason,
      });
      const usdMicros = Math.round(Number(model.usdPerCoin.replace(',', '.')) * 1_000_000);
      if (usdMicros !== data.finance.usd_per_coin_micros) {
        await rpc('admin_set_usd_per_coin', {
          p_usd_per_coin_micros: usdMicros,
          p_reason: reason,
        });
      }
      setReasonOpen(false);
      setForm(null);
      setNotice(
        'Cüzdan sayısal ayarları kaydedildi. Yeni limitler sonraki çekim taleplerinde geçerli olur; mevcut görüşmelerin kilitli değerleri değişmez.',
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canView) {
    return (
      <InfoBanner title="Görüntüleme yetkisi yok" tone="warning">
        Cüzdan sayısal ayarlarını görmek için ayar görüntüleme (settings.view) yetkisi gerekir.
      </InfoBanner>
    );
  }

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || !model) return <Empty title="Ayar bulunamadı" />;

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      {actionError && !reasonOpen && <div className="alert error">{actionError}</div>}

      <InfoBanner title="Cüzdan sayısal ayarları" tone="info">
        Çekim limitleri, kazanç bekleme süresi ve coin USD değeri anında geçerli olur. Komisyon oranı
        bu sayfada değişmez; Komisyon sayfasından planlanır.
      </InfoBanner>

      {!canEdit && (
        <InfoBanner title="Salt görüntüleme" tone="warning">
          Değiştirmek için finans parametreleri (finance.settings) yetkisi gerekir.
        </InfoBanner>
      )}

      <Card title="Para çekme parametreleri" subtitle="Minimum 20 USD korunur; maksimum boşsa üst limit yoktur.">
        <div className="form-grid two">
          <Field label="Minimum çekim (USD)" required>
            <input
              type="number"
              inputMode="decimal"
              min={20}
              step="0.01"
              disabled={!canEdit}
              value={model.minWithdrawal}
              onChange={(event) => setForm({ ...model, minWithdrawal: event.target.value })}
            />
          </Field>
          <Field label="Maksimum çekim (USD)" hint="Boş bırakılırsa üst limit yoktur.">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              disabled={!canEdit}
              value={model.maxWithdrawal}
              onChange={(event) => setForm({ ...model, maxWithdrawal: event.target.value })}
            />
          </Field>
          <Field label="Kazanç bekleme süresi (saat)" hint="0-720 saat. Kazançlar bu süre sonra çekilebilir.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={720}
              step="1"
              disabled={!canEdit}
              value={model.holdHours}
              onChange={(event) => setForm({ ...model, holdHours: event.target.value })}
            />
          </Field>
          <Field label="Coin başına USD değeri" hint="Örn. 0.01 = 100 coin 1 USD.">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              disabled={!canEdit}
              value={model.usdPerCoin}
              onChange={(event) => setForm({ ...model, usdPerCoin: event.target.value })}
            />
          </Field>
          <Field label="Ödeme sağlayıcı notu" hint="Çekim incelemesinde görünür; boş bırakılabilir.">
            <input
              type="text"
              maxLength={40}
              disabled={!canEdit}
              value={model.provider}
              onChange={(event) => setForm({ ...model, provider: event.target.value })}
            />
          </Field>
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
          Güncel komisyon oranı:{' '}
          {data.finance.commission_rate_bps == null
            ? 'tanımsız'
            : `%${(data.finance.commission_rate_bps / 100).toFixed(2)}`}
          {' · '}Ödeme periyodu: {data.finance.payout_cadence}
        </div>
        {canEdit && (
          <div className="row gap end" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={busy} onClick={requestSave}>
              Kaydet
            </button>
          </div>
        )}
      </Card>

      <ReasonModal
        open={reasonOpen}
        title="Cüzdan ayarlarını kaydet"
        description="Değişiklikler denetim kaydına gerekçesiyle yazılır."
        confirmLabel="Kaydet"
        minReasonLength={3}
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setReasonOpen(false);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void confirmSave(reason)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Davet: kampanya ödül tutarları ve koşulları                        */
/* ------------------------------------------------------------------ */

interface ReferralCampaign {
  id: string;
  name: string;
  status: string;
  expiration_days: number;
  registration_reward_coins: number;
  first_call_reward_coins: number;
  spending_reward_coins: number;
  final_bonus_coins: number;
  registration_reward_minor: number;
  first_call_reward_minor: number;
  spending_reward_minor: number;
  final_bonus_minor: number;
  min_call_seconds: number;
  min_spend_coins: number;
  max_referral_age_days: number;
  leaderboard_enabled: boolean;
  leaderboard_prize_coins: number;
  risk_review_threshold: number;
  risk_hold_threshold: number;
}

interface ReferralSummary {
  campaign: (ReferralCampaign & Record<string, unknown>) | null;
}

interface InviteForm {
  registration: string;
  firstCall: string;
  spending: string;
  finalBonus: string;
  minCallSeconds: string;
  minSpend: string;
  expirationDays: string;
  maxAgeDays: string;
  leaderboardEnabled: boolean;
  prize: string;
  riskReview: string;
  riskHold: string;
}

function InviteNumbers({ hasPermission }: { hasPermission: (permission: string) => boolean }) {
  const canView = hasPermission('invite.view');
  const canEdit = hasPermission('invite.manage');
  const { data, loading, error, reload } = useAsync<ReferralSummary | null>(
    () => (canView ? rpc<ReferralSummary>('admin_referral_summary') : Promise.resolve(null)),
    [canView],
  );
  const [form, setForm] = useState<InviteForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);

  const campaign = data?.campaign ?? null;
  const current: InviteForm | null =
    campaign && !form
      ? {
          registration: minorInput(campaign.registration_reward_minor),
          firstCall: minorInput(campaign.first_call_reward_minor),
          spending: minorInput(campaign.spending_reward_minor),
          finalBonus: minorInput(campaign.final_bonus_minor),
          minCallSeconds: String(campaign.min_call_seconds ?? 0),
          minSpend: String(campaign.min_spend_coins ?? 0),
          expirationDays: String(campaign.expiration_days ?? 30),
          maxAgeDays: String(campaign.max_referral_age_days ?? 30),
          leaderboardEnabled: Boolean(campaign.leaderboard_enabled),
          prize: String(campaign.leaderboard_prize_coins ?? 0),
          riskReview: String(campaign.risk_review_threshold ?? 0),
          riskHold: String(campaign.risk_hold_threshold ?? 0),
        }
      : null;
  const model = form ?? current;

  function requestSave() {
    if (!model) return;
    setActionError(null);
    const regMinor = parseRewardMinor(model.registration);
    const callMinor = parseRewardMinor(model.firstCall);
    const spendMinor = parseRewardMinor(model.spending);
    const finalMinor = parseRewardMinor(model.finalBonus);
    if (regMinor === null || callMinor === null || spendMinor === null || finalMinor === null) {
      setActionError('Ödülleri dolar olarak girin (örn. 0.05, 0.10). En fazla 2 ondalık, en çok 1000 USD.');
      return;
    }
    const rules: Array<[string, number | null, number, string]> = [
      ['Asgari görüşme süresi', toInt(model.minCallSeconds), 1, ''],
      ['Asgari harcama (coin)', toInt(model.minSpend), 0, ''],
      ['Davet geçerlilik süresi (gün)', toInt(model.expirationDays), 1, ''],
      ['Azami davet yaşı (gün)', toInt(model.maxAgeDays), 1, ''],
      ['Liderlik ödülü (coin)', toInt(model.prize), 0, ''],
      ['Risk inceleme eşiği', toInt(model.riskReview), 0, ''],
      ['Risk bekletme eşiği', toInt(model.riskHold), 0, ''],
    ];
    for (const [label, value, min] of rules) {
      if (value == null || value < min) {
        setActionError(`${label} en az ${min} olan bir tam sayı olmalıdır.`);
        return;
      }
    }
    setReasonOpen(true);
  }

  async function confirmSave(reason: string) {
    if (!model) return;
    const regMinor = parseRewardMinor(model.registration);
    const callMinor = parseRewardMinor(model.firstCall);
    const spendMinor = parseRewardMinor(model.spending);
    const finalMinor = parseRewardMinor(model.finalBonus);
    if (regMinor === null || callMinor === null || spendMinor === null || finalMinor === null) {
      setActionError('Ödülleri dolar olarak girin (örn. 0.05, 0.10). En fazla 2 ondalık, en çok 1000 USD.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_referral_campaign', {
        p_patch: {
          registration_reward_coins: 0,
          first_call_reward_coins: 0,
          spending_reward_coins: 0,
          final_bonus_coins: 0,
          registration_reward_minor: regMinor,
          first_call_reward_minor: callMinor,
          spending_reward_minor: spendMinor,
          final_bonus_minor: finalMinor,
          min_call_seconds: toInt(model.minCallSeconds),
          min_spend_coins: toInt(model.minSpend),
          expiration_days: toInt(model.expirationDays),
          max_referral_age_days: toInt(model.maxAgeDays),
          leaderboard_enabled: model.leaderboardEnabled,
          leaderboard_prize_coins: toInt(model.prize),
          risk_review_threshold: toInt(model.riskReview),
          risk_hold_threshold: toInt(model.riskHold),
        },
        p_reason: reason,
      });
      setReasonOpen(false);
      setForm(null);
      setNotice(
        'Davet kampanyası sayısal ayarları kaydedildi. Aşama ödülleri USD olarak güncellendi ve kazananın çekilebilir kazanç bakiyesine eklenir; geçmiş ödüller etkilenmez.',
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canView) {
    return (
      <InfoBanner title="Görüntüleme yetkisi yok" tone="warning">
        Davet sayısal ayarlarını görmek için davet görüntüleme (invite.view) yetkisi gerekir.
      </InfoBanner>
    );
  }

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!campaign || !model) {
    return (
      <Empty
        title="Aktif davet kampanyası yok"
        hint="Ödül tutarlarını düzenlemek için önce Davet sayfasından bir kampanya oluşturun."
      />
    );
  }

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      {actionError && !reasonOpen && <div className="alert error">{actionError}</div>}

      <InfoBanner title="Davet sayısal ayarları" tone="info">
        {campaign.name} kampanyasının ödül ve koşul sayıları. Kampanya adı, tarihleri, ülke kısıtları ve
        aşama metinleri Davet sayfasından düzenlenir. Ödüller USD olarak girilir, kazananın çekilebilir
        kazanç bakiyesine eklenir; değişiklikler aşama kartlarına işlenir.
      </InfoBanner>

      {!canEdit && (
        <InfoBanner title="Salt görüntüleme" tone="warning">
          Değiştirmek için davet yönetimi (invite.manage) yetkisi gerekir.
        </InfoBanner>
      )}

      <Card title="Ödül tutarları (USD)">
        <div className="form-grid two">
          <Field label="Kayıt ödülü (USD)" hint="Davetli kayıt olunca çekilebilir kazanç bakiyesine eklenir. Örn. 0.05">
            <input
              type="number"
              step="0.01"
              min={0}
              disabled={!canEdit}
              value={model.registration}
              onChange={(event) => setForm({ ...model, registration: event.target.value })}
            />
          </Field>
          <Field label="İlk görüşme ödülü (USD)" hint="Asgari süreli ilk görüşmeden sonra.">
            <input
              type="number"
              step="0.01"
              min={0}
              disabled={!canEdit}
              value={model.firstCall}
              onChange={(event) => setForm({ ...model, firstCall: event.target.value })}
            />
          </Field>
          <Field label="Harcama ödülü (USD)" hint="Asgari harcama tamamlanınca.">
            <input
              type="number"
              step="0.01"
              min={0}
              disabled={!canEdit}
              value={model.spending}
              onChange={(event) => setForm({ ...model, spending: event.target.value })}
            />
          </Field>
          <Field label="Final bonusu (USD)" hint="Tüm aşamalar tamamlanınca.">
            <input
              type="number"
              step="0.01"
              min={0}
              disabled={!canEdit}
              value={model.finalBonus}
              onChange={(event) => setForm({ ...model, finalBonus: event.target.value })}
            />
          </Field>
          <Field label="Liderlik ödülü (coin)" hint="Liderlik tablosu kapalıysa gösterilmez.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              disabled={!canEdit}
              value={model.prize}
              onChange={(event) => setForm({ ...model, prize: event.target.value })}
            />
          </Field>
        </div>
        <div className="field checks">
          <label className="check-row">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={model.leaderboardEnabled}
              onChange={(event) =>
                setForm({ ...model, leaderboardEnabled: event.target.checked })
              }
            />
            <span>Liderlik tablosu açık</span>
          </label>
        </div>
      </Card>

      <Card title="Koşullar">
        <div className="form-grid two">
          <Field label="Asgari görüşme süresi (saniye)">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              disabled={!canEdit}
              value={model.minCallSeconds}
              onChange={(event) => setForm({ ...model, minCallSeconds: event.target.value })}
            />
          </Field>
          <Field label="Asgari harcama (coin)">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              disabled={!canEdit}
              value={model.minSpend}
              onChange={(event) => setForm({ ...model, minSpend: event.target.value })}
            />
          </Field>
          <Field label="Davet geçerlilik süresi (gün)" hint="Davetlinin tamamlaması için tanınan süre.">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              disabled={!canEdit}
              value={model.expirationDays}
              onChange={(event) => setForm({ ...model, expirationDays: event.target.value })}
            />
          </Field>
          <Field label="Azami davet yaşı (gün)" hint="Bu yaştan eski hesaplar davet edilemez.">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              disabled={!canEdit}
              value={model.maxAgeDays}
              onChange={(event) => setForm({ ...model, maxAgeDays: event.target.value })}
            />
          </Field>
          <Field label="Risk inceleme eşiği" hint="Risk puanı bu değere ulaşınca incelemeye alınır.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              disabled={!canEdit}
              value={model.riskReview}
              onChange={(event) => setForm({ ...model, riskReview: event.target.value })}
            />
          </Field>
          <Field label="Risk bekletme eşiği" hint="Risk puanı bu değere ulaşınca ödül bekletilir.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              disabled={!canEdit}
              value={model.riskHold}
              onChange={(event) => setForm({ ...model, riskHold: event.target.value })}
            />
          </Field>
        </div>
        {canEdit && (
          <div className="row gap end" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={busy} onClick={requestSave}>
              Kaydet
            </button>
          </div>
        )}
      </Card>

      <ReasonModal
        open={reasonOpen}
        title="Davet kampanyasını kaydet"
        description="Değişiklikler denetim kaydına gerekçesiyle yazılır."
        confirmLabel="Kaydet"
        minReasonLength={10}
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setReasonOpen(false);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void confirmSave(reason)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ajans: global ayarlar + canlı yayın hedefleri                      */
/* ------------------------------------------------------------------ */

interface AgencySettings {
  default_currency: string;
  min_payout_minor: number;
  attribution_model: string;
  attribution_window_days: number;
  exclusivity_default: boolean;
  payout_provider: string | null;
  applications_open: boolean;
  commission_hold_days: number;
  live_daily_target_seconds: number;
  live_weekly_target_seconds: number;
  live_monthly_target_seconds: number;
}

interface AgencyForm {
  minPayout: string;
  attributionModel: string;
  attributionWindowDays: string;
  commissionHoldDays: string;
  exclusivityDefault: boolean;
  applicationsOpen: boolean;
  liveDailyHours: string;
  liveWeeklyHours: string;
  liveMonthlyHours: string;
}

function AgencyNumbers({ hasPermission }: { hasPermission: (permission: string) => boolean }) {
  const canView = hasPermission('agencies.settings');
  const canEditSettings = hasPermission('agencies.settings');
  const canEditLive = hasPermission('agencies.manage');
  const { data, loading, error, reload } = useAsync<AgencySettings | null>(
    () => (canView ? rpc<AgencySettings>('admin_agency_settings') : Promise.resolve(null)),
    [canView],
  );
  const [form, setForm] = useState<AgencyForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const current: AgencyForm | null =
    data && !form
      ? {
          minPayout: minorToUsd(data.min_payout_minor),
          attributionModel: data.attribution_model || 'first_touch',
          attributionWindowDays: String(data.attribution_window_days ?? 30),
          commissionHoldDays: String(data.commission_hold_days ?? 14),
          exclusivityDefault: Boolean(data.exclusivity_default),
          applicationsOpen: Boolean(data.applications_open ?? true),
          liveDailyHours: secondsToHours(data.live_daily_target_seconds),
          liveWeeklyHours: secondsToHours(data.live_weekly_target_seconds),
          liveMonthlyHours: secondsToHours(data.live_monthly_target_seconds),
        }
      : null;
  const model = form ?? current;

  async function save() {
    if (!model || !data) return;
    setActionError(null);
    const minMinor = usdToMinor(model.minPayout);
    if (minMinor == null || minMinor <= 0) {
      setActionError('Minimum ödeme tutarı sıfırdan büyük olmalıdır.');
      return;
    }
    const windowDays = toInt(model.attributionWindowDays);
    if (windowDays == null || windowDays < 1 || windowDays > 365) {
      setActionError('Atıf penceresi 1-365 gün arasında olmalıdır.');
      return;
    }
    const holdDays = toInt(model.commissionHoldDays);
    if (holdDays == null || holdDays < 0 || holdDays > 180) {
      setActionError('Komisyon bekleme süresi 0-180 gün arasında olmalıdır.');
      return;
    }
    const daily = hoursToSeconds(model.liveDailyHours);
    const weekly = hoursToSeconds(model.liveWeeklyHours);
    const monthly = hoursToSeconds(model.liveMonthlyHours);
    const liveChanged =
      daily !== data.live_daily_target_seconds ||
      weekly !== data.live_weekly_target_seconds ||
      monthly !== data.live_monthly_target_seconds;
    if (canEditLive && (daily == null || weekly == null || monthly == null)) {
      setActionError('Canlı yayın hedefleri saat cinsinden sayı olmalıdır.');
      return;
    }
    if (
      canEditLive &&
      [daily, weekly, monthly].some((value) => value == null || value < 60 || value > 2592000)
    ) {
      setActionError('Canlı yayın hedefleri 1 saat ile 720 saat arasında olmalıdır.');
      return;
    }
    setBusy(true);
    try {
      await rpc('admin_update_agency_settings', {
        p_patch: {
          min_payout_minor: String(minMinor),
          attribution_model: model.attributionModel,
          attribution_window_days: String(windowDays),
          commission_hold_days: String(holdDays),
          exclusivity_default: model.exclusivityDefault,
          applications_open: model.applicationsOpen,
        },
      });
      if (liveChanged && canEditLive) {
        await rpc('admin_set_live_goal_defaults', {
          p_daily_seconds: daily,
          p_weekly_seconds: weekly,
          p_monthly_seconds: monthly,
        });
      }
      setForm(null);
      setNotice('Ajans sayısal ayarları kaydedildi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canView) {
    return (
      <InfoBanner title="Görüntüleme yetkisi yok" tone="warning">
        Ajans sayısal ayarlarını görmek ve değiştirmek için ajans ayarları (agencies.settings) yetkisi
        gerekir.
      </InfoBanner>
    );
  }

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || !model) return <Empty title="Ayar bulunamadı" />;

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      {actionError && <div className="alert error">{actionError}</div>}

      <InfoBanner title="Ajans sayısal ayarları" tone="info">
        Global ajans ayarları tüm ajanslar için geçerlidir. Değişiklikler ajans denetim kaydına yazılır.
        Canlı yayın hedefleri tamamlanma yüzdelerini etkiler.
      </InfoBanner>

      {!canEditSettings && (
        <InfoBanner title="Salt görüntüleme" tone="warning">
          Değiştirmek için ajans ayarları (agencies.settings) yetkisi gerekir.
        </InfoBanner>
      )}

      <Card title="Ödeme ve komisyon ayarları">
        <div className="form-grid two">
          <Field label="Minimum ödeme (USD)" hint={`Varsayılan para birimi: ${data.default_currency}`}>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              disabled={!canEditSettings}
              value={model.minPayout}
              onChange={(event) => setForm({ ...model, minPayout: event.target.value })}
            />
          </Field>
          <Field label="Komisyon bekleme süresi (gün)" hint="0-180 gün.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={180}
              disabled={!canEditSettings}
              value={model.commissionHoldDays}
              onChange={(event) => setForm({ ...model, commissionHoldDays: event.target.value })}
            />
          </Field>
          <Field label="Atıf penceresi (gün)" hint="1-365 gün.">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              disabled={!canEditSettings}
              value={model.attributionWindowDays}
              onChange={(event) =>
                setForm({ ...model, attributionWindowDays: event.target.value })
              }
            />
          </Field>
          <Field label="Atıf modeli">
            <select
              disabled={!canEditSettings}
              value={model.attributionModel}
              onChange={(event) => setForm({ ...model, attributionModel: event.target.value })}
            >
              <option value="first_touch">İlk temas (first touch)</option>
              <option value="last_touch">Son temas (last touch)</option>
            </select>
          </Field>
        </div>
        <div className="field checks">
          <label className="check-row">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={model.exclusivityDefault}
              onChange={(event) =>
                setForm({ ...model, exclusivityDefault: event.target.checked })
              }
            />
            <span>Yeni ajanslarda münhasırlık varsayılan açık</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={model.applicationsOpen}
              onChange={(event) => setForm({ ...model, applicationsOpen: event.target.checked })}
            />
            <span>Ajans başvuruları açık</span>
          </label>
        </div>
      </Card>

      <Card
        title="Canlı yayın hedefleri (saat)"
        subtitle="Günlük, haftalık ve aylık minimum canlı yayın süreleri."
      >
        {!canEditLive && (
          <InfoBanner tone="warning">
            Canlı yayın hedeflerini değiştirmek için ajans yönetimi (agencies.manage) yetkisi gerekir.
          </InfoBanner>
        )}
        <div className="form-grid two">
          <Field label="Günlük hedef (saat)">
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={720}
              step="0.5"
              disabled={!canEditLive}
              value={model.liveDailyHours}
              onChange={(event) => setForm({ ...model, liveDailyHours: event.target.value })}
            />
          </Field>
          <Field label="Haftalık hedef (saat)">
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={720}
              step="0.5"
              disabled={!canEditLive}
              value={model.liveWeeklyHours}
              onChange={(event) => setForm({ ...model, liveWeeklyHours: event.target.value })}
            />
          </Field>
          <Field label="Aylık hedef (saat)">
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={720}
              step="0.5"
              disabled={!canEditLive}
              value={model.liveMonthlyHours}
              onChange={(event) => setForm({ ...model, liveMonthlyHours: event.target.value })}
            />
          </Field>
        </div>
      </Card>

      {(canEditSettings || canEditLive) && (
        <div className="row gap end">
          <button className="btn primary" disabled={busy} onClick={() => void save()}>
            {busy ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
        </div>
      )}
    </div>
  );
}
