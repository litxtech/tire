/**
 * Uygulamadaki karakter avatarlarının daire portresi. Kaynak PNG'ler
 * `public/characters` altındadır; kırpma değerleri uygulamadaki
 * `app/src/features/avatarBuilder/catalog.ts` ile birebir aynıdır.
 */
export interface AvatarCharacterConfig {
  v: 1;
  gender: 'female' | 'male';
  outfit: 'casual' | 'hoodie' | 'jacket';
}

const ASSETS: Record<string, { ratio: number; focusX: number }> = {
  'female-casual': { ratio: 319 / 900, focusX: 0.544 },
  'female-hoodie': { ratio: 338 / 900, focusX: 0.561 },
  'female-jacket': { ratio: 324 / 900, focusX: 0.548 },
  'male-casual': { ratio: 327 / 900, focusX: 0.459 },
  'male-hoodie': { ratio: 334 / 900, focusX: 0.478 },
  'male-jacket': { ratio: 335 / 900, focusX: 0.469 },
};

/** Daire portrenin görsel yüksekliğine göre kare kırpma oranı. */
const CROP_RATIO = 0.28;

export function parseAvatarCharacter(value: unknown): AvatarCharacterConfig | null {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (record.v !== 1) return null;
  const key = `${String(record.gender)}-${String(record.outfit)}`;
  if (!ASSETS[key]) return null;
  return {
    v: 1,
    gender: record.gender as AvatarCharacterConfig['gender'],
    outfit: record.outfit as AvatarCharacterConfig['outfit'],
  };
}

export function CharacterAvatar({
  config,
  size = 64,
  title,
}: {
  config: AvatarCharacterConfig;
  size?: number;
  title?: string;
}) {
  const key = `${config.gender}-${config.outfit}`;
  const asset = ASSETS[key];
  const scale = size / CROP_RATIO;
  const originX = Math.max(
    0,
    Math.min(asset.ratio - CROP_RATIO, asset.ratio * asset.focusX - CROP_RATIO / 2),
  );
  return (
    <span
      className="character-avatar"
      style={{ width: size, height: size }}
      title={title ?? 'Karakter avatarı'}
    >
      <img
        src={`${import.meta.env.BASE_URL}characters/${key}.png`}
        alt=""
        style={{ width: asset.ratio * scale, height: scale, left: -originX * scale, top: 0 }}
      />
    </span>
  );
}
