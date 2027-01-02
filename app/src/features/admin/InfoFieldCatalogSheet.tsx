import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  deleteInfoField,
  fetchInfoFieldCatalog,
  infoFieldLabel,
  infoFieldTypeName,
  infoGroupLabel,
  saveInfoField,
  saveInfoGroup,
  setInfoFieldEnabled,
  type InfoFieldCatalogData,
  type InfoFieldRow,
} from '@/features/admin/infoRequests';
import {
  ActionPill,
  ChipBar,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

/**
 * Canlı bilgi talebi kataloğu (20270228780000_info_requests_live_catalog.sql).
 *
 * Sunucuda iki katman var: koda gömülü built-in katalog + info_request_field_defs /
 * info_request_field_groups tabloları. Yöneticinin yazdığı satır built-in anahtarla
 * aynıysa onu ezer, değilse yeni alan olur. Değişiklik sürüm yayınlamadan kullanıcı
 * formlarına yansır; açılmış talepler kendi kataloğunun kopyasını taşır, talep
 * "eksik bilgi" ile yeniden açıldığında güncel katalogdan tazelenir.
 */

const KINDS = [
  { value: 'identity', label: 'Kimlik' },
  { value: 'bank', label: 'Banka' },
  { value: 'crypto', label: 'Kripto' },
  { value: 'whatsapp', label: 'WhatsApp' },
];

const FIELD_TYPES = [
  { value: 'text', label: 'Metin' },
  { value: 'multiline', label: 'Çok satır' },
  { value: 'date', label: 'Tarih' },
  { value: 'country', label: 'Ülke' },
  { value: 'bank', label: 'Banka' },
  { value: 'select', label: 'Seçim' },
  { value: 'image', label: 'Görsel' },
];

const BUILT_IN_GROUPS = ['identity', 'contact', 'account', 'tax', 'documents', 'custom', 'crypto', 'whatsapp'];

type Editor =
  | { view: 'list' }
  | { view: 'field'; row: InfoFieldRow | null }
  | { view: 'group'; key: string | null }
  | { view: 'confirm'; row: InfoFieldRow };

interface FieldDraft {
  key: string;
  labelTr: string;
  labelEn: string;
  groupKey: string;
  fieldType: string;
  required: boolean;
  uppercase: boolean;
  enabled: boolean;
  maxLength: string;
  pattern: string;
  options: string;
  hintTr: string;
  hintEn: string;
  sortOrder: string;
}

function draftFrom(row: InfoFieldRow | null, kind: string): FieldDraft {
  const field = row?.field;
  return {
    key: field?.key ?? '',
    labelTr: field?.label_tr ?? '',
    labelEn: field?.label_en ?? '',
    groupKey:
      field?.group ??
      (kind === 'bank' ? 'account' : kind === 'crypto' ? 'crypto' : kind === 'whatsapp' ? 'whatsapp' : 'identity'),
    fieldType: field?.field_type ?? 'text',
    required: Boolean(field?.required),
    uppercase: Boolean(field?.uppercase),
    enabled: row ? row.enabled : true,
    maxLength: field?.max_length != null ? String(field.max_length) : '',
    pattern: field?.pattern ?? '',
    options: Array.isArray(field?.options) ? (field?.options ?? []).join(', ') : '',
    hintTr: field?.hint_tr ?? '',
    hintEn: field?.hint_en ?? '',
    sortOrder: '',
  };
}

export function InfoFieldCatalogSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [kind, setKind] = useState('identity');
  const [editor, setEditor] = useState<Editor>({ view: 'list' });
  const [notice, setNotice] = useState<string | null>(null);
  const load = useCallback(() => fetchInfoFieldCatalog(kind), [kind]);
  const query = useAdminQuery(load, visible);

  const close = () => {
    setEditor({ view: 'list' });
    setNotice(null);
    onClose();
  };

  const toggleEnabled = async (row: InfoFieldRow, next: boolean) => {
    setNotice(null);
    try {
      await setInfoFieldEnabled(row.kind, row.field.key, next);
      setNotice(
        next
          ? `"${infoFieldLabel(row.field)}" açıldı; yeni ve yeniden açılan taleplerde görünür.`
          : `"${infoFieldLabel(row.field)}" kapatıldı; açık taleplerde durur, yeni taleplerde sorulmaz.`,
      );
      query.reload();
    } catch (error) {
      setNotice(adminErrorMessage(error));
    }
  };

  const removeField = async (row: InfoFieldRow) => {
    setNotice(null);
    try {
      await deleteInfoField(row.kind, row.field.key);
      setEditor({ view: 'list' });
      setNotice('Alan silindi; kayıtlı beyanlar bozulmaz.');
      query.reload();
    } catch (error) {
      setNotice(adminErrorMessage(error));
    }
  };

  const rows = useMemo(() => query.data?.rows ?? [], [query.data]);
  const groupKeys = useMemo(() => {
    const keys = new Set<string>(BUILT_IN_GROUPS);
    for (const group of Object.keys(query.data?.groups ?? {})) keys.add(group);
    for (const row of rows) keys.add(row.field.group);
    return Array.from(keys);
  }, [query.data, rows]);

  if (!visible) return null;

  return (
    <Sheet
      visible
      title="Bilgi talebi alan kataloğu"
      subtitle="Yeni alan ve bölüm ekle; sürüm yayınlamadan kullanıcı formunda görünür."
      onClose={close}
      footer={
        <View style={{ gap: spacing.sm }}>
          {notice ? <InfoBanner tone="warning">{notice}</InfoBanner> : null}
          {editor.view === 'list' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <ActionPill
                label="Yeni alan"
                icon="add"
                onPress={() => setEditor({ view: 'field', row: null })}
              />
              <ActionPill
                label="Yeni bölüm"
                icon="albums-outline"
                tone="neutral"
                onPress={() => setEditor({ view: 'group', key: null })}
              />
              <ActionPill label="Kapat" tone="neutral" onPress={close} />
            </View>
          ) : (
            <ActionPill label="Listeye dön" icon="arrow-back" tone="neutral" onPress={() => setEditor({ view: 'list' })} />
          )}
        </View>
      }
    >
      {editor.view === 'list' ? (
        <View style={{ gap: spacing.md }}>
          <InfoBanner tone="info">
            Katalog canlıdır: eklediğin alan hemen yeni taleplerde ve “eksik bilgi” için yeniden
            açılan taleplerde görünür. Kullanıcının daha önce gönderdiği değerler eski kopyada
            durur, silinmez.
          </InfoBanner>
          <ChipBar
            options={KINDS}
            value={kind}
            onChange={(value) => {
              setKind(value);
              setNotice(null);
            }}
            scroll={false}
          />
          {query.loading && !query.data ? <LoadingBlock label="Katalog yükleniyor…" /> : null}
          {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
          {query.data && !query.data.can_manage ? (
            <InfoBanner tone="warning">
              Catalogu görüntüleyebiliyorsun ama düzenleyemiyorsun (users.info_requests.fields
              gerekir).
            </InfoBanner>
          ) : null}
          {rows.length === 0 && query.data ? (
            <AppText variant="small" color={colors.muted}>
              Bu tür için katalog satırı yok.
            </AppText>
          ) : null}
          {renderRows(rows, query.data, {
            onEdit: (row) => setEditor({ view: 'field', row }),
            onToggle: (row, next) => void toggleEnabled(row, next),
            onDelete: (row) => setEditor({ view: 'confirm', row }),
            canManage: Boolean(query.data?.can_manage),
          })}
          <SectionCard title={`Bölümler (${fmtNumber(groupKeys.length)})`}>
            <View style={{ gap: spacing.sm }}>
              {Object.entries(query.data?.groups ?? {}).map(([key, labels]) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  onPress={() => setEditor({ view: 'group', key })}
                  style={({ pressed }) => [
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingVertical: spacing.xs,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                    },
                    pressed ? { opacity: 0.7 } : null,
                  ]}
                >
                  <Ionicons name="albums-outline" size={18} color={colors.textSecondary} />
                  <AppText variant="body" style={{ flex: 1 }}>
                    {labels.tr || labels.en || infoGroupLabel(key)}
                    <AppText variant="small" color={colors.muted}>
                      {' '}
                      · {key}
                    </AppText>
                  </AppText>
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </Pressable>
              ))}
              {Object.keys(query.data?.groups ?? {}).length === 0 ? (
                <AppText variant="small" color={colors.muted}>
                  Canlı bölüm tanımlanmamış; yerleşik bölümler kullanılıyor.
                </AppText>
              ) : null}
              <ActionPill
                label="Bölüm ekle"
                icon="add"
                tone="neutral"
                disabled={!query.data?.can_manage}
                onPress={() => setEditor({ view: 'group', key: null })}
              />
            </View>
          </SectionCard>
        </View>
      ) : null}

      {editor.view === 'field' ? (
        <FieldForm
          kind={kind}
          row={editor.row}
          groupKeys={groupKeys}
          onSaved={(message) => {
            setEditor({ view: 'list' });
            setNotice(message);
            query.reload();
          }}
          onCancel={() => setEditor({ view: 'list' })}
        />
      ) : null}

      {editor.view === 'group' ? (
        <GroupForm
          data={query.data}
          groupKey={editor.key}
          onSaved={(message) => {
            setEditor({ view: 'list' });
            setNotice(message);
            query.reload();
          }}
          onCancel={() => setEditor({ view: 'list' })}
        />
      ) : null}

      {editor.view === 'confirm' ? (
        <View style={{ gap: spacing.md }}>
          <InfoBanner tone="danger">
            “{infoFieldLabel(editor.row.field)}” ({editor.row.field.key}) kalıcı olarak silinsin mi?
            Aktif bir talepte kullanılıyorsa sunucu silmeyi reddeder; onun yerine kapatman yeterli.
          </InfoBanner>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <ActionPill
              label="Sil"
              icon="trash-outline"
              tone="danger"
              onPress={() => void removeField(editor.row)}
            />
            <ActionPill label="Vazgeç" tone="neutral" onPress={() => setEditor({ view: 'list' })} />
          </View>
          <ActionPill label="Listeye dön" tone="neutral" onPress={() => setEditor({ view: 'list' })} />
        </View>
      ) : null}
    </Sheet>
  );
}

