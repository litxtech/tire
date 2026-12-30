import type {
  NotificationActor,
  NotificationEntry,
  NotificationItem,
} from './types';

export function dataString(
  data: Record<string, unknown> | null | undefined,
  key: string
): string | null {
  const value = data?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function dataBoolean(
  data: Record<string, unknown> | null | undefined,
  key: string
): boolean {
  return data?.[key] === true;
}

export function actorName(actor: NotificationActor | null, fallback = 'Sigo'): string {
  if (!actor) return fallback;
  const full = [actor.firstName, actor.lastName]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .trim();
  if (full) return full;
  return actor.username ? `@${actor.username}` : fallback;
}

function groupKeyOf(item: NotificationItem): string {
  if (item.kind === 'like') {
    return `like:${dataString(item.data, 'post_id') ?? item.id}`;
  }
  // Aynı hikâyeyi beğenenler tek satırda birleşir (gönderi beğenileriyle aynı
  // davranış); sunucu tarafında da tekrar engellendiği için sayı büyür.
  if (item.kind === 'story_like') {
    return `story_like:${dataString(item.data, 'story_id') ?? item.id}`;
  }
  if (item.kind === 'message') {
    return `message:${dataString(item.data, 'conversation_id') ?? item.id}`;
  }
  return item.id;
}

/**
 * Instagram benzeri toplu görünüm: aynı gönderinin beğenileri ve aynı
 * sohbetin mesajları tek satırda birleşir. Sunucu tarafında da tekrar eden
 * beğeni/mesajlar upsert edildiği için burada ek kırpma gerekmez.
 */
export function groupNotifications(items: NotificationItem[]): NotificationEntry[] {
  const entries: NotificationEntry[] = [];
  const index = new Map<string, NotificationEntry>();

  items.forEach((item) => {
    const key = groupKeyOf(item);
    const existing = index.get(key);
    if (existing) {
      existing.items.push(item);
      existing.count += 1;
      if (!existing.unread && item.readAt === null) existing.unread = true;
      return;
    }
    const entry: NotificationEntry = {
      key,
      kind: item.kind,
      items: [item],
      count: 1,
      createdAt: item.createdAt,
      unread: item.readAt === null,
      previewUrl: item.previewUrl,
      actor: item.actor,
      data: item.data,
    };
    index.set(key, entry);
    entries.push(entry);
  });

  return entries;
}

export function entryIds(entry: NotificationEntry): string[] {
  return entry.items.map((item) => item.id);
}

export function uniqueActors(entry: NotificationEntry): NotificationActor[] {
  const seen = new Set<string>();
  const result: NotificationActor[] = [];
  entry.items.forEach((item) => {
    const actor = item.actor;
    if (!actor || seen.has(actor.id)) return;
    seen.add(actor.id);
    result.push(actor);
  });
  return result;
}
