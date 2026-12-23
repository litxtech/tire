/**
 * Sosyal giriş sağlayıcılarının (Google, Apple, X, Twitch) kullanıcı meta
 * verisindeki ad alanlarını tek biçime çevirir.
 *
 * Sağlayıcılar ismi farklı anahtarlarla gönderir: Google `given_name` /
 * `family_name` ve `name`, Apple `first_name` / `last_name`, X `name` /
 * `screen_name`, Twitch `display_name`. Apple yalnızca ilk erişimde tam ad
 * verir, Google bazen soyadını göndermez; bu yüzden bulunabilen tek serbest
 * metin `name` alanından ikiye bölünür.
 *
 * Sunucu bu alana güvenmez (bkz. handle_new_user): değer yalnızca "profili
 * tamamla" kartında ön dolu gelir, kullanıcı düzenleyebilir.
 */

export type NameParts = { first: string; last: string };

/** Profil düzenleme ekranıyla aynı sınır; profiller tablosu 60'a izin verir. */
const MAX_PART_LENGTH = 50;

function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PART_LENGTH)
    .trim();
}

export function providerNameParts(
  metadata: Record<string, unknown> | null | undefined
): NameParts {
  if (!metadata) return { first: '', last: '' };

  let first = clean(metadata.given_name) || clean(metadata.first_name);
  let last = clean(metadata.family_name) || clean(metadata.last_name);

  if (!first && !last) {
    const full =
      clean(metadata.name) ||
      clean(metadata.full_name) ||
      clean(metadata.display_name) ||
      clean(metadata.screen_name);
    const space = full.indexOf(' ');
    if (space > 0) {
      first = clean(full.slice(0, space));
      last = clean(full.slice(space + 1));
    } else {
      first = full;
    }
  } else if (!first) {
    // Yalnızca soyad gelirse ad alanı boş kalmasın.
    first = last;
    last = '';
  }

  return { first, last };
}
