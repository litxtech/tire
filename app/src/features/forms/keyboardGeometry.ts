/**
 * Odaktaki alanı klavyenin üstüne taşıyacak kaydırma miktarı.
 *
 * Yalnızca sayılarla çalışır (React Native import'u yok) ki .tmp altında düz
 * node ile test edilebilsin: cihazda klavye + kaydırma etkileşimini ölçemiyoruz,
 * ama geometri kararının doğru olduğunu kanıtlayabiliriz.
 *
 * Koordinatlar pencere bazlıdır (measureInWindow), bu yüzden alanın ve kaydırma
 * kapısının mutlak üst kenarları doğrudan karşılaştırılır.
 */

export interface FocusGeometry {
  /** Odaktaki alanın pencere koordinatında üst kenarı. */
  inputTop: number;
  /** Alanın ölçülen yüksekliği; çok satırlı alan içeriğe göre büyür. */
  inputHeight: number;
  /** Kaydırma kapısının pencere koordinatında üst kenarı. */
  scrollTop: number;
  /** Kapının ekrandaki yüksekliği; eski Android'de klavye bunu zaten küçültür. */
  scrollHeight: number;
  /** Klavyenin kapıyı işgal eden payı (nefes boşluğu dahil). */
  space: number;
  /** Alan ile klavye üst kenarı arasında bırakılacak boşluk. */
  margin: number;
  /** Bu eşiği aşan fark, alanın başka bir kapta (modal sheet) olduğuna yorulur. */
  maxDelta: number;
}

/**
 * Uygulanacak delta döner (pozitif = içerik yukarı kayar), `null` dokunma demek.
 * Yönetim tek kural: yazılan satır klavyenin altında kalmasın. Uzun paragraf
 * alanında başlık yukarıda kesilebilir — önemli olan imlecin göründüğü son satırdır.
 */
export function focusScrollDelta(g: FocusGeometry): number | null {
  const visible = g.scrollHeight - g.space;
  if (visible <= 0) return null;

  const inputBottom = g.inputTop + g.inputHeight;
  const visibleBottom = g.scrollTop + visible;
  const delta = inputBottom + g.margin - visibleBottom;

  // Alt kenar görünür alandaysa yazılan zaten görünüyor: üstü kesik olsa bile
  // kaydırmak gereksiz. Klavye kapalıyken (space = 0) de hiçbir şey olmaz.
  if (delta <= 0) return null;
  if (Math.abs(delta) < 2 || delta > g.maxDelta) return null;
  return delta;
}
