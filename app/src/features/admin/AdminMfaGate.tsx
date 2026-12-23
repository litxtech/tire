import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { OtpCodeField } from '@/features/auth/components/OtpCodeField';
import {
  hasGateCode,
  isUserVerified,
  markUserVerified,
  setGateCode as storeGateCode,
  verifyGateCode,
} from './gateCode';

interface AdminVerifyGateProps {
  userId: string;
  onVerified: () => void;
}

export function AdminVerifyGate({ userId, onVerified }: AdminVerifyGateProps) {
  const [ready, setReady] = useState(false);
  const [isSetup, setIsSetup] = useState(false);
  const [alreadyVerified, setAlreadyVerified] = useState(false);

  useEffect(() => {
    (async () => {
      const hasCode = await hasGateCode();
      setIsSetup(hasCode);
      if (hasCode) {
        const verified = await isUserVerified(userId);
        setAlreadyVerified(verified);
        if (verified) {
          onVerified();
        }
      }
      setReady(true);
    })();
  }, [userId, onVerified]);

  if (!ready) {
    return (
      <Screen centered>
        <AppText variant="caption" color={colors.textSecondary}>
          Doğrulama kontrol ediliyor…
        </AppText>
      </Screen>
    );
  }

  if (alreadyVerified) {
    return null;
  }

  return (
    <GateSetupScreen
      userId={userId}
      isSetup={isSetup}
      onVerified={() => {
        setAlreadyVerified(true);
        onVerified();
      }}
    />
  );
}

interface GateSetupScreenProps {
  userId: string;
  isSetup: boolean;
  onVerified: () => void;
}

function GateSetupScreen({ userId, isSetup, onVerified }: GateSetupScreenProps) {
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSetup = async () => {
    if (code.length !== 6) {
      setError('6 haneli kod girin.');
      return;
    }
    if (code !== confirmCode) {
      setError('Kodlar eşleşmiyor.');
      return;
    }
    setBusy(true);
    await storeGateCode(code);
    await markUserVerified(userId);
    onVerified();
  };

  const handleVerify = async () => {
    if (code.length !== 6) {
      setError('6 haneli kod girin.');
      return;
    }
    setBusy(true);
    const valid = await verifyGateCode(code);
    if (valid) {
      await markUserVerified(userId);
      onVerified();
    } else {
      setError('Kod hatalı. Doğru 6 haneli kapı kodunu girin.');
      setBusy(false);
    }
  };

  return (
    <Screen scroll edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.brand}>
        <View style={styles.mark}>
          <AppText style={styles.markText}>Sigo</AppText>
        </View>
        <AppText variant="heading">Yönetim</AppText>
      </View>

      <View style={styles.card}>
        <AppText variant="title">
          {isSetup ? 'Oturum doğrulama' : 'Kapı kodu oluşturun'}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {isSetup
            ? 'Devam etmek için 6 haneli kapı kodunuzu girin.'
            : 'Yönetim paneli için 6 haneli bir kapı kodu belirleyin. Bu kod her yeni oturumda istenecektir.'}
        </AppText>

        {!isSetup && (
          <>
            <OtpCodeField
              value={code}
              onChange={(value) => {
                setCode(value);
                if (error) setError(null);
              }}
              editable={!busy}
              autoFocus
            />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
              Kodu tekrar girin
            </AppText>
            <OtpCodeField
              value={confirmCode}
              onChange={(value) => {
                setConfirmCode(value);
                if (error) setError(null);
              }}
              editable={!busy}
            />
          </>
        )}

        {isSetup && (
          <OtpCodeField
            value={code}
            onChange={(value) => {
              setCode(value);
              if (error) setError(null);
            }}
            editable={!busy}
            autoFocus
          />
        )}

        {error ? (
          <AppText variant="caption" color={colors.danger}>
            {error}
          </AppText>
        ) : null}

        <Button
          label={busy ? 'Doğrulanıyor…' : isSetup ? 'Doğrula' : 'Kaydet ve devam et'}
          onPress={() => void (isSetup ? handleVerify() : handleSetup())}
          disabled={busy || code.length !== 6 || (!isSetup && confirmCode.length !== 6)}
          loading={busy}
        />
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  screen: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
    justifyContent: 'center' as const,
  },
  brand: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
  },
  mark: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  markText: {
    color: colors.onPrimary,
    fontWeight: '800' as const,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
}));
