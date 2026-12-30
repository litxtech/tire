import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/theme';
import type { SupportThreadKind } from './api';
import type { Tone } from './labels';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type SupportChannelKey = SupportThreadKind | 'users';

export interface SupportChannelMeta {
  key: SupportChannelKey;
  /** Kanal sekmesinde ve şerit başlığında görünen ad. */
  label: string;
  /** Satır/başlık içi kısa etiket; iki kanalı birbirine karıştırmamak için. */
  badge: string;
  icon: IconName;
  tone: Tone;
  description: string;
}

/**
 * Destek kutusundaki üç ayrı görünüm. @sigo sohbetleri (chat) normal mesaj gibi
 * görünür; destek talepleri (kayıtlı talep) "Destek" unvanıyla ayrılır. Her
 * kanalın kendi kimliği, sayacı, filtresi ve satır dili vardır. "Kişiler" iki
 * kanalı kişi bazında toplayan üçüncü görünümdür.
 */
export const SUPPORT_CHANNELS: Record<SupportChannelKey, SupportChannelMeta> = {
  official: {
    key: 'official',
    label: 'Sohbetler',
    badge: 'Sohbet',
    icon: 'chatbubble-ellipses-outline',
    tone: 'accent',
    description:
      'Kullanıcıların @sigo resmî hesabına yazdığı mesajlar normal sohbet olarak burada listelenir. Yanıtınız @sigo adına normal bir mesaj olarak gider; talep kaydı, durum ya da atama yoktur.',
  },
  ticket: {
    key: 'ticket',
    label: 'Destek',
    badge: 'Destek',
    icon: 'document-text-outline',
    tone: 'warning',
    description:
      'Destek merkezinden açılan kayıtlı talepler "Destek" unvanıyla görünür. Yanıt destek hattından gider; durum, kategori ve atama burada yönetilir.',
  },
  users: {
    key: 'users',
    label: 'Kişiler',
    badge: 'Kişi',
    icon: 'people-outline',
    tone: 'neutral',
    description:
      'Aynı kişinin @sigo sohbetleri ve destek talepleri tek satırda toplanır; satıra dokununca yazdığı konuşmalar açılır.',
  },
};

/** Kanalın vurgu rengi: resmî sohbetler accent, talepler warning, kişiler nötr. */
export function channelColor(key: SupportChannelKey): string {
  if (key === 'ticket') return colors.warning;
  if (key === 'official') return colors.accent;
  return colors.textSecondary;
}

export function channelSoft(key: SupportChannelKey): string {
  if (key === 'ticket') return colors.warningSoft;
  if (key === 'official') return colors.accentSoft;
  return colors.surfaceStrong;
}
