import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { fmtDateTime } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
} from '@/features/admin/ui';
import {
  fetchAdminCallEffectsCatalog,
  removeAdminCallEffect,
  saveAdminCallEffect,
} from '@/features/calls/adminCallEffects';
import { refreshCallEffectCatalog } from '@/features/calls/callEffectCatalogStore';
import {
  BUILTIN_CALL_EFFECTS,
  CALL_EFFECT_CATEGORIES,
  CALL_EFFECT_ID_PATTERN,
  CALL_EFFECT_SPEC_DEFAULT,
  mergeCallEffectCatalog,
  normalizeCallEffectSpec,
  paletteFromSpec,
  resolveCallEffectLabel,
  type CallEffectCategory,
  type CallEffectCatalogItem,
  type CallEffectCatalogPayload,
  type CallEffectPreset,
  type CallEffectSpec,
} from '@/features/calls/effectCatalog';
import { useI18n } from '@/i18n';

const CATEGORY_LABELS: Record<CallEffectCategory, string> = {
  warm: 'Sıcak',
  cool: 'Soğuk',
  vivid: 'Canlı',
  mono: 'Siyah-beyaz',
  retro: 'Retro',
  creative: 'Yaratıcı',
};

const SPEC_FIELDS: readonly {
  key: keyof CallEffectSpec;
  label: string;
  hint: string;
}[] = [
  { key: 'yScale', label: 'Parlaklık çarpanı (Y)', hint: '-2.5 … 3' },
  { key: 'yOffset', label: 'Parlaklık ofseti (Y)', hint: '-255 … 255' },
  { key: 'uScale', label: 'Mavi-sarı çarpanı (U)', hint: '-2.5 … 3' },
  { key: 'uOffset', label: 'Mavi-sarı ofseti (U)', hint: '-255 … 255' },
  { key: 'vScale', label: 'Kırmızı-yeşil çarpanı (V)', hint: '-2.5 … 3' },
  { key: 'vOffset', label: 'Kırmızı-yeşil ofseti (V)', hint: '-255 … 255' },
  { key: 'gamma', label: 'Gama', hint: '0.3 … 3' },
  { key: 'solarize', label: 'Solarize eşiği', hint: '0 kapalı, 1 … 255' },
  { key: 'posterize', label: 'Posterize basamak', hint: '0 kapalı, 2 … 16' },
];

type SpecTextField = Record<keyof CallEffectSpec, string>;

interface EditorState {
  mode: 'new' | 'edit';
  originalId: string | null;
  id: string;
  idTouched: boolean;
  labelTr: string;
  labelEn: string;
  category: CallEffectCategory;
  spec: SpecTextField;
  isNew: boolean;
}

interface AdminEffectRow {
  id: string;
  preset: CallEffectPreset;
  hidden: boolean;
  builtin: boolean;
  stored: CallEffectCatalogItem | undefined;
}

function specToText(spec: CallEffectSpec): SpecTextField {
  return {
    yScale: String(spec.yScale),
    yOffset: String(spec.yOffset),
    uScale: String(spec.uScale),
    uOffset: String(spec.uOffset),
    vScale: String(spec.vScale),
    vOffset: String(spec.vOffset),
    gamma: String(spec.gamma),
    solarize: String(spec.solarize),
    posterize: String(spec.posterize),
  };
}

function textToSpec(text: SpecTextField): CallEffectSpec | null {
  const raw: Record<string, number> = {};
  for (const field of SPEC_FIELDS) {
    const value = text[field.key].trim().replace(',', '.');
    if (!value) return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return null;
    raw[field.key] = parsed;
  }
  return normalizeCallEffectSpec(raw);
}

function slugify(value: string): string {
  const map: Record<string, string> = {
    ı: 'i',
    İ: 'i',
    ş: 's',
    Ş: 's',
    ğ: 'g',
    Ğ: 'g',
    ü: 'u',
    Ü: 'u',
    ö: 'o',
    Ö: 'o',
    ç: 'c',
    Ç: 'c',
  };
  const ascii = value
    .split('')
    .map((char) => map[char] ?? char)
    .join('')
    .toLowerCase();
  let slug = ascii.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!slug) return '';
  if (!/^[a-z]/.test(slug)) slug = `fx_${slug}`;
  return slug.slice(0, 32);
}

