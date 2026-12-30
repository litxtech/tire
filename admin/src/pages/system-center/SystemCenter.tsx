import { useAuth } from '../../auth/AuthProvider';
import { InfoBanner, PageHeader, Tabs } from '../../components/ui';
import { useTabParam } from '../../lib/hooks';
import { NotesTab } from './NotesTab';
import { NumbersTab } from './NumbersTab';
import { TextsTab } from './TextsTab';
import {
  CONTENT_MODULES,
  MODULE_HINTS,
  MODULE_LABELS,
  type ContentModule,
} from './shared';

type Section = 'notes' | 'texts' | 'numbers';

const SECTIONS: Section[] = ['notes', 'texts', 'numbers'];

const SECTION_LABELS: Record<Section, string> = {
  notes: 'Modül Notları',
  texts: 'Canlı Metinler',
  numbers: 'Sayısal Ayarlar',
};

export function SystemCenter() {
  const { hasPermission } = useAuth();
  const [module, setModule] = useTabParam<ContentModule>(CONTENT_MODULES, 'wallet', 'modul');
  const [section, setSection] = useTabParam<Section>(SECTIONS, 'notes', 'bolum');

  const canViewNotes = hasPermission('settings.view');
  const canManageNotes = hasPermission('settings.manage');
  const canViewTexts = hasPermission('localization.view');
  const canManageTexts = hasPermission('localization.manage');

  return (
    <div className="stack">
      <PageHeader
        title="Sistem Merkezi"
        subtitle="Cüzdan, Davet ve Ajans modüllerinin notlarını, canlı metinlerini ve sayısal ayarlarını uygulama yeni sürüm yüklemeden yönetin."
      />

      <InfoBanner title="Yeni sürüm gerekmez" tone="info">
        Ekranda yaptığınız her değişiklik sunucuya anında yazılır. Sayısal ayarlar sonraki işlemlerde
        hemen geçerli olur; notlar ve canlı metinler uygulama öne getirildiğinde (en geç açılışta) alınır.
        Tüm değişiklikler gerekçesiyle denetim kaydına yazılır. Acil bir durumda buradan not
        yayınlayabilir veya metinleri düzeltebilirsiniz.
      </InfoBanner>

      <Tabs
        tabs={CONTENT_MODULES.map((item) => ({ id: item, label: MODULE_LABELS[item] }))}
        active={module}
        onChange={setModule}
      />

      <InfoBanner tone="info">{MODULE_HINTS[module]}</InfoBanner>

      <Tabs
        tabs={SECTIONS.map((item) => ({ id: item, label: SECTION_LABELS[item] }))}
        active={section}
        onChange={setSection}
      />

      {section === 'notes' && (
        <NotesTab module={module} canView={canViewNotes} canManage={canManageNotes} />
      )}
      {section === 'texts' && (
        <TextsTab module={module} canView={canViewTexts} canManage={canManageTexts} />
      )}
      {section === 'numbers' && <NumbersTab module={module} hasPermission={hasPermission} />}
    </div>
  );
}
