import { adminRpc } from './api';

/**
 * Admin kullanıcı haritası veri katmanı.
 *
 * - `admin_user_map()` RPC'si: ülke bazlı küme (sayı + 3 örnek karakter) ve
 *   tam koordinatı olan kullanıcılar.
 * - `COUNTRY_CENTERS`: ISO-3166 alfa-2 kod → ülke merkezi [lat, lng]. Harita
 *   ülke ölçeğinde gösterim içindir; amaç "hangi ülkede kaç kullanıcı var"
 *   sorusunu tek bakışta yanıtlamak, bireysel konum iddiası taşımaz.
 */

export interface AdminUserMapSample {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
}

export interface AdminUserMapCountry {
  code: string;
  users: number;
  samples: AdminUserMapSample[];
}

export interface AdminUserMapPrecise {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  latitude: number;
  longitude: number;
  label: string | null;
}

export interface AdminUserMapCity {
  country: string;
  city: string;
  users: number;
  samples: AdminUserMapSample[];
}

export interface AdminUserMapPayload {
  total_users: number;
  /** İstatistik/liste için tüm hesapların ülke dağılımı. */
  countries: AdminUserMapCountry[];
  /**
   * Haritadaki ülke balonları: tam konumu ve bilinen şehri olmayan hesaplar.
   * Eski RPC yanıtında yoksa `countries`e geri düşülür.
   */
  clusters?: AdminUserMapCountry[];
  /**
   * Tam konumu olmayan ama son ziyaretinde şehri yakalanan hesaplar; şehir
   * merkezlerine yaklaşık konumlandırılır. Eski RPC yanıtında yoksa boş kalır.
   */
  cities?: AdminUserMapCity[];
  /** Tam konumu olan hesaplar; haritada tek tek kendi pinlerinde gösterilir. */
  precise: AdminUserMapPrecise[];
}

export function loadAdminUserMap(): Promise<AdminUserMapPayload> {
  return adminRpc<AdminUserMapPayload>('admin_user_map');
}

