import { type ReactNode, useMemo } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

/**
 * Web politikaları markdown olarak saklanır. Bu görünüm, RN'de ek bağımlılık
 * olmadan başlık/paragraf/madde/bağlantı ve kalın-vurgu bloklarını render eder.
 */

type MarkdownBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'item'; marker: string; text: string }
  | { kind: 'rule' };

const INLINE_PATTERN = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
const SAFE_URL = /^(https?:\/\/|mailto:)/i;

export function parseMarkdown(markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let item: { marker: string; lines: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ kind: 'paragraph', text: paragraph.join(' ').trim() });
      paragraph = [];
    }
  };
  const flushItem = () => {
    if (item) {
      blocks.push({ kind: 'item', marker: item.marker, text: item.lines.join(' ').trim() });
      item = null;
    }
  };
  const flush = () => {
    flushParagraph();
    flushItem();
  };

  for (const rawLine of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2].trim() });
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(line)) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }

    const bullet = /^[-*+]\s+(.+)$/.exec(line);
    if (bullet) {
      flushParagraph();
      flushItem();
      item = { marker: '•', lines: [bullet[1]] };
      continue;
    }

    const ordered = /^(\d{1,3})[.)]\s+(.+)$/.exec(line);
    if (ordered) {
      flushParagraph();
      flushItem();
      item = { marker: `${ordered[1]}.`, lines: [ordered[2]] };
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushItem();
      paragraph.push(quote[1]);
      continue;
    }

    // Markdown kaynağı sabit genişlikte sarılmış olabilir; satırları paragrafa ekle.
    if (item) item.lines.push(line);
    else paragraph.push(line);
  }

  flush();
  return blocks;
}

function openSafeUrl(url: string) {
  if (!SAFE_URL.test(url)) return;
  void Linking.openURL(url).catch(() => {
    // Bağlantı açılamazsa sessiz kal; metin yine okunabilir.
  });
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let index = 0;

  INLINE_PATTERN.lastIndex = 0;
  for (let match = INLINE_PATTERN.exec(text); match; match = INLINE_PATTERN.exec(text)) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    const key = `inline-${index++}`;

    if (token.startsWith('**')) {
      nodes.push(
        <Text key={key} style={{ fontWeight: '700', color: colors.text }}>
          {token.slice(2, -2)}
        </Text>
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <Text
          key={key}
          style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }}
        >
          {token.slice(1, -1)}
        </Text>
      );
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      if (link) {
        nodes.push(
          <Text
            key={key}
            style={{ color: colors.accent, textDecorationLine: 'underline' }}
            onPress={() => openSafeUrl(link[2])}
          >
            {link[1]}
          </Text>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(
        <Text key={key} style={{ fontStyle: 'italic' }}>
          {token.slice(1, -1)}
        </Text>
      );
    }

    cursor = match.index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function MarkdownView({ markdown }: { markdown: string }) {
  const { isRTL } = useI18n();
  const blocks = useMemo(() => parseMarkdown(markdown), [markdown]);

  return (
    <View style={{ gap: spacing.sm }}>
      {blocks.map((block, blockIndex) => {
        const key = `block-${blockIndex}`;

        if (block.kind === 'heading') {
          return (
            <AppText
              key={key}
              variant="heading"
              color={colors.text}
              selectable
              style={{
                marginTop: blockIndex === 0 ? 0 : block.level <= 2 ? spacing.md : spacing.sm,
                fontWeight: '700',
              }}
            >
              {renderInline(block.text)}
            </AppText>
          );
        }

        if (block.kind === 'rule') {
          return <View key={key} style={{ height: 1, backgroundColor: colors.border }} />;
        }

        if (block.kind === 'item') {
          return (
            <View
              key={key}
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'flex-start',
                gap: spacing.sm,
              }}
            >
              <AppText variant="body" color={colors.muted} style={{ lineHeight: 22 }}>
                {block.marker}
              </AppText>
              <AppText
                variant="body"
                color={colors.textSecondary}
                selectable
                style={{ flex: 1, lineHeight: 22 }}
              >
                {renderInline(block.text)}
              </AppText>
            </View>
          );
        }

        return (
          <AppText
            key={key}
            variant="body"
            color={colors.textSecondary}
            selectable
            style={{ lineHeight: 22 }}
          >
            {renderInline(block.text)}
          </AppText>
        );
      })}
    </View>
  );
}
