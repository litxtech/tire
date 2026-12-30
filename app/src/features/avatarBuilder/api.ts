import { supabase } from '@/services/supabase';
import { toDataError } from '@/services/dataErrors';
import type { AvatarCharacterConfig } from './types';

/** Kullanıcının karakter avatarı yapılandırmasını profiles.avatar_character alanına yazar. */
export async function saveAvatarCharacter(
  userId: string,
  config: AvatarCharacterConfig | null
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_character: config })
    .eq('id', userId);
  if (error) throw toDataError(error, 'character.saveFailed');
}
