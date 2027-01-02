import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { createTicket, type SupportCategory } from '@/features/support/api';
import { SUPPORT_CATEGORY_META, SUPPORT_CATEGORY_ORDER } from '@/features/support/meta';
import { useI18n } from '@/i18n';
import { FeatureGuard } from '@/features/featureControls';
import { DataError } from '@/services/dataErrors';

export default function NewTicketScreen() {
  return (
    <FeatureGuard feature="support.new_ticket" fallback="/help">
      <NewTicketScreenInner />
    </FeatureGuard>
  );
}

function NewTicketScreenInner() {
  const router = useRouter();
  const { t, formatDateTime } = useI18n();
  const params = useLocalSearchParams<{
    category?: string;
    packageName?: string;
    packageCoins?: string;
    packagePrice?: string;
    purchaseDate?: string;
    paymentRef?: string;
  }>();
  const { category: categoryParam } = params;
  const presetCategory =
    categoryParam && (SUPPORT_CATEGORY_ORDER as string[]).includes(categoryParam)
      ? (categoryParam as SupportCategory)
      : null;
  // Satın alınan paket kartından gelindiyse talep, o alışverişin bilgileriyle
  // önceden doldurulur; kullanıcı metni göndermeden önce düzenleyebilir.
  const purchaseName = params.packageName?.trim() ?? '';
  const purchaseRef = params.paymentRef?.trim() ?? '';
  const hasPurchase = purchaseName.length > 0 || purchaseRef.length > 0;
  const [category, setCategory] = useState<SupportCategory | null>(presetCategory);
  const [subject, setSubject] = useState(() =>
    hasPurchase
      ? t('help.packageSubject', { name: purchaseName || t('support.purchaseFallback') })
      : ''
  );
  const [body, setBody] = useState(() =>
    hasPurchase
      ? t('help.packageBody', {
          name: purchaseName || t('support.purchaseFallback'),
          coins: params.packageCoins ?? '',
          price: params.packagePrice ?? '',
          date: params.purchaseDate ? formatDateTime(params.purchaseDate) : '',
          ref: purchaseRef,
        })
      : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (submitting) return;
    const cleanSubject = subject.trim();
    const cleanBody = body.trim();
    if (!category) {
      setError(t('help.categoryRequired'));
      return;
    }
    if (cleanSubject.length < 3) {
      setError(t('help.validationSubject'));
      return;
    }
    if (cleanBody.length < 10) {
      setError(t('help.validationBody'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const ticket = await createTicket(category, cleanSubject, cleanBody);
      Alert.alert(t('help.title'), t('help.createSuccess'), [
        { text: t('common.ok'), onPress: () => router.replace(`/help/${ticket.id}`) },
      ]);
    } catch (err) {
      setError(t(err instanceof DataError ? err.messageKey : 'help.createFailed'));
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll>
      <BackHeader title={t('help.newTicket')} fallbackHref="/help" />

      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
        {t('help.categoryLabel')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {SUPPORT_CATEGORY_ORDER.map((value) => {
          const item = SUPPORT_CATEGORY_META[value];
          const active = category === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setCategory(value)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: active ? colors.accentSoft : colors.surface,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Ionicons
                name={item.icon}
                size={15}
                color={active ? colors.accent : colors.textSecondary}
              />
              <AppText
                variant="caption"
                color={active ? colors.accent : colors.textSecondary}
                style={{ fontWeight: active ? '600' : '500' }}
              >
                {t(item.label)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: spacing.xl, gap: spacing.lg }}>
        <Input
          label={t('help.subject')}
          placeholder={t('help.subjectPlaceholder')}
          value={subject}
          onChangeText={setSubject}
          maxLength={120}
          returnKeyType="next"
        />
        <Input
          label={t('help.body')}
          placeholder={t('help.bodyPlaceholder')}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={4000}
          style={{ height: 160, paddingTop: spacing.md, textAlignVertical: 'top' }}
        />
        <AppText
          variant="small"
          color={colors.muted}
          style={{ textAlign: 'right', marginTop: -spacing.sm }}
        >
          {body.length}/4000
        </AppText>
        {error ? <Notice tone="error" message={error} /> : null}
        <Button
          label={submitting ? t('help.sending') : t('help.send')}
          onPress={() => void submit()}
          loading={submitting}
          disabled={!category || subject.trim().length < 3 || body.trim().length < 10}
        />
      </View>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
