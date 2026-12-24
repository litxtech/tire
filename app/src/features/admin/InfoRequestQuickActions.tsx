import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  createInfoRequest,
  fetchInfoRequestCatalog,
  infoFieldLabel,
  infoGroupLabel,
  type InfoFieldDef,
} from '@/features/admin/infoRequests';
import { ActionPill, ChipBar, ErrorBlock, InfoBanner, LoadingBlock, Sheet } from '@/features/admin/ui';

export type InfoRequestKind = 'bank' | 'identity';

const MAX_MESSAGE = 600;

/**
 * Hızlı talep ön ayarları. Yalnızca sunucu kataloğunda var olan anahtarlar
 * seçilir; katalog değişirse eksik anahtar sessizce yok sayılır.
 */
const QUICK_FIELDS: Record<InfoRequestKind, string[]> = {
  bank: ['account_holder', 'bank_name', 'iban', 'bank_country', 'swift_bic'],
  identity: ['full_name', 'national_id'],
};

const KIND_COPY: Record<InfoRequestKind, { pill: string; sheetTitle: string; icon: keyof typeof Ionicons.glyphMap; intro: string }> = {
  bank: {
    pill: 'Banka bilgisi iste',
    sheetTitle: 'Kullanıcıdan banka bilgisi iste',
    icon: 'business-outline',
    intro:
      'Seçtiğin alanlar kullanıcının uygulamasındaki "Bilgi Talepleri" ekranında tek forma düşer ve bildirim gider. Kullanıcı IBAN gibi alanları kendi doldurur; sen banka kartında ham değeri görürsün. Formun üstünde ayrıca Sigo’nun çalıştığı bankalar, kapak görseli, Sigo kodu ve davet mesajı kart olarak görünür; sürüm gerektirmeden Ayarlar’dan güncellersin.',
  },
  identity: {
    pill: 'Kimlik doğrulama iste',
    sheetTitle: 'Kullanıcıdan kimlik bilgisi iste',
    icon: 'id-card-outline',
    intro:
      'Kimlik alanları kullanıcıdan beyan olarak istenir. İstersen KYC belge yüklemesini de zorunlu tut; kullanıcı doğrudan kimlik doğrulama akışına yönlendirilir.',
  },
};

const DUE_OPTIONS = [
  { value: '7', label: '7 gün' },
  { value: '14', label: '14 gün' },
  { value: '30', label: '30 gün' },
  { value: '', label: 'Süre yok' },
];

