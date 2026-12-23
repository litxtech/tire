import type { Session } from '@supabase/supabase-js';

/**
 * admin.sigochat.com üzerindeki edge kapısı için oturum çerezi senkronu.
 * Yerel geliştirme sunucusunda (/__gate uçları yok) istek sessizce yok sayılır.
 */
async function postGate(path: string, accessToken?: string): Promise<void> {
  try {
    await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
  } catch {
    // Kapı ucu yoksa yoksay
  }
}

export function syncAdminGate(session: Session | null): Promise<void> {
  if (!session?.access_token) return Promise.resolve();
  return postGate('/__gate/session', session.access_token);
}

export function clearAdminGate(): Promise<void> {
  return postGate('/__gate/logout');
}
