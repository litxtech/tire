import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import {
  OFFER_PACKAGE_LIMIT,
  draftSummary,
  fetchSellerCatalogue,
  formatUsd,
  parseCoins,
  parseUsdMinor,
  perCoinCents,
  usdMinorToText,
  type OfferDraft,
  type SellerCatalogue,
} from '../offerDraft';

interface DraftRow {
  id: string;
  name: string;
  badge: string | null;
  /** Katalog değerleri: düzenlenmemiş alanlar bunlarla gönderilir. */
  baseCoins: number;
  basePriceUsdMinor: number;
  storeUsdMinor: number | null;
  storeCoins: number | null;
  selected: boolean;
  coinsText: string;
  priceText: string;
}

function rowsFromCatalogue(catalogue: SellerCatalogue, value: OfferDraft | null): DraftRow[] {
  const chosen = new Map((value?.packages ?? []).map((item) => [item.id, item]));
  return catalogue.packages.map((pkg) => {
    const picked = chosen.get(pkg.id);
    return {
      id: pkg.id,
      name: pkg.name,
      badge: pkg.badge,
      baseCoins: pkg.coins,
      basePriceUsdMinor: pkg.priceUsdMinor,
      storeUsdMinor: pkg.storeUsdMinor,
      storeCoins: pkg.storeCoins,
      selected: chosen.size > 0 ? picked !== undefined : false,
      coinsText: String(picked?.coins ?? pkg.coins),
      priceText: usdMinorToText(picked?.priceUsdMinor ?? pkg.priceUsdMinor),
    };
  });
}

const EMPTY_ROWS: DraftRow[] = [];

/**
 * Ekip yanıtına eklenecek teklif kartının düzenleyicisi: paket seçimi, coin
 * adedi ve USD fiyat satır satır değiştirilir. Seçim `OfferDraft` olarak
 * üstteki kompozitöre verilir; gönderim sırasında `p_offer` olur.
 */
