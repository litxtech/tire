import { useCallback, useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useAdmin } from '@/features/admin/AdminContext';
import { AdminHeader, AdminPage, TabsBar } from '@/features/admin/ui';
import { OverviewTab } from '@/features/admin/agency/OverviewTab';
import { ApplicationsTab, ApplicationSheet } from '@/features/admin/agency/ApplicationsTab';
import { PartnerApplicationsTab, PartnerApplicationSheet } from '@/features/admin/agency/PartnerApplicationsTab';
import { AgenciesTab } from '@/features/admin/agency/AgenciesTab';
import { SuccessionTab } from '@/features/admin/agency/SuccessionTab';
import { PlansTab } from '@/features/admin/agency/PlansTab';
import { LedgerTab } from '@/features/admin/agency/LedgerTab';
import { PayoutsTab } from '@/features/admin/agency/PayoutsTab';
import { ProfilesTab } from '@/features/admin/agency/ProfilesTab';
import { FraudTab } from '@/features/admin/agency/FraudTab';
import { ReportTab } from '@/features/admin/agency/ReportTab';
import { AuditTab } from '@/features/admin/agency/AuditTab';
import { SettingsTab } from '@/features/admin/agency/SettingsTab';

interface AgencyTabDef {
  key: string;
  label: string;
  permissions: string[];
}

const TABS: readonly AgencyTabDef[] = [
  { key: 'overview', label: 'Genel Bakış', permissions: ['agencies.view'] },
  { key: 'applications', label: 'Başvurular', permissions: ['agencies.view'] },
  { key: 'webApplications', label: 'Web Başvuruları', permissions: ['agencies.view'] },
  { key: 'agencies', label: 'Ajanslar', permissions: ['agencies.view'] },
  { key: 'succession', label: 'Devralma', permissions: ['agencies.view'] },
  { key: 'plans', label: 'Komisyon Planları', permissions: ['agencies.view'] },
  { key: 'ledger', label: 'Komisyon Defteri', permissions: ['agencies.finance'] },
  { key: 'payouts', label: 'Ödemeler', permissions: ['agencies.payouts.manage'] },
  { key: 'profiles', label: 'Ödeme Profilleri', permissions: ['agencies.payouts.manage'] },
  { key: 'fraud', label: 'Sahtecilik', permissions: ['agencies.fraud'] },
  { key: 'report', label: 'Raporlar', permissions: ['agencies.finance'] },
  { key: 'audit', label: 'Denetim', permissions: ['agencies.audit.view'] },
  { key: 'settings', label: 'Ayarlar', permissions: ['agencies.settings'] },
];

export default function AdminAgenciesScreen() {
  const params = useLocalSearchParams<{
    tab?: string;
    applicationId?: string;
    agencyId?: string;
  }>();
  const tabParam = typeof params.tab === 'string' ? params.tab : null;
  const applicationParam =
    typeof params.applicationId === 'string' && params.applicationId
      ? params.applicationId
      : null;
  const agencyParam =
    typeof params.agencyId === 'string' && params.agencyId ? params.agencyId : null;
  const { has } = useAdmin();
  // Bildirimden gelen hedef sekme / kayıt: başvuru kimliği varsa doğrudan
  // Başvurular sekmesi ve ilgili başvuru penceresi açılır.
  const [tab, setTab] = useState(() => {
    if (tabParam && TABS.some((item) => item.key === tabParam)) return tabParam;
    return applicationParam ? 'applications' : 'overview';
  });
  const [openApplication, setOpenApplication] = useState<string | null>(applicationParam);
  const [openWebApplication, setOpenWebApplication] = useState<string | null>(null);

  const tabs = useMemo(
    () =>
      TABS.filter((item) => item.permissions.some((permission) => has(permission))).map((item) => ({
        key: item.key,
        label: item.label,
      })),
    [has]
  );
  const active = tabs.some((item) => item.key === tab) ? tab : (tabs[0]?.key ?? 'overview');
  const noop = useCallback(() => undefined, []);

  return (
    <AdminPage>
      <AdminHeader
        title="Ajans Programı"
        subtitle="Başvurular, ajanslar, komisyonlar ve ödemeler tek panelde"
      />
      <TabsBar tabs={tabs} value={active} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {active === 'overview' ? <OverviewTab onOpenApplication={setOpenApplication} /> : null}
        {active === 'applications' ? (
          <ApplicationsTab onChanged={noop} onOpenApplication={setOpenApplication} />
        ) : null}
        {active === 'webApplications' ? (
          <PartnerApplicationsTab onOpenApplication={setOpenWebApplication} />
        ) : null}
        {active === 'agencies' ? (
          <AgenciesTab onChanged={noop} initialAgencyId={agencyParam} />
        ) : null}
        {active === 'succession' ? <SuccessionTab /> : null}
        {active === 'plans' ? <PlansTab /> : null}
        {active === 'ledger' ? <LedgerTab /> : null}
        {active === 'payouts' ? <PayoutsTab /> : null}
        {active === 'profiles' ? <ProfilesTab /> : null}
        {active === 'fraud' ? <FraudTab /> : null}
        {active === 'report' ? <ReportTab /> : null}
        {active === 'audit' ? <AuditTab /> : null}
        {active === 'settings' ? <SettingsTab /> : null}
      </View>
      {openApplication ? (
        <ApplicationSheet
          id={openApplication}
          onClose={() => setOpenApplication(null)}
          onChanged={noop}
        />
      ) : null}
      {openWebApplication ? (
        <PartnerApplicationSheet
          id={openWebApplication}
          onClose={() => setOpenWebApplication(null)}
          onChanged={noop}
        />
      ) : null}
    </AdminPage>
  );
}
