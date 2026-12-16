import { VerificationView } from '@/features/verification/VerificationView';
import { FeatureGuard } from '@/features/featureControls';

export default function EarningsKycScreen() {
  return (
    <FeatureGuard feature="wallet.kyc">
      <VerificationView scope="earnings" />
    </FeatureGuard>
  );
}
