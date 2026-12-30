import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  ErrorBlock,
  Field,
  Loading,
  Modal,
  PageHeader,
  Pagination,
  SelectInput,
  Stat,
  TextArea,
  TextInput,
} from '../components/ui';
import {
  cancelAgencyPayout,
  fetchAgencyPayoutProfiles,
  fetchAgencyPayouts,
  fetchAgencyWallet,
  fetchCryptoPayoutStatus,
  removeAgencyPayoutProfile,
  requestAgencyPayout,
  saveAgencyPayoutProfile,
} from '../lib/api';
import type { CryptoPayoutStatus } from '../lib/api';
import { COUNTRIES } from '../lib/countries';
import { dateLabel, dateTimeLabel, money, numberLabel, parseAmountToMinor } from '../lib/format';
import { useAsync } from '../lib/hooks';
import {
  BANK_PAYOUT_METHODS,
  CANCELLABLE_PAYOUT_STATUSES,
  CRYPTO_ASSET_LABELS,
  CRYPTO_ASSETS,
  CRYPTO_NETWORK_LABELS,
  CRYPTO_NETWORKS,
  CRYPTO_PAYOUT_METHOD,
  CRYPTO_PAYOUT_METHODS,
  PAYOUT_METHOD_LABELS,
  PAYOUT_STATUS,
  lookup,
} from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyPayout, AgencyPayoutProfile } from '../lib/types';

const PAGE_SIZE = 25;

// Sunucu kuralının (is_valid_crypto_address) istemci aynası: operatör RPC
// hatası yerine satır içi uyarı görsün. TRON base58: T + 33 karakter.
const TRON_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
// EVM (Ethereum/Polygon): 0x + 40 hex karakter.
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const BLOCKED_EVM_ADDRESSES = [
  '0x0000000000000000000000000000000000000000',
  '0x000000000000000000000000000000000000dead',
];
const BLOCKED_TRON_ADDRESS = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';

function cryptoAddressError(network: string, address: string): string | null {
  if (network === 'tron') {
    if (!TRON_ADDRESS_RE.test(address)) {
      return 'TRON (TRC-20) adresi "T" ile başlamalı ve toplam 34 karakter olmalıdır.';
    }
    if (address === BLOCKED_TRON_ADDRESS) {
      return 'Bu geçersiz bir hedef adresidir; lütfen borsadan aldığınız adresi kullanın.';
    }
    return null;
  }
  if (network === 'ethereum' || network === 'polygon') {
    if (!EVM_ADDRESS_RE.test(address)) {
      return 'Ethereum ve Polygon adresleri "0x" ile başlamalı ve 40 haneli olmalıdır.';
    }
    if (BLOCKED_EVM_ADDRESSES.includes(address.toLowerCase())) {
      return 'Bu geçersiz bir hedef adresidir; lütfen borsadan aldığınız adresi kullanın.';
    }
    return null;
  }
  return 'Transfer ağı geçersiz.';
}

function isCryptoProfile(method: string): boolean {
  return CRYPTO_PAYOUT_METHODS.includes(method);
}

/**
 * Liste/seçim/silme gösterimi. Kripto satırlarında asset + ağ + maskeli adres
 * gösterilir; ham adres sunucu tarafından hiç verilmez, parmak izi olan
 * provider_reference yerine de maskeli alan tercih edilir.
 */
function destinationLabel(p: AgencyPayoutProfile): string {
  if (isCryptoProfile(p.payout_method) && p.crypto_address_masked) {
    const asset =
      (p.crypto_asset ?? (p.payout_method === 'usdt' || p.payout_method === 'usdc' ? p.payout_method : ''))
        .toUpperCase();
    const network = p.crypto_network ? CRYPTO_NETWORK_LABELS[p.crypto_network] ?? p.crypto_network : '';
    return [asset, network, p.crypto_address_masked].filter(Boolean).join(' · ');
  }
  return p.provider_reference_masked ?? '••••';
}

