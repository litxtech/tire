import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { colors } from '@/constants/theme';
import type { RelationKind } from './types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** İlişki türlerinin simge ve renkleri (rozetler, seçim sayfası, Dostlar kartı). */
export const RELATION_ICON: Record<RelationKind, IoniconName> = {
  friend: 'people',
  dost: 'heart-half',
  partner: 'heart',
};

export const RELATION_ICON_OUTLINE: Record<RelationKind, IoniconName> = {
  friend: 'people-outline',
  dost: 'heart-half-outline',
  partner: 'heart-outline',
};

export const RELATION_COLOR: Record<RelationKind, { fg: string; bg: string }> = {
  friend: { fg: colors.success, bg: colors.successSoft },
  dost: { fg: '#7C5CF5', bg: 'rgba(124,92,245,0.14)' },
  partner: { fg: '#FF1685', bg: 'rgba(255,22,133,0.12)' },
};

/** Dostlar kartında sıralama: önce sevgili, sonra dost, sonra arkadaş. */
export const RELATION_PRIORITY: Record<RelationKind, number> = {
  partner: 0,
  dost: 1,
  friend: 2,
};
