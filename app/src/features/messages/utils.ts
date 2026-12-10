import * as Crypto from 'expo-crypto';
import type { ChatPeer, MessageKind } from './types';

export function newClientId(): string {
  return Crypto.randomUUID();
}

export function peerName(peer: Pick<ChatPeer, 'firstName' | 'lastName' | 'username'>): string {
  const full = [peer.firstName, peer.lastName].filter(Boolean).join(' ').trim();
  return full || peer.username;
}

const KIND_PLACEHOLDER: Partial<Record<MessageKind, string>> = {
  image: 'Photo',
  video: 'Video',
  audio: 'Voice message',
  file: 'File',
  system: 'System message',
};

export function previewText(kind: MessageKind | null, preview: string | null): string {
  if (preview) return preview;
  if (!kind) return '';
  return KIND_PLACEHOLDER[kind] ?? '';
}

export function sameDay(a: string, b: string): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function isLocalId(id: string): boolean {
  return id.startsWith('local:');
}

export function localMessageId(clientId: string): string {
  return `local:${clientId}`;
}
