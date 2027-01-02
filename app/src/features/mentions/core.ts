/**
 * @ etiketleme (mention) çekirdeği: girişte imlecin hemen öncesindeki aktif
 * `@sorgu` parçasını bulma, gruptaki/yorumdaki kişilere göre önerileri
 * daraltma, seçilen kullanıcı adını imleç konumuna yazma ve balon/yorum
 * metnindeki @kullanici adlarını vurgulamak için parçalama.
 *
 * Sohbet gruplarındaki mesajlarla gönderi yorumları aynı kuralları kullanır:
 * `@` yalnızca kelime başında (başta ya da boşluk/noktalama sonrası) etiket
 * sayılır; e-posta adreslerindeki `@` etiket olarak algılanmaz.
 */

export interface MentionCandidate {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface ActiveMention {
  /** Metindeki `@` işaretinin konumu. */
  start: number;
  /** İmleç konumu; seçim yapıldığında `@kullanici ` ile değiştirilen son. */
  end: number;
  /** `@` sonrası, imlece kadar yazılan arama metni (boş olabilir). */
  query: string;
}

export interface MentionTextPart {
  text: string;
  mention: boolean;
  username?: string;
}

/** `@` işaretinin etiket başlatması için kendisinden önce gelebilecek sınırlar. */
function isMentionBoundary(char: string): boolean {
  return /\s/.test(char) || '([{<"\',;:'.includes(char);
}

/**
 * İmlecin hemen öncesinde devam eden bir `@sorgu` varsa döndürür.
 * `@` başta ya da bir sınır karakterinden sonra gelmeli, aradan `@` sonrasında
 * boşluk bulunmamalıdır; aksi halde cümlenin ortasındaki e-posta `@`ları
 * öneri açmaz.
 */
export function findActiveMention(text: string, caret: number): ActiveMention | null {
  const end = Math.max(0, Math.min(caret, text.length));
  const before = text.slice(0, end);
  const at = before.lastIndexOf('@');
  if (at < 0) return null;
  if (at > 0 && !isMentionBoundary(before[at - 1])) return null;
  const query = before.slice(at + 1);
  if (/\s/.test(query)) return null;
  if (query.length > 48) return null;
  return { start: at, end, query };
}

const TURKISH_FOLD: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
  â: 'a',
  î: 'i',
  û: 'u',
};

/** Arama karşılaştırması için Türkçe harfleri ve aksanları sadeleştirir. */
export function normalizeMentionSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[çğıöşüâîû]/g, (char) => TURKISH_FOLD[char] ?? char)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

interface ScoredCandidate {
  candidate: MentionCandidate;
  score: number;
  key: string;
}

/**
 * Aday listesini yazılan sorguya göre daraltır ve sıralar:
 * tam kullanıcı adı → kullanıcı adı öneki → görünen ad öneki → içeren.
 * Sorgu boşken (yalnızca `@` yazılmışken) ilk adaylar gösterilir.
 */
export function filterMentionCandidates(
  candidates: MentionCandidate[],
  query: string,
  limit = 6
): MentionCandidate[] {
  const unique = new Map<string, MentionCandidate>();
  for (const candidate of candidates) {
    if (!candidate || !candidate.id || !candidate.username) continue;
    if (!unique.has(candidate.id)) unique.set(candidate.id, candidate);
  }
  const list = Array.from(unique.values());
  const q = normalizeMentionSearch(query.replace(/^@+/, '').trim());

  if (!q) {
    return list
      .slice()
      .sort((a, b) =>
        normalizeMentionSearch(a.username).localeCompare(normalizeMentionSearch(b.username))
      )
      .slice(0, limit);
  }

  const scored: ScoredCandidate[] = [];
  for (const candidate of list) {
    const username = normalizeMentionSearch(candidate.username);
    const displayName = normalizeMentionSearch(candidate.displayName ?? '');
    let score = Number.POSITIVE_INFINITY;
    if (username === q) score = 0;
    else if (username.startsWith(q)) score = 1;
    else if (displayName.startsWith(q)) score = 2;
    else if (displayName.split(/\s+/).some((part) => part.startsWith(q))) score = 2;
    else if (username.includes(q)) score = 3;
    else if (displayName.includes(q)) score = 4;
    if (!Number.isFinite(score)) continue;
    scored.push({ candidate, score, key: username });
  }

  scored.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));
  return scored.slice(0, limit).map((entry) => entry.candidate);
}

export interface MentionInsertResult {
  text: string;
  caret: number;
}

/** Aktif `@sorgu` parçasını `@kullanici ` ile değiştirir ve yeni imleci döndürür. */
export function applyMention(
  text: string,
  active: ActiveMention,
  username: string
): MentionInsertResult {
  const safeUsername = username.replace(/^@+/, '').trim();
  const before = text.slice(0, active.start);
  const after = text.slice(active.end);
  const insertion = `@${safeUsername} `;
  return {
    text: `${before}${insertion}${after}`,
    caret: before.length + insertion.length,
  };
}

/**
 * Metin değişiminden sonra imlecin düşmesi gereken konumu tahmin eder; böylece
 * yazarken aktif `@sorgu` ve öneri listesi doğru konumda kalır.
 */
export function caretAfterEdit(previous: string, next: string, previousCaret: number): number {
  const prevLen = previous.length;
  const nextLen = next.length;
  const caret = Math.max(0, Math.min(previousCaret, prevLen));

  let prefix = 0;
  while (prefix < prevLen && prefix < nextLen && previous[prefix] === next[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < prevLen - prefix &&
    suffix < nextLen - prefix &&
    previous[prevLen - 1 - suffix] === next[nextLen - 1 - suffix]
  ) {
    suffix++;
  }
  const inserted = nextLen - prefix - suffix;

  if (caret <= prefix) {
    return caret === prefix ? prefix + inserted : caret;
  }
  if (caret >= prevLen - suffix) return caret + inserted;
  return nextLen - suffix;
}

/**
 * Düz metin parçasını etiketli/etkisiz alt parçalara böler. Bağlantılar bu
 * fonksiyondan ayrı önce çıkarıldığı için e-posta ve URL içindeki `@`lar
 * etiket olarak vurgulanmaz.
 */
export function splitMentionParts(text: string): MentionTextPart[] {
  if (!text) return [];
  if (!text.includes('@')) return [{ text, mention: false }];

  const pattern = /(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])/g;
  const parts: MentionTextPart[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const prefix = match[1] ?? '';
    const username = match[2] ?? '';
    const atIndex = match.index + prefix.length;
    if (atIndex > cursor) {
      parts.push({ text: text.slice(cursor, atIndex), mention: false });
    }
    parts.push({ text: `@${username}`, mention: true, username });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), mention: false });
  return parts.length > 0 ? parts : [{ text, mention: false }];
}
