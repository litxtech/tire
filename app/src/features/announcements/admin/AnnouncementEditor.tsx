import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage } from '@/features/admin/api';
import { openCampaignWebSheet } from '@/features/campaigns';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  SegmentedControl,
  TabsBar,
} from '@/features/admin/ui';
import { APP_LANGUAGES } from '@/i18n/languages';
import type {
  AnnouncementBlock,
  AnnouncementCategory,
  AnnouncementPresentation,
  AnnouncementUrgency,
} from '../types';
import type {
  AdminAnnouncementRecord,
  AdminSettingsRow,
  AdminStatusResult,
  AnnouncementAudience,
  AnnouncementStatus,
  ChipDraft,
  ChipGaps,
  LocaleCoverage,
  MediaDraft,
  PublishCheck,
} from '../adminApi';
import {
  ANNOUNCEMENT_STATUSES,
  CATEGORY_OPTIONS,
  STATUS_LABELS,
  URGENCY_OPTIONS,
  chipsToDraft,
  emptyAudience,
  getAnnouncementRecord,
  getAnnouncementSettings,
  hasAudienceFilter,
  isValidCode,
  newAnnouncementCode,
  saveAnnouncement,
  saveTranslation,
  setAnnouncementStatus,
  setChips as writeChips,
  setMedia as writeMedia,
  tokensOfBlocks,
  validateAnnouncement,
} from '../adminApi';
import { isSafeAppRoute } from '../targets';
import { useReducedMotion } from '../useReducedMotion';
import { BlocksEditor } from './BlocksEditor';
import { ChipPanel } from './ChipPanel';
import type { ChipTokenOption } from './BlocksEditor';
import { GapNotice, PublishCheckList, WarningList } from './PublishChecks';
import { MediaPanel } from './MediaPanel';
import { PreviewPanel, fromRecord } from './PreviewPanel';
import { AudiencePanel } from './AudiencePanel';
import { TranslationPanel } from './TranslationPanel';
import type { TranslationDraft } from './TranslationPanel';
import { StatsPanel } from './StatsPanel';
import { toPresentation } from './presentation';
import { Field, NumberRow, RowActions, TextRow, ToggleRow } from './fields';
import { ThemePanel, accentProblem } from './ThemePanel';
import { WizardScroll } from './WizardScroll';

/**
 * 6. bölüm — yedi adımlı duyuru sihirbazı (temel bilgi → diller → medya →
 * butonlar → kitle → yayın → önizleme).
 *
 * Her adım kendi RPC'sini yazar; taslak sunucuda durur, yarım bırakılan çalışma
 * kaybolmaz. 2–4. adımlar duyuru kimliği gerektirdiği için 1. adım kaydedilene
 * kadar kilitlidir. Yayın kapısı HİÇ burada hesaplanmaz: kontrolleri sunucu
 * döndürür (admin_validate_app_announcement), panel yalnızca gösterir.
 */

const STEPS = [
  { key: 'basic', label: 'Temel bilgi' },
  { key: 'languages', label: 'Diller' },
  { key: 'media', label: 'Medya' },
  { key: 'chips', label: 'Butonlar' },
  { key: 'audience', label: 'Kitle' },
  { key: 'publish', label: 'Yayın' },
  { key: 'preview', label: 'Önizleme' },
] as const;

type StepKey = (typeof STEPS)[number]['key'];

interface Draft {
  code: string;
  category: AnnouncementCategory;
  urgency: AnnouncementUrgency;
  weight: number;
  source_locale: string;
  title: string;
  excerpt: string;
  blocks: AnnouncementBlock[];
  cover_url: string;
  cover_kind: string;
  video_url: string;
  show_in_banner: boolean;
  show_in_center: boolean;
  push_enabled: boolean;
  audience: AnnouncementAudience;
  /** FAZ 6: null = platform ayarındaki paleti/rengi/simgeyi devral. */
  banner_theme: string | null;
  banner_accent: string | null;
  banner_icon: string | null;
}

function newDraft(sourceLocale: string, pushDefault: boolean): Draft {
  return {
    code: newAnnouncementCode('duyuru'),
    category: 'general',
    urgency: 'normal',
    weight: 100,
    source_locale: sourceLocale,
    title: '',
    excerpt: '',
    blocks: [{ type: 'paragraph', text: '' }],
    cover_url: '',
    cover_kind: '',
    video_url: '',
    show_in_banner: true,
    show_in_center: true,
    push_enabled: pushDefault,
    audience: emptyAudience(),
    banner_theme: null,
    banner_accent: null,
    banner_icon: null,
  };
}

function draftFromRecord(record: AdminAnnouncementRecord): Draft {
  return {
    code: record.code,
    category: record.category,
    urgency: record.urgency,
    weight: record.weight,
    source_locale: record.source_locale,
    title: record.title,
    excerpt: record.excerpt ?? '',
    blocks: record.blocks ?? [],
    cover_url: record.cover_url ?? '',
    cover_kind: record.cover_kind ?? '',
    video_url: record.video_url ?? '',
    show_in_banner: record.show_in_banner,
    show_in_center: record.show_in_center,
    push_enabled: record.push_enabled,
    audience: { ...emptyAudience(), ...(record.audience ?? {}) },
    banner_theme: record.banner_theme ?? null,
    banner_accent: record.banner_accent ?? null,
    banner_icon: record.banner_icon ?? null,
  };
}

