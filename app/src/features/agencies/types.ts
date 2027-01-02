import type { ActivityStats } from '@/features/stats/types';

/** Sıralama şartları; sunucudaki agency_conditions ile aynı sırada. */
export const AGENCY_CONDITION_KEYS = [
  'verified',
  'applications_open',
  'team',
  'minutes',
  'coins',
  'recent',
] as const;

export type AgencyConditionKey = (typeof AGENCY_CONDITION_KEYS)[number];

/** Liderlik tablosu sıralama ölçütü; sıra sunucuda hesaplanır. */
export type AgencySort = 'score' | 'minutes' | 'coins';

export interface AgencyRankRow {
  /** 1den başlayan sıra; sunucuda hesaplanır, istemci yeniden sıralamaz. */
  rank: number;
  agencyId: string;
  /**
   * Vitrin sayfasını açan kullanıcı kimliği: ajansın kimlik hesabı; kimlik
   * hesabı provision edilmemiş ajanslarda sunucu aktif sahip kimliğini döner.
   */
  userId: string;
  name: string;
  slug: string;
  username: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  publicBio: string | null;
  countryCode: string | null;
  /** Ajansın kendi listeleme tercihi. */
  listingEnabled: boolean;
  applicationsOpen: boolean;
  /** Birincil aktif sahip (ekip listesi kapalı olsa da döner). */
  ownerUserId: string | null;
  ownerUsername: string | null;
  ownerName: string | null;
  ownerAvatarUrl: string | null;
  ownerIsOnline: boolean;
  /** Sözleşmesi aktif yaratıcı sayısı. */
  activeCreators: number;
  /** Son 30 günde görülmüş yaratıcı sayısı. */
  recentCreators: number;
  /** Şu anda çevrimiçi yaratıcı sayısı. */
  onlineCreators: number;
  /** Ajans ekibindeki aktif üyeler. */
  teamSize: number;
  /** Tüm zamanlar (sıfırlama yok): brüt dakika, çağrı ve coin. */
  minutesAll: number;
  callsAll: number;
  coinsAll: number;
  /** Son 30 günün aynı ölçüleri. */
  minutes30d: number;
  calls30d: number;
  coins30d: number;
  /** Sağlanan sıralama şartları, sayısı ve toplamı (6). */
  conditions: AgencyConditionKey[];
  conditionsMet: number;
  conditionsTotal: number;
  /**
   * Güç puanı (0-100, sunucu hesabı, son 30 gün): yayın süresi, paket satışı,
   * ekip, aktif yaratıcı, görüşme dakikası, coin ciro ve görev uyumu.
   * Varsayılan (score) sıralaması bu puana göre yapılır.
   */
  powerScore: number;
  /** Rozet alanı; listeleme kapısı değildir (ajansın kendi anahtarı yeter). */
  verificationStatus: string;
}

/** Güç puanı kırılımındaki bileşen anahtarları; sunucudaki sırayla. */
export const AGENCY_POWER_COMPONENT_KEYS = [
  'live',
  'package_sales',
  'team',
  'creators',
  'minutes',
  'coins',
  'tasks',
] as const;

export type AgencyPowerComponentKey = (typeof AGENCY_POWER_COMPONENT_KEYS)[number];

/** Güç puanı kırılımı (agency_power_breakdown); tüm alanlar sunucudan gelir. */
export interface AgencyPowerBreakdown {
  score: number;
  max: number;
  components: {
    live: { points: number; max: number; live_minutes_30d: number };
    package_sales: { points: number; max: number; sales_30d: number; coins_30d: number };
    team: { points: number; max: number; team_size: number };
    creators: { points: number; max: number; active_creators: number };
    minutes: { points: number; max: number; minutes_30d: number };
    coins: { points: number; max: number; coins_30d: number };
    tasks: { points: number; max: number; active_tasks: number; avg_compliance_percent: number };
  };
}

/** Ajansın kendi kapattığı kamuya açık alanlar (agencies.show_*). */
export interface AgencyVisibility {
  showTeam: boolean;
  showRates: boolean;
  showVolume: boolean;
}

/** Ajansın kendi girdiği "şu konuda iyiyiz" satırları. */
export interface AgencyHighlight {
  label: string;
  value: string;
}

/** 30 günlük kamuya açık hacim; para birimi coin, net kazanç aslında dönmez. */
export interface AgencyVolume {
  minutes30d: number;
  calls30d: number;
  coins30d: number;
}

