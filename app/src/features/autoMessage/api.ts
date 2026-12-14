import { toFeedError } from '@/features/feed/api';
import { supabase } from '@/services/supabase';

export interface AutoMessageImage {
  url: string;
  width: number | null;
  height: number | null;
}

export interface AutoMessageConfig {
  enabled: boolean;
  body: string;
  image: AutoMessageImage | null;
}

export interface AutoMessageSaveInput {
  enabled: boolean;
  body: string | null;
  imageUrl: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseConfig(raw: unknown): AutoMessageConfig {
  const value = (raw ?? {}) as Record<string, unknown>;
  const imageUrl =
    typeof value.image_url === 'string' && value.image_url.length > 0
      ? value.image_url
      : null;

  return {
    enabled: value.enabled === true,
    body: typeof value.body === 'string' ? value.body : '',
    image: imageUrl
      ? {
          url: imageUrl,
          width: asNullableNumber(value.image_width),
          height: asNullableNumber(value.image_height),
        }
      : null,
  };
}

export async function fetchAutoMessage(): Promise<AutoMessageConfig> {
  const { data, error } = await supabase.rpc('get_auto_message');
  if (error) throw toFeedError(error, 'autoMessage.errors.load');
  return parseConfig(data);
}

export async function saveAutoMessage(
  input: AutoMessageSaveInput
): Promise<AutoMessageConfig> {
  const { data, error } = await supabase.rpc('set_auto_message', {
    p_enabled: input.enabled,
    p_body: input.body,
    p_image_url: input.imageUrl,
    p_image_width: input.imageWidth,
    p_image_height: input.imageHeight,
  });
  if (error) throw toFeedError(error, 'autoMessage.errors.save');
  return parseConfig(data);
}
