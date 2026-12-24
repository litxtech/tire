import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { AnnouncementBlock } from '../types';
import { CHIP_CLOSE, CHIP_OPEN, tokensOf } from '../tokens';
import { CaretTextRow, Field, OptionList, RowActions, TextRow } from './fields';

/**
 * Gövde bloklarının düzenleyicisi. Yönetici metnin İSTEDİĞİ karakterine
 * ⟦a1⟧ bırakır; çipin kimliği (etiket/hedef) app_announcement_links'te durur.
 *
 * Sunucu kuralları burada da izlenir (20270228720000 app_announcement_blocks_valid):
 *  - en fazla 60 blok, tek metin 2000 karakter, liste 1–30 kalem,
 *  - inline + cta çip toplamı en fazla 12,
 *  - aynı token bir dilin metninde YALNIZCA bir kez geçer.
 * Kurallar istemcide yalnızca uyarı içindir: kapı yine sunucuda.
 */

const MAX_BLOCKS = 60;
const MAX_TEXT = 2000;
const MAX_LIST_ITEMS = 30;

const TYPE_LABELS: Record<AnnouncementBlock['type'], string> = {
  paragraph: 'Paragraf',
  heading: 'Başlık',
  quote: 'Alıntı',
  list: 'Liste',
  cta: 'Blok butonu',
  divider: 'Ayraç',
  image: 'Görsel',
  video: 'Video',
};

const ADD_OPTIONS: { type: AnnouncementBlock['type']; label: string; hint: string }[] = [
  { type: 'paragraph', label: 'Paragraf', hint: 'Normal metin. İçine istediğin kadar buton bırakabilirsin.' },
  { type: 'heading', label: 'Ara başlık', hint: 'Kı ve tek satır tut; listede görünmez, sadece detayda.' },
  { type: 'quote', label: 'Alıntı', hint: 'Vurgulamak istediğin cümle.' },
  { type: 'list', label: 'Madde listesi', hint: 'Her satır bir madde (en fazla 30).' },
  { type: 'image', label: 'Görsel bloğu', hint: 'Adres https:// ile başlamalı; Medya adımından yükleyebilirsin.' },
  { type: 'video', label: 'Video bloğu', hint: 'Kampanya akışındaki gibi satır içi oynatılır.' },
  { type: 'cta', label: 'Blok butonu satırı', hint: 'Metnin altında ayrı tam genişlik buton.' },
  { type: 'divider', label: 'Ayraç', hint: 'Bölümler arasında ince çizgi.' },
];

function blankBlock(type: AnnouncementBlock['type']): AnnouncementBlock {
  switch (type) {
    case 'heading':
      return { type: 'heading', text: '' };
    case 'quote':
      return { type: 'quote', text: '' };
    case 'list':
      return { type: 'list', items: [''] };
    case 'image':
      return { type: 'image', url: '', caption: null, alt: null };
    case 'video':
      return { type: 'video', url: '', poster_url: null, caption: null };
    case 'cta':
      return { type: 'cta', token: '' };
    case 'divider':
      return { type: 'divider', style: null };
    case 'paragraph':
    default:
      return { type: 'paragraph', text: '' };
  }
}

type TextBlock = Extract<AnnouncementBlock, { text: string }>;

function isTextBlock(block: AnnouncementBlock): block is TextBlock {
  return block.type === 'paragraph' || block.type === 'heading' || block.type === 'quote';
}

export interface ChipTokenOption {
  token: string;
  label: string;
  kind: string;
}

