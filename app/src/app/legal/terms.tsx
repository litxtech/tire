import { LegalPolicyScreen } from '@/features/legal/LegalPolicyScreen';

export default function TermsScreen() {
  return (
    <LegalPolicyScreen
      slug="terms"
      titleKey="legal.termsTitle"
      fallbackSections={[
        'legal.termsIntro',
        'legal.termsEligibility',
        'legal.termsAccount',
        'legal.termsContent',
        'legal.termsContact',
      ]}
    />
  );
}
