import { useState } from 'react';
import { Chip } from '../../components/ui';
import { PRESETS, TIMEZONES, useFinanceFilters } from './filters';

const TXN_TYPES = [
  'call_spend',
  'call_voice_spend',
  'message_unlock_spend',
  'gift_spend',
  'private_photo_purchase',
  'frame_purchase',
  'purchase',
  'refund',
  'bonus',
  'welcome_bonus',
  'avatar_bonus',
  'task_reward',
  'referral_reward',
  'identity_reward',
  'star_reward',
  'admin_adjustment',
  'private_photo_sale',
  'payment',
  'payment_refund',
  'call_charge',
  'call_commission',
  'earning',
  'agency_commission',
  'withdrawal',
];

const STATUSES = [
  'paid',
  'pending',
  'failed',
  'cancelled',
  'refunded',
  'requires_action',
  'completed',
  'ended',
  'accepted',
  'ringing',
  'rejected',
  'timeout',
  'reversed',
  'approved',
  'available',
  'on_hold',
];

const CURRENCIES = ['USD', 'EUR', 'TRY', 'GBP'];
const COUNTRIES = ['TR', 'US', 'GB', 'DE', 'FR', 'PH', 'EG', 'MA', 'CO', 'SA', 'AE', 'ID', 'BR', 'MX', 'IN'];

export function FiltersBar() {
  const { state, setField, applyPreset, reset } = useFinanceFilters();
  const [open, setOpen] = useState(false);

  const activeCount = [
    state.search,
    state.userId,
    state.txnId,
    state.callId,
    state.txnType,
    state.currency,
    state.country,
    state.platform,
    state.provider,
    state.status,
    state.agencyId,
    state.hourFrom,
    state.hourTo,
  ].filter((v) => v.trim() !== '').length;

  return (
    <section className="card" style={{ marginBottom: 18 }}>
      <div className="card-body" style={{ display: 'grid', gap: 12 }}>
        <div className="row wrap gap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="row wrap gap">
            {PRESETS.map((preset) => (
              <Chip
                key={preset.id}
                active={state.preset === preset.id}
                onClick={() => applyPreset(preset.id)}
              >
                {preset.label}
              </Chip>
            ))}
          </div>
          <div className="row gap" style={{ alignItems: 'center' }}>
            <label className="inline-field">
              <span>Saat dilimi</span>
              <select
                value={state.timezone}
                onChange={(e) => setField('timezone', e.target.value)}
                style={{ minWidth: 160 }}
              >
                {Array.from(new Set([state.timezone, ...TIMEZONES])).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </label>
            <Chip
              icon="filter"
              active={open}
              count={activeCount || undefined}
              onClick={() => setOpen((v) => !v)}
              title="Birleşik filtreleri aç / kapat"
            >
              {open ? 'Filtreleri gizle' : 'Birleşik filtreler'}
            </Chip>
            <button className="btn xs subtle" onClick={reset}>
              Temizle
            </button>
          </div>
        </div>

        {open && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
              borderTop: '1px solid var(--line)',
              paddingTop: 12,
            }}
          >
            <label className="field">
              <span>Başlangıç tarihi</span>
              <input
                type="date"
                value={state.from}
                max={state.to || undefined}
                onChange={(e) => {
                  setField('preset', 'custom');
                  setField('from', e.target.value);
                }}
              />
            </label>
            <label className="field">
              <span>Bitiş tarihi</span>
              <input
                type="date"
                value={state.to}
                min={state.from || undefined}
                onChange={(e) => {
                  setField('preset', 'custom');
                  setField('to', e.target.value);
                }}
              />
            </label>
            <label className="field">
              <span>Saat (başlangıç)</span>
              <input
                type="number"
                min={0}
                max={23}
                placeholder="0-23"
                value={state.hourFrom}
                onChange={(e) => setField('hourFrom', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Saat (bitiş)</span>
              <input
                type="number"
                min={0}
                max={23}
                placeholder="0-23"
                value={state.hourTo}
                onChange={(e) => setField('hourTo', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Arama (kullanıcı / işlem)</span>
              <input
                type="search"
                placeholder="kullanıcı adı, public ID, açıklama"
                value={state.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Kullanıcı ID (UUID)</span>
              <input
                type="text"
                placeholder="00000000-0000-0000-0000-000000000000"
                value={state.userId}
                onChange={(e) => setField('userId', e.target.value)}
              />
            </label>
            <label className="field">
              <span>İşlem ID</span>
              <input
                type="text"
                placeholder="txn / ödeme / ödeme sağlayıcı ID"
                value={state.txnId}
                onChange={(e) => setField('txnId', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Görüşme ID</span>
              <input
                type="text"
                placeholder="call / room ID"
                value={state.callId}
                onChange={(e) => setField('callId', e.target.value)}
              />
            </label>
            <label className="field">
              <span>İşlem türü</span>
              <input
                list="fc-txn-types"
                placeholder="örn. call_spend"
                value={state.txnType}
                onChange={(e) => setField('txnType', e.target.value)}
              />
              <datalist id="fc-txn-types">
                {TXN_TYPES.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span>Para birimi</span>
              <input
                list="fc-currencies"
                placeholder="USD"
                value={state.currency}
                onChange={(e) => setField('currency', e.target.value)}
              />
              <datalist id="fc-currencies">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span>Ülke (ISO-2)</span>
              <input
                list="fc-countries"
                placeholder="TR"
                value={state.country}
                onChange={(e) => setField('country', e.target.value)}
              />
              <datalist id="fc-countries">
                {COUNTRIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span>Platform</span>
              <select value={state.platform} onChange={(e) => setField('platform', e.target.value)}>
                <option value="">Tümü</option>
                <option value="ios">iOS</option>
                <option value="android">Android</option>
                <option value="web">Web</option>
                <option value="unknown">Bilinmeyen</option>
              </select>
            </label>
            <label className="field">
              <span>Ödeme sağlayıcı</span>
              <input
                placeholder="apple_app_store, google_play…"
                value={state.provider}
                onChange={(e) => setField('provider', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Durum</span>
              <input
                list="fc-statuses"
                placeholder="paid, completed…"
                value={state.status}
                onChange={(e) => setField('status', e.target.value)}
              />
              <datalist id="fc-statuses">
                {STATUSES.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span>Ajans ID</span>
              <input
                type="text"
                placeholder="Ajans UUID"
                value={state.agencyId}
                onChange={(e) => setField('agencyId', e.target.value)}
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}