const DEFAULT_NEW_SPEC: CallEffectSpec = {
  ...CALL_EFFECT_SPEC_DEFAULT,
  yScale: 1.05,
  yOffset: 4,
  uScale: 1.08,
  uOffset: -4,
  vScale: 1.12,
  vOffset: 8,
};

export default function AdminCallEffectsScreen() {
  const { has } = useAdmin();
  const { t } = useI18n();
  const canManage = has('settings.manage');

  const loader = useCallback(() => fetchAdminCallEffectsCatalog(), []);
  const query = useAdminQuery(loader, canManage);
  const [local, setLocal] = useState<CallEffectCatalogPayload | null>(null);
  const stored =
    local && (!query.data || local.version >= query.data.version) ? local : query.data;

  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const storedById = useMemo(() => {
    const map = new Map<string, CallEffectCatalogItem>();
    for (const item of stored?.effects ?? []) map.set(item.id, item);
    return map;
  }, [stored]);

  const rows = useMemo<AdminEffectRow[]>(() => {
    const merged = mergeCallEffectCatalog(stored?.effects);
    const list: AdminEffectRow[] = [];
    for (const preset of merged) {
      if (preset.id === 'none') continue;
      list.push({
        id: preset.id,
        preset,
        hidden: false,
        builtin: preset.builtin,
        stored: storedById.get(preset.id),
      });
    }
    for (const item of stored?.effects ?? []) {
      if (item.id === 'none' || list.some((row) => row.id === item.id)) continue;
      if (!item.hidden) continue;
      const builtin = BUILTIN_CALL_EFFECTS.find((preset) => preset.id === item.id);
      const preset: CallEffectPreset = builtin ?? {
        id: item.id,
        category: 'creative',
        swatch: '#8A8A8A',
        preview: ['#5B6B7A', '#2A3540'],
        spec: CALL_EFFECT_SPEC_DEFAULT,
        builtin: false,
      };
      list.push({
        id: item.id,
        preset,
        hidden: true,
        builtin: Boolean(builtin),
        stored: item,
      });
    }
    return list;
  }, [stored, storedById]);

  const filteredRows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('tr-TR');
    if (!needle) return rows;
    return rows.filter((row) => {
      const label = resolveCallEffectLabel(row.preset, 'tr', t);
      return (
        row.id.toLocaleLowerCase('tr-TR').includes(needle) ||
        label.toLocaleLowerCase('tr-TR').includes(needle)
      );
    });
  }, [rows, search, t]);

  const visibleCount = rows.filter((row) => !row.hidden).length;
  const customCount = rows.filter((row) => !row.builtin && !row.hidden).length;
  const hiddenCount = rows.filter((row) => row.hidden).length;

  const editorSpec = useMemo(
    () => (editor ? textToSpec(editor.spec) : null),
    [editor]
  );
  const editorPalette = useMemo(
    () => (editorSpec ? paletteFromSpec(editorSpec) : null),
    [editorSpec]
  );

  const openNew = useCallback(() => {
    setNotice(null);
    setActionError(null);
    setEditor({
      mode: 'new',
      originalId: null,
      id: '',
      idTouched: false,
      labelTr: '',
      labelEn: '',
      category: 'warm',
      spec: specToText(DEFAULT_NEW_SPEC),
      isNew: true,
    });
  }, []);

  const openEdit = useCallback(
    (row: AdminEffectRow) => {
      setNotice(null);
      setActionError(null);
      const labels = row.preset.labels;
      const labelTr =
        labels?.tr ?? (row.builtin ? resolveCallEffectLabel(row.preset, 'tr', t) : row.preset.label ?? '');
      const labelEn = labels?.en ?? (row.builtin ? resolveCallEffectLabel(row.preset, 'en', t) : row.preset.label ?? '');
      setEditor({
        mode: 'edit',
        originalId: row.id,
        id: row.id,
        idTouched: true,
        labelTr,
        labelEn,
        category: row.preset.category,
        spec: specToText(row.preset.spec),
        isNew: Boolean(row.preset.isNew),
      });
    },
    [t]
  );

  const openClone = useCallback(
    (row: AdminEffectRow) => {
      setNotice(null);
      setActionError(null);
      const labelTr = resolveCallEffectLabel(row.preset, 'tr', t);
      const labelEn = resolveCallEffectLabel(row.preset, 'en', t);
      let nextId = `${row.id.slice(0, 26)}_copy`;
      let counter = 2;
      while (
        BUILTIN_CALL_EFFECTS.some((preset) => preset.id === nextId) ||
        rows.some((item) => item.id === nextId)
      ) {
        nextId = `${row.id.slice(0, 24)}_${counter}`;
        counter += 1;
      }
      setEditor({
        mode: 'new',
        originalId: null,
        id: nextId,
        idTouched: true,
        labelTr: `${labelTr} Kopya`,
        labelEn: `${labelEn} Copy`,
        category: row.preset.category,
        spec: specToText(row.preset.spec),
        isNew: true,
      });
    },
    [rows, t]
  );

  const closeEditor = useCallback(() => {
    setEditor(null);
    setActionError(null);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function afterPublish(
    result: CallEffectCatalogPayload,
    message: string
  ): Promise<void> {
    setLocal(result);
    setNotice(message);
    // Yöneticinin kendi cihazındaki ayarlar/galeri de anında yeni sürümü alsın.
    void refreshCallEffectCatalog(true);
  }

  async function saveEditor() {
    if (!editor || busyId) return;
    setNotice(null);
    setActionError(null);
    const id = editor.id.trim().toLowerCase();
    if (!CALL_EFFECT_ID_PATTERN.test(id) || id === 'none') {
      setActionError('Geçerli bir efekt ID girin (küçük harf, rakam, _ veya -; en fazla 32 karakter).');
      return;
    }
    if (editor.mode === 'new' && BUILTIN_CALL_EFFECTS.some((preset) => preset.id === id)) {
      setActionError('Bu ID yerleşik bir efekte ait. Düzenlemek için listeden seçin veya başka bir ID girin.');
      return;
    }
    if (editor.mode === 'new' && rows.some((row) => row.id === id)) {
      setActionError('Bu ID zaten kullanılıyor. Var olan efekti listeden düzenleyebilirsiniz.');
      return;
    }
    const labelTr = editor.labelTr.trim();
    const labelEn = editor.labelEn.trim();
    if (!labelTr && !labelEn) {
      setActionError('En az bir ad girin (Türkçe veya İngilizce).');
      return;
    }
    const spec = textToSpec(editor.spec);
    if (!spec) {
      setActionError('Görünüm ayarlarının tümü geçerli sayı olmalı.');
      return;
    }
    const labels: Record<string, string> = {};
    if (labelTr) labels.tr = labelTr;
    if (labelEn) labels.en = labelEn;
    const payload: CallEffectCatalogItem = {
      id,
      category: editor.category,
      labels,
      spec,
      ...(editor.isNew ? { isNew: true } : {}),
    };
    setBusyId(id);
    try {
      const result = await saveAdminCallEffect(payload);
      await afterPublish(
        result,
        `"${labelTr || labelEn}" kaydedildi ve canlıya yayınlandı (sürüm ${result.version}). Galeri ve görüşme odaları yeni efekti otomatik alacak.`
      );
      setEditor(null);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Efekt kaydedilemedi.');
    } finally {
      setBusyId(null);
    }
  }

  function confirmHide(row: AdminEffectRow) {
    Alert.alert(
      'Efekt yayından kaldırılsın mı?',
      `"${resolveCallEffectLabel(row.preset, 'tr', t)}" galeriden ve görüşme kaydırma listesinden kaldırılacak. Bu işlem tüm kullanıcılara anında yansır.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Yayından kaldır',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (busyId) return;
              setBusyId(row.id);
              setNotice(null);
              setActionError(null);
              try {
                const result = await saveAdminCallEffect({ id: row.id, hidden: true });
                await afterPublish(
                  result,
                  `"${resolveCallEffectLabel(row.preset, 'tr', t)}" yayından kaldırıldı (sürüm ${result.version}).`
                );
              } catch (caught) {
                setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
              } finally {
                setBusyId(null);
              }
            })();
          },
        },
      ]
    );
  }

  function confirmRemove(row: AdminEffectRow) {
    const title = row.hidden
      ? row.builtin
        ? 'Efekt geri açılsın mı?'
        : 'Kayıt kaldırılsın mı?'
      : row.builtin
        ? 'Özel ayarlar sıfırlansın mı?'
        : 'Efekt silinsin mi?';
    const message = row.hidden
      ? row.builtin
        ? `"${resolveCallEffectLabel(row.preset, 'tr', t)}" yerleşik haliyle yeniden yayına alınacak.`
        : 'Bu gizli kayıt katalogdan kaldırılacak.'
      : row.builtin
        ? `"${resolveCallEffectLabel(row.preset, 'tr', t)}" için kaydedilen özel ayarlar silinip yerleşik hale dönecek.`
        : `"${resolveCallEffectLabel(row.preset, 'tr', t)}" canlı katalogdan kalıcı olarak silinecek.`;
    Alert.alert(title, message, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: row.hidden && row.builtin ? 'Geri aç' : 'Sil',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            if (busyId) return;
            setBusyId(row.id);
            setNotice(null);
            setActionError(null);
            try {
              const result = await removeAdminCallEffect(row.id);
              const label = resolveCallEffectLabel(row.preset, 'tr', t);
              await afterPublish(
                result,
                row.hidden && row.builtin
                  ? `"${label}" yeniden yayında (sürüm ${result.version}).`
                  : `"${label}" katalog kaydı kaldırıldı (sürüm ${result.version}).`
              );
            } catch (caught) {
              setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
            } finally {
              setBusyId(null);
            }
          })();
        },
      },
    ]);
  }

  function updateEditorId(value: string) {
    setEditor((previous) =>
      previous ? { ...previous, id: value, idTouched: true } : previous
    );
  }

  function updateLabel(field: 'labelTr' | 'labelEn', value: string) {
    setEditor((previous) => {
      if (!previous) return previous;
      if (previous.mode !== 'new' || previous.idTouched) {
        return { ...previous, [field]: value };
      }
      return { ...previous, [field]: value, id: slugify(value) };
    });
  }

  function updateSpecField(key: keyof CallEffectSpec, value: string) {
    setEditor((previous) =>
      previous ? { ...previous, spec: { ...previous.spec, [key]: value } } : previous
    );
  }

  function refresh() {
    setLocal(null);
    setNotice(null);
    setActionError(null);
    query.reload();
  }

  if (!canManage) {
    return (
      <AdminPage>
        <AdminHeader title="Görüşme Efektleri" subtitle="Canlı efekt kataloğu yönetimi" />
        <InfoBanner tone="warning">
          Efektleri görüntülemek ve yayınlamak için settings.manage yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminHeader
        title="Görüşme Efektleri"
        subtitle="Yeni efekt ekleyin; canlıya yayınlanır ve görüşme odalarına otomatik eklenir"
      />
      {query.loading && !stored ? (
        <LoadingBlock label="Canlı efekt kataloğu yükleniyor…" />
      ) : query.error && !stored ? (
        <ErrorBlock message={query.error} onRetry={refresh} />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          <InfoBanner>
            Kaydettiğiniz efekt anında canlı kataloğa yazılır. Uygulamadaki galeri, kamera
            önizlemesi ve görüşme içi efekt kaydırma listesi uygulama güncellemesi olmadan
            birkaç saniye içinde yeni efekti alır.
          </InfoBanner>

          {notice ? <InfoBanner>{notice}</InfoBanner> : null}
          {actionError ? (
            <InfoBanner tone="danger">{actionError}</InfoBanner>
          ) : null}

          <SectionCard
            title="Canlı Yayın Durumu"
            subtitle={`Katalog sürümü ${stored?.version ?? 0}`}
            right={
              <ActionPill
                label="Yenile"
                icon="refresh-outline"
                tone="neutral"
                disabled={query.loading}
                onPress={refresh}
              />
            }
          >
            <KeyValueList
              rows={[
                { label: 'Sürüm', value: String(stored?.version ?? 0) },
                { label: 'Son güncelleme', value: fmtDateTime(stored?.updatedAt) },
                { label: 'Yayındaki efekt', value: String(visibleCount) },
                { label: 'Canlı özel efekt', value: String(customCount) },
                { label: 'Gizli / kaldırılmış', value: String(hiddenCount) },
              ]}
            />
          </SectionCard>

          {editor ? (
            <SectionCard
              title={editor.mode === 'new' ? 'Yeni efekt' : 'Efekti düzenle'}
              subtitle="Kaydet dediğinizde katalog sürümü artar ve değişiklik tüm görüşmelere yayınlanır."
              right={
                <ActionPill label="Kapat" icon="close" tone="neutral" onPress={closeEditor} />
              }
            >
              <View style={styles.editorPreviewRow}>
                <LinearGradient
                  colors={
                    editorPalette
                      ? [editorPalette.preview[0], editorPalette.preview[1]]
                      : [colors.surfaceStrong, colors.border]
                  }
                  start={{ x: 0.15, y: 0 }}
                  end={{ x: 0.85, y: 1 }}
                  style={styles.editorPreview}
                >
                  <View
                    style={[
                      styles.editorSwatch,
                      { backgroundColor: editorPalette?.swatch ?? colors.muted },
                    ]}
                  />
                </LinearGradient>
                <View style={styles.editorPreviewText}>
                  <AppText variant="body" numberOfLines={1}>
                    {editor.labelTr.trim() || editor.labelEn.trim() || 'Yeni efekt'}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {editor.id || 'id_bekleniyor'} · {CATEGORY_LABELS[editor.category]}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    Renk önizlemesi görünüm ayarlarından canlı hesaplanır.
                  </AppText>
                </View>
              </View>

              <Input
                label="Efekt ID (benzersiz, küçük harf)"
                value={editor.id}
                onChangeText={updateEditorId}
                placeholder="ornek: dreamy_pink"
                autoCapitalize="none"
                autoCorrect={false}
                editable={editor.mode === 'new'}
                style={editor.mode === 'edit' ? styles.inputDisabled : undefined}
              />

              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Input
                    label="Türkçe ad"
                    value={editor.labelTr}
                    onChangeText={(value) => updateLabel('labelTr', value)}
                    placeholder="Örn. Hayal Pembesi"
                    maxLength={80}
                  />
                </View>
                <View style={styles.col}>
                  <Input
                    label="İngilizce ad"
                    value={editor.labelEn}
                    onChangeText={(value) => updateLabel('labelEn', value)}
                    placeholder="e.g. Dreamy Pink"
                    maxLength={80}
                  />
                </View>
              </View>

              <View style={styles.block}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Kategori
                </AppText>
                <View style={styles.chipWrap}>
                  {CALL_EFFECT_CATEGORIES.map((item) => {
                    const active = editor.category === item;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() =>
                          setEditor((previous) =>
                            previous ? { ...previous, category: item } : previous
                          )
                        }
                        style={[styles.chip, active ? styles.chipActive : null]}
                      >
                        <AppText
                          variant="caption"
                          color={active ? colors.onPrimary : colors.textSecondary}
                        >
                          {CATEGORY_LABELS[item]}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.block}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Görünüm ayarları (yerleşik efektlerden kopyalayıp ince ayar yapabilirsiniz)
                </AppText>
                <View style={styles.specGrid}>
                  {SPEC_FIELDS.map((field) => (
                    <View key={field.key} style={styles.specCell}>
                      <Input
                        label={`${field.label} (${field.hint})`}
                        value={editor.spec[field.key]}
                        onChangeText={(value) => updateSpecField(field.key, value)}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="numbers-and-punctuation"
                      />
                    </View>
                  ))}
                </View>
              </View>

              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: editor.isNew }}
                onPress={() =>
                  setEditor((previous) =>
                    previous ? { ...previous, isNew: !previous.isNew } : previous
                  )
                }
                style={styles.toggleRow}
              >
                <Switch
                  value={editor.isNew}
                  pointerEvents="none"
                  trackColor={{ false: colors.border, true: colors.accent }}
                  thumbColor={colors.onPrimary}
                />
                <View style={styles.toggleText}>
                  <AppText variant="caption">Yeni rozeti göster</AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    Galeride bu efektin üzerinde Yeni etiketi görünür.
                  </AppText>
                </View>
              </Pressable>

              <View style={styles.editorActions}>
                <Button
                  label={editor.mode === 'new' ? 'Canlıya yayınla' : 'Değişikliği yayınla'}
                  onPress={() => void saveEditor()}
                  loading={busyId === editor.id.trim().toLowerCase()}
                  disabled={busyId !== null}
                  style={styles.actionButton}
                />
                <Button
                  label="Vazgeç"
                  variant="secondary"
                  onPress={closeEditor}
                  disabled={busyId !== null}
                  style={styles.actionButton}
                />
              </View>
            </SectionCard>
          ) : null}

          <View style={styles.listHeader}>
            <View style={styles.listTitleRow}>
              <View style={styles.listTitleText}>
                <AppText variant="heading">Efektler</AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {filteredRows.length}/{rows.length}
                </AppText>
              </View>
              <ActionPill label="Yeni efekt" icon="add" onPress={openNew} />
            </View>
            <Input
              value={search}
              onChangeText={setSearch}
              placeholder="Efekt adı veya ID ara"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {filteredRows.length === 0 ? (
            <EmptyBlock
              title="Eşleşen efekt yok"
              hint={rows.length === 0 ? 'Yeni efekt ekleyerek başlayın.' : 'Aramayı temizleyip tekrar deneyin.'}
            />
          ) : (
            <View style={styles.list}>
              {filteredRows.map((row) => {
                const label = resolveCallEffectLabel(row.preset, 'tr', t);
                const busy = busyId === row.id;
                return (
                  <View key={row.id} style={[styles.row, row.hidden ? styles.rowHidden : null]}>
                    <LinearGradient
                      colors={[row.preset.preview[0], row.preset.preview[1]]}
                      start={{ x: 0.15, y: 0 }}
                      end={{ x: 0.85, y: 1 }}
                      style={styles.rowPreview}
                    >
                      {row.hidden ? (
                        <Ionicons name="eye-off-outline" size={16} color={colors.lobbyText} />
                      ) : null}
                    </LinearGradient>
                    <View style={styles.rowBody}>
                      <View style={styles.rowTitleRow}>
                        <AppText variant="body" numberOfLines={1} style={styles.rowTitle}>
                          {label}
                        </AppText>
                        {row.preset.isNew ? (
                          <View style={styles.newTag}>
                            <AppText variant="small" color={colors.onPrimary}>
                              Yeni
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                        {row.id} · {CATEGORY_LABELS[row.preset.category]} ·{' '}
                        {row.builtin ? 'Yerleşik' : 'Canlı özel'}
                        {row.hidden ? ' · Yayında değil' : ''}
                      </AppText>
                      <View style={styles.rowActions}>
                        {!row.hidden ? (
                          <>
                            <ActionPill
                              label="Düzenle"
                              icon="create-outline"
                              disabled={busyId !== null}
                              onPress={() => openEdit(row)}
                            />
                            <ActionPill
                              label="Klonla"
                              icon="copy-outline"
                              tone="neutral"
                              disabled={busyId !== null}
                              onPress={() => openClone(row)}
                            />
                            {row.builtin ? (
                              <ActionPill
                                label="Gizle"
                                icon="eye-off-outline"
                                tone="danger"
                                disabled={busyId !== null}
                                onPress={() => confirmHide(row)}
                              />
                            ) : (
                              <ActionPill
                                label="Sil"
                                icon="trash-outline"
                                tone="danger"
                                disabled={busyId !== null}
                                onPress={() => confirmRemove(row)}
                              />
                            )}
                          </>
                        ) : (
                          <ActionPill
                            label={row.builtin ? 'Geri aç' : 'Kaldır'}
                            icon={row.builtin ? 'refresh-outline' : 'trash-outline'}
                            tone={row.builtin ? 'accent' : 'danger'}
                            disabled={busyId !== null}
                            onPress={() => confirmRemove(row)}
                          />
                        )}
                        {busy ? (
                          <AppText variant="small" color={colors.textSecondary}>
                            Kaydediliyor…
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          <View style={styles.footerSpace} />
        </ScrollView>
      )}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  editorPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  editorPreview: {
    width: 92,
    height: 68,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  editorSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  editorPreviewText: {
    flex: 1,
    gap: 2,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  col: {
    flex: 1,
  },
  block: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  specGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  specCell: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 140,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  editorActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
  inputDisabled: {
    opacity: 0.65,
  },
  listHeader: {
    gap: spacing.sm,
  },
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  listTitleText: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rowHidden: {
    opacity: 0.72,
  },
  rowPreview: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBody: {
    flex: 1,
    gap: spacing.xs,
  },
  rowTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowTitle: {
    flex: 1,
    fontWeight: '700',
  },
  newTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  footerSpace: {
    height: spacing.xl,
  },
});
