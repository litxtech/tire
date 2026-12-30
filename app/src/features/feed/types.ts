export type FeedMediaKind = 'photo' | 'video';

export interface FeedMedia {
  id: string;
  kind: FeedMediaKind;
  url: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  position: number;
}

export type FeedReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

/** Şikâyetçinin kendi bildiriminin durumu; yalnızca bildiren kullanıcıya döner. */
export interface FeedMyReport {
  status: FeedReportStatus;
  reason: string;
  createdAt: string;
  resolution: string | null;
  resolvedAt: string | null;
}

export interface FeedPost {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  caption: string | null;
  countryCode: string | null;
  status: 'visible' | 'under_review' | 'removed' | 'deleted';
  reportCount: number;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  likedByMe: boolean;
  isOwner: boolean;
  removalReason: string | null;
  myReport: FeedMyReport | null;
  starRatingCount: number;
  starAverage: number | null;
  starWeighted: number | null;
  starMyRating: number | null;
  media: FeedMedia[];
}

export interface FeedCursor {
  createdAt: string;
  id: string;
}

export interface FeedPage {
  items: FeedPost[];
  nextCursor: FeedCursor | null;
}

export interface FeedComment {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  body: string;
  parentId: string | null;
  isOwner: boolean;
  /** Yorum sahibi ya da gönderi sahibi yorumu silebilir. */
  canDelete: boolean;
  /** Düzenlendiyse son düzenleme zamanı; hiç düzenlenmediyse null. */
  editedAt: string | null;
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface FeedUserSummary {
  postCount: number;
  hiddenCount: number;
  archivedCount: number;
}

export type FeedProfileTab = 'hidden' | 'archived';
export type FeedPostState = 'visible' | 'hidden' | 'archived';

export interface FeedSettings {
  enabled: boolean;
  maxPhotos: number;
  maxImageBytes: number;
  maxVideoBytes: number;
  maxVideoSeconds: number;
  maxCaptionLength: number;
  maxCommentLength: number;
  previewSeconds: number;
  /** Güvenli (kısıtlı) hesapta pencere varsayılan olarak görünür; yalnızca gizlenen pencereler ve özel koleksiyon kapalıdır. */
  restrictedContent: boolean;
}

/** Sunucuya gönderilecek yükleme medyası. */
export interface FeedMediaInput {
  kind: FeedMediaKind;
  url: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
}

export const FEED_PAGE_SIZE = 24;
export const FEED_CONTENT_TYPES = ['feed_post', 'feed_comment'] as const;
export type FeedContentType = (typeof FEED_CONTENT_TYPES)[number];
