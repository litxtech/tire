import type { AgeVerificationStatus } from '@/features/profile/types';

export interface AgeVerificationRequest {
  userId: string;
}

export interface AgeVerificationResult {
  status: AgeVerificationStatus;
  providerReference?: string;
}

/**
 * Yaş/kimlik doğrulama servis sağlayıcı sözleşmesi.
 * FAZ 2'de gerçek bir sağlayıcı seçilmedi; bu arayüz ileride
 * (ör. Jumio, Onfido, Sumsub) uygulanacak adaptör için hazırlandı.
 * Belge/selfie verisi bu kod tabanında toplanmaz veya saklanmaz.
 */
export interface AgeVerificationProvider {
  readonly id: string;
  readonly configured: boolean;
  startVerification(request: AgeVerificationRequest): Promise<AgeVerificationResult>;
}

export class AgeVerificationNotConfiguredError extends Error {
  constructor() {
    super('AGE_VERIFICATION_PROVIDER_NOT_CONFIGURED');
    this.name = 'AgeVerificationNotConfiguredError';
  }
}

const notConfiguredProvider: AgeVerificationProvider = {
  id: 'not-configured',
  configured: false,
  async startVerification() {
    throw new AgeVerificationNotConfiguredError();
  },
};

export const ageVerificationProvider: AgeVerificationProvider = notConfiguredProvider;
