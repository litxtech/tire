import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { AdminEntryButton, AdminEntryCard } from './AdminEntryRow';
import { groupAdminModules, type AdminModule } from './modules';

/**
 * Ana ekrandaki tüm yönetim ekranlarının dizini.
 *
 * Eski büyük modül kartlarının yerini tek bir listeye bırakır: ekranlar
 * başlık gruplarına ayrılır, her grup tek yüzeyde açılır/kapanır. Grup
 * başlığı içindeki ekranların adlarını tek satırda özetler; bekleyen iş
 * varsa rozeti grup kapalıyken de başlıkta görünür. En üstteki tek arama
 * kutusu zaten her ekranı adıyla bulabildiği için dizin sakin bir tarama
 * yüzeyi olarak kalır.
 */

export function AdminDirectory({
  modules,
  badges,
}: {
  modules: AdminModule[];
  badges?: Record<string, number>;
}) {
  const router = useRouter();
  const groups = groupAdminModules(modules);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const allOpen = groups.length > 0 && groups.every((group) => open[group.key]);

  const toggle = (key: string) =>
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleAll = () =>
    setOpen(allOpen ? {} : Object.fromEntries(groups.map((group) => [group.key, true])));

  return (
    <View style={{ marginTop: spacing.xl }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
          <AppText variant="heading">Ekranlar</AppText>
          <AppText variant="small" color={colors.muted}>
            {`${modules.length} ekran`}
          </AppText>
        </View>
        {groups.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={allOpen ? 'Tüm grupları kapat' : 'Tüm grupları aç'}
            hitSlop={10}
            onPress={toggleAll}
            style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.xs }}
          >
            <AppText variant="caption" color={colors.accent}>
              {allOpen ? 'Tümünü kapat' : 'Tümünü aç'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        {groups.map((group) => {
          const expanded = Boolean(open[group.key]);
          const pending = group.modules.reduce(
            (sum, module) => sum + (badges?.[module.key] ?? 0),
            0
          );
          return (
            <AdminEntryCard key={group.key}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={group.title}
                accessibilityState={{ expanded }}
                onPress={() => toggle(group.key)}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    minHeight: 62,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                  },
                  pressed ? { backgroundColor: colors.surfaceStrong } : null,
                ]}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radius.sm,
                    backgroundColor: colors.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={group.icon} size={18} color={colors.accent} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                    {group.title}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {group.modules.map((module) => module.title).join(' · ')}
                  </AppText>
                </View>
                {!expanded && pending > 0 ? (
                  <View
                    style={{
                      minWidth: 22,
                      height: 20,
                      paddingHorizontal: 6,
                      borderRadius: 10,
                      backgroundColor: colors.danger,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText
                      variant="small"
                      color={colors.onPrimary}
                      style={{ fontSize: 11, fontWeight: '700' }}
                    >
                      {pending > 99 ? '99+' : pending}
                    </AppText>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <AppText variant="small" color={colors.muted}>
                    {group.modules.length}
                  </AppText>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.muted}
                  />
                </View>
              </Pressable>

              {expanded ? (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                    paddingHorizontal: spacing.md,
                    paddingTop: spacing.xs,
                    paddingBottom: spacing.md,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                  }}
                >
                  {group.modules.map((module) => (
                    <AdminEntryButton
                      key={module.key}
                      icon={module.icon}
                      title={module.title}
                      badge={badges?.[module.key] ?? 0}
                      onPress={() => router.push(module.href as Href)}
                    />
                  ))}
                </View>
              ) : null}
            </AdminEntryCard>
          );
        })}
      </View>
    </View>
  );
}