/** Ajans profilindeki ekip üyesi satırı. */
export interface AgencyRosterMember {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  /** show_rates kapalıysa null. */
  pricePerMinute: number | null;
  /** show_volume kapalıysa null. */
  minutes30d: number | null;
  calls30d: number | null;
  coins30d: number | null;
  minutesAll: number | null;
  callsAll: number | null;
  coinsAll: number | null;
}

/** Ajansın tüm zamanlar hacmi; sıfırlanmaz, yalnızca brüt dakika/çağrı/coin. */
export interface AgencyLifetime {
  minutesAll: number;
  callsAll: number;
  coinsAll: number;
}

/** Ajans profilindeki sahip kartı; ajans sahibi ekip gizli olsa da görünür. */
export interface AgencyOwner {
  userId: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  /** show_rates kapalıysa null. */
  pricePerMinute: number | null;
  /** show_volume kapalıysa null. */
  minutesAll: number | null;
  coinsAll: number | null;
}

/** Ajans ekibi (agency_members) satırı; tüm zamanlar + son 30 gün istatistikleri. */
export interface AgencyStaffMember {
  userId: string;
  role: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  pricePerMinute: number | null;
  minutes30d: number | null;
  calls30d: number | null;
  coins30d: number | null;
  minutesAll: number | null;
  callsAll: number | null;
  coinsAll: number | null;
  joinedAt: string | null;
}

/** agency_public_profile RPC'sinin karşılığı; kapılardan geçmezse null döner. */
export interface AgencyPublicProfile {
  agencyId: string;
  /** Ajansın kimlik hesabı; henüz bağlanmamış eski ajanslarda null. */
  agencyUserId: string | null;
  /** Ajansın birincil aktif sahibi; kimlik hesabı yoksa ajans sayfası bununla açılır. */
  ownerUserId: string | null;
  /** Bu profilin sahibi aktif bir ajans sahibi mi (profildeki ajans etiketi için)? */
  isOwnerProfile: boolean;
  /** Bu profilin sahibi ajansta aktif üye veya aktif temsilci mi? */
  isMemberProfile: boolean;
  /** Profilin ajanstaki rolü (owner/admin/manager/representative/finance/viewer); yoksa null. */
  memberRole: string | null;
  name: string;
  slug: string;
  username: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  publicBio: string | null;
  websiteUrl: string | null;
  countryCode: string | null;
  agencyLevel: string | null;
  verificationStatus: string;
  /** Ajansın kendi listeleme tercihi; doğrulama rozetinden bağımsız. */
  listingEnabled: boolean;
  applicationsOpen: boolean;
  /** Varsayılan (şart) sıralamasındaki yer; ajans listelenmiyorsa null. */
  rank: number | null;
  rankTotal: number | null;
  /** Güç puanı (0-100); eski sunucuda null olabilir. */
  powerScore: number | null;
  /** Güç puanı kırılımı; show_volume kapalıysa veya eski sunucuda null. */
  power: AgencyPowerBreakdown | null;
  /**
   * Sağlanan sıralama şartları. conditionsTotal 0 ise sunucu bu alanları
   * henüz dönmüyor demektir; bölüm çizilmez.
   */
  conditions: AgencyConditionKey[];
  conditionsMet: number;
  conditionsTotal: number;
  /** Eski sunucuda null dönebilir. */
  owner: AgencyOwner | null;
  /** show_volume kapalıysa null. */
  lifetime: AgencyLifetime | null;
  visibility: AgencyVisibility;
  highlights: AgencyHighlight[];
  metrics: {
    activeCreators: number;
    recentCreators: number;
    onlineCreators: number;
    teamSize: number;
  };
  /** show_volume kapalıysa null. */
  volume: AgencyVolume | null;
  viewer: {
    isMember: boolean;
    isSelf: boolean;
    /**
     * İzleyici ajansı yönetebilir mi (agency_members rolü owner/admin)? Vitrin
     * üzerindeki "ismi düzenle" girişi bu bayrağa bağlıdır; kapı sunucuda
     * agency_update_settings ile aynı rol listesinden okunur.
     */
    canManage: boolean;
    hasPendingRequest: boolean;
    /** Geri çekme düğmesi bu id ile çalışır; bekleyen başvuru yoksa null. */
    pendingRequestId: string | null;
    /**
     * İzleyici başka bir ajansın ekibinde veya aktif temsilcisi olarak bağlı mı?
     * Üretici üyeliği artık kilit değildir: kabul edilince eski ajans üyeliği
     * otomatik sonlandırılıp yeni ajansa geçilir.
     */
    inAgency: boolean;
    /**
     * İzleyici üretici olarak başka bir ajansa bağlı mı? Başvuru onaylanıp
     * kabul edilince mevcut ajans ortaklığı kapanır (aktarım bilgisi).
     */
    willTransfer: boolean;
    canApply: boolean;
  };
  /** show_team kapalıysa null; diğer izleyicide boş dizi de olabilir. */
  creators: AgencyRosterMember[] | null;
  /** Ekip üyeleri (agency_members); show_team kapalıysa null. */
  staff: AgencyStaffMember[] | null;
}

