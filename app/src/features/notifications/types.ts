export type NotificationKind =
  | 'like'
  | 'comment'
  | 'friend_request'
  | 'friend_accept'
  | 'profile_view'
  | 'message'
  | 'missed_call'
  | 'task'
  | 'gift'
  | 'private_photo_sale'
  | 'finance'
  | 'system';

export interface NotificationActor {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  createdAt: string;
  readAt: string | null;
  groupKey: string | null;
  previewUrl: string | null;
  actor: NotificationActor | null;
  data: Record<string, unknown>;
}

export interface NotificationEntry {
  key: string;
  kind: NotificationKind;
  items: NotificationItem[];
  count: number;
  createdAt: string;
  unread: boolean;
  previewUrl: string | null;
  actor: NotificationActor | null;
  data: Record<string, unknown>;
}

export interface NotificationSettings {
  likes: boolean;
  comments: boolean;
  friendRequests: boolean;
  profileViews: boolean;
  messages: boolean;
  calls: boolean;
  tasks: boolean;
  finance: boolean;
  privatePhotoSales: boolean;
  gifts: boolean;
  weeklyWealth: boolean;
  announcements: boolean;
}

export type NotificationSettingsPatch = Partial<NotificationSettings>;
