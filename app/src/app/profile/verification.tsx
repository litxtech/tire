import { VerificationView } from '@/features/verification/VerificationView';
import { FeatureGuard } from '@/features/featureControls';

export default function ProfileVerificationScreen() {
  return (
    <FeatureGuard feature="profile_edit.verification">
      <VerificationView scope="profile" />
    </FeatureGuard>
  );
}
