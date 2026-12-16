import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import { FinanceFilterProvider, useFinanceFilters } from './finance-center/filters';
import { FiltersBar } from './finance-center/FiltersBar';
import { PurchasesSection } from './finance-center/PurchasesSection';
import { logFinanceAction } from './finance-center/shared';
import type { SectionProps } from './finance-center/OverviewSection';

const baseProps: SectionProps = { drill: () => undefined, drillExtra: {} };

function PurchasesInner() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paymentParam = (searchParams.get('payment_id') ?? '').trim();
  const [openPaymentId, setOpenPaymentId] = useState<string | null>(null);
  const { applyPreset, setField } = useFinanceFilters();

  useEffect(() => {
    logFinanceAction('view_purchases', 'finance_center', null, { section: 'purchases' });
  }, []);

  useEffect(() => {
    if (!paymentParam) return;
    setOpenPaymentId(paymentParam);
    applyPreset('all');
    setField('userId', '');
    setField('txnId', paymentParam);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('payment_id');
        return next;
      },
      { replace: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentParam]);

  return (
    <div className="finance-center-page" style={{ display: 'grid', gap: 14 }}>
      <PageHeader
        title="Satın Alımlar"
        subtitle="Ödeme yapan kullanıcılar, yeni coin satışları, avatarlar ve temiz PDF satın alma listesi. Satın alma bildirimine tıkladığınızda ilgili işlem açılır."
      />
      <FiltersBar />
      <PurchasesSection {...baseProps} openPaymentId={openPaymentId} onOpened={() => setOpenPaymentId(null)} />
    </div>
  );
}

export function Purchases() {
  return (
    <FinanceFilterProvider>
      <PurchasesInner />
    </FinanceFilterProvider>
  );
}