function newReference(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `web-${crypto.randomUUID()}`;
  }
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function Payouts() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;
  const canManage = capabilities.managePayouts;

  const [offset, setOffset] = useState(0);

  const query = useAsync(
    async () => {
      const [wallet, profiles, payouts] = await Promise.all([
        fetchAgencyWallet(agencyId),
        fetchAgencyPayoutProfiles(agencyId),
        fetchAgencyPayouts(agencyId, PAGE_SIZE, offset),
      ]);
      return { wallet, profiles, payouts };
    },
    [agencyId, offset]
  );

  const wallet = query.data?.wallet;
  const profiles = useMemo(() => query.data?.profiles ?? [], [query.data]);
  const payouts = query.data?.payouts;
  const wallets = wallet?.wallets ?? [];
  const minMinor = wallet?.min_payout_minor ?? null;

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // --- Banka / ödeme hesabı formu -------------------------------------------
  const [method, setMethod] = useState('bank_transfer');
  const [countryCode, setCountryCode] = useState('TR');
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [swiftCode, setSwiftCode] = useState('');
  const [branch, setBranch] = useState('');
  const [bankAddress, setBankAddress] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<AgencyPayoutProfile | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  // --- Kripto varış adresi (yalnızca sunucu kapısı açıkken görünür) ----------
  const [cryptoStatus, setCryptoStatus] = useState<CryptoPayoutStatus | null>(null);
  const [cryptoAsset, setCryptoAsset] = useState('usdt');
  const [cryptoNetwork, setCryptoNetwork] = useState('tron');
  const [cryptoAddress, setCryptoAddress] = useState('');
  const [cryptoConfirm, setCryptoConfirm] = useState('');
  const isCrypto = method === CRYPTO_PAYOUT_METHOD;
  const cryptoAvailable = Boolean(cryptoStatus?.available);

  // Kapı, ajansın forma seçtiği ülke için sorulur (tablo guard'ı da profil
  // ülkesine bakar). Migration uygulanmamışsa hata yutulur ve seçenek çıkmaz.
  useEffect(() => {
    if (!canManage) return;
    let stale = false;
    fetchCryptoPayoutStatus(countryCode).then((status) => {
      if (stale) return;
      setCryptoStatus(status);
      if (!status.available) {
        setMethod((m) => (m === CRYPTO_PAYOUT_METHOD ? 'bank_transfer' : m));
      }
    });
    return () => {
      stale = true;
    };
  }, [canManage, countryCode]);

  const networkOptions = useMemo(() => {
    if (!cryptoAvailable) return [];
    const fromServer = (cryptoStatus?.networks ?? []).filter((n) => n in CRYPTO_NETWORK_LABELS);
    return fromServer.length ? fromServer : CRYPTO_NETWORKS;
  }, [cryptoAvailable, cryptoStatus]);

  const assetOptions = useMemo(() => {
    if (!cryptoAvailable) return [];
    const fromServer = (cryptoStatus?.assets ?? []).filter((a) => a in CRYPTO_ASSET_LABELS);
    return fromServer.length ? fromServer : CRYPTO_ASSETS;
  }, [cryptoAvailable, cryptoStatus]);

  useEffect(() => {
    if (!cryptoAvailable) return;
    if (networkOptions.length && !networkOptions.includes(cryptoNetwork)) {
      setCryptoNetwork(networkOptions[0]);
    }
    if (assetOptions.length && !assetOptions.includes(cryptoAsset)) {
      setCryptoAsset(assetOptions[0]);
    }
  }, [cryptoAvailable, networkOptions, cryptoNetwork, assetOptions, cryptoAsset]);

  const addressNorm = cryptoAddress.replace(/\s+/g, '');
  const addressError = isCrypto && addressNorm ? cryptoAddressError(cryptoNetwork, addressNorm) : null;
  const confirmTrim = cryptoConfirm.trim();
  const confirmMismatch =
    isCrypto &&
    addressNorm.length >= 6 &&
    confirmTrim.length >= 6 &&
    addressNorm.slice(-6).toLowerCase() !== confirmTrim.slice(-6).toLowerCase();

  useEffect(() => {
    const first = wallets[0]?.currency_code;
    if (first) setCurrency((cur) => (cur === 'USD' && first !== 'USD' ? first : cur));
  }, [wallets]);

  const currencyOptions = useMemo(() => {
    const set = new Set<string>(['USD', 'EUR', 'TRY', 'GBP']);
    for (const w of wallets) set.add(w.currency_code);
    for (const p of profiles) set.add(p.currency_code);
    return Array.from(set);
  }, [wallets, profiles]);

  const countryOptions = useMemo(
    () => COUNTRIES.filter((c) => c.active).slice().sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    []
  );

  const saveProfile = async () => {
    const holder = holderName.trim();
    if (holder.length < 2) {
      setProfileError('Hesap sahibi adı en az 2 karakter olmalıdır.');
      return;
    }
    if (isCrypto) {
      // Sunucu guard'ının istemci aynası: önce biçim, sonra son-6 teyidi
      // (crypto_address_confirm_required). Uyumsuzluk istek gönderilmeden engellenir.
      if (!addressNorm) {
        setProfileError('Kripto ödeme adresini girin.');
        return;
      }
      const addrErr = cryptoAddressError(cryptoNetwork, addressNorm);
      if (addrErr) {
        setProfileError(addrErr);
        return;
      }
      if (confirmTrim.length < 6) {
        setProfileError('Adresi onaylamak için adresin son 6 karakterini yeniden yazın.');
        return;
      }
      if (addressNorm.slice(-6).toLowerCase() !== confirmTrim.slice(-6).toLowerCase()) {
        setProfileError('Teyit, adresin son 6 karakteriyle uyuşmuyor. Kopyaladığınız adresi kontrol edin.');
        return;
      }
    }
    const ref = providerRef.trim();
    if (!isCrypto && ref.length < 4) {
      setProfileError('IBAN / hesap numarası / ödeme referansı girin (en az 4 karakter).');
      return;
    }
    const details: Record<string, string> = {};
    if (isCrypto) {
      // Kanonik kripto varışı: ağ/asset/adres destination_details içinde gider;
      // provider_reference parmak izini sunucu türetir (guard: tablo tetikleyicisi).
      details.network = cryptoNetwork;
      details.asset = cryptoAsset;
      details.address = addressNorm;
    } else {
      if (swiftCode.trim()) details.swift_code = swiftCode.trim().toUpperCase();
      if (branch.trim()) details.branch = branch.trim();
      if (bankAddress.trim()) details.bank_address = bankAddress.trim();
    }
    setProfileBusy(true);
    setProfileError(null);
    try {
      const saved = await saveAgencyPayoutProfile(agencyId, {
        payout_method: method,
        country_code: countryCode,
        account_holder_name: holder,
        bank_name: isCrypto ? undefined : bankName.trim() || undefined,
        provider_reference: isCrypto ? undefined : ref,
        currency_code: currency,
        destination_details: details,
      });
      setHolderName('');
      setBankName('');
      setProviderRef('');
      setSwiftCode('');
      setBranch('');
      setBankAddress('');
      setCryptoAddress('');
      setCryptoConfirm('');
      setNotice(
        isCrypto ? 'Kripto ödeme adresi kaydedildi.' : 'Ödeme hesabı kaydedildi.'
      );
      query.reload();
    } catch (err) {
      setProfileError(friendlyError(err));
    } finally {
      setProfileBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      await removeAgencyPayoutProfile(removeTarget.id);
      setRemoveTarget(null);
      setNotice('Ödeme hesabı kaldırıldı.');
      query.reload();
    } catch (err) {
      setRemoveError(friendlyError(err));
    } finally {
      setRemoveBusy(false);
    }
  };

  // --- Ödeme talebi ---------------------------------------------------------
  // Artık hiçbir ödeme hesabı yönetici onayı beklemez; tek koşul etkin olması.
  const usableProfiles = useMemo(() => profiles.filter((p) => p.active), [profiles]);
  const [profileId, setProfileId] = useState('');
  const [amount, setAmount] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const clientRef = useRef<string>(newReference());

  useEffect(() => {
    if (profileId && usableProfiles.some((p) => p.id === profileId)) return;
    setProfileId(usableProfiles[0]?.id ?? '');
  }, [usableProfiles, profileId]);

  const selectedProfile = usableProfiles.find((p) => p.id === profileId) ?? null;
  const selectedWallet = selectedProfile
    ? wallets.find((w) => w.currency_code === selectedProfile.currency_code) ?? null
    : null;
  const selectedMin =
    minMinor != null && (!wallet?.min_payout_currency || wallet.min_payout_currency === selectedProfile?.currency_code)
      ? minMinor
      : null;

  const submitPayout = async () => {
    if (!selectedProfile) {
      setRequestError('Etkin bir ödeme hesabı seçin.');
      return;
    }
    const cur = selectedProfile.currency_code;
    const minor = parseAmountToMinor(amount, cur);
    if (minor == null) {
      setRequestError('Geçerli bir tutar girin.');
      return;
    }
    if (selectedMin != null && minor < selectedMin) {
      setRequestError(`Minimum ödeme tutarı ${money(selectedMin, minCurFor(selectedProfile, wallet?.min_payout_currency, wallets))}.`);
      return;
    }
    if (selectedWallet && minor > selectedWallet.available_balance_minor) {
      setRequestError('Tutar kullanılabilir bakiyeyi aşıyor.');
      return;
    }
    setRequestBusy(true);
    setRequestError(null);
    setNotice(null);
    try {
      const result = await requestAgencyPayout(agencyId, selectedProfile.id, minor, clientRef.current);
      setAmount('');
      clientRef.current = newReference();
      setNotice(
        result.duplicate
          ? 'Bu ödeme talebi daha önce alınmış; mevcut kayıt gösteriliyor.'
          : 'Ödeme talebiniz alındı. İnceleme sonrası banka hesabınıza aktarılacak.'
      );
      query.reload();
    } catch (err) {
      setRequestError(friendlyError(err));
      clientRef.current = newReference();
    } finally {
      setRequestBusy(false);
    }
  };

  // --- Ödeme iptali ---------------------------------------------------------
  const [cancelTarget, setCancelTarget] = useState<AgencyPayout | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await cancelAgencyPayout(cancelTarget.id);
      setCancelTarget(null);
      setNotice('Ödeme talebi iptal edildi; rezerve edilen tutar kullanılabilir bakiyeye döndü.');
      query.reload();
    } catch (err) {
      setCancelError(friendlyError(err));
    } finally {
      setCancelBusy(false);
    }
  };

  const availableTotal = wallets.reduce((sum, w) => sum + Number(w.available_balance_minor), 0);

  return (
    <div className="stack">
      <PageHeader
        title="Ödemeler"
        subtitle="Banka bilgileriniz, ödeme talepleri ve geçmiş ödemeler."
        actions={
          <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
            Yenile
          </Button>
        }
      />

      {notice && (
        <Alert kind="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert kind="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {query.data && (
        <>
          <div className="stats-grid">
            <Stat
              label="Kullanılabilir bakiye"
              value={wallets[0] ? money(wallets[0].available_balance_minor, wallets[0].currency_code) : '—'}
              icon="bank"
              tone="success"
              hint={wallets.length > 1 ? `${wallets.length} para birimi` : undefined}
            />
            {wallets.slice(1).map((w) => (
              <Stat
                key={w.currency_code}
                label={`Kullanılabilir (${w.currency_code})`}
                value={money(w.available_balance_minor, w.currency_code)}
                icon="bank"
                tone="success"
              />
            ))}
            {wallets.length === 0 && (
              <Stat label="Toplam bakiye" value={money(availableTotal, 'USD')} icon="bank" hint="Farklı para birimleri toplanmaz" />
            )}
            <Stat
              label="Etkin hesap"
              value={numberLabel(usableProfiles.length)}
              icon="check"
              tone={usableProfiles.length > 0 ? 'success' : 'warning'}
              hint={`${numberLabel(profiles.length)} kayıtlı hesap`}
            />
            <Stat label="Ödeme talebi" value={numberLabel(payouts?.total ?? 0)} icon="send" tone="accent" />
          </div>

          <Alert kind="info">
            Banka/IBAN bilgilerinizi buradan kaydedin; bilgileriniz maskeli saklanır. Eksik bilgi durumunda
            ekibimiz <Link to="/contact">İletişim</Link> sayfasından size ulaşır. Ödeme talebi <strong>etkin</strong> hesaba
            ve kullanılabilir bakiyeden oluşturulabilir.
          </Alert>

          {canManage && (
            <div className="grid-2">
              <Card title="Banka / ödeme hesabı ekle" subtitle="Ödeme hesabınız Sigo ekibi tarafından doğrulanır.">
                <div className="form">
                  {profileError && (
                    <Alert kind="error" onClose={() => setProfileError(null)}>
                      {profileError}
                    </Alert>
                  )}
                  <div className="form-grid-2">
                    <Field label="Ödeme yöntemi" required>
                      <SelectInput value={method} onChange={(e) => setMethod(e.target.value)}>
                        {BANK_PAYOUT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {PAYOUT_METHOD_LABELS[m] ?? m}
                          </option>
                        ))}
                        {cryptoAvailable && (
                          <option value={CRYPTO_PAYOUT_METHOD}>
                            {PAYOUT_METHOD_LABELS[CRYPTO_PAYOUT_METHOD]} (USDT/USDC)
                          </option>
                        )}
                      </SelectInput>
                    </Field>
                    <Field label="Para birimi" required>
                      <SelectInput value={currency} onChange={(e) => setCurrency(e.target.value)}>
                        {currencyOptions.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  </div>
                  <div className="form-grid-2">
                    <Field label="Hesap sahibi" required hint="Banka hesabındaki tam ad veya şirket ünvanı.">
                      <TextInput value={holderName} onChange={(e) => setHolderName(e.target.value)} maxLength={120} placeholder="Ad Soyad / Şirket ünvanı" />
                    </Field>
                    <Field label="Ülke" required>
                      <SelectInput value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                        {countryOptions.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.nameTr} ({c.code})
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  </div>
                  {isCrypto ? (
                    <>
                      <div className="form-grid-2">
                        <Field label="Stablecoin" required hint="Kazançlar USD olarak hesaplanır; bu yalnızca ödeme varış birimidir.">
                          <SelectInput value={cryptoAsset} onChange={(e) => setCryptoAsset(e.target.value)}>
                            {assetOptions.map((a) => (
                              <option key={a} value={a}>
                                {CRYPTO_ASSET_LABELS[a] ?? a}
                              </option>
                            ))}
                          </SelectInput>
                        </Field>
                        <Field label="Transfer ağı" required>
                          <SelectInput value={cryptoNetwork} onChange={(e) => setCryptoNetwork(e.target.value)}>
                            {networkOptions.map((n) => (
                              <option key={n} value={n}>
                                {CRYPTO_NETWORK_LABELS[n] ?? n}
                              </option>
                            ))}
                          </SelectInput>
                        </Field>
                      </div>
                      <Field
                        label="Kripto ödeme adresi"
                        required
                        error={addressError}
                        hint={addressError ? undefined : 'Adresi borsadaki yatırma ekranından tam olarak yapıştırın; boşluklar otomatik temizlenir.'}
                      >
                        <TextInput
                          value={cryptoAddress}
                          onChange={(e) => setCryptoAddress(e.target.value.replace(/\s/g, ''))}
                          maxLength={62}
                          className="mono"
                          placeholder={cryptoNetwork === 'tron' ? 'T… (TRC-20 adresi)' : '0x…'}
                          spellCheck={false}
                          autoCorrect="off"
                          autoCapitalize="off"
                          autoComplete="off"
                        />
                      </Field>
                      <Alert kind="warning">
                        Bu adrese yalnızca <strong>{CRYPTO_NETWORK_LABELS[cryptoNetwork] ?? cryptoNetwork}</strong> ağı
                        üzerinden gönderilen <strong>{CRYPTO_ASSET_LABELS[cryptoAsset] ?? cryptoAsset}</strong>{' '}
                        transferleri ulaşabilir. Farklı ağdan gönderilen transferler geri alınamaz.
                      </Alert>
                      <Field
                        label="Adres teyidi — son 6 karakter"
                        required
                        error={confirmMismatch ? 'Teyit, adresin son 6 karakteriyle uyuşmuyor.' : undefined}
                        hint={
                          confirmMismatch
                            ? undefined
                            : 'Yanlış kopyalama riskine karşı adresin son 6 karakterini yeniden yazın.'
                        }
                      >
                        <TextInput
                          value={cryptoConfirm}
                          onChange={(e) => setCryptoConfirm(e.target.value)}
                          maxLength={12}
                          className="mono"
                          placeholder="Örn. 3fA9c2"
                          spellCheck={false}
                          autoCorrect="off"
                          autoCapitalize="off"
                          autoComplete="off"
                        />
                      </Field>
                      <div className="form-actions">
                        <Button icon="bank" loading={profileBusy} onClick={saveProfile}>
                          Kripto ödeme adresini kaydet
                        </Button>
                      </div>
                      <p className="form-note">
                        Kripto yalnızca bir ödeme varış adresidir; kazançlar USD olarak hesaplanmaya devam eder.
                        Adresi kaydettiğiniz anda ödeme talebi oluşturabilirsiniz.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="form-grid-2">
                        <Field label="Banka adı">
                          <TextInput value={bankName} onChange={(e) => setBankName(e.target.value)} maxLength={120} placeholder="Örn. Ziraat Bankası" />
                        </Field>
                        <Field label="IBAN / hesap no / ödeme referansı" required hint="Bu bilgi ekranda maskeli gösterilir.">
                          <TextInput value={providerRef} onChange={(e) => setProviderRef(e.target.value)} maxLength={120} className="mono" placeholder="TR00 0000 0000 0000 0000 0000 00" autoComplete="off" />
                        </Field>
                      </div>
                      <div className="form-grid-2">
                        <Field label="SWIFT / BIC (isteğe bağlı)">
                          <TextInput value={swiftCode} onChange={(e) => setSwiftCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength={11} className="mono" placeholder="TCZBTR2A" />
                        </Field>
                        <Field label="Şube (isteğe bağlı)">
                          <TextInput value={branch} onChange={(e) => setBranch(e.target.value)} maxLength={80} placeholder="Merkez / Kadıköy" />
                        </Field>
                      </div>
                      <Field label="Banka adresi (isteğe bağlı)">
                        <TextArea rows={2} value={bankAddress} onChange={(e) => setBankAddress(e.target.value)} maxLength={300} />
                      </Field>
                      <div className="form-actions">
                        <Button icon="bank" loading={profileBusy} onClick={saveProfile}>
                          Banka bilgilerini kaydet
                        </Button>
                      </div>
                      <p className="form-note">
                        IBAN dışı yöntemlerde (PayPal, Wise, USDC vb.) hesap referansını/e-posta adresini girin. Bilgileriniz yalnızca
                        ödeme için kullanılır; kart numarası veya internet bankacılığı şifresi istemiyoruz.
                      </p>
                    </>
                  )}
                </div>
              </Card>

              <Card title="Ödeme talebi oluştur" subtitle="Kullanılabilir bakiyeden etkin hesabınıza ödeme talebi.">
                {usableProfiles.length === 0 ? (
                  <Empty
                    icon="shield"
                    title="Etkin ödeme hesabı yok."
                    body="Banka bilgilerinizi kaydedin; Sigo ekibi doğruladıktan sonra buradan ödeme talep edebilirsiniz."
                  />
                ) : (
                  <div className="form">
                    {requestError && (
                      <Alert kind="error" onClose={() => setRequestError(null)}>
                        {requestError}
                      </Alert>
                    )}
                    <Field label="Ödeme hesabı" required>
                      <SelectInput value={profileId} onChange={(e) => setProfileId(e.target.value)}>
                        {usableProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {PAYOUT_METHOD_LABELS[p.payout_method] ?? p.payout_method} · {destinationLabel(p)} · {p.currency_code}
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                    {selectedProfile && (
                      <div className="kv-grid">
                        <div className="kv">
                          <span className="kv-label">Hesap sahibi</span>
                          <span className="kv-value">{selectedProfile.account_holder_name}</span>
                        </div>
                        <div className="kv">
                          <span className="kv-label">Kullanılabilir bakiye ({selectedProfile.currency_code})</span>
                          <span className="kv-value">
                            {selectedWallet ? money(selectedWallet.available_balance_minor, selectedProfile.currency_code) : '—'}
                          </span>
                        </div>
                        {selectedMin != null && (
                          <div className="kv">
                            <span className="kv-label">Minimum tutar</span>
                            <span className="kv-value">{money(selectedMin, minCurFor(selectedProfile, wallet?.min_payout_currency, wallets))}</span>
                          </div>
                        )}
                      </div>
                    )}
                    <Field
                      label="Tutar"
                      required
                      hint={selectedProfile ? `${selectedProfile.currency_code} cinsinden; virgül veya nokta kullanabilirsiniz.` : undefined}
                    >
                      <TextInput
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        inputMode="decimal"
                        placeholder={selectedProfile ? `0,00 ${selectedProfile.currency_code}` : '0,00'}
                      />
                    </Field>
                    <div className="form-actions">
                      <Button icon="send" loading={requestBusy} onClick={submitPayout} disabled={!selectedProfile}>
                        Ödeme talep et
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}

          <Card title="Kayıtlı banka / ödeme hesapları" noPadding>
            {profiles.length === 0 ? (
              <Empty
                icon="bank"
                title="Henüz banka bilgisi eklenmedi."
                body={canManage ? 'Ödeme alabilmek için banka/IBAN bilgilerinizi ekleyin.' : 'Finans yetkili ekip üyeleri banka bilgisi eklediğinde burada görünür.'}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Yöntem</th>
                      <th>Hesap sahibi</th>
                      <th>Banka</th>
                      <th>Hesap referansı</th>
                      <th>Ülke / Para birimi</th>
                      <th>Durum</th>
                      <th>Eklenme</th>
                      {canManage && <th>İşlem</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {profiles.map((p) => {
                      const st = p.active
                        ? { label: 'Etkin', tone: 'success' as const }
                        : { label: 'Pasif', tone: 'neutral' as const };
                      return (
                        <tr key={p.id}>
                          <td>{PAYOUT_METHOD_LABELS[p.payout_method] ?? p.payout_method}</td>
                          <td>
                            <strong>{p.account_holder_name}</strong>
                          </td>
                          <td>{p.bank_name ?? '—'}</td>
                          <td className="mono">{destinationLabel(p)}</td>
                          <td>
                            {p.country_code} · {p.currency_code}
                          </td>
                          <td>
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </td>
                          <td className="nowrap">{dateLabel(p.created_at)}</td>
                          {canManage && (
                            <td>
                              <Button
                                size="sm"
                                variant="danger"
                                icon="trash"
                                onClick={() => {
                                  setRemoveTarget(p);
                                  setRemoveError(null);
                                }}
                              >
                                Kaldır
                              </Button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Ödeme geçmişi" noPadding>
            {payouts && payouts.rows.length === 0 ? (
              <Empty icon="send" title="Henüz ödeme talebi yok." body="Etkin hesabınıza ödeme talep ettiğinizde kayıtlar burada görünür." />
            ) : payouts ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Talep tarihi</th>
                      <th>Tutar</th>
                      <th>Yöntem</th>
                      <th>Hesap</th>
                      <th>Durum</th>
                      <th>Onay / Ödeme</th>
                      {canManage && <th>İşlem</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.rows.map((p) => {
                      const st = lookup(PAYOUT_STATUS, p.payout_status, PAYOUT_STATUS.requested);
                      const cancellable = CANCELLABLE_PAYOUT_STATUSES.includes(p.payout_status);
                      return (
                        <tr key={p.id}>
                          <td className="nowrap">{dateTimeLabel(p.requested_at)}</td>
                          <td>
                            <strong>{money(p.amount_minor, p.currency_code)}</strong>
                          </td>
                          <td>{PAYOUT_METHOD_LABELS[p.payout_method] ?? p.payout_method}</td>
                          <td className="mono">{p.provider_reference_masked ?? '••••'}</td>
                          <td>
                            <Badge tone={st.tone}>{st.label}</Badge>
                            {p.failure_reason && <div className="muted-sm">{p.failure_reason}</div>}
                          </td>
                          <td className="nowrap">
                            <div>{p.approved_at ? dateTimeLabel(p.approved_at) : '—'}</div>
                            <div className="muted-sm">{p.processed_at ? `Ödendi: ${dateTimeLabel(p.processed_at)}` : 'İşlem bekliyor'}</div>
                          </td>
                          {canManage && (
                            <td>
                              {cancellable && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={cancelBusy}
                                  onClick={() => {
                                    setCancelTarget(p);
                                    setCancelError(null);
                                  }}
                                >
                                  İptal et
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Loading />
            )}
            {payouts && payouts.total > PAGE_SIZE && (
              <Pagination total={payouts.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
            )}
          </Card>
        </>
      )}

      <Modal
        open={Boolean(removeTarget)}
        title="Ödeme hesabını kaldır"
        onClose={() => setRemoveTarget(null)}
        footer={
          <>
            <Button variant="soft" onClick={() => setRemoveTarget(null)} disabled={removeBusy}>
              Vazgeç
            </Button>
            <Button variant="danger" icon="trash" loading={removeBusy} onClick={confirmRemove}>
              Kaldır
            </Button>
          </>
        }
      >
        <div className="form">
          {removeError && (
            <Alert kind="error" onClose={() => setRemoveError(null)}>
              {removeError}
            </Alert>
          )}
          <Alert kind="warning">
            {removeTarget
              ? `${PAYOUT_METHOD_LABELS[removeTarget.payout_method] ?? removeTarget.payout_method} (${destinationLabel(removeTarget)}) hesabı kaldırılsın mı? Bu hesaba bekleyen ödeme talebi varsa işlem sunucu tarafından engellenebilir.`
              : ''}
          </Alert>
        </div>
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        title="Ödeme talebini iptal et"
        onClose={() => setCancelTarget(null)}
        footer={
          <>
            <Button variant="soft" onClick={() => setCancelTarget(null)} disabled={cancelBusy}>
              Vazgeç
            </Button>
            <Button variant="danger" loading={cancelBusy} onClick={confirmCancel}>
              İptal et
            </Button>
          </>
        }
      >
        <div className="form">
          {cancelError && (
            <Alert kind="error" onClose={() => setCancelError(null)}>
              {cancelError}
            </Alert>
          )}
          <Alert kind="warning">
            {cancelTarget
              ? `${money(cancelTarget.amount_minor, cancelTarget.currency_code)} tutarındaki ödeme talebi iptal edilsin mi? Rezerve edilen tutar kullanılabilir bakiyeye döner.`
              : ''}
          </Alert>
        </div>
      </Modal>
    </div>
  );
}

function minCurFor(
  profile: AgencyPayoutProfile,
  minCurrency: string | null | undefined,
  wallets: { currency_code: string }[]
): string {
  if (minCurrency) return minCurrency;
  return profile.currency_code ?? wallets[0]?.currency_code ?? 'USD';
}
