export type PrivatePhotoStatus = 'active' | 'sold' | 'withdrawn' | 'removed';

export interface PrivatePhotoSeller {
  id: string;
  username: string;
  avatarUrl: string | null;
  verified: boolean;
  gender: 'male' | 'female' | null;
  identityGender: 'male' | 'female' | null;
  countryCode: string | null;
  pricePerMinute: number | null;
}

export interface PrivatePhotoMyReport {
  status: string;
  reason: string;
  createdAt: string;
  resolution: string | null;
  resolvedAt: string | null;
}

export interface PrivatePhoto {
  id: string;
  sellerId: string;
  caption: string | null;
  priceCoins: number;
  previewUrl: string | null;
  status: PrivatePhotoStatus;
  soldAt: string | null;
  createdAt: string;
  isOwner: boolean;
  purchasedByMe: boolean;
  pricePaid: number | null;
  purchasedAt: string | null;
  myReport: PrivatePhotoMyReport | null;
  /**
   * Yönetici denetim işareti. Sunucu yalnızca feed.moderate yetkili hesabın
   * listesinde true döndürür; satıcının ve normal kullanıcının yüklemesinde
   * her zaman false'tur.
   */
  feedHidden: boolean;
  seller: PrivatePhotoSeller;
}

export interface PrivatePhotoCursor {
  createdAt: string;
  id: string;
}

export interface PrivatePhotoPage {
  items: PrivatePhoto[];
  nextCursor: PrivatePhotoCursor | null;
}

export interface PrivatePhotoReceipt {
  purchaseId: string;
  photoId: string;
  buyerId: string;
  sellerId: string;
  priceCoins: number;
  sellerCoins: number;
  commissionCoins: number;
  bonusCoinsSpent: number;
  purchasedCoinsSpent: number;
  purchasedAt: string;
  photo: PrivatePhoto | null;
}

export interface PrivatePhotoCollectionSeller {
  id: string;
  username: string;
  avatarUrl: string | null;
  verified: boolean;
  gender: 'male' | 'female' | null;
  identityGender: 'male' | 'female' | null;
}

export interface PrivatePhotoCollectionItem {
  photoId: string;
  caption: string | null;
  status: PrivatePhotoStatus;
  available: boolean;
  previewUrl: string | null;
  pricePaid: number;
  purchasedAt: string;
  sellerId: string;
  seller: PrivatePhotoCollectionSeller;
}

export interface PrivatePhotoSaleBuyer {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export interface PrivatePhotoSaleItem {
  id: string;
  caption: string | null;
  status: PrivatePhotoStatus;
  priceCoins: number;
  previewUrl: string | null;
  createdAt: string;
  soldAt: string | null;
  removedAt: string | null;
  sellerCoins: number | null;
  commissionCoins: number | null;
  buyer: PrivatePhotoSaleBuyer | null;
}

export interface PrivatePhotoSalesSummary {
  activeCount: number;
  soldCount: number;
  withdrawnCount: number;
  removedCount: number;
  totalGrossCoins: number;
  totalSellerCoins: number;
  totalCommissionCoins: number;
  pendingCoins: number;
  availableCoins: number;
}

export interface PrivatePhotoSales {
  items: PrivatePhotoSaleItem[];
  summary: PrivatePhotoSalesSummary;
}
