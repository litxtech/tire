import { LegalPolicyScreen } from '@/features/legal/LegalPolicyScreen';

export default function PrivacyScreen() {
  return (
    <LegalPolicyScreen
      slug="privacy"
      titleKey="legal.privacyTitle"
      fallbackSections={[
        'legal.privacyIntro',
        'legal.privacyData',
        'legal.privacyUse',
        'legal.privacySharing',
        'legal.privacyRights',
        'legal.privacySecurity',
        'legal.privacyContact',
      ]}
    />
  );
}