export function FastcoinOfferEditor({
  sellerId,
  value,
  onApply,
  onClose,
}: {
  sellerId: string;
  value: OfferDraft | null;
  onApply: (draft: OfferDraft) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [rows, setRows] = useState<DraftRow[]>(EMPTY_ROWS);
  const [loaded, setLoaded] = useState<{
    sellerId: string;
    error: string | null;
  } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const loading = loaded?.sellerId !== sellerId;
  const loadError = loaded?.sellerId === sellerId ? loaded.error : null;

  useEffect(() => {
    let alive = true;
    fetchSellerCatalogue(sellerId)
      .then((result) => {
        if (!alive) return;
        setRows(rowsFromCatalogue(result, value));
        setLoaded({ sellerId, error: null });
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setLoaded({
          sellerId,
          error:
            caught instanceof Error ? caught.message : t('fastcoin.team.offerEditorLoadFailed'),
        });
      });
    return () => {
      alive = false;
    };
    // `value` yalnızca ilk açılışta başlangıç değeri olarak kullanılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId]);

  const patch = (id: string, changes: Partial<DraftRow>) => {
    setInvalid(false);
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  };

  const selectedRows = useMemo(() => rows.filter((row) => row.selected), [rows]);
  const summary = useMemo(
    () =>
      draftSummary({
        packages: selectedRows
          .map((row) => ({
            id: row.id,
            coins: parseCoins(row.coinsText) ?? row.baseCoins,
            priceUsdMinor: parseUsdMinor(row.priceText) ?? row.basePriceUsdMinor,
          }))
          .slice(0, OFFER_PACKAGE_LIMIT),
      }),
    [selectedRows]
  );

  function apply() {
    if (selectedRows.length === 0) {
      setInvalid(true);
      return;
    }
    const packages = selectedRows
      .map((row) => {
        const coins = parseCoins(row.coinsText);
        const priceUsdMinor = parseUsdMinor(row.priceText);
        if (coins === null || priceUsdMinor === null) return null;
        return { id: row.id, coins, priceUsdMinor };
      })
      .filter((item): item is { id: string; coins: number; priceUsdMinor: number } => item !== null);
    if (packages.length !== selectedRows.length) {
      setInvalid(true);
      return;
    }
    onApply({ packages });
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <View
        style={{
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          backgroundColor: colors.surface,
          padding: spacing.sm,
          gap: spacing.xs,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="pricetags-outline" size={15} color={colors.accent} />
          <AppText variant="small" style={{ fontWeight: '700', flex: 1 }}>
            {t('fastcoin.team.offerEditorTitle')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            onPress={onClose}
          >
            <Ionicons name="close" size={17} color={colors.muted} />
          </Pressable>
        </View>

        {loading ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}

        {loadError ? <Notice tone="error" message={loadError} /> : null}

        {!loading && !loadError && rows.length === 0 ? (
          <AppText variant="small" color={colors.muted}>
            {t('fastcoin.team.offerEditorEmpty')}
          </AppText>
        ) : null}

        {!loading && rows.length > 0 ? (
          <ScrollView
            style={{ maxHeight: 250 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {rows.map((row) => {
              const coins = parseCoins(row.coinsText) ?? row.baseCoins;
              const price = parseUsdMinor(row.priceText) ?? row.basePriceUsdMinor;
              const edited = coins !== row.baseCoins || price !== row.basePriceUsdMinor;
              const cheaper =
                row.storeUsdMinor !== null && row.storeUsdMinor > 0 && price < row.storeUsdMinor;
              return (
                <View
                  key={row.id}
                  style={{
                    borderTopWidth: row === rows[0] ? 0 : 1,
                    borderTopColor: colors.border,
                    paddingVertical: spacing.xs,
                    gap: 4,
                  }}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: row.selected }}
                    accessibilityLabel={row.name}
                    onPress={() => patch(row.id, { selected: !row.selected })}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
                  >
                    <Ionicons
                      name={row.selected ? 'checkbox' : 'square-outline'}
                      size={17}
                      color={row.selected ? colors.accent : colors.muted}
                    />
                    <AppText
                      variant="small"
                      style={{
                        flex: 1,
                        fontWeight: '600',
                        color: row.selected ? colors.text : colors.textSecondary,
                      }}
                      numberOfLines={1}
                    >
                      {row.name}
                      {row.badge ? ` · ${row.badge}` : ''}
                    </AppText>
                    <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                      {t('fastcoin.offer.coins', { coins: row.baseCoins })} ·{' '}
                      {formatUsd(row.basePriceUsdMinor)}
                    </AppText>
                  </Pressable>

                  {row.selected ? (
                    <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'flex-end' }}>
                      <Field
                        label={t('fastcoin.team.offerEditorCoins')}
                        value={row.coinsText}
                        width="44%"
                        keyboardType="number-pad"
                        onChangeText={(text) => patch(row.id, { coinsText: text })}
                      />
                      <Field
                        label="$"
                        value={row.priceText}
                        width="34%"
                        keyboardType="decimal-pad"
                        onChangeText={(text) => patch(row.id, { priceText: text })}
                      />
                      <View style={{ flex: 1, paddingBottom: 6, gap: 1 }}>
                        <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                          {t('fastcoin.team.offerEditorPerCoin', {
                            cents: perCoinCents(price, coins),
                          })}
                        </AppText>
                        {edited ? (
                          <AppText
                            variant="small"
                            color={colors.accent}
                            style={{ fontSize: 11, fontWeight: '700' }}
                          >
                            {t('fastcoin.team.offerEditorEdited')}
                          </AppText>
                        ) : null}
                        {cheaper && row.storeCoins ? (
                          <AppText
                            variant="small"
                            color={colors.success}
                            style={{ fontSize: 11 }}
                            numberOfLines={1}
                          >
                            {t('fastcoin.team.offerEditorStore', {
                              price: formatUsd(row.storeUsdMinor ?? 0),
                              coins: row.storeCoins,
                            })}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        ) : null}

        {invalid ? (
          <AppText variant="small" color={colors.danger}>
            {t('fastcoin.team.offerEditorInvalid')}
          </AppText>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText variant="small" color={colors.muted} style={{ flex: 1, fontSize: 11.5 }}>
            {t('fastcoin.team.offerEditorSelected', {
              count: summary.count,
              price:
                summary.minPriceUsdMinor === null
                  ? '—'
                  : formatUsd(summary.minPriceUsdMinor),
            })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: 7,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceStrong,
            }}
          >
            <AppText variant="caption" color={colors.textSecondary}>
              {t('common.cancel')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={apply}
            disabled={selectedRows.length === 0}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: 7,
              borderRadius: radius.full,
              backgroundColor: selectedRows.length === 0 ? colors.surfaceStrong : colors.accent,
            }}
          >
            <AppText
              variant="caption"
              color={selectedRows.length === 0 ? colors.muted : colors.onPrimary}
              style={{ fontWeight: '700' }}
            >
              {t('fastcoin.team.offerEditorApply')}
            </AppText>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  width,
  keyboardType,
  onChangeText,
}: {
  label: string;
  value: string;
  width: `${number}%`;
  keyboardType: 'number-pad' | 'decimal-pad';
  onChangeText: (text: string) => void;
}) {
  return (
    <View style={{ width, gap: 2 }}>
      <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        selectTextOnFocus
        maxLength={12}
        style={{
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
          paddingHorizontal: spacing.sm,
          paddingVertical: 6,
          fontSize: 14,
          color: colors.text,
        }}
      />
    </View>
  );
}
