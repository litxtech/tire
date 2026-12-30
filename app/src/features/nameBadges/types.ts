export type NameBadgeKind = 'tick' | 'title';

/** Rozetin önünde/arkasında durabileceği yüzeyler. */
export type NameBadgeSurface = 'profile' | 'feed' | 'message' | 'list';

export type NameBadgeSide = 'before' | 'after';

/**
 * Yönetici tanımlı tek rozet. Görünüm tamamen sunucudan gelir; uygulama
 * herhangi bir kod sabiti tutmaz, böylece yönetimde yapılan renk/tasarım/
 * yerleşim değişiklikleri bir sonraki tazelemede tüm yüzeylere yansır.
 */
export interface NameBadgeDef {
  id: string;
  code: string;
  kind: NameBadgeKind;
  /** Yerelleştirilmiş metin; unvanlarda görünen yazı, tiklerde erişilebilirlik etiketi. */
  label: Record<string, string>;
  /** Rozete dokununca açılan bilgi kartındaki açıklama (boş olabilir). */
  description: Record<string, string>;
  /** Tasarım şablonu anahtarı (tik: plain/circle/soft/ring/square/gradient/glow/outline/double/diamond/neon/glass/shine/...; unvan: pill/soft/outline/gradient/solid/plain/glass/neon/underline/shine/gloss/metal/holo/aurora/halo/gradient_border/double/neon_shine/prism + kalın çerçeveli heavy_royal/heavy_comic/heavy_pop/heavy_tech/heavy_blaze). */
  design: string;
  /** Ionicons ikon adı; boşsa tasarımın varsayılanı kullanılır. */
  icon: string | null;
  /** #RRGGBB ana renk. */
  color: string;
  /** Degrade ikinci rengi ya da ikincil ton; boş olabilir. */
  colorSecondary: string | null;
  /** Yazı/ikon rengi; boşsa zemin parlaklığına göre otomatik seçilir. */
  textColor: string | null;
  /** Yüzey başına ismin önünde mi arkasında mı duracağı. */
  placement: Record<NameBadgeSurface, NameBadgeSide>;
  /**
   * Atama başına yüzey görünürlüğü. Yönetici bir kullanıcıya birden fazla
   * unvan/tik atadığında her birinin hangi yüzeyde görüneceğini ayrı seçer.
   */
  visibility: Record<NameBadgeSurface, boolean>;
  /** İsimden sonra dururken yerleşik tiklerin (doğrulama, VIP, yayıncı) önünde mi arkasında mı. */
  tickOrder: NameBadgeSide;
  sortOrder: number;
}
