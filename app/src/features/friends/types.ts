export type FriendState = 'none' | 'outgoing' | 'incoming' | 'friends' | 'self' | 'blocked';

export type FriendListKind = 'friends' | 'incoming' | 'outgoing';

export type FriendTab = 'viewers' | FriendListKind;

export interface FriendStateResult {
  state: FriendState;
  requestId: string | null;
}

export interface FriendItem {
  requestId: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  createdAt: string | null;
}