// ISO-3166 alfa-2 → ülke merkezi (yaklaşık centroid; büyük ülkelerde başkent
// civarına çekilmiştir). Tanımsız kod için marker çizilmez, sayaçta kalır.
export const COUNTRY_CENTERS: Record<string, [number, number]> = {
  AD: [42.55, 1.6], AE: [23.9, 54.4], AF: [33.9, 67.7], AG: [17.1, -61.85],
  AI: [18.25, -63.1], AL: [40.8, 20.1], AM: [40.2, 44.6], AO: [-12.3, 17.4],
  AR: [-34.6, -58.4], AT: [47.9, 14.9], AU: [-25.3, 133.8], AW: [12.5, -69.96],
  AZ: [40.4, 47.9], BA: [43.9, 17.6], BB: [13.2, -59.5], BD: [23.8, 90.35],
  BE: [50.65, 4.6], BF: [12.6, -1.5], BG: [42.7, 25.5], BH: [26.1, 50.55],
  BI: [-3.4, 29.9], BJ: [9.3, 2.3], BM: [32.3, -64.75], BN: [4.5, 114.6],
  BO: [-16.3, -63.6], BR: [-10.3, -53.2], BS: [24.2, -76.1], BT: [27.5, 90.4],
  BW: [-22.3, 24.7], BY: [53.1, 27.95], BZ: [17.2, -88.7], CA: [56.1, -106.3],
  CD: [-2.9, 23.8], CF: [6.6, 20.9], CG: [-0.7, 15.8], CH: [46.8, 8.2],
  CI: [7.6, -5.5], CL: [-31.8, -71.5], CM: [5.6, 12.8], CN: [35.9, 104.2],
  CO: [2.9, -73.8], CR: [9.7, -83.9], CU: [21.5, -77.8], CV: [15.1, -23.6],
  CY: [35.1, 33.4], CZ: [49.8, 15.5], DE: [51.2, 10.4], DJ: [11.8, 42.6],
  DK: [55.7, 9.5], DO: [18.7, -70.2], DZ: [28.0, 2.6], EC: [-1.4, -78.2],
  EE: [58.6, 25.0], EG: [26.3, 29.9], ER: [15.2, 39.8], ES: [40.2, -3.7],
  ET: [8.7, 39.6], FI: [64.0, 26.0], FJ: [-17.7, 178.0], FK: [-51.7, -59.9],
  FR: [46.6, 2.5], GA: [-0.4, 11.7], GB: [54.0, -2.0], GD: [12.1, -61.7],
  GE: [42.2, 43.4], GH: [7.9, -1.02], GL: [71.7, -42.6], GM: [13.4, -15.3],
  GN: [9.9, -9.7], GP: [16.25, -61.6], GQ: [1.65, 10.3], GR: [39.4, 22.4],
  GT: [15.7, -90.4], GW: [12.0, -14.9], GY: [4.9, -58.9], HN: [15.2, -86.6],
  HR: [45.5, 17.0], HT: [18.9, -72.3], HU: [47.1, 19.5], ID: [-2.5, 118.0],
  IE: [53.1, -8.0], IL: [31.0, 34.85], IN: [22.9, 79.1], IQ: [33.0, 43.7],
  IR: [32.0, 53.7], IS: [64.9, -18.6], IT: [42.8, 12.8], JM: [18.1, -77.3],
  JO: [31.2, 36.5], JP: [36.6, 138.25], KE: [0.6, 37.9], KG: [41.2, 74.6],
  KH: [12.6, 104.9], KP: [40.3, 127.5], KR: [36.5, 127.9], KW: [29.5, 47.8],
  KZ: [48.0, 67.0], LA: [19.9, 102.0], LB: [33.9, 35.9], LC: [13.9, -61.0],
  LI: [47.16, 9.55], LK: [7.5, 80.8], LR: [6.4, -9.4], LS: [-29.5, 28.2],
  LT: [55.3, 23.9], LU: [49.75, 6.1], LV: [56.9, 25.0], LY: [26.8, 17.9],
  MA: [28.5, -9.6], MC: [43.75, 7.42], MD: [47.2, 28.6], ME: [42.7, 19.35],
  MG: [-18.8, 46.9], MK: [41.6, 21.7], ML: [17.3, -3.5], MM: [21.0, 96.0],
  MN: [46.8, 103.8], MO: [22.2, 113.55], MQ: [14.6, -61.0], MR: [20.6, -10.3],
  MT: [35.9, 14.4], MU: [-20.2, 57.6], MV: [3.2, 73.2], MW: [-13.3, 34.3],
  MX: [23.6, -102.5], MY: [3.1, 101.65], MZ: [-18.7, 35.5], NA: [-22.9, 18.5],
  NC: [-21.0, 165.3], NE: [17.1, 8.1], NG: [9.1, 8.7], NI: [12.9, -85.0],
  NL: [52.1, 5.3], NO: [61.9, 9.4], NP: [28.2, 84.1], NZ: [-44.4, 171.0],
  OM: [21.0, 56.0], PA: [8.5, -80.0], PE: [-9.2, -75.0], PG: [-6.3, 143.9],
  PH: [12.9, 122.0], PK: [30.2, 69.4], PL: [52.0, 19.4], PR: [18.2, -66.4],
  PS: [31.9, 35.25], PT: [39.6, -8.0], PY: [-23.2, -58.2], QA: [25.35, 51.2],
  RO: [45.8, 25.0], RS: [44.0, 21.0], RU: [60.0, 90.0], RW: [-1.9, 29.9],
  SA: [24.0, 45.1], SB: [-9.6, 160.2], SC: [-4.7, 55.5], SD: [15.6, 30.2],
  SE: [62.0, 15.0], SG: [1.35, 103.85], SI: [46.1, 14.8], SK: [48.7, 19.5],
  SL: [8.5, -11.8], SM: [43.94, 12.46], SN: [14.5, -14.5], SO: [5.2, 46.2],
  SR: [3.9, -56.0], SS: [7.0, 30.0], ST: [0.2, 6.6], SV: [13.8, -88.9],
  SY: [34.8, 38.9], SZ: [-26.5, 31.5], TD: [15.4, 18.7], TF: [-49.3, 69.4],
  TG: [8.6, 0.9], TH: [15.6, 101.1], TJ: [38.9, 71.3], TM: [39.1, 59.6],
  TN: [34.0, 9.5], TR: [39.0, 35.2], TT: [10.7, -61.2], TW: [23.7, 121.0],
  TZ: [-6.4, 34.9], UA: [48.7, 31.2], UG: [1.4, 32.4], US: [39.8, -98.6],
  UY: [-32.5, -55.8], UZ: [41.4, 64.6], VE: [7.0, -66.0], VN: [14.1, 108.3],
  VU: [-15.4, 166.9], YE: [15.6, 48.2], YT: [-12.8, 45.1], ZA: [-29.0, 25.0],
  ZM: [-13.1, 27.8], ZW: [-19.0, 29.8], XK: [42.6, 20.9],
};