export function BlocksEditor({
  blocks,
  onChange,
  chips,
  locale,
}: {
  blocks: AnnouncementBlock[];
  onChange: (blocks: AnnouncementBlock[]) => void;
  chips: ChipTokenOption[];
  /** Yalnızca bilgilendirme: token hangi dilde yazılırsa yazılsın aynı kalır. */
  locale?: string;
}) {
  const [adding, setAdding] = useState(false);
  const [picker, setPicker] = useState<{ index: number; caret: number } | null>(null);
  const [carets, setCarets] = useState<Record<number, number>>({});

  const usedTokens = blocks.flatMap(tokensOfBlock);
  const used = [...new Set(usedTokens)];
  const duplicateWarning = used.length !== usedTokens.length;
  const overLimit = blocks.length > MAX_BLOCKS;

  const replace = (index: number, next: AnnouncementBlock) => {
    const copy = blocks.slice();
    copy[index] = next;
    onChange(copy);
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = blocks.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  };

  const remove = (index: number) => {
    onChange(blocks.filter((_, i) => i !== index));
  };

  const insertToken = (token: string) => {
    if (!picker) return;
    const block = blocks[picker.index];
    const value = chipToken(token);
    if (isTextBlock(block)) {
      const at = Math.min(Math.max(picker.caret, 0), block.text.length);
      replace(picker.index, { ...block, text: `${block.text.slice(0, at)}${value}${block.text.slice(at)}` });
    } else if (block.type === 'list') {
      const items = block.items.slice();
      const caret = carets[picker.index] ?? 0;
      const lineIndex = lineOf(items, caret);
      const line = items[lineIndex] ?? '';
      const offset = offsetInLine(items, caret);
      items[lineIndex] = `${line.slice(0, offset)}${value}${line.slice(offset)}`;
      replace(picker.index, { ...block, items });
    }
    setPicker(null);
  };

  return (
    <View style={{ gap: spacing.md }}>
      {blocks.length === 0 ? (
        <AppText variant="caption" color={colors.muted}>
          Henüz blok yok. Aşağıdan ekle — metin içi butonlar {CHIP_OPEN}a1{CHIP_CLOSE} olarak metnin içine yazılır.
          {locale ? ` (Dil: ${locale})` : ''}
        </AppText>
      ) : null}

      {blocks.map((block, index) => {
        const tokens = tokensOfBlock(block);
        return (
          <View
            key={`${block.type}-${index}`}
            style={{
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              padding: spacing.md,
              gap: spacing.sm,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                {TYPE_LABELS[block.type]}
              </AppText>
              {tokens.length ? (
                <AppText variant="small" color={colors.accent}>
                  {tokens.join(', ')}
                </AppText>
              ) : null}
              <View style={{ flex: 1 }} />
              <IconTap icon="chevron-up" label="Yukarı taşı" disabled={index === 0} onPress={() => move(index, -1)} />
              <IconTap
                icon="chevron-down"
                label="Aşağı taşı"
                disabled={index === blocks.length - 1}
                onPress={() => move(index, 1)}
              />
              <IconTap icon="close" label="Bloğu sil" onPress={() => remove(index)} />
            </View>

            {isTextBlock(block) ? (
              <CaretTextRow
                label="Metin"
                value={block.text}
                onChange={(text) => replace(index, { ...block, text: text.slice(0, MAX_TEXT) })}
                onCaret={(position) => setCarets((prev) => ({ ...prev, [index]: position }))}
                placeholder="Duyurunun metni… Butonu cümlenin içine koymak için ▸ Buton ekle"
                maxLength={MAX_TEXT}
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPicker({ index, caret: carets[index] ?? block.text.length })}
                    hitSlop={6}
                  >
                    <AppText variant="small" color={colors.accent}>
                      ▸ Buton ekle
                    </AppText>
                  </Pressable>
                }
              />
            ) : null}

            {block.type === 'list' ? (
              <CaretTextRow
                label="Maddeler"
                hint={`Her satır bir madde. ${MAX_LIST_ITEMS} madde sınırı var.`}
                value={block.items.join('\n')}
                onChange={(text) => {
                  const items = text.split('\n').slice(0, MAX_LIST_ITEMS);
                  replace(index, { ...block, items: items.length ? items : [''] });
                }}
                onCaret={(position) => setCarets((prev) => ({ ...prev, [index]: position }))}
                placeholder={'İlk madde\nİkinci madde'}
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPicker({ index, caret: carets[index] ?? 0 })}
                    hitSlop={6}
                  >
                    <AppText variant="small" color={colors.accent}>
                      ▸ Buton ekle
                    </AppText>
                  </Pressable>
                }
              />
            ) : null}

            {block.type === 'image' ? (
              <View style={{ gap: spacing.sm }}>
                <TextRow
                  label="Görsel adresi"
                  value={block.url}
                  onChange={(url) => replace(index, { ...block, url })}
                  placeholder="https://…"
                  autoCapitalize="none"
                  hint="Medya adımındaki yüklenen görselleri de kullanabilirsin."
                />
                <TextRow
                  label="Alternatif metin (erişilebilirlik)"
                  value={block.alt ?? ''}
                  onChange={(alt) => replace(index, { ...block, alt: alt || null })}
                  maxLength={160}
                />
                <TextRow
                  label="Açıklama"
                  value={block.caption ?? ''}
                  onChange={(caption) => replace(index, { ...block, caption: caption || null })}
                  maxLength={200}
                />
              </View>
            ) : null}

            {block.type === 'video' ? (
              <View style={{ gap: spacing.sm }}>
                <TextRow
                  label="Video adresi"
                  value={block.url}
                  onChange={(url) => replace(index, { ...block, url })}
                  placeholder="https://…"
                  autoCapitalize="none"
                />
                <TextRow
                  label="Kare (poster) adresi"
                  value={block.poster_url ?? ''}
                  onChange={(poster_url) => replace(index, { ...block, poster_url: poster_url || null })}
                  placeholder="https://…"
                  autoCapitalize="none"
                />
                <TextRow
                  label="Açıklama"
                  value={block.caption ?? ''}
                  onChange={(caption) => replace(index, { ...block, caption: caption || null })}
                  maxLength={200}
                />
              </View>
            ) : null}

            {block.type === 'cta' ? (
              <Field label="Buton çipi" hint="Yalnızca 4. adımda tanımlanan çipler seçilebilir.">
                {chips.length === 0 ? (
                  <AppText variant="caption" color={colors.danger}>
                    Henüz çip yok. Önce “Metin içi butonlar” adımında bir buton oluştur.
                  </AppText>
                ) : (
                  <OptionList
                    value={block.token}
                    onChange={(token) => replace(index, { ...block, token })}
                    options={chips.map((chip) => ({
                      value: chip.token,
                      label: `${chip.token} · ${chip.label || 'etiketsiz'}`,
                      hint: chip.kind,
                    }))}
                  />
                )}
              </Field>
            ) : null}
          </View>
        );
      })}

      {picker ? (
        <Field label="Butonu imleç yerine ekle" hint="Aynı buton bir dilin metninde yalnızca bir kez bulunabilir.">
          {chips.filter((chip) => chip.kind !== 'cta').length === 0 ? (
            <AppText variant="caption" color={colors.danger}>
              Metin içi çip yok. Önce 4. adımda “Metin içi buton” türünde bir çip ekleyin.
            </AppText>
          ) : (
            <OptionList
              value=""
              onChange={insertToken}
              options={chips
                .filter((chip) => chip.kind !== 'cta')
                .map((chip) => ({
                  value: chip.token,
                  label: `${chip.label || 'etiketsiz'} (${chip.token})`,
                  hint: used.includes(chip.token) ? 'Bu metinde zaten kullanılmış' : undefined,
                }))}
            />
          )}
          <RowActions>
            <Pressable accessibilityRole="button" onPress={() => setPicker(null)} hitSlop={8}>
              <AppText variant="caption" color={colors.textSecondary}>
                Vazgeç
              </AppText>
            </Pressable>
          </RowActions>
        </Field>
      ) : null}

      {adding ? (
        <Field label="Blok türü seç">
          <OptionList
            value=""
            onChange={(type) => {
              onChange([...blocks, blankBlock(type as AnnouncementBlock['type'])]);
              setAdding(false);
            }}
            options={ADD_OPTIONS.map((option) => ({ value: option.type, label: option.label, hint: option.hint }))}
          />
        </Field>
      ) : (
        <RowActions>
          <Pressable
            accessibilityRole="button"
            onPress={() => onChange([...blocks, blankBlock('paragraph')])}
            disabled={blocks.length >= MAX_BLOCKS}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
              paddingHorizontal: spacing.lg,
              minHeight: 44,
              opacity: blocks.length >= MAX_BLOCKS ? 0.4 : 1,
            }}
          >
            <Ionicons name="add" size={16} color={colors.accent} />
            <AppText variant="caption" color={colors.accent}>
              Blok ekle
            </AppText>
          </Pressable>
        </RowActions>
      )}

      {overLimit ? (
        <AppText variant="small" color={colors.danger}>
          {MAX_BLOCKS} blok sınırı aşıldı; fazlasını silin.
        </AppText>
      ) : null}
      {duplicateWarning ? (
        <AppText variant="small" color={colors.danger}>
          Aynı buton metinde birden fazla kez geçiyor; sunucu bunu reddeder. Birini kaldırın.
        </AppText>
      ) : null}
    </View>
  );
}

