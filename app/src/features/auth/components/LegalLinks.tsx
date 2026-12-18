import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface LegalLinksProps {
  tone?: 'light' | 'dark';
  align?: 'flex-start' | 'center';
  excludeHref?: string;
}

const LINKS = [
  { key: 'legal.termsTitle', href: '/legal/terms' },
  { key: 'legal.privacyTitle', href: '/legal/privacy' },
  { key: 'legal.refundPolicyTitle', href: '/legal/refund-policy' },
  { key: 'legal.childSafetyTitle', href: '/legal/child-safety' },
] as const;

export function LegalLinks({ tone = 'light', align = 'flex-start', excludeHref }: LegalLinksProps) {
  const { t } = useI18n();
  const router = useRouter();
  const linkColor = tone === 'dark' ? colors.lobbyTextSecondary : colors.accent;
  const separatorColor = tone === 'dark' ? colors.lobbyTextMuted : colors.muted;
  const links = LINKS.filter((link) => link.href !== excludeHref);

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        columnGap: spacing.sm,
        rowGap: 2,
      }}
    >
      {links.map((link, index) => (
        <View key={link.href} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {index > 0 ? (
            <AppText variant="small" color={separatorColor}>
              ·
            </AppText>
          ) : null}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t(link.key)}
            hitSlop={8}
            onPress={() => router.push(link.href)}
          >
            <AppText
              variant="caption"
              color={linkColor}
              style={{ fontWeight: '600', textDecorationLine: 'underline' }}
            >
              {t(link.key)}
            </AppText>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
