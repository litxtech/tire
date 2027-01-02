import type { TranslationKey } from '@/i18n';

export interface LegalDocMeta {
  slug: string;
  titleKey: TranslationKey;
  summaryKey: TranslationKey;
  fallbackSections: TranslationKey[];
}

/**
 * Uygulamadaki tüm yasal politika belgeleri. İçerik CMS'ten
 * (legal_policies / get_public_legal_policy) gelir; burada yalnızca slug,
 * başlık anahtarı ve çevrimdışı özet/önceki başlıklar tutulur.
 */
export const LEGAL_DOCS: LegalDocMeta[] = [
  {
    slug: 'terms',
    titleKey: 'legal.termsTitle',
    summaryKey: 'legal.allPoliciesIntro',
    fallbackSections: [
      'legal.termsIntro',
      'legal.termsEligibility',
      'legal.termsAccount',
      'legal.termsContent',
      'legal.termsContact',
    ],
  },
  {
    slug: 'privacy',
    titleKey: 'legal.privacyTitle',
    summaryKey: 'legal.allPoliciesIntro',
    fallbackSections: [
      'legal.privacyIntro',
      'legal.privacyData',
      'legal.privacyUse',
      'legal.privacyRights',
      'legal.privacySecurity',
    ],
  },
  {
    slug: 'refund-policy',
    titleKey: 'legal.refundPolicyTitle',
    summaryKey: 'legal.virtualCoinsSummary',
    fallbackSections: ['legal.termsContact'],
  },
  {
    slug: 'adult-content',
    titleKey: 'legal.adultContentTitle',
    summaryKey: 'legal.adultContentSummary',
    fallbackSections: ['legal.adultContentSummary', 'legal.childSafetyZero', 'legal.childSafetyContact'],
  },
  {
    slug: 'age-verification',
    titleKey: 'legal.ageVerificationTitle',
    summaryKey: 'legal.ageVerificationSummary',
    fallbackSections: ['legal.ageVerificationSummary', 'legal.childSafetyZero', 'legal.childSafetyContact'],
  },
  {
    slug: 'image-consent',
    titleKey: 'legal.imageConsentTitle',
    summaryKey: 'legal.imageConsentSummary',
    fallbackSections: ['legal.imageConsentSummary', 'legal.childSafetyContact'],
  },
  {
    slug: 'anti-trafficking',
    titleKey: 'legal.antiTraffickingTitle',
    summaryKey: 'legal.antiTraffickingSummary',
    fallbackSections: ['legal.antiTraffickingSummary', 'legal.childSafetyContact'],
  },
  {
    slug: 'safe-usage',
    titleKey: 'legal.safeUsageTitle',
    summaryKey: 'legal.safeUsageSummary',
    fallbackSections: ['legal.safeUsageSummary', 'legal.termsContact'],
  },
  {
    slug: 'moderation-enforcement',
    titleKey: 'legal.moderationEnforcementTitle',
    summaryKey: 'legal.moderationEnforcementSummary',
    fallbackSections: ['legal.moderationEnforcementSummary', 'legal.childSafetyContact'],
  },
  {
    slug: 'platform-infrastructure',
    titleKey: 'legal.infrastructureTitle',
    summaryKey: 'legal.infrastructureSummary',
    fallbackSections: ['legal.infrastructureSummary', 'legal.termsContact'],
  },
  {
    slug: 'complaints-appeals',
    titleKey: 'legal.complaintsAppealsTitle',
    summaryKey: 'legal.complaintsAppealsSummary',
    fallbackSections: ['legal.complaintsAppealsSummary', 'legal.childSafetyContact'],
  },
  {
    slug: 'virtual-coins',
    titleKey: 'legal.virtualCoinsTitle',
    summaryKey: 'legal.virtualCoinsSummary',
    fallbackSections: ['legal.virtualCoinsSummary', 'legal.termsContact'],
  },
  {
    slug: 'earnings-payout',
    titleKey: 'legal.earningsPayoutTitle',
    summaryKey: 'legal.earningsPayoutSummary',
    fallbackSections: ['legal.earningsPayoutSummary', 'legal.termsContact'],
  },
  {
    slug: 'marketing',
    titleKey: 'legal.marketingTitle',
    summaryKey: 'legal.marketingSummary',
    fallbackSections: ['legal.marketingSummary', 'legal.termsContact'],
  },
  {
    slug: 'child-safety',
    titleKey: 'legal.childSafetyTitle',
    summaryKey: 'legal.childSafetyZero',
    fallbackSections: [
      'legal.childSafetyReport',
      'legal.childSafetyRules',
      'legal.childSafetyLaw',
      'legal.childSafetyContact',
    ],
  },
  {
    slug: 'agency-terms',
    titleKey: 'legal.agencyTermsTitle',
    summaryKey: 'legal.agencyTermsSummary',
    fallbackSections: ['legal.agencyTermsSummary', 'legal.termsContact'],
  },
  {
    slug: 'cashback',
    titleKey: 'legal.cashbackTitle',
    summaryKey: 'legal.cashbackSummary',
    fallbackSections: ['legal.cashbackSummary', 'legal.termsContact'],
  },
  {
    slug: 'delete-account',
    titleKey: 'legal.deleteAccountTitle',
    summaryKey: 'legal.deleteAccountSummary',
    fallbackSections: ['legal.deleteAccountSummary', 'legal.termsContact'],
  },
  {
    slug: 'support',
    titleKey: 'legal.supportTitle',
    summaryKey: 'legal.supportSummary',
    fallbackSections: ['legal.supportSummary', 'legal.termsContact'],
  },
  {
    slug: 'our-story',
    titleKey: 'legal.storyTitle',
    summaryKey: 'legal.storySummary',
    fallbackSections: ['legal.storySummary', 'legal.termsContact'],
  },
];

export function findLegalDoc(slug: string): LegalDocMeta | undefined {
  return LEGAL_DOCS.find((doc) => doc.slug === slug);
}
