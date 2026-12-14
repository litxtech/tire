import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Checkbox } from '@/components/ui/Checkbox';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { LegalLinks } from './LegalLinks';

interface LegalConsentProps {
  checked: boolean;
  onToggle: () => void;
  error?: string;
}

export function LegalConsent({ checked, onToggle, error }: LegalConsentProps) {
  const { t } = useI18n();

  return (
    <View style={{ gap: spacing.xs }}>
      <Checkbox
        checked={checked}
        onToggle={onToggle}
        label={t('auth.register.legalText')}
      />
      <View style={{ paddingStart: 30 }}>
        <LegalLinks tone="light" />
      </View>
      {error ? (
        <AppText variant="caption" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