/** ISO → `YYYY-AA-GG SS:DD` (yerel). Sunucu timestamptz aldığı için zona çevrilir. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Kullanıcının yazdığı metin → ISO; tanınmazsa null (kaydetme engellenir). */
function fromLocalInput(value: string): string | null {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5])
  );
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function shiftLabel(hours: number): string {
  if (hours === 0) return 'şimdi';
  if (hours < 24) return `+${hours} sa`;
  return `+${Math.round(hours / 24)} gün`;
}

const QUICK_STARTS = [0, 1, 6, 24, 72, 168];

export function AnnouncementEditor({ announcementId }: { announcementId: string }) {
  const appRouter = useRouter();
  const isNew = announcementId === 'new';
  const reduced = useReducedMotion();

  const [record, setRecord] = useState<AdminAnnouncementRecord | null>(null);
  const [draft, setDraft] = useState<Draft>(() => newDraft('tr', false));
  const [chips, setChips] = useState<ChipDraft[]>([]);
  const [media, setMedia] = useState<MediaDraft[]>([]);
  const [coverage, setCoverage] = useState<Record<string, LocaleCoverage>>({});
  const [checks, setChecks] = useState<PublishCheck[]>([]);
  const [blocking, setBlocking] = useState(0);
  const [gaps, setGaps] = useState<ChipGaps | null>(null);
  const [warnings, setWarnings] = useState<{ key: string; items?: unknown }[]>([]);
  const [settings, setSettings] = useState<AdminSettingsRow | null>(null);
  const [step, setStep] = useState<StepKey>('basic');
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusSheet, setStatusSheet] = useState<{ status: AnnouncementStatus } | null>(null);
  const [reason, setReason] = useState('');
  const [result, setResult] = useState<AdminStatusResult | null>(null);
  // Zamanlar KABA metin olarak tutulur: ISO’ya çevirme kaydetme anında denenir,
  // böylece yarım yazılmış “2026-12-24 0” gibi bir değer kaydı bozmaz.
  const [startText, setStartText] = useState(() => toLocalInput(new Date().toISOString()));
  const [endText, setEndText] = useState('');
  const [view, setView] = useState<'wizard' | 'stats'>('wizard');
  const runId = useRef(0);

  const applyRecord = useCallback((next: AdminAnnouncementRecord) => {
    setRecord(next);
    setDraft(draftFromRecord(next));
    setChips(chipsToDraft(next));
    setMedia(
      next.media.map((row) => ({
        kind: row.kind,
        url: row.url,
        poster_url: row.poster_url,
        alt: row.alt,
      }))
    );
    setCoverage(next.coverage ?? {});
    setChecks(next.checks ?? []);
    setBlocking(next.blocking ?? 0);
    setGaps(next.gaps ?? null);
    setWarnings([]);
    setStartText(toLocalInput(next.starts_at));
    setEndText(next.ends_at ? toLocalInput(next.ends_at) : '');
  }, []);

  /**
   * Yükleme zinciri useAdminQuery ile aynı biçimde kurulur: setState yalnızca
   * promise geri çağrısında çalışır, effect gövdesinde değil (react-hooks
   * saflık kuralları) ve runId ile bayat yanıtlar atılır — kayıt değişince
   * (new → gerçek id) eski yanıt yenisinin üstüne yazamaz.
   */
  const load = useCallback(() => {
    const run = runId.current + 1;
    runId.current = run;
    const stale = () => runId.current !== run;
    getAnnouncementSettings()
      .catch(() => null)
      .then(async (nextSettings) => {
        if (stale()) return;
        setSettings(nextSettings);
        if (isNew) {
          setDraft((prev) => ({ ...prev, push_enabled: nextSettings?.push_default_enabled ?? false }));
          setLoading(false);
          return;
        }
        const next = await getAnnouncementRecord(announcementId);
        if (stale()) return;
        applyRecord(next);
        setLoading(false);
      })
      .catch((caught) => {
        if (stale()) return;
        setError(adminErrorMessage(caught));
        setLoading(false);
      });
  }, [announcementId, applyRecord, isNew]);

  useEffect(() => {
    load();
    return () => {
      runId.current += 1;
    };
  }, [load]);

  const locales = useMemo(
    () => (Object.keys(coverage).length ? Object.keys(coverage) : [...APP_LANGUAGES]),
    [coverage]
  );

  /** Metinlerde fiilen bulunan token'lar: çip “kullanılmıyor” uyarısının temeli. */
  const textTokens = useMemo(() => {
    const found = new Set<string>(tokensOfBlocks(draft.blocks));
    for (const row of Object.values(coverage)) for (const token of row.tokens ?? []) found.add(token);
    return [...found].sort();
  }, [coverage, draft.blocks]);

  const chipOptions: ChipTokenOption[] = useMemo(
    () =>
      chips.map((chip) => ({
        token: chip.token,
        label: chip.labels[draft.source_locale] ?? Object.values(chip.labels)[0] ?? '',
        kind: chip.kind,
      })),
    [chips, draft.source_locale]
  );

  const reload = useCallback(
    async (id: string) => {
      const next = await getAnnouncementRecord(id);
      applyRecord(next);
      return next;
    },
    [applyRecord]
  );

  const saveBasic = async () => {
    if (!record && !isValidCode(draft.code)) {
      setError('Kod geçersiz: “ann-” ile başla, 3–42 karakter, yalnızca küçük harf, rakam, - ve _.');
      return;
    }
    const startsAt = fromLocalInput(startText) ?? (record ? record.starts_at : null);
    if (!startsAt) {
      setError('Başlangıç “YYYY-AA-GG SS:DD” biçiminde olmalı.');
      return;
    }
    // HEX'i burada da denetliyoruz: sunucu reddeder ama yönetici hatayı
    // "kaydet"e bastığında değil, yazarken görmek ister.
    const accentIssue = accentProblem(draft.banner_accent);
    if (accentIssue) {
      setError(accentIssue);
      return;
    }
    let endsAt: string | null = null;
    if (endText.trim()) {
      endsAt = fromLocalInput(endText);
      if (!endsAt) {
        setError('Bitiş “YYYY-AA-GG SS:DD” biçiminde olmalı; süresiz ise alanı boş bırak.');
        return;
      }
      if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
        setError('Bitiş, başlangıçtan sonra olmalı.');
        return;
      }
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const wrote = await saveAnnouncement({
        id: record?.id ?? null,
        code: draft.code.trim(),
        category: draft.category,
        urgency: draft.urgency,
        weight: draft.weight,
        source_locale: draft.source_locale,
        title: draft.title.trim(),
        excerpt: draft.excerpt.trim() || null,
        blocks: pruneBlocks(draft.blocks),
        cover_url: draft.cover_url.trim() || null,
        cover_kind: draft.cover_kind || null,
        video_url: draft.video_url.trim() || null,
        show_in_banner: draft.show_in_banner,
        show_in_center: draft.show_in_center,
        push_enabled: draft.push_enabled,
        audience: hasAudienceFilter(draft.audience) ? normalizeAudience(draft.audience) : {},
        starts_at: startsAt,
        ends_at: endsAt,
        banner_theme: draft.banner_theme,
        banner_accent: draft.banner_accent,
        banner_icon: draft.banner_icon,
      });
      setWarnings(wrote.warnings ?? []);
      setGaps(wrote.gaps ?? null);
      if (wrote.checks) {
        setChecks(wrote.checks);
        setBlocking(wrote.checks.filter((check) => check.level === 'block' && !check.ok).length);
      }
      const next = await reload(wrote.id);
      setGaps(next.gaps ?? wrote.gaps ?? null);
      if (!record) {
        // Yeni kayıt: adres gerçek kimliğe taşınır, sonraki adımlar bundan sonra açılır.
        appRouter.replace(`/admin/announcements/${wrote.id}` as Href);
        setNotice('Kayıt oluştu — 2. adımdan itibaren çeviri, medya ve butonlar yazılabilir.');
        setStep('languages');
      } else {
        setNotice('Değişiklikler kaydedildi.');
      }
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const saveChips = async () => {
    if (!record) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const wrote = await writeChips(
        record.id,
        chips.map(cleanChip)
      );
      const next = await reload(record.id);
      setChips(chipsToDraft(next));
      setWarnings(wrote.warnings ?? []);
      setNotice(`Butonlar kaydedildi (${wrote.links.length} çip).`);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const saveMediaRows = async () => {
    if (!record) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      // Boş adresli satırlar düşer: sunucu tek geçersiz adresle bütün yazmayı reddeder.
      const rows = media.map(cleanMedia).filter((row): row is MediaDraft => Boolean(row));
      const wrote = await writeMedia(record.id, rows);
      setMedia(
        wrote.media.map((row) => ({
          kind: row.kind,
          url: row.url,
          poster_url: row.poster_url,
          alt: row.alt,
        }))
      );
      setNotice(`Galeri kaydedildi (${wrote.media.length} satır).`);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const saveTranslationRow = async (translation: TranslationDraft) => {
    if (!record) throw new Error('Önce 1. adımda kaydı oluştur.');
    const wrote = await saveTranslation({
      id: record.id,
      locale: translation.locale,
      title: translation.title.trim(),
      excerpt: translation.excerpt.trim() || null,
      blocks: pruneBlocks(translation.blocks),
      status: translation.status,
      machine: translation.machine,
    });
    setCoverage(wrote.coverage);
    setGaps(wrote.gaps);
    const next = await reload(record.id);
    setGaps(next.gaps ?? wrote.gaps);
  };

  const runValidate = async () => {
    if (!record) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const validation = await validateAnnouncement(record.id);
      setChecks(validation.checks);
      setBlocking(validation.blocking);
      setCoverage(validation.coverage);
      setGaps(validation.gaps);
      setNotice(
        validation.publishable
          ? 'Kontrol listesi temiz: duyuru yayınlanabilir.'
          : `${validation.blocking} engel var: liste güncellendi.`
      );
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async () => {
    if (!record || !statusSheet) return;
    setBusy(true);
    setError(null);
    try {
      const wrote = await setAnnouncementStatus(record.id, statusSheet.status, reason.trim() || null);
      setResult(wrote);
      setStatusSheet(null);
      setReason('');
      const next = await reload(record.id);
      setChecks(next.checks ?? []);
      setBlocking(next.blocking ?? 0);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  /** Çipin hedefini gerçekten açar; ölçüm YAZMAZ (kullanıcı davranışı taklit edilmez). */
  const testTarget = (chip: ChipDraft) => {
    if (chip.target_kind === 'route' && isSafeAppRoute(chip.target_route)) {
      appRouter.push(chip.target_route as Href);
      return;
    }
    if (!chip.url) {
      setError('Bu butonun hedefi boş — önce adres ya da rota seç.');
      return;
    }
    if (chip.target_kind === 'in_app_web') openCampaignWebSheet(chip.url, 'Duyuru hedefi');
    else void Linking.openURL(chip.url).catch(() => setError('Adres açılamadı.'));
  };

  if (loading) {
    return (
      <AdminPage>
        <AdminHeader title="Duyuru düzenleyici" subtitle={isNew ? 'Yeni kayıt' : undefined} />
        <LoadingBlock label="Kayıt yükleniyor…" />
      </AdminPage>
    );
  }

  if (!record && !isNew) {
    return (
      <AdminPage>
        <AdminHeader title="Duyuru düzenleyici" fallbackHref="/admin/announcements" />
        <ErrorBlock
          message={error ?? 'Kayıt yüklenemedi.'}
          onRetry={() => {
            setLoading(true);
            load();
          }}
        />
      </AdminPage>
    );
  }

  const status: AnnouncementStatus = record?.status ?? 'draft';
  const locked = !record;
  const previewModel = record
    ? fromRecord(record, {
        source: { title: draft.title, excerpt: draft.excerpt, blocks: draft.blocks },
        coverage,
        chips,
        media: media.filter((row) => Boolean(row.url)),
        checks,
        blocking,
        presentation: toPresentation(settings),
        category: draft.category,
        urgency: draft.urgency,
        weight: draft.weight,
        sourceLocale: draft.source_locale,
        showInBanner: draft.show_in_banner,
        showInCenter: draft.show_in_center,
        coverUrl: draft.cover_url || null,
        coverKind: draft.cover_kind || null,
        videoUrl: draft.video_url || null,
        bannerTheme: draft.banner_theme,
        bannerAccent: draft.banner_accent,
        bannerIcon: draft.banner_icon,
      })
    : null;

  return (
    <AdminPage>
      <AdminHeader
        title={record ? record.title || 'Başlıksız duyuru' : 'Yeni duyuru'}
        subtitle={
          record
            ? `${record.code} · ${STATUS_LABELS[status]} · kaynak ${record.source_locale}`
            : 'Kayıt 1. adımdan sonra oluşur'
        }
        right={record ? <StatusPill status={status} blocking={blocking} /> : null}
      />

      <WizardScroll contentContainerStyle={{ gap: spacing.md }}>
        {record ? (
          <TabsBar
            tabs={[
              { key: 'wizard', label: 'Sihirbaz' },
              { key: 'stats', label: 'Ölçümler ve push' },
            ]}
            value={view}
            onChange={(key) => {
              setView(key as 'wizard' | 'stats');
              setError(null);
              setNotice(null);
            }}
          />
        ) : null}

        {view === 'stats' && record ? (
          <StatsPanel id={record.id} />
        ) : (
        <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {STEPS.map((item, index) => {
            const active = item.key === step;
            const blocked = index > 0 && locked;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active, disabled: blocked }}
                disabled={blocked}
                onPress={() => {
                  setError(null);
                  setNotice(null);
                  setStep(item.key);
                }}
                style={{
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? colors.accent : 'transparent',
                  paddingHorizontal: spacing.md,
                  minHeight: 36,
                  justifyContent: 'center',
                  opacity: blocked ? 0.4 : 1,
                }}
              >
                <AppText variant="small" color={active ? colors.onPrimary : colors.textSecondary} numberOfLines={1}>
                  {index + 1}. {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {locked && step !== 'basic' ? (
          <InfoBanner tone="warning">Bu adım duyuru kaydı oluşunca açılır — önce 1. adımı kaydet.</InfoBanner>
        ) : null}
        {error ? (
          <AppText variant="caption" color={colors.danger}>
            {error}
          </AppText>
        ) : null}
        {notice ? <AppText variant="small" color={colors.accent}>{notice}</AppText> : null}
        <WarningList warnings={warnings} />
        <GapNotice gaps={gaps} />

        {step === 'basic' ? (
          <BasicStep
            draft={draft}
            setDraft={setDraft}
            chips={chipOptions}
            busy={busy}
            onSave={saveBasic}
            hasRecord={Boolean(record)}
            presentation={toPresentation(settings)}
          />
        ) : null}

        {step === 'languages' && previewModel ? (
          <SectionCard
            title="Diller ve çeviriler"
            subtitle="Kaynak dilin metni “Temel bilgi” adımındadır; burada diğer diller onaylanır."
          >
            <TranslationPanel
              locales={locales}
              sourceLocale={draft.source_locale}
              coverage={coverage}
              source={{ title: draft.title, excerpt: draft.excerpt || null, blocks: draft.blocks }}
              chips={chipOptions}
              busy={busy}
              onSave={saveTranslationRow}
            />
          </SectionCard>
        ) : null}

        {step === 'media' ? (
          <SectionCard title="Medya" subtitle="Kapak duyuru kaydında, galeri ayrı satırlarda durur.">
            <MediaPanel
              coverUrl={draft.cover_url}
              coverKind={draft.cover_kind}
              videoUrl={draft.video_url}
              onCover={(patch) =>
                setDraft({
                  ...draft,
                  ...(patch.cover_url !== undefined ? { cover_url: patch.cover_url ?? '' } : null),
                  ...(patch.cover_kind !== undefined ? { cover_kind: patch.cover_kind ?? '' } : null),
                  ...(patch.video_url !== undefined ? { video_url: patch.video_url ?? '' } : null),
                })
              }
              media={media}
              onMedia={setMedia}
              busy={busy}
              onSave={saveMediaRows}
            />
            <InfoBanner>
              Kapak ve video adresleri duyuru kaydının parçasıdır: “Bilgi” adımını
              kaydettiğinde taşınır. Galeri ise “Galeriyi kaydet” ile anında yazılır.
            </InfoBanner>
          </SectionCard>
        ) : null}

        {step === 'chips' ? (
          <SectionCard
            title="Metin içi butonlar"
            subtitle="Çipin kimliği ve hedefi burada; metnin içindeki yeri token ile belirlenir."
          >
            <ChipPanel
              chips={chips}
              onChange={setChips}
              textTokens={textTokens}
              locales={locales}
              sourceLocale={draft.source_locale}
              busy={busy}
              onSave={saveChips}
              onTestTarget={testTarget}
            />
          </SectionCard>
        ) : null}

        {step === 'audience' ? (
          <SectionCard title="Hedef kitle" subtitle="Filtre bırakmayan duyuru tüm kullanıcılara açılır.">
            <AudiencePanel
              audience={draft.audience}
              onChange={(audience) => setDraft({ ...draft, audience })}
              locales={locales}
              language="tr"
            />
            <View style={{ marginTop: spacing.md }}>
              <Button label="Kitleyi kaydet" loading={busy} onPress={saveBasic} />
            </View>
          </SectionCard>
        ) : null}

        {step === 'publish' ? (
          <PublishStep
            draft={draft}
            setDraft={setDraft}
            startText={startText}
            endText={endText}
            onStartText={setStartText}
            onEndText={setEndText}
            busy={busy}
            onSave={saveBasic}
            hasRecord={Boolean(record)}
            onValidate={runValidate}
            checks={checks}
            blocking={blocking}
            onStatus={(value) => {
              setResult(null);
              setError(null);
              setStatusSheet({ status: value });
            }}
            result={result}
          />
        ) : null}

        {step === 'preview' && previewModel ? (
          <SectionCard title="Önizleme" subtitle="Banner ve detay, kullanıcı ekranındaki aynı bileşenlerle çizilir.">
            <PreviewPanel model={previewModel} locales={locales} />
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <RowActions>
                <Button label="Kontrolleri yenile" variant="secondary" loading={busy} onPress={runValidate} />
                <Button
                  label="Yayına al"
                  disabled={blocking > 0 || record?.status === 'live'}
                  onPress={() => {
                    setResult(null);
                    setError(null);
                    setStatusSheet({ status: 'live' });
                  }}
                />
              </RowActions>
              <AppText variant="small" color={colors.muted}>
                Önizlemedeki butonlar ölçüm YAZMAZ; hedefi denemek için 4. adımdaki
                “Hedefi test et” düğmesini kullan.
                {reduced ? ' Bu cihazda hareket azaltma açık olduğu için şerit durağan çizilir.' : ''}
              </AppText>
            </View>
          </SectionCard>
        ) : null}
        </>
        )}
      </WizardScroll>

      <ReasonSheet
        visible={Boolean(statusSheet)}
        title={statusSheet ? `Durum: ${STATUS_LABELS[statusSheet.status]}` : ''}
        description={
          statusSheet?.status === 'live'
            ? 'Yayına alma onaylı dilleri, İngilizceyi ve buton hedeflerini denetler; engel varsa sunucu reddeder.'
            : 'Geçiş denetim kaydına işlenir.'
        }
        reasonLabel={
          statusSheet?.status === 'paused' || statusSheet?.status === 'archived'
            ? 'İşlem nedeni (en az 3 karakter)'
            : 'İşlem nedeni (opsiyonel)'
        }
        reason={reason}
        onChangeReason={setReason}
        danger={statusSheet?.status === 'archived'}
        busy={busy}
        error={error}
        confirmDisabled={
          (statusSheet?.status === 'paused' || statusSheet?.status === 'archived') && reason.trim().length < 3
        }
        onCancel={() => {
          setStatusSheet(null);
          setReason('');
        }}
        onConfirm={changeStatus}
      >
        {statusSheet?.status === 'live' ? <PublishCheckList checks={checks} blocking={blocking} /> : null}
        {statusSheet?.status === 'live' && record?.push_enabled ? (
          <InfoBanner tone="warning">
            Push açık: yayına alındığı anda hedef kitle kuyruğa girer. Kuyruk
            durdurulabilir, gönderilen bildirim geri alınamaz.
          </InfoBanner>
        ) : null}
      </ReasonSheet>
    </AdminPage>
  );
}

function BasicStep({
  draft,
  setDraft,
  chips,
  busy,
  onSave,
  hasRecord,
  presentation,
}: {
  draft: Draft;
  setDraft: (next: Draft) => void;
  chips: ChipTokenOption[];
  busy: boolean;
  onSave: () => void;
  hasRecord: boolean;
  presentation: AnnouncementPresentation | null;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      <SectionCard title="Kimlik ve tür">
        <View style={{ gap: spacing.md }}>
          <TextRow
            label="Kayıt kodu"
            value={draft.code}
            onChange={(code) => setDraft({ ...draft, code })}
            autoCapitalize="none"
            maxLength={44}
            hint={
              isValidCode(draft.code)
                ? hasRecord
                  ? 'Yayınlandıktan sonra kod değiştirilemez; kullanıcı bağlantısı bu koda bağlıdır.'
                  : 'Başlıktan üretildi; benzersiz olduğu sunucuda denetlenir (duplicate code → hata).'
                : '“ann-” ile başla, 3–42 karakter, küçük harf/rakam/- _'
            }
          />
          <Field label="Tür" hint="Rozet metnini ve kullanıcı tarafındaki gruplamayı belirler.">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {CATEGORY_OPTIONS.map((option) => {
                  const active = draft.category === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      onPress={() => setDraft({ ...draft, category: option.value })}
                      style={{
                        width: 176,
                        borderRadius: radius.sm,
                        borderWidth: 1,
                        borderColor: active ? colors.accent : colors.border,
                        backgroundColor: active ? colors.accentSoft : colors.surface,
                        padding: spacing.md,
                        gap: 2,
                      }}
                    >
                      <AppText variant="caption" style={{ fontWeight: active ? '700' : '500' }}>
                        {option.label}
                      </AppText>
                      <AppText variant="small" color={colors.muted}>
                        {option.hint}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </Field>
          <Field label="Öncelik" hint="Acil ve önemli rozet taşır; acil duyuruda push önerilir.">
            <SegmentedControl
              options={URGENCY_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
              value={draft.urgency}
              onChange={(value) => setDraft({ ...draft, urgency: value as AnnouncementUrgency })}
            />
          </Field>
          <Field
            label="Kaynak dil"
            hint="Metnin yazıldığı dil. Değiştirmek mevcut metni otomatik çevirmez; çevirileri 2. adımda onaylarsın."
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {APP_LANGUAGES.map((code) => {
                  const active = draft.source_locale === code;
                  return (
                    <Pressable
                      key={code}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      onPress={() => setDraft({ ...draft, source_locale: code })}
                      style={{
                        borderRadius: radius.full,
                        borderWidth: 1,
                        borderColor: active ? colors.accent : colors.border,
                        backgroundColor: active ? colors.accentSoft : colors.surface,
                        paddingHorizontal: spacing.md,
                        minHeight: 38,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="caption">{code}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </Field>
        </View>
      </SectionCard>

      <SectionCard title="Metin" subtitle="Başlık ve özet listelerde, gövde detay ekranında görünür.">
        <View style={{ gap: spacing.md }}>
          <TextRow
            label="Başlık"
            value={draft.title}
            onChange={(title) => {
              const next = { ...draft, title: title.slice(0, 90) };
              // Kodu yöneticiye yazdırmıyoruz: başlık değiştikçe öneriyi tazele.
              if (!hasRecord) next.code = newAnnouncementCode(title || 'duyuru');
              setDraft(next);
            }}
            maxLength={90}
            hint="2–90 karakter; şeritte tek satıra kesilir."
          />
          <TextRow
            label="Özet"
            value={draft.excerpt}
            onChange={(excerpt) => setDraft({ ...draft, excerpt: excerpt.slice(0, 180) })}
            multiline
            maxLength={180}
            hint="Boş bırakırsan gövdenin ilk paragrafı kullanılır."
          />
          <Field label="Gövde blokları">
            <BlocksEditor
              blocks={draft.blocks}
              chips={chips}
              locale={draft.source_locale}
              onChange={(blocks) => setDraft({ ...draft, blocks })}
            />
          </Field>
        </View>
      </SectionCard>

      <SectionCard
        title="Şerit görünümü"
        subtitle="Keşfet şeridindeki renk, vurgu ve rozet. Seçmezsen platform ayarı geçerli olur."
      >
        <ThemePanel
          value={{ theme: draft.banner_theme, accent: draft.banner_accent, icon: draft.banner_icon }}
          onChange={({ theme, accent, icon }) =>
            setDraft({ ...draft, banner_theme: theme, banner_accent: accent, banner_icon: icon })
          }
          presentation={presentation}
          sampleText={draft.title}
        />
      </SectionCard>

      <RowActions>
        <Button label={hasRecord ? 'Değişiklikleri kaydet' : 'Kaydı oluştur'} loading={busy} onPress={onSave} />
      </RowActions>
    </View>
  );
}

function PublishStep({
  draft,
  setDraft,
  startText,
  endText,
  onStartText,
  onEndText,
  busy,
  onSave,
  hasRecord,
  onValidate,
  checks,
  blocking,
  onStatus,
  result,
}: {
  draft: Draft;
  setDraft: (next: Draft) => void;
  startText: string;
  endText: string;
  onStartText: (value: string) => void;
  onEndText: (value: string) => void;
  busy: boolean;
  onSave: () => void;
  hasRecord: boolean;
  onValidate: () => void;
  checks: PublishCheck[];
  blocking: number;
  onStatus: (status: AnnouncementStatus) => void;
  result: AdminStatusResult | null;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      <SectionCard title="Görünürlük ve sıralama">
        <View style={{ gap: spacing.sm }}>
          <ToggleRow
            label="Keşfet bannerında göster"
            hint="Şerit, ülke filtre satırının hemen üstünde belirir."
            value={draft.show_in_banner}
            onChange={(show_in_banner) => setDraft({ ...draft, show_in_banner })}
          />
          <ToggleRow
            label="Duyuru merkezinde göster"
            hint="Kapatırsan detaya yalnızca banner üzerinden ulaşılır."
            value={draft.show_in_center}
            onChange={(show_in_center) => setDraft({ ...draft, show_in_center })}
          />
          <ToggleRow
            label="Push bildirimi gönder"
            hint="Kullanıcının bildirim tercihi yine denetlenir; kapalı olana gönderilmez."
            value={draft.push_enabled}
            onChange={(push_enabled) => setDraft({ ...draft, push_enabled })}
          />
          <NumberRow
            label="Sıralama ağırlığı"
            value={draft.weight}
            onChange={(weight) => setDraft({ ...draft, weight })}
            min={1}
            max={1000}
            step={10}
            hint="Aynı anda birden çok duyuru varsa yüksek ağırlık öne çıkar."
          />
        </View>
      </SectionCard>

      <SectionCard title="Zaman penceresi" subtitle="Yerel saat yazılır, sunucu saat dilimiyle saklar.">
        <View style={{ gap: spacing.sm }}>
          <TextRow
            label="Başlangıç"
            value={startText}
            onChange={onStartText}
            placeholder="2026-12-24 09:00"
            autoCapitalize="none"
            hint="Gelecek bir zaman seçilirse kayıt “Planlandı”da bekler; cron saatinde yayına alır."
          />
          <RowActions>
            {QUICK_STARTS.map((hours) => (
              <ActionPill
                key={hours}
                label={shiftLabel(hours)}
                icon="time-outline"
                tone="neutral"
                onPress={() =>
                  onStartText(toLocalInput(new Date(Date.now() + hours * 3_600_000).toISOString()))
                }
              />
            ))}
          </RowActions>
          <TextRow
            label="Bitiş (boş = süresiz)"
            value={endText}
            onChange={onEndText}
            placeholder="2027-01-07 23:59"
            autoCapitalize="none"
            hint="Süresi dolan duyuru cron ile “Süresi doldu” durumuna geçer, şeritten kalkar."
          />
          {!fromLocalInput(startText) ? (
            <AppText variant="small" color={colors.danger}>
              Başlangıç biçimi tanınamadı; “YYYY-AA-GG SS:DD” olarak yaz.
            </AppText>
          ) : null}
          {Boolean(endText.trim()) && !fromLocalInput(endText) ? (
            <AppText variant="small" color={colors.danger}>
              Bitiş biçimi tanınamadı; boş bırak ya da “YYYY-AA-GG SS:DD” yaz.
            </AppText>
          ) : null}
        </View>
      </SectionCard>

      <RowActions>
        <Button label="Yayın ayarlarını kaydet" loading={busy} onPress={onSave} />
        <Button label="Kontrolleri çalıştır" variant="secondary" disabled={!hasRecord} onPress={onValidate} />
      </RowActions>

      <SectionCard title="Durum" subtitle="Geçiş sunucuda denenir; panel yalnızca sonucu gösterir.">
        <View style={{ gap: spacing.sm }}>
          <PublishCheckList checks={checks} blocking={blocking} />
          {hasRecord ? (
            <RowActions>
              {ANNOUNCEMENT_STATUSES.map((value) => (
                <ActionPill
                  key={value}
                  label={STATUS_LABELS[value]}
                  icon={
                    value === 'live'
                      ? 'rocket-outline'
                      : value === 'archived'
                        ? 'archive-outline'
                        : value === 'draft'
                          ? 'create-outline'
                          : 'pause-circle-outline'
                  }
                  tone={value === 'archived' ? 'danger' : value === 'live' ? 'accent' : 'neutral'}
                  disabled={value === 'live' && blocking > 0}
                  onPress={() => onStatus(value)}
                />
              ))}
            </RowActions>
          ) : (
            <AppText variant="small" color={colors.muted}>
              Durum geçişi için önce kaydı oluştur.
            </AppText>
          )}
          {result ? (
            <InfoBanner tone={result.push && (result.push.queued ?? 0) > 0 ? 'warning' : 'info'}>
              Durum: {STATUS_LABELS[result.status]} · engel: {result.blocking} ·{' '}
              {result.push
                ? `push: ${result.push.queued ?? 0} kuyruk, ${result.push.notified ?? 0} zil, ${result.push.targets ?? 0} hedef${result.push.reason ? ` (${result.push.reason})` : ''}`
                : 'push gönderimi yok'}
            </InfoBanner>
          ) : null}
        </View>
      </SectionCard>
    </View>
  );
}

function StatusPill({ status, blocking }: { status: AnnouncementStatus; blocking: number }) {
  const live = status === 'live';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderRadius: radius.full,
        paddingHorizontal: spacing.md,
        minHeight: 32,
        backgroundColor: live ? colors.success : blocking ? colors.dangerSoft : colors.surfaceStrong,
      }}
    >
      <Ionicons
        name={live ? 'radio-button-on' : blocking ? 'alert-circle' : 'ellipse-outline'}
        size={14}
        color={live ? '#FFFFFF' : blocking ? colors.danger : colors.textSecondary}
      />
      <AppText variant="small" color={live ? '#FFFFFF' : colors.textSecondary}>
        {STATUS_LABELS[status]}
        {blocking ? ` · ${blocking} engel` : ''}
      </AppText>
    </View>
  );
}

/** Boş/gereksiz blokları atar: yapı sunucuda geçerlidir ama liste çirkin görünür. */
function pruneBlocks(blocks: AnnouncementBlock[]): AnnouncementBlock[] {
  const out: AnnouncementBlock[] = [];
  for (const block of blocks ?? []) {
    if (!block || typeof block !== 'object') continue;
    switch (block.type) {
      case 'paragraph':
      case 'heading':
      case 'quote': {
        const text = block.text.trim();
        if (text) out.push({ ...block, text });
        break;
      }
      case 'list': {
        const items = block.items.map((item) => item.trim()).filter(Boolean);
        if (items.length) out.push({ ...block, items });
        break;
      }
      case 'image': {
        const url = block.url.trim();
        if (url) out.push({ ...block, url });
        break;
      }
      case 'video': {
        const url = block.url.trim();
        if (url) out.push({ ...block, url });
        break;
      }
      case 'cta': {
        const token = block.token.trim();
        if (token) out.push({ ...block, token });
        break;
      }
      default:
        out.push(block);
    }
  }
  return out.length ? out : [{ type: 'paragraph', text: '' }];
}

/** Sunucu dört listeyi de boş kabul eder; boş string/tanımazı burada ayıklarız. */
function normalizeAudience(audience: AnnouncementAudience): AnnouncementAudience {
  const list = (values: string[] | undefined, lower: boolean) =>
    [
      ...new Set(
        (values ?? [])
          .map((value) => (lower ? value.trim().toLocaleLowerCase('tr-TR') : value.trim()))
          .filter(Boolean)
      ),
    ];
  return {
    countries: list(audience.countries, true),
    locales: list(audience.locales, true),
    segments: list(audience.segments, true),
    user_ids: list(audience.user_ids, false),
  };
}

/**
 * Payload temizliği. Etiket dil zinciri sunucuda çözülür; boş etiketli satır
 * gönderilmez, çünkü çip etiketsizse kullanıcı tarafında düz metne düşürülür.
 */
function cleanChip(chip: ChipDraft): ChipDraft {
  const labels: Record<string, string> = {};
  for (const [locale, value] of Object.entries(chip.labels ?? {})) {
    const label = (value ?? '').trim().slice(0, 40);
    if (label) labels[locale.trim().toLocaleLowerCase('en-US')] = label;
  }
  // route hedefinde url, web hedefinde rota boş kalmalı: sunucu ikisi dolu
  // payload’ı announcement_link_target_mismatch ile reddeder.
  const route = chip.target_kind === 'route';
  return {
    token: chip.token.trim().toLocaleLowerCase('en-US'),
    kind: chip.kind,
    target_kind: chip.target_kind,
    target_key: chip.target_key?.trim() || null,
    target_route: route ? chip.target_route?.trim() || null : null,
    url: route ? null : chip.url?.trim() || null,
    labels,
    style: chip.style,
    icon: chip.icon?.trim() || null,
    enabled: chip.enabled,
  };
}

/** Galeri satırları yalnızca dolu adreslerle yazılır; boş satır sunucuda reddedilir. */
function cleanMedia(row: MediaDraft): MediaDraft | null {
  const url = row.url.trim();
  if (!url) return null;
  return {
    kind: row.kind,
    url,
    poster_url: row.poster_url?.trim() || null,
    alt: row.alt?.trim().slice(0, 160) || null,
    mime: row.mime?.trim() || null,
    bytes: row.bytes ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
  };
}
