import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useLiveNotes } from './store';
import type { ContentModule, ContentNoteSeverity } from './types';

function severityConfig(severity: ContentNoteSeverity): {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  background: string;
} {
  switch (severity) {
    case 'critical':
      return { icon: 'alert-circle', color: colors.danger, background: colors.dangerSoft };
    case 'warning':
      return { icon: 'warning', color: colors.warning, background: colors.warningSoft };
    case 'info':
    default:
      return { icon: 'information-circle', color: colors.accent, background: colors.accentSoft };
  }
}

/**
 * Yönetim panelindeki "Sistem Merkezi"nden build almadan eklenen modül notları.
 * Not yoksa hiçbir şey çizmez; sunucuya ulaşılamazsa yerleşik ekran aynen çalışır.
 */
export function ModuleNotes({ module }: { module: ContentModule }) {
  const notes = useLiveNotes(module);
  if (notes.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.md }}>
      {notes.map((note) => {
        const config = severityConfig(note.severity);
        return (
          <View
            key={note.id}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.sm,
              backgroundColor: config.background,
              borderRadius: radius.md,
              padding: spacing.md,
            }}
          >
            <Ionicons name={config.icon} size={18} color={config.color} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 2 }}>
              {note.title ? (
                <AppText variant="heading" color={config.color}>
                  {note.title}
                </AppText>
              ) : null}
              <AppText variant="caption" color={config.color}>
                {note.body}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}