function renderRows(
  rows: InfoFieldRow[],
  data: InfoFieldCatalogData | null,
  handlers: {
    onEdit: (row: InfoFieldRow) => void;
    onToggle: (row: InfoFieldRow, next: boolean) => void;
    onDelete: (row: InfoFieldRow) => void;
    canManage: boolean;
  },
) {
  const groups = new Map<string, InfoFieldRow[]>();
  for (const row of rows) {
    const list = groups.get(row.field.group) ?? [];
    list.push(row);
    groups.set(row.field.group, list);
  }
  const sortOf = (key: string) => data?.groups?.[key]?.sort ?? 900;
  return Array.from(groups.entries())
    .sort((a, b) => sortOf(a[0]) - sortOf(b[0]))
    .map(([group, list]) => (
      <SectionCard key={group} title={`${infoGroupLabel(group)} (${fmtNumber(list.length)})`}>
        <View style={{ gap: spacing.sm }}>
          {list.map((row) => (
            <View key={`${row.kind}-${row.field.key}`} style={{ gap: spacing.xs }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => handlers.onEdit(row)}
                style={({ pressed }) => [
                  { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, opacity: row.enabled ? 1 : 0.55 },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons
                  name={row.enabled ? 'radio-button-on' : 'radio-button-off'}
                  size={18}
                  color={row.enabled ? colors.accent : colors.muted}
                />
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body">
                    {infoFieldLabel(row.field)}
                    {row.field.required ? ' *' : ''}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {row.field.key} · {infoFieldTypeName(row.field.field_type)}
                    {row.overrides_builtin ? ' · built-in üzerine yazıldı' : ''}
                  </AppText>
                </View>
                <StatusBadge label={row.origin === 'live' ? 'canlı' : 'yerleşik'} tone={row.origin === 'live' ? 'accent' : 'neutral'} />
                <Ionicons name="create-outline" size={18} color={colors.muted} />
              </Pressable>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Switch
                  value={row.enabled}
                  disabled={!handlers.canManage}
                  onValueChange={(next) => handlers.onToggle(row, next)}
                  trackColor={{ true: colors.accent }}
                />
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                  {row.enabled ? 'Formda soruluyor' : 'Kapalı (eski beyanlar korunur)'}
                </AppText>
                {row.origin === 'live' && handlers.canManage ? (
                  <ActionPill
                    label="Sil"
                    icon="trash-outline"
                    tone="danger"
                    onPress={() => handlers.onDelete(row)}
                  />
                ) : null}
              </View>
            </View>
          ))}
        </View>
      </SectionCard>
    ));
}

function FieldForm({
  kind,
  row,
  groupKeys,
  onSaved,
  onCancel,
}: {
  kind: string;
  row: InfoFieldRow | null;
  groupKeys: string[];
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<FieldDraft>(() => draftFrom(row, kind));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isType = (type: string) => draft.fieldType === type;

  const patch = (next: Partial<FieldDraft>) => setDraft((prev) => ({ ...prev, ...next }));

  const save = async () => {
    setError(null);
    const key = draft.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!key) {
      setError('Alan anahtarı gerekli (ör. gst_number). Küçük harf, rakam, alt çizgi.');
      return;
    }
    if (!draft.labelTr.trim() || !draft.labelEn.trim()) {
      setError('Türkçe ve İngilizce etiket zorunlu.');
      return;
    }
    const maxLen = draft.maxLength.trim() ? Number(draft.maxLength.trim()) : null;
    if (maxLen !== null && (!Number.isInteger(maxLen) || maxLen < 1 || maxLen > 4000)) {
      setError('Uzunluk 1-4000 arasında tam sayı olmalı.');
      return;
    }
    const sort = draft.sortOrder.trim() ? Number(draft.sortOrder.trim()) : null;
    if (sort !== null && !Number.isFinite(sort)) {
      setError('Sıra numarası sayı olmalı.');
      return;
    }
    setBusy(true);
    try {
      await saveInfoField({
        kind,
        key,
        labelTr: draft.labelTr.trim(),
        labelEn: draft.labelEn.trim(),
        groupKey: draft.groupKey,
        fieldType: draft.fieldType,
        required: draft.required,
        maxLength: maxLen,
        pattern: draft.pattern.trim() || null,
        uppercase: draft.uppercase,
        options: isType('select')
          ? draft.options
              .split(',')
              .map((option) => option.trim())
              .filter(Boolean)
          : [],
        hintTr: draft.hintTr.trim() || null,
        hintEn: draft.hintEn.trim() || null,
        sortOrder: sort,
        enabled: draft.enabled,
      });
      onSaved(
        row
          ? `"${draft.labelTr.trim() || key}" güncellendi; yeni ve yeniden açılan taleplerde geçerli.`
          : `"${draft.labelTr.trim() || key}" kataloğa eklendi; talep açarken ve eksik bilgi isterken seçilebilir.`,
      );
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner tone="info">
        {row?.origin === 'builtin'
          ? 'Bu alan koda gömülü. Buradan kaydettiğinde canlı kopyası built-in tanımı ezer; kapattığında kullanıcı formundan düşer.'
          : 'Canlı alan: kullanıcı formu bu tanımı çizer. Tipi değiştirirsen çekmeçe/alan davranışı anında değişir.'}
      </InfoBanner>
      <Input
        label="Alan anahtarı (küçük harf)"
        value={draft.key}
        onChangeText={(value) => patch({ key: value })}
        editable={row === null}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={64}
        placeholder="ornek_gst_number"
      />
      <Input label="Etiket (Türkçe)" value={draft.labelTr} onChangeText={(value) => patch({ labelTr: value })} maxLength={90} />
      <Input label="Label (English)" value={draft.labelEn} onChangeText={(value) => patch({ labelEn: value })} maxLength={90} />
      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Bölüm
        </AppText>
        <ChipBar
          options={groupKeys.map((key) => ({ value: key, label: infoGroupLabel(key) }))}
          value={draft.groupKey}
          onChange={(value) => patch({ groupKey: value })}
        />
        <Input
          label="veya yeni bölüm anahtarı"
          value={draft.groupKey}
          onChangeText={(value) => patch({ groupKey: value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
          autoCapitalize="none"
          maxLength={32}
          placeholder="tax"
        />
      </View>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Alan tipi
        </AppText>
        <ChipBar options={FIELD_TYPES} value={draft.fieldType} onChange={(value) => patch({ fieldType: value })} />
        <AppText variant="small" color={colors.muted}>
          {isType('image')
            ? 'Görsel: kullanıcı kamera/galeriden yükler; uzunluk alanı en fazla kaç görsel olduğunu belirler (1-6).'
            : isType('bank')
              ? 'Banka: formda ülkeye göre banka çekmecesi açılır; listede yoksa “Diğer” ile serbest yazılır.'
              : isType('country')
                ? 'Ülke: ISO iki harf ülke çekmecesi; banka alanı bu ülkeye göre listelenir.'
                : isType('select')
                  ? 'Seçim: aşağıdaki seçenek listesinden biri seçilir.'
                  : isType('multiline')
                    ? 'Çok satır: adres gibi rahat yazılan geniş editör.'
                    : isType('date')
                      ? 'Tarih: YYYY-MM-DD biçiminde yazılır.'
                      : 'Metin: tek satırlık serbest alan.'}
        </AppText>
      </View>
      {isType('select') ? (
        <Input
          label="Seçenekler (virgülle ayır)"
          value={draft.options}
          onChangeText={(value) => patch({ options: value })}
          placeholder="Bireysel, Kurumsal"
        />
      ) : null}
      <Input
        label={isType('image') ? 'En fazla görsel (1-6)' : 'Uzunluk sınırı (opsiyonel)'}
        value={draft.maxLength}
        onChangeText={(value) => patch({ maxLength: value.replace(/[^0-9]/g, '') })}
        keyboardType="number-pad"
        maxLength={4}
        placeholder={isType('image') ? '3' : '120'}
      />
      {!isType('select') && !isType('country') && !isType('image') ? (
        <Input
          label="Kalıp (regex, opsiyonel)"
          value={draft.pattern}
          onChangeText={(value) => patch({ pattern: value })}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          placeholder={'^@?[A-Za-z][A-Za-z0-9_]{4,31}$'}
        />
      ) : null}
      <Input
        label="İpucu (Türkçe, opsiyonel)"
        value={draft.hintTr}
        onChangeText={(value) => patch({ hintTr: value })}
        multiline
        maxLength={240}
        placeholder="IBAN'ı boşluksuz yaz."
      />
      <Input
        label="Hint (English, optional)"
        value={draft.hintEn}
        onChangeText={(value) => patch({ hintEn: value })}
        maxLength={240}
      />
      <Input
        label="Sıra (opsiyonel)"
        value={draft.sortOrder}
        onChangeText={(value) => patch({ sortOrder: value.replace(/[^0-9-]/g, '') })}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="10"
      />
      <ToggleRow label="Zorunlu alan" value={draft.required} onChange={(value) => patch({ required: value })} />
      <ToggleRow
        label="Büyük harfe çevir (IBAN, vergi no)"
        value={draft.uppercase}
        onChange={(value) => patch({ uppercase: value })}
      />
      <ToggleRow label="Formda açık" value={draft.enabled} onChange={(value) => patch({ enabled: value })} />
      {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <ActionPill label={busy ? 'Kaydediliyor…' : 'Kaydet'} icon="checkmark" disabled={busy} onPress={() => void save()} />
        <ActionPill label="Vazgeç" tone="neutral" disabled={busy} onPress={onCancel} />
      </View>
    </View>
  );
}

function GroupForm({
  data,
  groupKey,
  onSaved,
  onCancel,
}: {
  data: InfoFieldCatalogData | null;
  groupKey: string | null;
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const known = groupKey ? data?.groups?.[groupKey] : undefined;
  const [key, setKey] = useState(groupKey ?? '');
  const [labelTr, setLabelTr] = useState(known?.tr ?? '');
  const [labelEn, setLabelEn] = useState(known?.en ?? '');
  const [sortOrder, setSortOrder] = useState(known?.sort != null ? String(known.sort) : '');
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const clean = key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (clean.length < 2) {
      setError('Bölüm anahtarı en az 2 karakter olmalı (küçük harf, rakam, alt çizgi).');
      return;
    }
    if (!labelTr.trim() || !labelEn.trim()) {
      setError('Türkçe ve İngilizce bölüm adı zorunlu.');
      return;
    }
    const sort = sortOrder.trim() ? Number(sortOrder.trim()) : null;
    setBusy(true);
    try {
      await saveInfoGroup({
        groupKey: clean,
        labelTr: labelTr.trim(),
        labelEn: labelEn.trim(),
        sortOrder: sort,
        enabled,
      });
      onSaved(`Bölüm “${labelTr.trim()}” kaydedildi; form başlıkları anında güncellenir.`);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner tone="info">
        Bölümler formda başlık olarak görünür (Kimlik, İletişim ve Adres, Belgeler / Görseller…).
        Yeni bir anahtar yazarsan talebin alanında o bölüm kullanılır.
      </InfoBanner>
      <Input
        label="Bölüm anahtarı"
        value={key}
        onChangeText={(value) => setKey(value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
        editable={groupKey === null}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={32}
        placeholder="tax"
      />
      <Input label="Ad (Türkçe)" value={labelTr} onChangeText={setLabelTr} maxLength={90} placeholder="Vergi Bilgileri" />
      <Input label="Name (English)" value={labelEn} onChangeText={setLabelEn} maxLength={90} placeholder="Tax details" />
      <Input
        label="Sıra (küçük önce)"
        value={sortOrder}
        onChangeText={(value) => setSortOrder(value.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="40"
      />
      <ToggleRow label="Bölüm görünür" value={enabled} onChange={setEnabled} />
      {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <ActionPill label={busy ? 'Kaydediliyor…' : 'Kaydet'} icon="checkmark" disabled={busy} onPress={() => void save()} />
        <ActionPill label="Vazgeç" tone="neutral" disabled={busy} onPress={onCancel} />
      </View>
    </View>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minHeight: 44,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
      }}
    >
      <AppText variant="body" style={{ flex: 1 }}>
        {label}
      </AppText>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.accent }} />
    </Pressable>
  );
}
