import { QuickLink } from '@/features/agency/ui';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AgencySwitchSheet } from './AgencySwitchSheet';
import { useAgencySwitch } from './useAgencySwitch';

/**
 * Ajans kimliğine geçiş kısayolu.
 *
 * Profildeki ajans kartı üstteki simgeye taşınınca geçiş düğmesi de ajans
 * merkezinin hızlı bağlantı satırına taşındı: kişi tarafında tek bir ajans
 * girişi kalır, kimlik geçişi ajans ekranının içinde yaşar. Yalnızca cihaza
 * bağlanabilir bir ajans kimliği üretildiyse görünür.
 */
export function AgencySwitchQuickLink() {
  const { t } = useI18n();
  const router = useRouter();
  const agencyOn = useFeature('profile.agency');
  const { available, oneTapSwitch, sendCode, confirmCode, abandon, refresh } =
    useAgencySwitch(agencyOn);
  const [sheetOpen, setSheetOpen] = useState(false);

  if (!agencyOn || available.length === 0) return null;

  function closeSheet() {
    setSheetOpen(false);
  }

  return (
    <>
      <QuickLink
        icon="swap-horizontal"
        label={t('identitySwitch.action')}
        hint={available.length > 1 ? t('identitySwitch.multiple', { count: available.length }) : undefined}
        onPress={() => setSheetOpen(true)}
      />
      {sheetOpen ? (
        <AgencySwitchSheet
          visible
          targets={available}
          onClose={closeSheet}
          oneTap={oneTapSwitch}
          sendCode={sendCode}
          confirmCode={confirmCode}
          onAbandon={abandon}
          onSwitched={() => {
            closeSheet();
            void refresh();
            router.replace('/agency');
          }}
        />
      ) : null}
    </>
  );
}
