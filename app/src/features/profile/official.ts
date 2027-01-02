/**
 * Sigo resmî hesap kimliği (bkz. 20270124100000_official_account.sql).
 *
 * Resmî hesap normal bir profil gibi çizilir; ancak ülke/bayrak gibi kişisel
 * konum bilgileri bu hesaba ait değildir ve kullanıcıya gösterilmez.
 */
export const SIGO_OFFICIAL_USER_ID = '5160c0de-0000-4000-8000-000000000001';

export function isOfficialSigoAccount(userId: string | null | undefined): boolean {
  return userId === SIGO_OFFICIAL_USER_ID;
}
