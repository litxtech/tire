import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './icons';
import { Badge, CopyText, Field, KeyValue, Modal, Note } from './ui';
import {
  formatCoins,
  formatDate,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  initials,
  relativeTime,
  shortId,
} from '../lib/format';
import {
  accountStatus,
  ageStatus,
  callEndReason,
  callStatus,
  coinEntry,
  coinKindLabel,
  coinStatusLabel,
  countryLabel,
  earningsEntry,
  earningsStatus,
  genderLabel,
  kycStatus,
  languageLabel,
  pushStatus,
  roleLabel,
} from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import {
  sendAutoBanReason,
  type BanDossier,
  type BanSource,
  type SendReasonResult,
} from '../lib/banCenter';

/**
 * Ban Merkezi kişi dosyası ve "gerekçe gönder" penceresi.
 *
 * DossierView, admin_account_ban_dossier RPC'sinin döndürdüğü JSON'u tek
 * bakışta okunacak bölümlere ayırır: kimlik/hesap, cüzdan, coin hareketleri,
 * kazanç, arama hareketleri, cihazlar, kayıt riski ve gönderilen bildirimler.
 * Yetki olmayan bölümler (finans, kazanç, arama) sunucudan hiç gelmez;
 * burada "yetki gerekir" notuyla yer tutar.
 */

/* ------------------------------------------------------------------ parçalar */

function Section({
  title,
  icon,
  meta,
  children,
}: {
  title: string;
  icon: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="ban-section">
      <div className="ban-section-head">
        <Icon name={icon} size={15} />
        <span>{title}</span>
        {meta !== undefined && <span className="ban-section-meta">{meta}</span>}
      </div>
      <div className="ban-section-body">{children}</div>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="ban-tile">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="muted small">{children}</span>;
}

function shortHash(hash: string | null | undefined): string {
  if (!hash) return '—';
  return hash.length > 14 ? `${hash.slice(0, 14)}…` : hash;
}

export function deviceTitle(device: {
  platform?: string | null;
  device_brand?: string | null;
  device_model?: string | null;
}): string {
  const model = [device.device_brand, device.device_model].filter(Boolean).join(' ').trim();
  const platform = device.platform ? device.platform.toUpperCase() : '';
  if (model && platform) return `${model} · ${platform}`;
  if (model) return model;
  if (platform) return platform;
  return 'Bilinmeyen cihaz';
}

export function formatCallDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const total = Math.max(0, Math.round(Number(seconds)));
  if (total < 60) return `${total} sn`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  if (hours > 0) return `${hours} sa ${minutes} dk`;
  return `${minutes} dk ${rest} sn`;
}