function FieldChecklist({
  fields,
  selectedKeys,
  onToggle,
}: {
  fields: InfoFieldDef[];
  selectedKeys: string[];
  onToggle: (key: string) => void;
}) {
  const groups = new Map<string, InfoFieldDef[]>();
  for (const field of fields) {
    const list = groups.get(field.group) ?? [];
    list.push(field);
    groups.set(field.group, list);
  }
  return (
    <View style={{ gap: spacing.md }}>
      {Array.from(groups.entries()).map(([group, list]) => (
        <View key={group} style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {infoGroupLabel(group)}
          </AppText>
          {list.map((field) => {
            const checked = selectedKeys.includes(field.key);
            return (
              <Pressable
                key={field.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => onToggle(field.key)}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingVertical: spacing.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                  },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={checked ? colors.accent : colors.muted}
                />
                <AppText variant="body" style={{ flex: 1 }}>
                  {infoFieldLabel(field)}
                  {field.required ? ' *' : ''}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Kullanıcı detayındaki "banka bilgisi / kimlik doğrulama iste" kısayolları.
 * Tam yönetim (liste, ham değer, kabul/red) Bilgi Talepleri sekasındadır; bu
 * kart yalnızca tek dokunuşla standart talebi açmak içindir.
 */
export function InfoRequestQuickActions({
  userId,
  username,
  kinds = ['bank', 'identity'],
  onCreated,
}: {
  userId: string;
  username?: string;
  kinds?: InfoRequestKind[];
  onCreated?: (message: string) => void;
}) {
  const { has } = useAdmin();
  const canManage = has('users.info_requests.manage');
  const [openKind, setOpenKind] = useState<InfoRequestKind | null>(null);
  /** Katalog ağdan geç gelebiliyor; seçim, ön seçime göre fark olarak tutulur. */
  const [dropped, setDropped] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [requireDocs, setRequireDocs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(() => fetchInfoRequestCatalog(), []);
  const catalog = useAdminQuery(loadCatalog, canManage && openKind !== null);

  const fields = useMemo<InfoFieldDef[]>(
    () => (openKind ? catalog.data?.[openKind] ?? [] : []),
    [openKind, catalog.data]
  );

  const selectedKeys = useMemo(() => {
    const wanted = new Set<string>([
      ...(openKind ? QUICK_FIELDS[openKind] : []),
      ...fields.filter((field) => field.required).map((field) => field.key),
      ...extra,
    ]);
    for (const key of dropped) {
      if (!fields.some((field) => field.key === key && field.required)) wanted.delete(key);
    }
    return fields.filter((field) => wanted.has(field.key)).map((field) => field.key);
  }, [fields, extra, dropped, openKind]);

  if (!canManage || kinds.length === 0) return null;

  const missingRequired = fields.filter((field) => field.required && !selectedKeys.includes(field.key));

  const close = () => {
    if (busy) return;
    setOpenKind(null);
    setError(null);
  };

  const start = (kind: InfoRequestKind) => {
    setDropped([]);
    setExtra([]);
    setMessage('');
    setDueDays('7');
    setRequireDocs(false);
    setError(null);
    setOpenKind(kind);
  };

  const toggle = (key: string) => {
    const field = fields.find((entry) => entry.key === key);
    if (!field || field.required) return;
    if (selectedKeys.includes(key)) {
      setDropped((prev) => [...prev, key]);
      setExtra((prev) => prev.filter((entry) => entry !== key));
    } else {
      setExtra((prev) => [...prev, key]);
      setDropped((prev) => prev.filter((entry) => entry !== key));
    }
  };

  const submit = async () => {
    if (!openKind) return;
    if (selectedKeys.length === 0) {
      setError('En az bir alan seçmelisin.');
      return;
    }
    if (missingRequired.length > 0) {
      setError('Zorunlu alanları kaldıramazsın.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createInfoRequest({
        userId,
        kind: openKind,
        fields: selectedKeys,
        message: message.trim() || null,
        dueDays: dueDays ? Number(dueDays) : null,
        requireDocuments: openKind === 'identity' ? requireDocs : false,
      });
      const label =
        openKind === 'bank'
          ? 'Banka bilgisi talebi gönderildi; kullanıcıya bildirim iletildi.'
          : 'Kimlik bilgisi talebi gönderildi; kullanıcıya bildirim iletildi.';
      setOpenKind(null);
      onCreated?.(label);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const copy = openKind ? KIND_COPY[openKind] : null;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {kinds.map((kind) => (
          <ActionPill
            key={kind}
            label={KIND_COPY[kind].pill}
            icon={KIND_COPY[kind].icon}
            tone={kind === 'bank' ? 'accent' : 'neutral'}
            onPress={() => start(kind)}
          />
        ))}
      </View>
      <AppText variant="small" color={colors.textSecondary}>
        Talep, kullanıcının Bilgi Talepleri ekranında tek form olarak açılır; beyan gönderildiğinde
        bu sayfada ve Bilgi Talepleri sekasında görünür.
      </AppText>

      <Sheet
        visible={openKind !== null}
        title={copy?.sheetTitle ?? ''}
        subtitle={username ? `@${username}` : undefined}
        onClose={close}
        footer={
          <View style={{ gap: spacing.sm }}>
            {error ? (
              <AppText variant="caption" color={colors.danger}>
                {error}
              </AppText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label={busy ? 'Gönderiliyor…' : 'Talebi gönder'}
                icon="send"
                disabled={busy || selectedKeys.length === 0 || missingRequired.length > 0}
                onPress={() => void submit()}
              />
              <ActionPill label="Vazgeç" tone="neutral" disabled={busy} onPress={close} />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <InfoBanner>{copy?.intro ?? ''}</InfoBanner>
          {catalog.loading && !catalog.data ? <LoadingBlock label="Alan kataloğu yükleniyor…" /> : null}
          {catalog.error && !catalog.data ? (
            <ErrorBlock message={catalog.error} onRetry={catalog.reload} />
          ) : null}
          {catalog.data ? (
            <>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  İstenecek bilgiler (*) zorunlu alanlardır
                </AppText>
                <FieldChecklist fields={fields} selectedKeys={selectedKeys} onToggle={toggle} />
              </View>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Kullanıcıya not (opsiyonel, en fazla {MAX_MESSAGE} karakter)
                </AppText>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  maxLength={MAX_MESSAGE}
                  placeholder="Bu bilgiler neden isteniyor? Kullanıcı talebin içinde de görür."
                  placeholderTextColor={colors.muted}
                  style={{
                    minHeight: 76,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    padding: spacing.md,
                    fontSize: 15,
                    color: colors.text,
                    textAlignVertical: 'top',
                  }}
                />
              </View>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Yanıt için süre
                </AppText>
                <ChipBar options={DUE_OPTIONS} value={dueDays} onChange={setDueDays} scroll={false} />
              </View>
              {openKind === 'identity' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Switch value={requireDocs} onValueChange={setRequireDocs} trackColor={{ true: colors.accent }} />
                  <AppText variant="caption" color={colors.textSecondary}>
                    KYC belgesi de yükleme zorunluluğu getir
                  </AppText>
                </View>
              ) : null}
              <AppText variant="small" color={colors.muted}>
                {selectedKeys.length} alan seçildi · aynı türde bekleyen bir talep varsa sunucu
                yeni talep açmaz.
              </AppText>
            </>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}
