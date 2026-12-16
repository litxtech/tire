/**
 * Yerel (bundle içi) çerçeve görselleri.
 *
 * Görseller uygulamaya gömülüdür: çerçeve gösterimi için ağ isteği yapılmaz,
 * trafik harcanmaz. `inner`, avatarın çerçevenin iç boşluğunu tamamen
 * kapatması için kullanılan orandır (boşlukta arka plan görünmesin diye
 * çerçevenin iç kenarından biraz büyük tutulur). `offsetX` / `offsetY`
 * kullanıcının avatar merkezini çerçevenin boşluk merkezine hizalar.
 */
export interface LocalFrameAsset {
  image: number;
  inner: number;
  offsetX?: number;
  offsetY?: number;
}

export const FRAME_ASSETS: Record<string, LocalFrameAsset> = {
  classic: { image: require('../../../assets/frames/classic.png'), inner: 0.82 },
  bronze: { image: require('../../../assets/frames/bronze.png'), inner: 0.712 },
  silver: { image: require('../../../assets/frames/silver.png'), inner: 0.759 },
  gold: { image: require('../../../assets/frames/gold.png'), inner: 0.701 },
  platinum: { image: require('../../../assets/frames/platinum.png'), inner: 0.712 },
  diamond: { image: require('../../../assets/frames/diamond.png'), inner: 0.675 },
  diamond_elite: { image: require('../../../assets/frames/diamond_elite.png'), inner: 0.608 },
  royal_vip: { image: require('../../../assets/frames/royal_vip.png'), inner: 0.675 },
  legend: { image: require('../../../assets/frames/legend.png'), inner: 0.639 },
  sigo_black: { image: require('../../../assets/frames/sigo_black.png'), inner: 0.67 },
  neon: { image: require('../../../assets/frames/neon.png'), inner: 0.608 },
  sakura: { image: require('../../../assets/frames/sakura.png'), inner: 0.779 },
  ocean: { image: require('../../../assets/frames/ocean.png'), inner: 0.68 },
  midnight: { image: require('../../../assets/frames/midnight.png'), inner: 0.696 },
  vip_inferno: {
    image: require('../../../assets/frames/vip_inferno.png'),
    inner: 0.655,
    offsetY: 0.061,
  },
  vip_eclipse: {
    image: require('../../../assets/frames/vip_eclipse.png'),
    inner: 0.46,
    offsetX: -0.005,
    offsetY: 0.023,
  },
  vip_emerald: {
    image: require('../../../assets/frames/vip_emerald.png'),
    inner: 0.58,
    offsetX: 0.007,
  },
  vip_empire: {
    image: require('../../../assets/frames/vip_empire.png'),
    inner: 0.49,
    offsetY: -0.004,
  },
};

/**
 * Sunucudaki eski VIP çerçeve kodları yeni tasarımlara eşlenir. Böylece
 * katalog güncellemesi uygulanmadan önce de VIP üyeler yeni görselleri görür;
 * katalog güncellendikten sonra da aynı tasarımlar kullanılmaya devam eder.
 */
export const VIP_FRAME_DESIGN_BY_CODE: Record<string, string> = {
  vip_gold_ring: 'vip_empire',
  vip_neon_ring: 'vip_inferno',
  vip_diamond_ring: 'vip_eclipse',
  vip_premium_ring: 'vip_emerald',
};

const VIP_LEGACY_DESIGNS = new Set(['gold', 'neon', 'diamond', 'royal_vip']);

export function resolveFrameDesign(
  design: string | null | undefined,
  code?: string | null
): string | null {
  const mapped = code ? VIP_FRAME_DESIGN_BY_CODE[code] : undefined;
  if (mapped && (!design || VIP_LEGACY_DESIGNS.has(design))) return mapped;
  return design ?? null;
}

export function getFrameAsset(design: string | null | undefined): LocalFrameAsset | null {
  if (!design) return null;
  return FRAME_ASSETS[design] ?? null;
}
