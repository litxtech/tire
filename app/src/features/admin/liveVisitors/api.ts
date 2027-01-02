import { adminRpc } from '@/features/admin/api';
import type { ActiveUserCountResponse, ActiveUsersListResponse } from './types';

/** Başlıktaki canlı sayaç ve açılan liste aynı pencereyi kullanır. */
export const ACTIVE_WINDOW_SECONDS = 120;
export const ACTIVE_LIST_LIMIT = 100;

export function loadActiveUserCount(
  activeSeconds = ACTIVE_WINDOW_SECONDS
): Promise<ActiveUserCountResponse> {
  return adminRpc<ActiveUserCountResponse>('admin_active_user_count', {
    p_active_seconds: activeSeconds,
  });
}

export function loadActiveUsersList(
  activeSeconds = ACTIVE_WINDOW_SECONDS,
  limit = ACTIVE_LIST_LIMIT
): Promise<ActiveUsersListResponse> {
  return adminRpc<ActiveUsersListResponse>('admin_active_users_list', {
    p_active_seconds: activeSeconds,
    p_limit: limit,
  });
}
