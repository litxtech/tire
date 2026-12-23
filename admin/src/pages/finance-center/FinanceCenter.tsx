import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/ui';
import { FINANCE_SECTIONS, FinanceFilterProvider, useFinanceFilters } from './filters';
import type { FinanceSectionId } from './filters';
import { FiltersBar } from './FiltersBar';
import { OverviewSection } from './OverviewSection';
import type { DrillFn, DrillOptions, SectionProps } from './OverviewSection';
import { LiveSection } from './LiveSection';
import { IncomeAnalysisSection } from './IncomeAnalysisSection';
import { UsersSection } from './UsersSection';
import { CallsSection } from './CallsSection';
import { PurchasesSection } from './PurchasesSection';
import { SpendingSection } from './SpendingSection';
import { AgenciesSection } from './AgenciesSection';
import { PaymentsRefundsSection } from './PaymentsRefundsSection';
import { LedgerSection } from './LedgerSection';
import { ReportsSection } from './ReportsSection';
import { AuditSection } from './AuditSection';
import { logFinanceAction } from './shared';

const VALID_IDS = new Set(FINANCE_SECTIONS.map((s) => s.id));

function isSectionId(value: string | null): value is FinanceSectionId {
  return !!value && VALID_IDS.has(value as FinanceSectionId);
}

function FinanceCenterInner() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const section: FinanceSectionId = isSectionId(sectionParam) ? sectionParam : 'overview';
  const [drillExtra, setDrillExtra] = useState<Record<string, any>>({});
  const { applyPreset, setField } = useFinanceFilters();

  useEffect(() => {
    logFinanceAction('view_finance_center', 'finance_center', null, { section });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToSection = useCallback(
    (next: FinanceSectionId) => {
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev);
        params.set('section', next);
        return params;
      }, { replace: true });
      setDrillExtra({});
      logFinanceAction('view_section', 'finance_center', null, { section: next });
    },
    [setSearchParams],
  );

  const drill: DrillFn = useCallback(
    (rawTarget: FinanceSectionId, options?: DrillOptions) => {
      const alias: Record<string, FinanceSectionId> = {
        revenue: 'income',
        refunds: 'payments',
        coin_spending: 'spending',
        private_photo_purchase: 'spending',
      };
      const target = alias[String(rawTarget)] ?? rawTarget;
      const extra: Record<string, any> = {
        nonce: Date.now(),
        sort: options?.sort,
        group: options?.group,
        subTab: options?.subTab,
        withdrawalStatus: options?.withdrawalStatus,
        txnType: options?.txnType,
      };
      setDrillExtra(extra);
      if (options?.preset) applyPreset(options.preset);
      // Her yeni drill kendi filtre kümesini belirler; önceki drill'den kalan filtreler sonucu gizlemesin.
      setField('status', options?.status ?? '');
      setField('txnType', options?.txnType ?? '');
      setField('userId', options?.userId ?? '');
      setField('country', options?.country ?? '');
      setField('platform', options?.platform ?? '');
      setField('agencyId', options?.agencyId ?? '');
      setField('search', options?.search ?? '');
      setField('txnId', '');
      setField('callId', '');
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev);
        params.set('section', target);
        return params;
      }, { replace: true });
      logFinanceAction('view_section', 'finance_center', null, { section: target, drill: true });
    },
    [applyPreset, setField, setSearchParams],
  );

  const props: SectionProps = { drill, drillExtra };

  return (
    <div className="finance-center-page" style={{ display: 'grid', gap: 14 }}>
      <PageHeader
        title="Finansal Kontrol Merkezi"
        subtitle="SigoChat merkezi finansal raporlama: gerçek işlem kayıtları, canlı akış, kullanıcı/görüşme/coin/ajans analizleri, defter, PDF raporları ve denetim. Yetkisiz erişim engellenir; tüm hassas görüntüleme ve dışa aktarmalar denetim kaydına yazılır."
        actions={
          <div className="row wrap gap">
            <button className="btn xs" onClick={() => goToSection('reports')}>PDF Raporları</button>
            <button className="btn xs" onClick={() => goToSection('live')}>Canlı Akış</button>
            <button className="btn xs" onClick={() => goToSection('audit')}>Denetim Kayıtları</button>
          </div>
        }
      />

      <div className="tabs compact finance-center-nav" role="tablist" style={{ flexWrap: 'wrap', gap: 4 }}>
        {FINANCE_SECTIONS.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={section === s.id}
            className={`tab ${section === s.id ? 'active' : ''}`}
            onClick={() => goToSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <FiltersBar />

      {section === 'overview' && <OverviewSection {...props} />}
      {section === 'live' && <LiveSection {...props} />}
      {section === 'income' && <IncomeAnalysisSection {...props} />}
      {section === 'users' && <UsersSection {...props} />}
      {section === 'calls' && <CallsSection {...props} />}
      {section === 'purchases' && <PurchasesSection {...props} />}
      {section === 'spending' && <SpendingSection {...props} />}
      {section === 'agencies' && <AgenciesSection {...props} />}
      {section === 'payments' && <PaymentsRefundsSection {...props} />}
      {section === 'ledger' && <LedgerSection {...props} />}
      {section === 'reports' && <ReportsSection {...props} />}
      {section === 'audit' && <AuditSection {...props} />}

      <details className="disclosure">
        <summary>Ölçü ayrımı ve gizlilik notu</summary>
        <p className="muted" style={{ fontSize: 11.5, margin: 0 }}>
          Finansal Kontrol Merkezi · Gizlilik: görüşme ses/görüntü/mesaj içerikleri bu raporlama katmanında tutulmaz ve gösterilmez. Ölçü ayrımı: nakit tahsilat (coin satışı), coin tüketim geliri ve coin bakiyeleri farklı finansal ölçülerdir; tahmini/eksik maliyetli tutarlar gerçekleşmiş net kazanç olarak sunulmaz.
        </p>
      </details>
    </div>
  );
}

export function FinanceCenter() {
  return (
    <FinanceFilterProvider>
      <FinanceCenterInner />
    </FinanceFilterProvider>
  );
}
