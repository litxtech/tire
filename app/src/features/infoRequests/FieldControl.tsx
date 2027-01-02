import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { DataError } from '@/services/dataErrors';
import type { RevealNode } from '@/features/forms/useKeyboardReveal';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { BankPicker } from '@/features/payouts/BankPicker';
import { banksForCountry, OTHER_BANK } from '@/features/payouts/banks';
import { useI18n } from '@/i18n';
import {
  fieldHint,
  fieldLabel,
  type FieldIssue,
  type InfoRequestField,
} from './api';
import {
  deleteInfoRequestImage,
  infoImageUrl,
  pickInfoImage,
  uploadInfoRequestImage,
  type InfoImageItem,
} from './documents';

/**
 * Bilgi talebi alanı — sunucudaki field_type'a göre doğru bileşeni çizer:
 *   country → ülke çekmecesi, bank → ülke bazlı banka çekmecesi + "Diğer" serbest
 *   yazım, select → şık, multiline → rahat çok satırlı editör (adres),
 *   image → kamera/galeri yüklemesi, date → YYYY-MM-DD, text → tek satır.
 * Alan tipleri canlı katalogdan geldiği için yönetici yeni tip açtığında burada
 * karşılığı yoksa düz metne düşer; sürüm yayınlamak gerekmez.
 */

interface FieldControlProps {
  requestId: string;
  field: InfoRequestField;
  value: string;
  images: InfoImageItem[];
  issue: FieldIssue;
  issueText: string;
  /** banka alanının ülkeye göre listelenmesi için (bank_country/country cevabı). */
  countryCode?: string;
  disabled?: boolean;
  /**
   * Alan odaklanınca kutuyu klavyenin üstüne çeker (useKeyboardReveal). Verilmezse
   * ekran kendi davranışını korur.
   */
  reveal?: (node: RevealNode | null) => void;
  onChange: (raw: string) => void;
  onImagesChange: (next: InfoImageItem[]) => void;
}

