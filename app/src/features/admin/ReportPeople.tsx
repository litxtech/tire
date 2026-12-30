import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import type { ReportPerson } from '@/features/admin/api';
import type { Tone } from '@/features/admin/labels';
import { parseAvatarCharacter } from '@/features/avatarBuilder/catalog';
import { CharacterPortrait } from '@/features/avatarBuilder/components/CharacterPortrait';

/**
 * Şikayet ekranındaki taraf kartları (şikayet eden / şikayet edilen).
 *
 * `admin_report_people` RPC'si avatar, görünen ad, ülke ve hesap durumunu tek
 * çağrıda getirir. RPC henüz sunucuya uygulanmadıysa ya da kullanıcı bulunamazsa
 * `fallbackReportPerson` ile yalnızca kullanıcı adı gösterilir; kart yine de
 * tıklanabilir ve kişi sayfasını açar.
 */

export interface PersonBadge {
  label: string;
  tone: Tone;
}

/** Listede kişi kartı gelmediğinde kullanıcı adından üretilen yedek kart. */
export function fallbackReportPerson(userId: string, username?: string | null): ReportPerson {
  const clean = username?.trim() || null;
  return {
    user_id: userId,
    username: clean,
    display_name: null,
    avatar_url: null,
    avatar_character: null,
    country_code: null,
    account_status: null,
    account_status_label: null,
    deleted: false,
    banned: false,
    identity_verified: false,
    is_publisher: false,
  };
}

export function personDisplayName(person: ReportPerson): string {
  const name = person.display_name?.trim();
  if (name) return name;
  const username = person.username?.trim();
  if (username) return `@${username}`;
  return person.deleted ? 'Silinmiş hesap' : 'Adsız hesap';
}

export function personBadges(person: ReportPerson): PersonBadge[] {
  const badges: PersonBadge[] = [];
  if (person.deleted) {
    badges.push({ label: 'Hesap silinmiş', tone: 'neutral' });
  } else {
    if (person.banned) badges.push({ label: 'Erişim engelli', tone: 'danger' });
    if (person.account_status === 'suspended') {
      badges.push({ label: person.account_status_label || 'Askıya alınmış', tone: 'danger' });
    } else if (person.account_status === 'restricted') {
      badges.push({ label: person.account_status_label || 'Kısıtlanmış', tone: 'warning' });
    } else if (person.account_status === 'active') {
      badges.push({ label: 'Hesap normal', tone: 'success' });
    }
  }
  if (person.identity_verified) badges.push({ label: 'Kimlik doğrulandı', tone: 'success' });
  if (person.is_publisher) badges.push({ label: 'Yayıncı', tone: 'accent' });
  return badges;
}

/** Kişi kartı avatarı: profil resmi varsa o, yoksa karakter portresi, o da yoksa baş harf. */
export function ReportPersonAvatar({ person, size }: { person: ReportPerson; size: number }) {
  const character = parseAvatarCharacter(person.avatar_character);
  if (!person.avatar_url && character) {
    return <CharacterPortrait config={character} size={size} />;
  }
  return <Avatar uri={person.avatar_url} name={personDisplayName(person)} size={size} frame={null} />;
}

interface PersonPressProps {
  person: ReportPerson;
  onPress: (userId: string) => void;
}

/** Şikayet listesindeki kompakt taraf çipi (avatar + ad + @kullanıcı adı). */
export function ReportPersonChip({
  person,
  role,
  tone = 'neutral',
  onPress,
}: PersonPressProps & { role: string; tone?: 'neutral' | 'reported' }) {
  const badges = personBadges(person).filter(
    (badge) => badge.tone === 'danger' || badge.tone === 'warning' || badge.label === 'Hesap silinmiş'
  );
  const username = person.username?.trim() || null;
  const display = personDisplayName(person);
  const reported = tone === 'reported';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${role}: ${display}${username ? ` (@${username})` : ''}. Profili aç`}
      onPress={() => onPress(person.user_id)}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        gap: 6,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: reported ? colors.danger : colors.border,
        borderStyle: person.deleted ? 'dashed' : 'solid',
        backgroundColor: reported ? colors.dangerSoft : colors.background,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
        {role}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <ReportPersonAvatar person={person} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText style={{ fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
            {display}
          </AppText>
          {username ? (
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              @{username}
            </AppText>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={15} color={colors.muted} />
      </View>
      {badges.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {badges.slice(0, 2).map((badge) => (
            <Badge key={badge.label} label={badge.label} tone={badge.tone} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

/** Şikayet detayındaki geniş taraf kartı; dokununca kişi sayfası açılır. */
export function ReportPersonCard({
  person,
  role,
  onPress,
}: {
  person: ReportPerson;
  role: string;
  onPress?: (userId: string) => void;
}) {
  const badges = personBadges(person);
  const username = person.username?.trim() || null;
  const display = personDisplayName(person);
  const meta = [username ? `@${username}` : null, person.country_code].filter(Boolean).join(' · ');
  const tappable = Boolean(onPress && person.user_id);
  const cardStyle = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
  };
  const body = (
    <>
      <ReportPersonAvatar person={person} size={54} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {role}
        </AppText>
        <AppText style={{ fontWeight: '800' }} numberOfLines={1}>
          {display}
        </AppText>
        {meta ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
        {badges.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
            {badges.map((badge) => (
              <Badge key={badge.label} label={badge.label} tone={badge.tone} />
            ))}
          </View>
        ) : null}
      </View>
      {tappable ? (
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Ionicons name="person-circle-outline" size={22} color={colors.accent} />
          <AppText variant="caption" color={colors.accent}>
            Profil
          </AppText>
        </View>
      ) : null}
    </>
  );
  if (!tappable || !onPress) return <View style={cardStyle}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${role}: ${display}${username ? ` (@${username})` : ''}. Profili aç`}
      onPress={() => onPress(person.user_id)}
      style={({ pressed }) => [cardStyle, pressed ? { opacity: 0.75 } : null]}
    >
      {body}
    </Pressable>
  );
}
