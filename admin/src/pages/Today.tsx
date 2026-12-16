import { PageHeader } from '../components/ui';
import { FinanceFilterProvider, presetRange } from './finance-center/filters';
import { FiltersBar } from './finance-center/FiltersBar';
import { PurchasesSection } from './finance-center/PurchasesSection';
import type { SectionProps } from './finance-center/OverviewSection';

const baseProps: SectionProps = { drill: () => undefined, drillExtra: {} };

export function Today() {
  const range = presetRange('today', 'Europe/Istanbul');
  return (
    <FinanceFilterProvider
      initial={{ preset: 'today', from: range.from, to: range.to, status: 'paid' }}
    >
      <div className="finance-center-page" style={{ display: 'grid', gap: 14 }}>
        <PageHeader
          title="Bugün"
          subtitle="Bugün coin satın alan kullanıcılar, avatarları, aldıkları paketler, coin miktarı ve ödenen tutar (Europe/Istanbul, yalnızca başarılı ödemeler). Tarihi Filtreler bölümünden değiştirebilirsiniz."
        />
        <FiltersBar />
        <PurchasesSection {...baseProps} />
      </div>
    </FinanceFilterProvider>
  );
}
