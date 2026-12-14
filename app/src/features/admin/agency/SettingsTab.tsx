import { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminRpc, adminErrorMessage } from '../api';
import { useAdminQuery } from '../hooks';
import { ChipBar, ErrorBlock, LoadingBlock, SectionCard } from '../ui';
import { Field, TextBox } from './common';
import type { AgencySettings } from './types';

interface SettingsForm {
  default_currency: string;
  min_payout: string;
  attribution_model: string;
  attribution_window_days: string;
  exclusivity_default: boolean;
  payout_provider: string;
  verification_countries: string;
  applications_open: boolean;
  commission_hold_days: string;
}

function formFrom(data: AgencySettings): SettingsForm {
  return {
    default_currency: data.default_currency,
    min_payout: String(data.min_payout_minor),
    attribution_model: data.attribution_model,
    attribution_window_days: String(data.attribution_window_days),
    exclusivity_default: data.exclusivity_default,
    payout_provider: data.payout_provider ?? '',
    verification_countries: (data.verification_required_countries ?? []).join(', '),
    applications_open: data.applications_open ?? true,
    commission_hold_days: String(data.commission_hold_days ?? 14),
  };
}

export function SettingsTab() {
  const load = useCallback(() => adminRpc<AgencySettings>('admin_agency_settings'), []);
  const query = useAdminQuery(load);

  const [form, setForm] = useState<SettingsForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [rateBase, setRateBase] = useState('USD');
  const [rateQuote, setRateQuote] = useState('TRY');
  const [rateMicros, setRateMicros] = useState('');
  const [rateBusy, setRateBusy] = useState(false);
  const [rateNotice, setRateNotice] = useState<string | null>(null);

  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [broadcastNotice, setBroadcastNotice] = useState<string | null>(null);

  const current = query.data && !form ? formFrom(query.data) : null;
  const model = form ?? current;

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => {
    if (!model) return;
    setForm({ ...model, [key]: value });
  };

  const save = async () => {
    if (!model) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_update_agency_settings', {
        p_patch: {
          default_currency: model.default_currency.trim().toUpperCase(),
          min_payout_minor: model.min_payout.trim(),
          attribution_model: model.attribution_model,
          attribution_window_days: model.attribution_window_days.trim(),
          exclusivity_default: model.exclusivity_default,
          payout_provider: model.payout_provider.trim() || null,
          verification_required_countries: model.verification_countries
            .split(',')
            .map((value) => value.trim().toUpperCase())
            .filter(Boolean),
          applications_open: model.applications_open,
          commission_hold_days: model.commission_hold_days.trim(),
        },
      });
      setNotice('Global ajans ayarları kaydedildi.');
      setForm(null);
      query.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const setRate = async () => {
    const micros = Number(rateMicros);
    if (!Number.isFinite(micros) || micros <= 0) {
      setRateNotice('Kur mikro değeri pozitif bir sayı olmalıdır.');
      return;
    }
    setRateBusy(true);
    setRateNotice(null);
    try {
      await adminRpc('admin_set_exchange_rate', {
        p_base: rateBase.trim().toUpperCase(),
        p_quote: rateQuote.trim().toUpperCase(),
        p_rate_micros: Math.round(micros),
        p_source: 'admin_manual',
      });
      setRateNotice(
        `1 ${rateBase.toUpperCase()} = ${(micros / 1_000_000).toFixed(6)} ${rateQuote.toUpperCase()} kaydedildi.`
      );
      setRateMicros('');
    } catch (caught) {
      setRateNotice(adminErrorMessage(caught));
    } finally {
      setRateBusy(false);
    }
  };

  const sendBroadcast = async () => {
    const title = broadcastTitle.trim();
    const body = broadcastBody.trim();
    if (title.length < 2 || body.length < 2) {
      setBroadcastNotice('Başlık ve mesaj en az 2 karakter olmalıdır.');
      return;
    }
    const run = async () => {
      setBroadcastBusy(true);
      setBroadcastNotice(null);
      try {
        const result = await adminRpc<{ sent?: number; agencies?: number }>('admin_agency_broadcast', {
          p_title: title,
          p_body: body,
        });
        setBroadcastNotice(
          `Duyuru ${Number(result?.sent ?? 0)} üyeye (${Number(result?.agencies ?? 0)} ajans) gönderildi.`
        );
        setBroadcastTitle('');
        setBroadcastBody('');
      } catch (caught) {
        setBroadcastNotice(adminErrorMessage(caught));
      } finally {
        setBroadcastBusy(false);
      }
    };
    Alert.alert(
      'Ajanslara duyuru gönder',
      'Bu mesaj tüm aktif ajans üyelerinin bildirimlerine gönderilir. Devam edilsin mi?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Gönder', onPress: () => void run() },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {model ? (
        <SectionCard
          title="Global ayarlar"
          subtitle="Tüm ajanslar için geçerlidir; yalnızca yetkili yöneticiler değiştirebilir."
        >
          {notice ? (
            <View style={{ backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }}>
              <AppText variant="small" color={colors.success}>
                {notice}
              </AppText>
            </View>
          ) : null}
          <Field label="Varsayılan para birimi" hint="ISO 4217">
            <TextBox
              value={model.default_currency}
              onChangeText={(value) => set('default_currency', value.toUpperCase())}
              maxLength={3}
              autoCapitalize="characters"
            />
          </Field>
          <Field label="Minimum ödeme (minor)" hint="Örn. 5000 = 50.00">
            <TextBox
              value={model.min_payout}
              onChangeText={(value) => set('min_payout', value)}
              keyboardType="number-pad"
            />
          </Field>
          <Field label="Atıf modeli">
            <ChipBar
              options={[
                { value: 'first_touch', label: 'İlk temas' },
                { value: 'last_touch', label: 'Son temas' },
              ]}
              value={model.attribution_model}
              onChange={(value) => set('attribution_model', value)}
            />
          </Field>
          <Field label="Atıf penceresi (gün)" hint="1-365">
            <TextBox
              value={model.attribution_window_days}
              onChangeText={(value) => set('attribution_window_days', value)}
              keyboardType="number-pad"
            />
          </Field>
          <Field label="Varsayılan münhasırlık">
            <ChipBar
              options={[
                { value: 'false', label: 'Kapalı' },
                { value: 'true', label: 'Açık' },
              ]}
              value={model.exclusivity_default ? 'true' : 'false'}
              onChange={(value) => set('exclusivity_default', value === 'true')}
            />
          </Field>
          <Field label="Ödeme sağlayıcısı" hint="Boş bırakılırsa yalnızca manuel doğrulanmış transfer.">
            <TextBox
              value={model.payout_provider}
              onChangeText={(value) => set('payout_provider', value)}
              placeholder="örn. manual"
            />
          </Field>
          <Field label="Doğrulama zorunlu ülkeler" hint="Virgülle ayrılmış ISO ülke kodları">
            <TextBox
              value={model.verification_countries}
              onChangeText={(value) => set('verification_countries', value.toUpperCase())}
              autoCapitalize="characters"
            />
          </Field>
          <Field
            label="Ajans başvuruları"
            hint="Kapalıyken yeni başvurular ve taslak gönderimi engellenir; mevcut başvurular etkilenmez."
          >
            <ChipBar
              options={[
                { value: 'true', label: 'Açık' },
                { value: 'false', label: 'Kapalı' },
              ]}
              value={model.applications_open ? 'true' : 'false'}
              onChange={(value) => set('applications_open', value === 'true')}
            />
          </Field>
          <Field
            label="Komisyon bekleme süresi (gün)"
            hint="Onaylanan komisyonlar bu süre sonunda otomatik kullanılabilir bakiyeye geçer (0-180)."
          >
            <TextBox
              value={model.commission_hold_days}
              onChangeText={(value) => set('commission_hold_days', value)}
              keyboardType="number-pad"
            />
          </Field>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <Button label="Ayarları kaydet" loading={busy} disabled={busy} onPress={() => void save()} />
        </SectionCard>
      ) : null}

      <SectionCard
        title="Döviz kuru kaydı"
        subtitle="Kur kayıtları geçmiş hesapları değiştirmez; yeni işlemler için kullanılır."
      >
        {rateNotice ? (
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md }}>
            <AppText variant="small" color={colors.accent}>
              {rateNotice}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Baz para birimi">
              <TextBox
                value={rateBase}
                onChangeText={(value) => setRateBase(value.toUpperCase())}
                maxLength={3}
                autoCapitalize="characters"
              />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Karşıt para birimi">
              <TextBox
                value={rateQuote}
                onChangeText={(value) => setRateQuote(value.toUpperCase())}
                maxLength={3}
                autoCapitalize="characters"
              />
            </Field>
          </View>
        </View>
        <Field
          label="Kur (mikro)"
          hint="1 baz = değer / 1.000.000 karşıt. Örn. 1 USD = 34.5 TRY için 34500000."
        >
          <TextBox value={rateMicros} onChangeText={setRateMicros} keyboardType="number-pad" />
        </Field>
        <Button label="Kuru kaydet" loading={rateBusy} disabled={rateBusy} onPress={() => void setRate()} />
      </SectionCard>

      <SectionCard
        title="Ajanslara duyuru"
        subtitle="Tüm aktif ajans üyelerine bildirim gönderir; herkes kendi dilinde görür."
      >
        {broadcastNotice ? (
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md }}>
            <AppText variant="small" color={colors.accent}>
              {broadcastNotice}
            </AppText>
          </View>
        ) : null}
        <Field label="Başlık" hint="En fazla 120 karakter">
          <TextBox
            value={broadcastTitle}
            onChangeText={setBroadcastTitle}
            maxLength={120}
            placeholder="Örn. Ödeme takvimi güncellendi"
          />
        </Field>
        <Field label="Mesaj" hint="En fazla 2000 karakter">
          <TextBox
            value={broadcastBody}
            onChangeText={setBroadcastBody}
            maxLength={2000}
            multiline
          />
        </Field>
        <Button
          label="Duyuruyu gönder"
          loading={broadcastBusy}
          disabled={broadcastBusy || !broadcastTitle.trim() || !broadcastBody.trim()}
          onPress={() => void sendBroadcast()}
        />
      </SectionCard>

      {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
    </ScrollView>
  );
}
