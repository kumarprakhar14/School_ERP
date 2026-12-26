import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export interface TocHeading {
  level: 2 | 3;
  text: string;
  id: string;
}

export function extractMarkdownToc(markdown: string): TocHeading[] {
  const headings: TocHeading[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^(#{2,3})\s+(.*)$/.exec(line.trim());
    if (!match?.[1] || !match?.[2]) continue;
    const level = match[1].length as 2 | 3;
    const text = match[2].trim();
    const id = text
      .toLowerCase()
      .replace(/[^\w]+/g, '-')
      .replace(/(^-|-$)/g, '');
    headings.push({ level, text, id });
  }
  return headings;
}

interface InlineSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

function parseInlineSegments(input: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ text: token.slice(1, -1), code: true });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ text: token.slice(1, -1), italic: true });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ text: input.slice(lastIndex) });
  }
  return segments;
}

type Block =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string; id: string }
  | { type: 'h3'; text: string; id: string }
  | { type: 'hr' }
  | { type: 'quote'; text: string }
  | { type: 'list'; items: { marker: string; indent: number; text: string }[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'paragraph'; text: string };

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? '';
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed === '---' || trimmed === '***') {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      const text = trimmed.slice(4).trim();
      blocks.push({ type: 'h3', text, id: toSlug(text) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      const text = trimmed.slice(3).trim();
      blocks.push({ type: 'h2', text, id: toSlug(text) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'h1', text: trimmed.slice(2).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('> ')) {
        quoteLines.push((lines[i] ?? '').trim().slice(2));
        i += 1;
      }
      blocks.push({ type: 'quote', text: quoteLines.join(' ') });
      continue;
    }

    const nextLine = lines[i + 1];
    if (trimmed.startsWith('|') && nextLine !== undefined && /^\|?[\s:-]+\|/.test(nextLine.trim())) {
      const headers = parseTableRow(rawLine);
      i += 2; // Skip separator row
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i] ?? ''));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (/^\s*([-*]|\d+\.)\s+/.test(rawLine)) {
      const items: { marker: string; indent: number; text: string }[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i] ?? '')) {
        const current = lines[i] ?? '';
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(current);
        if (m?.[2] && m?.[3] !== undefined) {
          items.push({
            indent: (m[1]?.length ?? 0) >= 2 ? 1 : 0,
            marker: m[2] === '-' || m[2] === '*' ? '•' : m[2],
            text: m[3].trim(),
          });
        }
        i += 1;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const lineStr = lines[i] ?? '';
      const lineTrim = lineStr.trim();
      if (
        lineTrim === '' ||
        lineTrim === '---' ||
        lineTrim.startsWith('#') ||
        lineTrim.startsWith('> ') ||
        lineTrim.startsWith('|') ||
        /^\s*([-*]|\d+\.)\s+/.test(lineStr)
      ) {
        break;
      }
      paraLines.push(lineTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

export function MarkdownView({
  markdown,
  darkMode,
  onHeadingPosition,
}: {
  markdown: string;
  darkMode: boolean;
  onHeadingPosition?: (id: string, y: number) => void;
}) {
  const theme = useTheme();
  const blocks = useMemo(() => parseBlocks(markdown), [markdown]);

  const textPrimary = darkMode ? theme.colors.gray[100] : theme.semantic.textPrimary;
  const textSecondary = darkMode ? theme.colors.gray[300] : theme.semantic.textSecondary;
  const borderCol = darkMode ? theme.colors.gray[700] : theme.semantic.border;
  const cardBg = darkMode ? theme.colors.gray[800] : theme.semantic.surfaceSubtle;
  const codeBg = darkMode ? theme.colors.gray[700] : theme.semantic.surfaceMuted;
  const codeText = darkMode ? theme.blue[300] : theme.blue[700];

  const renderInline = (
    content: string,
    baseColor: string = textSecondary,
    baseSize: number = theme.typography.sizes.sm
  ) => {
    const segs = parseInlineSegments(content);
    return (
      <Text style={{ fontSize: baseSize, lineHeight: Math.round(baseSize * 1.55), color: baseColor }}>
        {segs.map((seg, idx) => {
          if (seg.code) {
            return (
              <Text
                key={idx}
                style={{
                  fontSize: baseSize - 1,
                  color: codeText,
                  backgroundColor: codeBg,
                  fontWeight: theme.typography.weights.semibold,
                }}
              >
                {` ${seg.text} `}
              </Text>
            );
          }
          return (
            <Text
              key={idx}
              weight={seg.bold ? 'bold' : undefined}
              color={seg.bold ? textPrimary : baseColor}
              style={{
                fontSize: baseSize,
                fontStyle: seg.italic ? 'italic' : 'normal',
              }}
            >
              {seg.text}
            </Text>
          );
        })}
      </Text>
    );
  };

  return (
    <View style={{ gap: theme.spacing[3] }}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'h1':
            return (
              <Text key={idx} variant="h1" color={textPrimary} style={{ marginBottom: theme.spacing[1] }}>
                {block.text}
              </Text>
            );
          case 'h2':
            return (
              <View
                key={idx}
                onLayout={(e) => onHeadingPosition?.(block.id, e.nativeEvent.layout.y)}
                style={{ marginTop: theme.spacing[2.5] }}
              >
                <Text variant="h2" color={textPrimary}>
                  {block.text}
                </Text>
              </View>
            );
          case 'h3':
            return (
              <View
                key={idx}
                onLayout={(e) => onHeadingPosition?.(block.id, e.nativeEvent.layout.y)}
                style={{ marginTop: theme.spacing[1.5] }}
              >
                <Text variant="h4" color={textPrimary}>
                  {block.text}
                </Text>
              </View>
            );
          case 'hr':
            return <View key={idx} style={{ height: 1, backgroundColor: borderCol, marginVertical: theme.spacing[1.5] }} />;
          case 'quote':
            return (
              <View
                key={idx}
                style={[
                  styles.quoteBox,
                  {
                    backgroundColor: darkMode ? theme.overlays.blueTintDark : theme.blue[50],
                    borderLeftColor: theme.blue[600],
                  },
                ]}
              >
                {renderInline(block.text, darkMode ? theme.blue[200] : theme.blue[800], theme.typography.sizes.heroLabel)}
              </View>
            );
          case 'list':
            return (
              <View key={idx} style={{ gap: theme.spacing[1.5] }}>
                {block.items.map((item, itemIdx) => (
                  <View
                    key={itemIdx}
                    style={[styles.listRow, { paddingLeft: item.indent ? theme.spacing[4.5] : theme.spacing[1] }]}
                  >
                    <Text
                      weight="bold"
                      color={theme.blue[500]}
                      style={{
                        width: theme.spacing[5],
                        fontSize: theme.typography.sizes.sm,
                        lineHeight: theme.typography.lineHeights.sm,
                      }}
                    >
                      {item.marker}
                    </Text>
                    <View style={{ flex: 1 }}>{renderInline(item.text)}</View>
                  </View>
                ))}
              </View>
            );
          case 'table':
            return (
              <ScrollView key={idx} horizontal showsHorizontalScrollIndicator={false}>
                <View style={[styles.tableWrap, { borderColor: borderCol, backgroundColor: cardBg }]}>
                  <View
                    style={[
                      styles.tableHeader,
                      {
                        borderBottomColor: borderCol,
                        backgroundColor: darkMode ? theme.colors.gray[900] : theme.semantic.surfaceMuted,
                      },
                    ]}
                  >
                    {block.headers.map((h, hIdx) => (
                      <View key={hIdx} style={styles.tableCell}>
                        <Text variant="caption" weight="bold" color={textPrimary}>
                          {h}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {block.rows.map((row, rIdx) => (
                    <View
                      key={rIdx}
                      style={[
                        styles.tableRow,
                        {
                          borderBottomWidth: rIdx < block.rows.length - 1 ? 1 : 0,
                          borderBottomColor: borderCol,
                        },
                      ]}
                    >
                      {row.map((cell, cIdx) => (
                        <View key={cIdx} style={styles.tableCell}>
                          {renderInline(cell, textSecondary, theme.typography.sizes.heroLabel)}
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            );
          case 'paragraph':
          default:
            return <View key={idx}>{renderInline(block.text)}</View>;
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  quoteBox: {
    borderLeftWidth: 4,
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2.5],
    borderRadius: radii.lg,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tableWrap: {
    borderWidth: 1,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tableRow: {
    flexDirection: 'row',
  },
  tableCell: {
    width: 190,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
});