export function minuteAgeText(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} sa ${rest} dk` : `${hours} sa`;
}

/* --------------------------------------------------------------- kişi dosyası */

export function DossierView({ dossier }: { dossier: BanDossier }) {
  const name = [dossier.first_name, dossier.last_name].filter(Boolean).join(' ').trim();
  const status = accountStatus(dossier.status);
  const kyc = kycStatus(dossier.kyc_status);
  const age = ageStatus(dossier.age_status);
  const vis = dossier.visibility ?? { email: false, calls: false, finance: false, earnings: false };
  const wallet = dossier.wallet ?? null;
  const earningsWallet = dossier.earnings_wallet ?? null;
  const ledger = Array.isArray(dossier.recent_coin_ledger) ? dossier.recent_coin_ledger : [];
  const earningsRows = Array.isArray(dossier.recent_earnings) ? dossier.recent_earnings : [];
  const calls = Array.isArray(dossier.recent_calls) ? dossier.recent_calls : [];
  const devices = Array.isArray(dossier.devices) ? dossier.devices : [];
  const risks = Array.isArray(dossier.risk_accounts) ? dossier.risk_accounts : [];
  const notices = Array.isArray(dossier.notices) ? dossier.notices : [];
  const counts = dossier.counts ?? null;
  const callStats = dossier.call_stats ?? null;
  const isSuspended = dossier.status === 'suspended';

  const identityRows: [ReactNode, ReactNode][] = [];
  identityRows.push(['Kullanıcı ID', <CopyText value={dossier.user_id} label="Kullanıcı ID" />]);
  if (dossier.public_id !== null && dossier.public_id !== undefined) {
    identityRows.push([
      'Public ID',
      <CopyText value={String(dossier.public_id)} label="Public ID" />,
    ]);
  }
  identityRows.push(['Hesap durumu', <Badge tone={status.tone}>{status.label}</Badge>]);
  identityRows.push([
    'Kayıt tarihi',
    <>
      {formatDateTime(dossier.profile_created_at ?? dossier.created_at)}{' '}
      <Muted>({relativeTime(dossier.profile_created_at ?? dossier.created_at)})</Muted>
    </>,
  ]);
  identityRows.push([
    'Son giriş',
    <>
      {formatDateTime(dossier.last_sign_in_at)}{' '}
      <Muted>({relativeTime(dossier.last_sign_in_at)})</Muted>
    </>,
  ]);
  identityRows.push([
    'Son görülme',
    <>
      {formatDateTime(dossier.last_seen_at)}{' '}
      <Muted>({dossier.online ? 'şu an çevrimiçi' : relativeTime(dossier.last_seen_at)})</Muted>
    </>,
  ]);
  identityRows.push([
    'E-posta',
    vis.email ? (
      dossier.email ? (
        <>
          {dossier.email}{' '}
          {dossier.email_confirmed_at ? (
            <Badge tone="green">doğrulandı</Badge>
          ) : (
            <Badge tone="amber">doğrulanmadı</Badge>
          )}
        </>
      ) : (
        <Muted>kayıtlı değil</Muted>
      )
    ) : (
      <Muted>gizli (e-posta görüntüleme yetkisi yok)</Muted>
    ),
  ]);
  identityRows.push(['Cinsiyet', genderLabel(dossier.gender)]);
  identityRows.push(['Doğum tarihi', formatDate(dossier.birth_date)]);
  identityRows.push(['Ülke', countryLabel(dossier.country_code)]);
  identityRows.push(['Dil', languageLabel(dossier.language)]);
  identityRows.push(['KYC', <Badge tone={kyc.tone}>{kyc.label}</Badge>]);
  identityRows.push(['Yaş doğrulama', <Badge tone={age.tone}>{age.label}</Badge>]);
  if (dossier.admin_role) {
    identityRows.push([
      'Yönetici rolü',
      <Badge tone="violet">{roleLabel(dossier.admin_role)}</Badge>,
    ]);
  }
  identityRows.push([
    'Yayıncı',
    dossier.is_publisher ? (
      <>
        <Badge tone="amber">Yayıncı</Badge>
        {dossier.price_per_minute !== null && dossier.price_per_minute !== undefined && (
          <Muted> · {dossier.price_per_minute} coin/dk</Muted>
        )}
      </>
    ) : (
      <Muted>hayır</Muted>
    ),
  ]);
  if (dossier.bio) identityRows.push(['Biyografi', dossier.bio]);
  identityRows.push(['Push cihazı', formatNumber(dossier.push_device_count)]);
  if (counts) {
    identityRows.push([
      'Şikayet',
      `${formatNumber(counts.reports_against)} toplam · ${formatNumber(counts.open_reports_against)} açık`,
    ]);
    identityRows.push(['Toplam arama', formatNumber(counts.calls_total)]);
  }

  return (
    <div className="ban-dossier">
      <div className="ban-person">
        <span className="ban-avatar" aria-hidden="true">
          {dossier.avatar_url ? (
            <img src={dossier.avatar_url} alt="" loading="lazy" />
          ) : (
            initials(name || dossier.username)
          )}
        </span>
        <div className="ban-person-main">
          <div className="ban-person-name">
            <span>@{dossier.username ?? shortId(dossier.user_id)}</span>
            {name && <span className="ban-real-name">{name}</span>}
            <span
              className={`presence ${dossier.online ? 'online' : ''}`}
              title={dossier.online ? 'Çevrimiçi' : 'Çevrimdışı'}
            />
          </div>
          <div className="ban-tags">
            <Badge tone={status.tone}>{status.label}</Badge>
            {dossier.is_publisher && <Badge tone="amber">Yayıncı</Badge>}
            {dossier.admin_role && <Badge tone="violet">Yönetici</Badge>}
            <Badge tone={kyc.tone}>KYC: {kyc.label}</Badge>
            <Badge tone={age.tone}>Yaş: {age.label}</Badge>
          </div>
        </div>
      </div>

      {(dossier.suspension_reason ||
        dossier.suspended_until ||
        dossier.auth_banned_until ||
        isSuspended) && (
        <div className={`ban-suspend ${isSuspended ? 'active' : ''}`}>
          <div className="ban-suspend-title">
            <Icon name="shield" size={15} />
            {isSuspended ? 'Askı bilgisi' : 'Son askı kaydı'}
          </div>
          <KeyValue
            rows={[
              ['Askı gerekçesi', dossier.suspension_reason ?? '—'],
              [
                'Askı bitişi',
                dossier.suspended_until
                  ? `${formatDateTime(dossier.suspended_until)} (${relativeTime(dossier.suspended_until)})`
                  : isSuspended
                    ? 'Süresiz · yönetici açana kadar'
                    : '—',
              ],
              [
                'Oturum banı (auth)',
                dossier.auth_banned_until
                  ? `${formatDateTime(dossier.auth_banned_until)} (${relativeTime(dossier.auth_banned_until)})`
                  : 'Yok',
              ],
            ]}
          />
        </div>
      )}

      <div className="ban-grid">
        <Section title="Kimlik ve hesap" icon="person">
          <KeyValue rows={identityRows} />
        </Section>

        <div className="ban-col">
          <Section
            title="Cüzdan"
            icon="wallet"
            meta={wallet ? <Muted>{relativeTime(wallet.updated_at)}</Muted> : undefined}
          >
            {!vis.finance ? (
              <Muted>Bu bölüm için finans görüntüleme yetkisi gerekir.</Muted>
            ) : wallet ? (
              <div className="ban-tiles">
                <Tile label="Toplam bakiye" value={formatCoins(wallet.total_coins)} />
                <Tile label="Harcanan" value={formatCoins(wallet.spent_coins)} />
                <Tile label="Satın alınan" value={formatCoins(wallet.purchased_coins)} />
                <Tile label="Bonus" value={formatCoins(wallet.bonus_coins)} />
              </div>
            ) : (
              <Muted>Cüzdan kaydı yok.</Muted>
            )}
          </Section>

          <Section
            title="Coin hareketleri"
            icon="activity"
            meta={<Muted>{vis.finance ? `son ${ledger.length}` : undefined}</Muted>}
          >
            {!vis.finance ? (
              <Muted>Bu bölüm için finans görüntüleme yetkisi gerekir.</Muted>
            ) : ledger.length === 0 ? (
              <Muted>Coin hareketi yok.</Muted>
            ) : (
              <div className="ban-list">
                {ledger.map((row) => {
                  const entry = coinEntry(row.entry_type);
                  const plus = Number(row.delta) > 0;
                  return (
                    <div className="ban-row" key={row.id}>
                      <div className="ban-row-top">
                        <Badge tone={entry.tone}>{entry.label}</Badge>
                        <span className={`ban-delta ${plus ? 'plus' : 'minus'}`}>
                          {plus ? '+' : ''}
                          {formatNumber(row.delta)}
                        </span>
                        <span className="ban-row-when" title={formatDateTime(row.created_at)}>
                          {relativeTime(row.created_at)}
                        </span>
                      </div>
                      <div className="ban-row-sub">
                        {formatDateTime(row.created_at)} · Bakiye {formatCoins(row.balance_after)} ·{' '}
                        {coinKindLabel(row.coin_kind)} · {coinStatusLabel(row.status)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>
        </div>

        <div className="ban-col">
          <Section
            title="Kazanç cüzdanı"
            icon="earnings"
            meta={
              earningsWallet ? <Muted>{relativeTime(earningsWallet.updated_at)}</Muted> : undefined
            }
          >
            {!vis.earnings ? (
              <Muted>Bu bölüm için kazanç görüntüleme yetkisi gerekir.</Muted>
            ) : earningsWallet ? (
              <div className="ban-tiles">
                <Tile
                  label="Çekilebilir"
                  value={formatMoneyMinor(
                    earningsWallet.available_minor,
                    earningsWallet.currency || 'USD',
                  )}
                />
                <Tile
                  label="Bekleyen"
                  value={formatMoneyMinor(
                    earningsWallet.pending_minor,
                    earningsWallet.currency || 'USD',
                  )}
                />
                <Tile
                  label="İşlemde"
                  value={formatMoneyMinor(
                    earningsWallet.in_transaction_minor,
                    earningsWallet.currency || 'USD',
                  )}
                />
                <Tile
                  label="Çekilen"
                  value={formatMoneyMinor(
                    earningsWallet.withdrawn_minor,
                    earningsWallet.currency || 'USD',
                  )}
                />
                {Number(earningsWallet.receivable_minor) > 0 && (
                  <Tile
                    label="Alacak"
                    value={formatMoneyMinor(
                      earningsWallet.receivable_minor,
                      earningsWallet.currency || 'USD',
                    )}
                  />
                )}
              </div>
            ) : (
              <Muted>Kazanç cüzdanı kaydı yok.</Muted>
            )}
          </Section>

          <Section
            title="Kazanç hareketleri"
            icon="activity"
            meta={<Muted>{vis.earnings ? `son ${earningsRows.length}` : undefined}</Muted>}
          >
            {!vis.earnings ? (
              <Muted>Bu bölüm için kazanç görüntüleme yetkisi gerekir.</Muted>
            ) : earningsRows.length === 0 ? (
              <Muted>Kazanç hareketi yok.</Muted>
            ) : (
              <div className="ban-list">
                {earningsRows.map((row) => {
                  const entry = earningsEntry(row.entry_type);
                  const state = earningsStatus(row.status);
                  return (
                    <div className="ban-row" key={row.id}>
                      <div className="ban-row-top">
                        <Badge tone={entry.tone}>{entry.label}</Badge>
                        <Badge tone={state.tone}>{state.label}</Badge>
                        <strong className="ban-amount">
                          {formatMoneyMinor(row.net_minor, row.currency || 'USD')}
                        </strong>
                        <span className="ban-row-when" title={formatDateTime(row.created_at)}>
                          {relativeTime(row.created_at)}
                        </span>
                      </div>
                      <div className="ban-row-sub">
                        {formatDateTime(row.created_at)}
                        {row.net_coins !== null && row.net_coins !== undefined
                          ? ` · ${formatCoins(row.net_coins)}`
                          : ''}
                        {row.gross_coins !== null && row.gross_coins !== undefined
                          ? ` (brüt ${formatCoins(row.gross_coins)})`
                          : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>
        </div>

        <Section
          title="Arama hareketleri"
          icon="calls"
          meta={callStats ? <Muted>{formatNumber(callStats.total)} arama</Muted> : undefined}
        >
          {!vis.calls ? (
            <Muted>Bu bölüm için görüşme metaverisi yetkisi gerekir.</Muted>
          ) : (
            <>
              {callStats && (
                <div className="ban-tiles" style={{ marginBottom: calls.length ? 10 : 0 }}>
                  <Tile label="Toplam" value={formatNumber(callStats.total)} />
                  <Tile
                    label="Giden / Gelen"
                    value={`${formatNumber(callStats.outgoing)} / ${formatNumber(callStats.incoming)}`}
                  />
                  <Tile label="Tamamlanan" value={formatNumber(callStats.completed)} />
                  <Tile
                    label="Konuşulan süre"
                    value={formatCallDuration(callStats.seconds)}
                    hint={`${formatCoins(callStats.coins_spent)} harcandı`}
                  />
                </div>
              )}
              {calls.length === 0 ? (
                <Muted>Arama kaydı yok.</Muted>
              ) : (
                <div className="ban-list">
                  {calls.map((call) => {
                    const st = callStatus(call.status);
                    const peer =
                      call.peer_user_id && call.peer_username ? (
                        <Link className="strong-link" to={`/users/${call.peer_user_id}`}>
                          @{call.peer_username}
                        </Link>
                      ) : call.peer_user_id ? (
                        <Link className="strong-link" to={`/users/${call.peer_user_id}`}>
                          {call.peer_name ?? shortId(call.peer_user_id)}
                        </Link>
                      ) : (
                        <Muted>{call.peer_name ?? 'silinmiş hesap'}</Muted>
                      );
                    const details: string[] = [formatDateTime(call.created_at)];
                    if (call.duration_seconds !== null && call.duration_seconds !== undefined) {
                      details.push(formatCallDuration(call.duration_seconds));
                    }
                    if (call.price_per_minute !== null && call.price_per_minute !== undefined) {
                      details.push(`${call.price_per_minute} coin/dk`);
                    }
                    if (call.charged_coins !== null && call.charged_coins !== undefined) {
                      details.push(`${formatNumber(call.charged_coins)} coin`);
                    }
                    if (call.end_reason) details.push(callEndReason(call.end_reason));
                    return (
                      <div className="ban-row" key={call.id}>
                        <div className="ban-row-top">
                          <Badge tone={call.direction === 'outgoing' ? 'blue' : 'violet'}>
                            {call.direction === 'outgoing' ? 'Giden' : 'Gelen'}
                          </Badge>
                          {peer}
                          <Badge tone={st.tone}>{st.label}</Badge>
                          <span className="ban-row-when">{relativeTime(call.created_at)}</span>
                        </div>
                        <div className="ban-row-sub">{details.join(' · ')}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </Section>

        <Section
          title="Cihazlar"
          icon="device"
          meta={<Muted>{formatNumber(dossier.device_total)} cihaz</Muted>}
        >
          {devices.length === 0 ? (
            <Muted>Kayıtlı cihaz yok.</Muted>
          ) : (
            <>
              <div className="ban-list">
                {devices.map((device) => {
                  const os = [device.os_name, device.os_version].filter(Boolean).join(' ').trim();
                  const signupPlace = [device.signup_city, device.signup_country]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <div className="ban-row" key={device.stable_hash}>
                      <div className="ban-row-top">
                        <strong>{deviceTitle(device)}</strong>
                        {device.is_emulator && <Badge tone="red">Emülatör</Badge>}
                        {Number(device.linked_accounts) > 1 && (
                          <Badge tone="amber">{device.linked_accounts} hesap</Badge>
                        )}
                        {device.app_version && (
                          <Muted>uygulama v{device.app_version}</Muted>
                        )}
                      </div>
                      <div className="ban-row-sub">
                        {os ? `${os} · ` : ''}
                        {device.signup_ip
                          ? `kayıt IP ${device.signup_ip}${signupPlace ? ` (${signupPlace})` : ''} · `
                          : ''}
                        ilk {formatDate(device.first_seen_at)} · son {relativeTime(device.last_seen_at)}
                      </div>
                      <div className="ban-row-sub mono" title={device.stable_hash}>
                        cihaz kodu {shortHash(device.stable_hash)}
                      </div>
                    </div>
                  );
                })}
              </div>
              {dossier.device_total > devices.length && (
                <div style={{ marginTop: 8 }}>
                  <Muted>
                    Toplam {formatNumber(dossier.device_total)} cihazdan son {devices.length} tanesi
                    gösteriliyor.
                  </Muted>
                </div>
              )}
            </>
          )}
        </Section>

        <Section
          title="Kayıt riski"
          icon="shield"
          meta={<Muted>{formatNumber(dossier.risk_total)} kayıt</Muted>}
        >
          {risks.length === 0 ? (
            <Muted>Risk kaydı yok.</Muted>
          ) : (
            <>
              <div className="ban-list">
                {risks.map((risk) => {
                  const score = Number(risk.score);
                  return (
                    <div className="ban-row" key={risk.id}>
                      <div className="ban-row-top">
                        <strong>{risk.case_title ?? 'Risk kaydı'}</strong>
                        {risk.score !== null && risk.score !== undefined && (
                          <Badge tone={score >= 70 ? 'red' : score >= 40 ? 'amber' : 'gray'}>
                            Skor {formatNumber(risk.score)}
                          </Badge>
                        )}
                        <span className="ban-row-when">{relativeTime(risk.created_at)}</span>
                      </div>
                      {Array.isArray(risk.reasons_tr) && risk.reasons_tr.length > 0 && (
                        <div className="ban-tags">
                          {risk.reasons_tr.map((reason) => (
                            <Badge key={reason} tone="gray">
                              {reason}
                            </Badge>
                          ))}
                        </div>
                      )}
                      <div className="ban-row-sub">
                        {formatDateTime(risk.created_at)}
                        {risk.device_model ? ` · ${risk.device_model}` : ''}
                        {risk.city || risk.country
                          ? ` · ${[risk.city, risk.country].filter(Boolean).join(', ')}`
                          : ''}
                        {risk.note ? ` · ${risk.note}` : ''}
                      </div>
                      {risk.acted_at && (
                        <div className="ban-row-sub">
                          İşlem: {formatDateTime(risk.acted_at)}
                          {risk.case_status ? ` · durum ${risk.case_status}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {dossier.risk_total > risks.length && (
                <div style={{ marginTop: 8 }}>
                  <Muted>
                    Toplam {formatNumber(dossier.risk_total)} kayıttan son {risks.length} tanesi
                    gösteriliyor.
                  </Muted>
                </div>
              )}
            </>
          )}
        </Section>

        <Section
          title="Gönderilen bildirimler"
          icon="bell"
          meta={<Muted>son {notices.length}</Muted>}
        >
          {notices.length === 0 ? (
            <Muted>Bu hesaba gönderilmiş bildirim yok.</Muted>
          ) : (
            <div className="ban-list">
              {notices.map((notice) => {
                const st = pushStatus(notice.status);
                const kindLabel =
                  notice.kind === 'admin_warning' ? 'Yönetici uyarısı' : 'Hesap bildirimi';
                return (
                  <div className="ban-row" key={notice.id}>
                    <div className="ban-row-top">
                      <Badge tone={notice.kind === 'admin_warning' ? 'violet' : 'blue'}>
                        {kindLabel}
                      </Badge>
                      {notice.title && <strong>{notice.title}</strong>}
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <span className="ban-row-when">{relativeTime(notice.created_at)}</span>
                    </div>
                    <div className="ban-row-sub">
                      Oluşturuldu {formatDateTime(notice.created_at)}
                      {notice.sent_at ? ` · gönderildi ${formatDateTime(notice.sent_at)}` : ''} ·{' '}
                      {formatNumber(notice.device_count)} cihaz
                    </div>
                    {notice.body && <div className="ban-notice-body">{notice.body}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ hesap satırı */

/** İki otomatik ban panelinin ortak hesap alanları (vaka hesabı satırı). */
export interface BanAccountCommon {
  id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  created_at: string | null;
  status: string | null;
  status_before: string | null;
  admin_role: string | null;
  email_confirmed_at: string | null;
  kyc_status: string | null;
  age_status: string | null;
  last_seen_at: string | null;
  online: boolean;
  banned_at: string;
  released_at: string | null;
  released_by_username: string | null;
  release_reason: string | null;
}

/**
 * Vaka içindeki tek hesap: kimlik, durum, ban bilgisi ve tüm eylemler
 * (İncele, Profil, Cüzdan, Neden gönder, Banı aç) aynı satırda durur.
 */
export function BanAccountCard({
  account,
  roleBadge,
  canSeeEmail,
  canManage,
  canManageFinance,
  inspecting = false,
  highlight = false,
  onInspect,
  onSendReason,
  onRelease,
}: {
  account: BanAccountCommon;
  roleBadge?: ReactNode;
  canSeeEmail: boolean;
  canManage: boolean;
  canManageFinance: boolean;
  inspecting?: boolean;
  highlight?: boolean;
  onInspect?: () => void;
  onSendReason?: () => void;
  onRelease?: () => void;
}) {
  const current = accountStatus(account.status);
  const before = accountStatus(account.status_before);
  const age = ageStatus(account.age_status);
  const kyc = kycStatus(account.kyc_status);
  const name = [account.first_name, account.last_name].filter(Boolean).join(' ').trim();
  const released = Boolean(account.released_at);
  const handle = `@${account.username ?? shortId(account.user_id)}`;

  return (
    <div
      className={`ban-account ${highlight ? 'callee' : ''} ${inspecting ? 'open' : ''}`.trim()}
    >
      <div className="ban-account-row">
        <span className="ban-avatar sm" aria-hidden="true">
          {account.avatar_url ? (
            <img src={account.avatar_url} alt="" loading="lazy" />
          ) : (
            initials(name || account.username)
          )}
        </span>
        <div className="ban-account-main">
          <div className="ban-account-name">
            <span
              className={`presence ${account.online ? 'online' : ''}`}
              title={account.online ? 'Çevrimiçi' : 'Çevrimdışı'}
            />
            <Link className="strong-link" to={`/users/${account.user_id}`}>
              {handle}
            </Link>
            {name && <span className="ban-real-name">{name}</span>}
            {highlight && !released && <Badge tone="red">Banlı yayıncı</Badge>}
          </div>
          <div className="ban-account-meta">
            {roleBadge}
            <Badge tone={current.tone}>{current.label}</Badge>
            {released && <Badge tone="green">Otomatik ban açıldı</Badge>}
            {account.status_before && account.status_before !== account.status && (
              <span className="muted small">Önce: {before.label}</span>
            )}
            <Badge tone={age.tone}>Yaş: {age.label}</Badge>
            <Badge tone={kyc.tone}>KYC: {kyc.label}</Badge>
            {account.admin_role && <Badge tone="violet">Yönetici</Badge>}
          </div>
          <div className="ban-account-meta">
            <span className="muted small mono" title={account.user_id}>
              {shortId(account.user_id)}
            </span>
            <span className="muted small">
              {account.email
                ? `${account.email}${account.email_confirmed_at ? '' : ' (doğrulanmadı)'}`
                : canSeeEmail
                  ? 'e-posta yok'
                  : 'e-posta gizli'}
            </span>
            {account.country_code && (
              <span className="muted small">{countryLabel(account.country_code)}</span>
            )}
            <span className="muted small">son görülme {relativeTime(account.last_seen_at)}</span>
          </div>
          <div className="ban-account-meta">
            <span className="muted small" title={formatDateTime(account.banned_at)}>
              Ban: {formatDateTime(account.banned_at)} ({relativeTime(account.banned_at)})
            </span>
            {released && (
              <span className="muted small">
                Açıldı: {formatDateTime(account.released_at)}
                {account.released_by_username ? ` · @${account.released_by_username}` : ''}
                {account.release_reason ? ` · ${account.release_reason}` : ''}
              </span>
            )}
          </div>
        </div>
        <div className="ban-account-actions">
          {onInspect && (
            <button
              type="button"
              className={`btn tiny ${inspecting ? 'primary' : ''}`.trim()}
              onClick={onInspect}
              aria-expanded={inspecting}
            >
              <Icon name={inspecting ? 'chevronUp' : 'chevronDown'} size={13} />
              {inspecting ? 'Kapat' : 'İncele'}
            </button>
          )}
          <Link className="btn tiny" to={`/users/${account.user_id}`}>
            Profil
          </Link>
          {canManageFinance && (
            <Link className="btn tiny" to={`/users/${account.user_id}/coins`}>
              Cüzdan
            </Link>
          )}
          {canManage && !released && account.status === 'suspended' && onSendReason && (
            <button type="button" className="btn tiny primary" onClick={onSendReason}>
              Neden gönder
            </button>
          )}
          {canManage && !released && onRelease && (
            <button type="button" className="btn tiny subtle" onClick={onRelease}>
              {account.status === 'suspended' ? 'Banı aç' : 'Kaydı kapat'}
            </button>
          )}
          {!canManage && !released && <span className="muted small">Yetki yok</span>}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- gerekçe gönderme */

export function SendReasonModal({
  open,
  source,
  accountId,
  username,
  draft,
  onClose,
  onSent,
}: {
  open: boolean;
  source: BanSource;
  accountId: string;
  username: string | null;
  draft: string;
  onClose: () => void;
  onSent?: (result: SendReasonResult) => void;
}) {
  const [message, setMessage] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SendReasonResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(draft);
    setError(null);
    setResult(null);
    setBusy(false);
  }, [open, draft]);

  const trimmed = message.trim();
  const disabled = busy || trimmed.length < 3;

  async function submit() {
    if (disabled) return;
    setBusy(true);
    setError(null);
    try {
      const sent = await sendAutoBanReason(source, accountId, trimmed);
      setResult(sent);
      onSent?.(sent);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const handle = username ? `@${username}` : 'Bu hesap';

  return (
    <Modal
      open={open}
      wide
      title={result ? 'Gerekçe gönderildi' : 'Kullanıcıya neden banlandığını gönder'}
      subtitle={
        result
          ? `${handle} · ${source === 'device' ? 'Cihaz otomatik banı' : 'Arama kalıbı otomatik banı'}`
          : `${handle} hesabına ban gerekçesi gönderilecek.`
      }
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        result ? (
          <div className="row gap end">
            <button className="btn primary" onClick={onClose}>
              Kapat
            </button>
          </div>
        ) : (
          <div className="row gap end">
            <button className="btn subtle" onClick={onClose} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void submit()} disabled={disabled}>
              {busy ? 'Gönderiliyor…' : 'Gönder'}
            </button>
          </div>
        )
      }
    >
      {result ? (
        <div className="stack" style={{ gap: 12 }}>
          {result.pushed ? (
            <Note tone="info" icon="check" title="Anlık bildirim gönderildi">
              Gerekçe {formatNumber(result.push_devices)} cihaza bildirim olarak iletildi. Kullanıcı
              bildirime dokununca uygulamada “Hesap bildirimi” olarak görür.
            </Note>
          ) : (
            <Note tone="warning" icon="bell" title="Bildirim iletilemedi">
              Hesabın kayıtlı/aktif cihazı yok ya da hesap bildirimleri kapalı; gerekçe kullanıcıya
              ulaşmadı. Başka bir kanaldan (örn. Kullanıcı Mail’leri) ulaşabilirsin.
            </Note>
          )}
          {result.title && (
            <div>
              <span className="ban-notice-label">Başlık</span>
              <div className="ban-notice-body">{result.title}</div>
            </div>
          )}
          {result.body && (
            <div>
              <span className="ban-notice-label">Kullanıcının göreceği metin</span>
              <div className="ban-notice-body">{result.body}</div>
            </div>
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          <p className="muted small" style={{ margin: 0 }}>
            Metin, kullanıcının diline göre bir başlıkla birlikte “Hesap bildirimi” olarak iletilir;
            kullanıcı gerekçeyi anlık bildirimde ve hesap bildirimleri içinde görür. Taslağı
            düzenleyebilirsin.
          </p>
          <Field
            label="Gerekçe mesajı"
            required
            hint="Kullanıcıya aynen gidecek metin. En az 3, en fazla 500 karakter."
          >
            <textarea
              rows={7}
              value={message}
              maxLength={500}
              onChange={(event) => setMessage(event.target.value)}
            />
          </Field>
          <div className={`ban-counter ${trimmed.length < 3 ? 'warn' : ''}`}>
            {trimmed.length < 3
              ? `En az 3 karakter yaz (şu an ${trimmed.length})`
              : `${trimmed.length} / 500 karakter`}
          </div>
          {error && <div className="alert error">{error}</div>}
        </div>
      )}
    </Modal>
  );
}
