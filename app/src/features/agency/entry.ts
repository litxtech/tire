import type { TranslationKey } from '@/i18n';
import type { AgencyMe } from './types';

/** Profildeki ajans düğmesinin varacağı ekranlar. */
export type AgencyEntryRoute =
  | '/agency'
  | '/agency/dashboard'
  | '/agency/codes'
  | '/agency/creator';

export interface AgencyEntryTarget {
  /** Kullanıcının bir ajansı/paneli varsa düğme "Ajansım" olur ve panele düşer. */
  mine: boolean;
  labelKey: TranslationKey;
  route: AgencyEntryRoute;
  /** Birden fazla ajans bağı varsa panel hangi ajansı açsın. */
  agencyId?: string;
}

/**
 * Ajans durumundan profil düğmesini üretir: aktif ekip üyesi rolüne göre
 * paneline veya kod ekranına, temsilci kendi kodlarına, üretici kendi paneline,
 * başvurusu onaylanmış ama kaydı henüz düşmemiş kullanıcı ajans paneline düşer.
 * Ajansı olmayan kullanıcı program tanıtım ekranını görür. Eşleme /agency
 * merkezinin kartlarındaki yönlendirmelerle aynıdır.
 */
export function agencyEntryFor(me: AgencyMe | null): AgencyEntryTarget {
  const member = me?.memberships.find((item) => item.member_status === 'active');
  if (member) {
    return {
      mine: true,
      labelKey: 'agency.mine',
      route: member.role === 'representative' ? '/agency/codes' : '/agency/dashboard',
      agencyId: member.agency_id,
    };
  }

  const representative = me?.representative_roles.find((role) => role.status === 'active');
  if (representative) {
    return {
      mine: true,
      labelKey: 'agency.mine',
      route: '/agency/codes',
      agencyId: representative.agency_id,
    };
  }

  const creator = me?.creator_memberships.find((item) => item.creator_status === 'active');
  if (creator) {
    return { mine: true, labelKey: 'agency.mine', route: '/agency/creator' };
  }

  if (me?.application && me.application.application_status === 'approved') {
    return {
      mine: true,
      labelKey: 'agency.mine',
      route: '/agency/dashboard',
      agencyId: me.application.agency_id ?? undefined,
    };
  }

  return { mine: false, labelKey: 'agency.title', route: '/agency' };
}