/** agency_join_apply/decide/cancel başviruları. */
export interface AgencyJoinMutationResult {
  requestId: string;
  status: string;
  agencyId?: string;
  membershipId?: string | null;
}

/** Ajans tarafının gördüğü başvuru satırı (agency_join_requests). */
export interface AgencyJoinRequestRow {
  requestId: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  pricePerMinute: number | null;
  isOnline: boolean;
  minutes30d: number;
  /**
   * Adayın üretim geçmişi: görüşme, hikâye ve canlı yayın hacmi. Ajans sahibi
   * başvuruyu okurken profili eşelemek zorunda kalmasın diye satırla gelir.
   */
  activity: ActivityStats;
  /** Başvuranın kimlik açılışından bu yana geçen gün sayısı (kaç zamandır uygulamada). */
  tenureDays: number;
  /** Son 30 günde kazandığı net ödül (coin). */
  earningsCoins30d: number;
  /** Tüm zamanların kazanılan ödülü (coin). */
  earningsCoinsAll: number;
  /** Son 30 günde görüşmelerde harcanan coin. */
  coinsSpent30d: number;
  coinsSpentAll: number;
  messages30d: number;
  activeDays30d: number;
  liveMinutes30d: number;
  /** 0-100 potansiyel puanı ve iyi/normal/kötü göstergesi (sunucu hesabı). */
  potentialScore: number;
  potentialGrade: 'good' | 'normal' | 'bad' | string;
  /** Son 30 günün harcanan coininin %20'si: ajansa tahmini katkı. */
  contributionCoins30d: number;
  status: string;
  message: string | null;
  createdAt: string | null;
  decidedAt: string | null;
  membershipId: string | null;
}

export interface AgencyJoinRequestPage {
  agencyId: string;
  status: string;
  rows: AgencyJoinRequestRow[];
  total: number;
  pendingCount: number;
  canReview: boolean;
}

/** agency_join_status: kişinin bekleyen başvuruları + ajansın inceleme kuyruğu. */
export interface AgencyJoinPendingRow {
  requestId: string;
  agencyId: string;
  agencyName: string;
  agencyUserId: string | null;
  status: string;
  createdAt: string | null;
}

export interface AgencyJoinStatus {
  pending: AgencyJoinPendingRow[];
  pendingCount: number;
  reviewPendingCount: number;
}

/** search_suggestions RPC'sinin ajans grubu satırı. */
export interface AgencySuggestionRow {
  rank: number;
  agencyId: string;
  /**
   * Vitrin sayfasını açan kullanıcı kimliği: ajansın kimlik hesabı; kimlik
   * hesabı yoksa aktif sahip (sunucu `agency_rank_source` efektif kimliği döner).
   */
  userId: string;
  name: string;
  slug: string;
  username: string | null;
  /** Kimlik hesabı yoksa rota adı için sahip kullanıcı adı. */
  ownerUsername: string | null;
  logoUrl: string | null;
  countryCode: string | null;
  activeCreators: number;
  recentCreators: number;
  teamSize: number;
  coverUrl: string | null;
  verificationStatus: string;
}

/** search_suggestions RPC'sinin kişi grubu satırı. */
export interface PersonSuggestionRow {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  isOnline: boolean;
}

export interface SearchSuggestionResult {
  query: string | null;
  people: PersonSuggestionRow[];
  agencies: AgencySuggestionRow[];
  agencyTotal: number;
}

export interface AgencyLeaderboardPage {
  rows: AgencyRankRow[];
  /** Filtreye uyan tüm ajans sayısı (sayfadaki değil). */
  total: number;
  limit: number;
  offset: number;
  /** Sunucunun uyguladığı sıralama ölçütü. */
  sort: AgencySort;
  /** Sunucunun anlık görüntü zamanı; önbellek anahtarında kullanılır. */
  asOf: string | null;
}
