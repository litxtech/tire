import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { FullScreenLoader } from './RequireAdmin';
import {
  getGateCode,
  hasGateCode,
  isUserVerified,
  markUserVerified,
  setGateCode as storeGateCode,
  verifyGateCode,
} from '../lib/gateCode';

export function VerifyGate({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (me?.user_id && hasGateCode() && isUserVerified(me.user_id)) {
      setVerified(true);
    }
  }, [me?.user_id]);

  if (!me?.user_id) return <FullScreenLoader label="Oturum doğrulanıyor…" />;
  if (verified) return <>{children}</>;
  return (
    <GateScreen
      userId={me.user_id}
      onVerified={() => setVerified(true)}
    />
  );
}

function GateScreen({
  userId,
  onVerified,
}: {
  userId: string;
  onVerified: () => void;
}) {
  const { signOut } = useAuth();
  const isSetup = hasGateCode();
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSetup = () => {
    if (code.length !== 6) {
      setError('6 haneli kod girin.');
      return;
    }
    if (code !== confirmCode) {
      setError('Kodlar eşleşmiyor.');
      return;
    }
    setBusy(true);
    storeGateCode(code);
    markUserVerified(userId);
    onVerified();
  };

  const handleVerify = () => {
    if (code.length !== 6) {
      setError('6 haneli kod girin.');
      return;
    }
    setBusy(true);
    if (verifyGateCode(code)) {
      markUserVerified(userId);
      onVerified();
    } else {
      setError('Kod hatalı. Doğru 6 haneli kapı kodunu girin.');
      setBusy(false);
    }
  };

  const handleCodeInput = (value: string, setter: (v: string) => void) => {
    setter(value.replace(/[^0-9]/g, '').slice(0, 6));
    if (error) setError(null);
  };

  return (
    <div className="mfa-shell">
      <div className="mfa-card">
        <div className="brand small">
          <span className="brand-mark">Sigo</span>
          <span className="brand-sub">Yönetim</span>
        </div>

        {!isSetup ? (
          <>
            <h1>Kapı kodu oluşturun</h1>
            <p className="muted">
              Yönetim paneli için 6 haneli bir kapı kodu belirleyin. Bu kod her yeni oturumda
              istenecektir.
            </p>
            <form
              className="mfa-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleSetup();
              }}
            >
              <label className="field">
                <span>6 haneli kapı kodu</span>
                <input
                  className="code-input"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => handleCodeInput(e.target.value, setCode)}
                  placeholder="000000"
                  autoFocus
                />
              </label>
              <label className="field">
                <span>Kapı kodu (tekrar)</span>
                <input
                  className="code-input"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmCode}
                  onChange={(e) => handleCodeInput(e.target.value, setConfirmCode)}
                  placeholder="000000"
                />
              </label>
              {error && <div className="alert error">{error}</div>}
              <button
                className="btn primary block"
                type="submit"
                disabled={busy || code.length !== 6 || confirmCode.length !== 6}
              >
                {busy ? 'Kaydediliyor…' : 'Kaydet ve devam et'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1>Oturum doğrulama</h1>
            <p className="muted">
              Devam etmek için 6 haneli kapı kodunuzu girin.
            </p>
            <form
              className="mfa-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleVerify();
              }}
            >
              <label className="field">
                <span>6 haneli kod</span>
                <input
                  className="code-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => handleCodeInput(e.target.value, setCode)}
                  placeholder="000000"
                  autoFocus
                />
              </label>
              {error && <div className="alert error">{error}</div>}
              <button
                className="btn primary block"
                type="submit"
                disabled={busy || code.length !== 6}
              >
                {busy ? 'Doğrulanıyor…' : 'Doğrula'}
              </button>
            </form>
          </>
        )}

        <button className="link-button" onClick={() => void signOut()}>
          Çıkış yap
        </button>
      </div>
    </div>
  );
}