function chipToken(token: string): string {
  return `${CHIP_OPEN}${token}${CHIP_CLOSE}`;
}

/** Bir bloğun token listesi: metin alanları + liste maddeleri + cta referansı. */
function tokensOfBlock(block: AnnouncementBlock): string[] {
  if (!block || typeof block !== 'object') return [];
  if (isTextBlock(block)) return tokensOf(block.text);
  if (block.type === 'list') return block.items.flatMap((item) => tokensOf(item));
  if (block.type === 'cta' && block.token) return [block.token];
  return [];
}

/** Çok satırlı alanın karakter konumunu satır numarasına çevirir. */
function lineOf(items: string[], caret: number): number {
  let position = 0;
  for (let index = 0; index < items.length; index += 1) {
    position += items[index].length + 1;
    if (caret < position) return index;
  }
  return Math.max(0, items.length - 1);
}

/** Aynı konumun satır içi ofseti. */
function offsetInLine(items: string[], caret: number): number {
  let position = 0;
  for (let index = 0; index < items.length; index += 1) {
    const end = position + items[index].length;
    if (caret <= end) return Math.max(0, caret - position);
    position = end + 1;
  }
  return items[items.length - 1]?.length ?? 0;
}

function IconTap({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={{ opacity: disabled ? 0.3 : 1, paddingHorizontal: 2 }}
    >
      <Ionicons name={icon} size={18} color={colors.textSecondary} />
    </Pressable>
  );
}