export function FieldControl(props: FieldControlProps) {
  const { field, value, images, issue, issueText, countryCode, disabled, reveal, onChange, onImagesChange } = props;
  const { t, language } = useI18n();
  const type = field.field_type ?? 'text';
  const label = `${fieldLabel(field, language)}${field.required ? ' *' : ''}`;
  const hint = fieldHint(field, language);
  const maxLength = field.max_length ?? (type === 'multiline' ? 400 : type === 'date' ? 10 : 300);

  /** Ölçüm hedefi: alanın içinde durduğu kaptan üst kenar ve yükseklik alınır. */
  const wrapRef = useRef<ComponentRef<typeof View> | null>(null);
  function revealField() {
    reveal?.(wrapRef.current);
  }

  const [countryOpen, setCountryOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [manualBank, setManualBank] = useState(false);
  const [busy, setBusy] = useState<'camera' | 'library' | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const banks = useMemo(() => banksForCountry(countryCode), [countryCode]);
  const bankIsListed = Boolean(value) && banks.includes(value);
  /**
   * Serbest yazım kutusu ya yöneticinin "Diğer" seçimiyle ya da beyan edilen
   * değer listede yoksa açılır. Etki (useEffect) yerine türetilir; böylece
   * ülke/banka listesi değiştiğinde durum geri yazılmaz ve React saflık
   * kuralı ihlal edilmez.
   */
  const showManualBank = manualBank || (Boolean(value) && !bankIsListed);

  const country = type === 'country' ? getCountry(value) : null;

  function renderLabel() {
    return (
      <View style={{ gap: 2 }}>
        <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="caption" color={colors.muted}>
            {hint}
          </AppText>
        ) : null}
      </View>
    );
  }

  function renderIssue(text: string) {
    if (!text) return null;
    return (
      <AppText variant="caption" color={colors.danger}>
        {text}
      </AppText>
    );
  }

  async function addImage(source: 'camera' | 'library') {
    if (disabled || busy) return;
    setUploadError(null);
    setBusy(source);
    try {
      const file = await pickInfoImage(source);
      if (!file) return;
      const item = await uploadInfoRequestImage({
        requestId: props.requestId,
        fieldKey: field.key,
        file,
      });
      onImagesChange([...images, item]);
    } catch (err) {
      setUploadError(err instanceof DataError ? t(err.messageKey) : t('infoRequests.error.upload'));
    } finally {
      setBusy(null);
    }
  }

  async function removeImage(item: InfoImageItem) {
    setUploadError(null);
    try {
      await deleteInfoRequestImage(item);
      onImagesChange(images.filter((entry) => entry.path !== item.path));
    } catch (err) {
      setUploadError(err instanceof DataError ? t(err.messageKey) : t('infoRequests.error.upload'));
    }
  }

  function renderImages() {
    const limit = field.max_length ?? 3;
    return (
      <View style={{ gap: spacing.xs }}>
        {renderLabel()}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {images.map((item) => (
            <ImageThumb key={item.path} item={item} onRemove={() => removeImage(item)} />
          ))}
          {images.length < limit ? (
            <>
              <PickerTile
                icon="camera-outline"
                label={t('infoRequests.camera')}
                busy={busy === 'camera'}
                onPress={() => addImage('camera')}
              />
              <PickerTile
                icon="images-outline"
                label={t('infoRequests.gallery')}
                busy={busy === 'library'}
                onPress={() => addImage('library')}
              />
            </>
          ) : null}
        </View>
        <AppText variant="caption" color={colors.muted}>
          {t('infoRequests.imageCount', { count: images.length, max: limit })}
        </AppText>
        {renderIssue(uploadError ?? issueText)}
      </View>
    );
  }

  function renderBody() {
    if (type === 'image') return renderImages();

    if (type === 'country') {
      return (
        <View style={{ gap: spacing.xs }}>
          {renderLabel()}
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => setCountryOpen(true)}
            style={({ pressed }) => [
              {
                minHeight: 52,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: issue ? colors.danger : colors.border,
                backgroundColor: colors.background,
                paddingHorizontal: spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
              },
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            {country ? (
              <>
                <AppText variant="body" style={{ fontSize: 18 }}>
                  {flagEmoji(country.code)}
                </AppText>
                <AppText variant="body" style={{ flex: 1 }}>
                  {countryName(country, language.startsWith('tr') ? 'tr' : 'en')}
                </AppText>
              </>
            ) : (
              <AppText variant="body" color={colors.muted} style={{ flex: 1 }}>
                {t('infoRequests.pickCountry')}
              </AppText>
            )}
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
          {renderIssue(issueText)}
          <CountryPicker
            visible={countryOpen}
            selectedCode={value || null}
            onSelect={(option) => {
              onChange(option.code);
              setCountryOpen(false);
            }}
            onClose={() => setCountryOpen(false)}
          />
        </View>
      );
    }

    if (type === 'bank') {
      return (
        <View ref={wrapRef} style={{ gap: spacing.xs }}>
          {renderLabel()}
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => setBankOpen(true)}
            style={({ pressed }) => [
              {
                minHeight: 52,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: issue ? colors.danger : colors.border,
                backgroundColor: colors.background,
                paddingHorizontal: spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
              },
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            <Ionicons name="business-outline" size={18} color={colors.textSecondary} />
            <AppText variant="body" style={{ flex: 1 }} numberOfLines={1}>
              {showManualBank ? value || t('banks.manualName') : value || t('infoRequests.pickBank')}
            </AppText>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
          {showManualBank || !banks.length ? (
            <Input
              label={banks.length ? t('banks.manualName') : undefined}
              value={value}
              onChangeText={onChange}
              onFocus={revealField}
              placeholder={
                countryCode
                  ? t('banks.empty')
                  : t('infoRequests.pickCountry')
              }
              autoCapitalize="words"
              maxLength={maxLength}
              editable={!disabled}
            />
          ) : null}
          {!banks.length ? (
            <AppText variant="caption" color={colors.muted}>
              {t('banks.empty')}
            </AppText>
          ) : null}
          {renderIssue(issueText)}
          <BankPicker
            visible={bankOpen}
            banks={banks}
            selected={bankIsListed ? value : null}
            onSelect={(bank) => {
              if (bank === OTHER_BANK) {
                setManualBank(true);
                onChange('');
              } else {
                setManualBank(false);
                onChange(bank);
              }
              setBankOpen(false);
            }}
            onClose={() => setBankOpen(false)}
          />
        </View>
      );
    }

    if (type === 'select') {
      const options = Array.isArray(field.options) ? field.options : [];
      return (
        <View style={{ gap: spacing.xs }}>
          {renderLabel()}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {options.map((option) => {
              const selected = option.toLowerCase() === (value ?? '').toLowerCase();
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  disabled={disabled}
                  onPress={() => onChange(selected ? '' : option)}
                  style={({ pressed }) => [
                    {
                      minHeight: 40,
                      justifyContent: 'center',
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: selected ? colors.accent : colors.border,
                      backgroundColor: selected ? colors.accentSoft : colors.surface,
                    },
                    pressed ? { opacity: 0.7 } : null,
                  ]}
                >
                  <AppText
                    variant="caption"
                    color={selected ? colors.accent : colors.textSecondary}
                    style={{ fontWeight: selected ? '600' : '400' }}
                  >
                    {option}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {renderIssue(issueText)}
        </View>
      );
    }

    if (type === 'multiline') {
      return (
        <View ref={wrapRef} style={{ gap: spacing.xs }}>
          {renderLabel()}
          <TextInput
            value={value}
            onChangeText={onChange}
            onFocus={revealField}
            multiline
            numberOfLines={5}
            editable={!disabled}
            maxLength={maxLength}
            placeholder={t('infoRequests.addressPlaceholder')}
            placeholderTextColor={colors.muted}
            textAlignVertical="top"
            style={{
              minHeight: 116,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: issue ? colors.danger : colors.border,
              backgroundColor: colors.background,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
              fontSize: 15,
              lineHeight: 22,
              color: colors.text,
              textAlign: language.startsWith('ar') || language.startsWith('fa') ? 'right' : 'left',
            }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="caption" color={colors.muted}>
              {t('infoRequests.addressLines')}
            </AppText>
            <AppText variant="caption" color={value.length > maxLength ? colors.danger : colors.muted}>
              {`${value.length}/${maxLength}`}
            </AppText>
          </View>
          {renderIssue(issueText)}
        </View>
      );
    }

    const isWhatsapp = field.key === 'whatsapp_number';
    return (
      <View ref={wrapRef}>
        <Input
          label={label}
          value={value}
          onChangeText={onChange}
          onFocus={revealField}
          editable={!disabled}
          placeholder={
            type === 'date'
              ? t('infoRequests.datePlaceholder')
              : isWhatsapp
                ? hint || '+90 5xx xxx xx xx'
                : undefined
          }
          autoCapitalize={field.uppercase ? 'characters' : type === 'date' || isWhatsapp ? 'none' : 'sentences'}
          autoCorrect={false}
          maxLength={maxLength}
          keyboardType={type === 'date' ? 'numeric' : isWhatsapp ? 'phone-pad' : 'default'}
          error={issue ? issueText : undefined}
        />
      </View>
    );
  }

  return renderBody();
}

function PickerTile(props: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [
        {
          width: 96,
          height: 96,
          borderRadius: radius.md,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.border,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
        },
        pressed ? { opacity: 0.7 } : null,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Ionicons name={props.icon} size={22} color={colors.textSecondary} />
      )}
      <AppText variant="caption" color={colors.textSecondary}>
        {props.label}
      </AppText>
    </Pressable>
  );
}

function ImageThumb(props: { item: InfoImageItem; onRemove: () => void }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(props.item.localUri ?? null);
  /** Yerel dosya varsa imzasız göster; yoksa kademeli çözülmüş adres kullanılır. */
  const src = props.item.localUri ?? url;

  useEffect(() => {
    if (props.item.localUri) return undefined;
    let alive = true;
    void infoImageUrl(props.item.path).then((next) => {
      if (alive) setUrl(next);
    });
    return () => {
      alive = false;
    };
  }, [props.item.localUri, props.item.path]);

  return (
    <View style={{ width: 96, height: 96, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface }}>
      {src ? (
        <Image source={{ uri: src }} style={{ width: 96, height: 96 }} resizeMode="cover" />
      ) : (
        <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      )}
      {!props.item.declared ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={props.onRemove}
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="close" size={14} color={colors.danger} />
        </Pressable>
      ) : (
        <AppText
          variant="caption"
          color={colors.muted}
          style={{ position: 'absolute', bottom: 2, start: 4, fontSize: 9 }}
        >
          {t('infoRequests.imageSent')}
        </AppText>
      )}
    </View>
  );
}
