import { formatLongDateValue } from '@/i18n/formatting';
import type { PublicProfile } from './types';

export function displayName(profile: Pick<PublicProfile, 'firstName' | 'lastName' | 'username'>): string {
  const full = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
  return full || profile.username;
}

export function formatDate(iso: string, locale: string): string {
  return formatLongDateValue(iso, locale);
}

const COMPLETION_FIELDS = ['username', 'firstName', 'lastName', 'bio', 'avatarUrl', 'countryCode'] as const;

export function profileCompletion(profile: Partial<PublicProfile>): number {
  const filled = COMPLETION_FIELDS.filter((field) => {
    const value = profile[field];
    return typeof value === 'string' && value.trim().length > 0;
  }).length;
  return Math.round((filled / COMPLETION_FIELDS.length) * 100);
}

/** Görüşme/keşfet özelliklerinde profil kartının gösterilebilmesi için asgari şart. */
export function isProfileComplete(profile: Partial<PublicProfile>): boolean {
  return Boolean(profile.username && profile.avatarUrl && profile.countryCode);
}
