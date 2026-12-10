import { AppText } from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { countryName, flagEmoji, getCountry } from './helpers';

export function CountryField({ code }: { code: string | null | undefined }) {
  const { t, language } = useI18n();
  const country = getCountry(code);
  if (!country) {
    return (
      <AppText variant="caption" color={colors.muted}>
        {t('country.notSelected')}
      </AppText>
    );
  }
  return (
    <AppText variant="caption" color={colors.textSecondary}>
      {flagEmoji(country.code)} {countryName(country, language)}
    </AppText>
  );
}
