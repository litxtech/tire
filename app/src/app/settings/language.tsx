import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { updateLanguage } from '@/features/profile/api';
import { LANGUAGES, type AppLanguage } from '@/i18n';
import { useI18n } from '@/i18n';

export default function LanguageSettingsScreen() {
  const { t, language, setLanguage, translateFor } = useI18n();
  const { user } = useAuth();
  const [pending, setPending] = useState<AppLanguage>(language);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (item) =>
        item.nativeName.toLowerCase().includes(q) ||
        item.englishName.toLowerCase().includes(q) ||
        item.code.toLowerCase() === q
    );
  }, [query]);

  async function apply(next: AppLanguage) {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await setLanguage(next);
      setPending(next);
      if (user) {
        try {
          await updateLanguage(user.id, next);
        } catch {
          setError(translateFor(next, 'localization.accountSyncError'));
          return;
        }
      }
      setNotice(translateFor(next, 'localization.languageSaved'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <BackHeader title={t('localization.languageTitle')} />
      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('localization.languageSubtitle')}
      </AppText>

      {notice ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="success" message={notice} />
        </View>
      ) : null}
      {error ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="error" message={error} />
        </View>
      ) : null}

      <Input
        placeholder={t('localization.searchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
      />

      <Card style={{ marginTop: spacing.md, paddingVertical: 0, paddingHorizontal: spacing.md }}>
        {results.length > 0 ? (
          results.map((item, index) => {
            const selected = item.code === pending;
            const current = item.code === language;
            return (
              <Pressable
                key={item.code}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setPending(item.code)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingVertical: spacing.md,
                  borderBottomWidth: index === results.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="body" style={{ fontWeight: selected ? '600' : '400' }}>
                      {item.nativeName}
                    </AppText>
                    {current ? (
                      <View
                        style={{
                          backgroundColor: colors.accentSoft,
                          borderRadius: radius.full,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: 1,
                        }}
                      >
                        <AppText variant="small" color={colors.accent}>
                          {t('localization.current')}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText variant="small" color={colors.muted}>
                    {item.englishName}
                    {item.rtl ? ' · RTL' : ''}
                  </AppText>
                </View>
                {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} /> : null}
              </Pressable>
            );
          })
        ) : (
          <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
            <AppText variant="body" color={colors.muted}>
              {t('localization.noResults')}
            </AppText>
          </View>
        )}
      </Card>

      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <AppText variant="heading">{t('localization.previewTitle')}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('localization.previewBody')}
        </AppText>
        <Card style={{ gap: spacing.sm, backgroundColor: colors.surface }}>
          <AppText variant="body">{translateFor(pending, 'localization.previewCall')}</AppText>
          <AppText variant="body">{translateFor(pending, 'localization.previewWallet')}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {translateFor(pending, 'localization.languageSubtitle')}
          </AppText>
        </Card>
      </View>

      <Button
        label={t('localization.saveLanguage')}
        onPress={() => void apply(pending)}
        loading={saving}
        disabled={saving || pending === language}
        style={{ marginTop: spacing.xl }}
      />
      <Button
        label={t('localization.reset')}
        variant="secondary"
        onPress={() => void apply('en')}
        disabled={saving}
        style={{ marginTop: spacing.sm }}
      />
      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
