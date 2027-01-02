import { useCallback } from 'react';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminTabPermission } from '@/features/admin/tabRegistry';

/**
 * Sekme bazlı erişim kapısı. Bir sekme, ana özellik izni geçerli olduğu sürece
 * açıktır; yönetici `Admin Yetkileri` ekranında sekmeyi tek tek kapatabilir —
 * kapatma `admin_member_permission_denials` üzerinden `me.denied_permissions`
 * içinde taşınır. Yasak satırı olmayan her şey eskisi gibi görünür.
 */
export function useAdminTabGate(screenId: string) {
  const { me } = useAdmin();
  return useCallback(
    (tabKey: string) => {
      const denied = me?.denied_permissions;
      if (!denied || denied.length === 0) return true;
      return !denied.includes(adminTabPermission(screenId, tabKey));
    },
    [me?.denied_permissions, screenId]
  );
}

/** Bir sekme dizisini yasağa göre süzer (`{key}` veya `{value}` alanlarıyla). */
export function filterAdminTabs<T extends { key?: string; value?: string }>(
  tabs: readonly T[],
  canTab: (key: string) => boolean
): T[] {
  return tabs.filter((tab) => canTab((tab.key ?? tab.value ?? '') as string));
}

/**
 * Seçili sekmeyi görünür ilk sekmeye sabitler: yasaklı bir sekme state'te
 * kalsa (derin bağlantı, bildirim) içerik asla çizilmez.
 */
export function clampAdminTab(
  tabs: readonly { key?: string; value?: string }[],
  current: string
): string {
  if (tabs.length === 0) return current;
  const hit = tabs.some((tab) => (tab.key ?? tab.value) === current);
  return hit ? current : ((tabs[0].key ?? tabs[0].value) as string);
}
