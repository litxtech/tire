import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import { FullScreenLoader } from './RequireAdmin';

interface TotpFactor {
  id: string;
  status: 'verified' | 'unverified';
  friendly_name?: string | null;
}

interface EnrollResult {
  id: string;
  totp: { qr_code: string; secret: string; uri: string };
}

function mfaMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (lower.includes('invalid totp') || lower.includes('invalid code')) {
    return 'Kod hatalı. Authenticator uygulamasındaki güncel 6 haneli kodu girin.';
  }
  if (lower.includes('expired')) return 'Doğrulama süresi doldu. Tekrar deneyin.';
  if (lower.includes('not enabled') || lower.includes('mfa')) {
    return `İki adımlı doğrulama başlatılamadı: ${raw}`;
  }
  return raw;
}

export function MfaGate({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [level, setLevel] = useState<'aal1' | 'aal2' | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(({ data }) => {
        if (alive) setLevel((data?.currentLevel as 'aal1' | 'aal2' | null) ?? 'aal1');
      })
      .catch(() => {
        if (alive) setLevel('aal1');
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  if (!me?.mfa_required) return <>{children}</>;
  if (level === null) return <FullScreenLoader label="İki adımlı doğrulama kontrol ediliyor…" />;
  if (level === 'aal2') return <>{children}</>;
  return <MfaScreen onVerified={() => setTick((t) => t + 1)} />;
}

function MfaScreen({ onVerified }: { onVerified: () => void }) {
  const { me, signOut } = useAuth();
  const [mode, setMode] = useState<'loading' | 'challenge' | 'enroll' | 'error'>('loading');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<EnrollResult | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const boot = async () => {
      try {
        const { data, error: listError } = await supabase.auth.mfa.listFactors();
        if (listError) throw listError;
        if (!alive) return;
        const totp = (data?.totp ?? []) as unknown as TotpFactor[];
        const verified = totp.find((f) => f.status === 'verified');
        if (verified) {
          setFactorId(verified.id);
          setMode('challenge');
          return;
        }
        for (const factor of totp) {
          if (factor.status !== 'verified') {
            // Supabase unenroll AAL2 isteyebilir; eski yarım kayıt kaldırılamazsa
            // yeni faktör kaydı yine de denenir.
            try {
              await supabase.auth.mfa.unenroll({ factorId: factor.id });
            } catch {
              // yoksay
            }
          }
        }
        const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: 'Sigo Admin',
        });
        if (enrollError) throw enrollError;
        if (!alive) return;
        setEnrollment(enrolled as unknown as EnrollResult);
        setMode('enroll');
      } catch (err) {
        if (!alive) return;
        setError(mfaMessage(err));
        setMode('error');
      }
    };
    void boot();
    return () => {
      alive = false;
    };
  }, []);

  const submit = async () => {
    const clean = code.replace(/\s/g, '');
    if (clean.length !== 6) {
      setError('6 haneli kodu girin.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'challenge') {
        if (!factorId) throw new Error('Doğrulama faktörü bulunamadı.');
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
          factorId,
        });
        if (challengeError) throw challengeError;
        const { error: verifyError } = await supabase.auth.mfa.verify({
          factorId,
          challengeId: challenge.id,
          code: clean,
        });
        if (verifyError) throw verifyError;
      } else {
        if (!enrollment) throw new Error('Kayıt bilgisi bulunamadı.');
        const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
          factorId: enrollment.id,
          code: clean,
        });
        if (verifyError) throw verifyError;
      }
      await supabase.auth.refreshSession();
      onVerified();
    } catch (err) {
      setError(mfaMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mfa-shell">
      <div className="mfa-card">
        <div className="brand small">
          <span className="brand-mark">Sigo</span>
          <span className="brand-sub">Yönetim</span>
        </div>

        {mode === 'loading' && (
          <div className="mfa-loading">
            <div className="spinner large" />
            <p>İki adımlı doğrulama hazırlanıyor…</p>
          </div>
        )}

        {mode === 'error' && (
          <>
            <h1>İki adımlı doğrulama gerekli</h1>
            <div className="alert error">{error}</div>
            <p className="muted">
              Yönetici hesabınız MFA zorunlu. Supabase projenizde TOTP sağlayıcısının etkin olduğundan
              emin olun.
            </p>
            <div className="row gap">
              <button className="btn" onClick={() => void signOut()}>
                Çıkış yap
              </button>
            </div>
          </>
        )}

        {(mode === 'challenge' || mode === 'enroll') && (
          <>
            <h1>{mode === 'challenge' ? 'İki adımlı doğrulama' : 'Authenticator kurulumu'}</h1>
            <p className="muted">
              {mode === 'challenge'
                ? `${me?.username ?? 'Yönetici'} hesabı için authenticator uygulamanızdaki 6 haneli kodu girin.`
                : 'Authenticator uygulamanızda QR kodu okutun veya gizli anahtarı girin, ardından üretilen 6 haneli kodu yazın.'}
            </p>

            {mode === 'enroll' && enrollment && (
              <div className="mfa-enroll">
                <img className="qr" src={enrollment.totp.qr_code} alt="TOTP QR kodu" />
                <div className="secret-box">
                  <span className="label">Gizli anahtar</span>
                  <code>{enrollment.totp.secret}</code>
                </div>
              </div>
            )}

            <form
              className="mfa-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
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
                  onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="000000"
                  autoFocus
                />
              </label>
              {error && <div className="alert error">{error}</div>}
              <button className="btn primary block" type="submit" disabled={busy || code.length !== 6}>
                {busy ? 'Doğrulanıyor…' : 'Doğrula'}
              </button>
            </form>

            <button className="link-button" onClick={() => void signOut()}>
              Çıkış yap
            </button>
          </>
        )}
      </div>
    </div>
  );
}
