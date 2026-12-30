import { Stack } from 'expo-router';
import { colors } from '@/features/agency/palette';

export default function AgencyLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
