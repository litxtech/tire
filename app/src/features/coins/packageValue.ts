import type { CoinPackage } from './packages';

/**
 * Paketlerin "coin başına ödenen para" karşılaştırması. En verimsiz oran
 * (genellikle en küçük paket) baz alınır; daha avantajlı paketler yüzde kaç
 * daha çok coin verdiklerini rozetle gösterir. Oran DB'deki USD taban
 * fiyatından hesaplandığı için kur çevirisinden etkilenmez ve mağaza
 * fiyatları farklı para biriminde olsa da tutarlı kalır.
 */
export function coinValuePercentByCode(
  packages: CoinPackage[],
  options?: { android?: boolean }
): Record<string, number> {
  const useAndroidPrice = options?.android === true;
  const rates = packages
    .map((pkg) => ({
      code: pkg.code,
      totalCoins: pkg.totalCoins,
      priceMinor: useAndroidPrice
        ? pkg.androidPriceMinor ?? pkg.priceMinor
        : pkg.priceMinor,
    }))
    .filter((pkg) => pkg.priceMinor > 0 && pkg.totalCoins > 0)
    .map((pkg) => ({ code: pkg.code, rate: pkg.priceMinor / pkg.totalCoins }));
  if (rates.length < 2) return {};
  const baseline = Math.max(...rates.map((entry) => entry.rate));
  if (baseline <= 0) return {};

  const result: Record<string, number> = {};
  for (const entry of rates) {
    const percent = Math.round(((baseline - entry.rate) / baseline) * 100);
    // Küçük farklar iddia edilmez; yalnızca gerçek avantaj rozete girer.
    if (percent >= 5) result[entry.code] = percent;
  }
  return result;
}
