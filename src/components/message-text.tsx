import type { ReactNode } from 'react';

// The model answers in light Markdown. This covers what it uses in short answers (paragraphs,
// headings, lists, bold, italic) so visitors don't see raw asterisks. Anything else stays as
// plain text.

// The closing ** is optional at the end of the text, so bold doesn't flash asterisks while it
// streams in. The boundary checks leave asterisks inside words alone ("Sh*t", "f***").
const EMPHASIS =
  /((?<![\w*])\*\*(?=[^\s*]).+?(?:\*\*(?![\w*])|$)|(?<![\w*])\*(?=[^\s*])[^*\n]+\*(?![\w*]))/;

function inline(text: string): ReactNode[] {
  // split() with a capture group puts the matches at the odd positions.
  return text.split(EMPHASIS).map((piece, i) => {
    if (i % 2 === 0) return piece;
    if (piece.startsWith('**')) {
      return (
        <strong key={i} className="font-semibold">
          {piece.slice(2).replace(/\*\*$/, '')}
        </strong>
      );
    }
    return <em key={i}>{piece.slice(1, -1)}</em>;
  });
}

interface ListItem {
  text: string;
  nested: boolean;
}

type Block =
  | { kind: 'paragraph'; lines: string[] }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; start: number; items: ListItem[] };

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | null = null;

  for (const line of text.split('\n')) {
    if (!line.trim()) {
      // A blank line ends a paragraph, but models often put blank lines between list items.
      if (open?.kind === 'paragraph') open = null;
      continue;
    }

    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      blocks.push({ kind: 'heading', text: heading[1].replaceAll('**', '') });
      open = null;
      continue;
    }

    const item = line.match(/^(\s*)(?:[*+-]|(\d+)[.)])\s+(.*)$/);
    if (item) {
      const [, indent, number, content] = item;
      const ordered = number !== undefined;
      const nested: boolean = open?.kind === 'list' && indent.length >= 2;
      if (open?.kind !== 'list' || (!nested && open.ordered !== ordered)) {
        open = { kind: 'list', ordered, start: ordered ? Number(number) : 1, items: [] };
        blocks.push(open);
      }
      open.items.push({ text: content, nested });
      continue;
    }

    if (open?.kind !== 'paragraph') {
      open = { kind: 'paragraph', lines: [] };
      blocks.push(open);
    }
    open.lines.push(line);
  }

  return blocks;
}

function List({ ordered, start, items }: { ordered: boolean; start: number; items: ListItem[] }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag className={`${ordered ? 'list-decimal' : 'list-disc'} pl-6 space-y-1`}>
      {items.map((item, i) => {
        if (item.nested) {
          return (
            <li key={i} className="ml-5 list-[circle]">
              {inline(item.text)}
            </li>
          );
        }
        // Numbered explicitly, because nested bullets would otherwise use up a number each.
        const position = items.slice(0, i).filter((other) => !other.nested).length;
        return (
          <li key={i} value={ordered ? start + position : undefined}>
            {inline(item.text)}
          </li>
        );
      })}
    </Tag>
  );
}

export function MessageText({ text }: { text: string }) {
  return (
    <div className="space-y-3 leading-relaxed wrap-anywhere">
      {parse(text).map((block, i) => {
        if (block.kind === 'list') return <List key={i} {...block} />;
        if (block.kind === 'heading') {
          return (
            <p key={i} className="font-semibold">
              {block.text}
            </p>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {inline(block.lines.join('\n'))}
          </p>
        );
      })}
    </div>
  );
}
