export type RichDescriptionBlock =
  | { type: 'heading'; text: string; level: 1 | 2 }
  | { type: 'paragraph'; text: string }
  | { type: 'bullet_list'; items: string[] }
  | { type: 'ordered_list'; items: string[] }
  | { type: 'checklist'; items: { text: string; checked: boolean }[] }
  | { type: 'callout'; text: string }
  | { type: 'link'; label: string; url: string }
  | { type: 'image'; url: string; alt?: string };

export type RichDescriptionTemplate =
  | 'heading'
  | 'bullet_list'
  | 'checklist'
  | 'callout'
  | 'link'
  | 'ordered_list';

export type RichDescriptionSelection = {
  start: number;
  end: number;
};

export type RichDescriptionEditResult = {
  value: string;
  selection: RichDescriptionSelection;
};

type DocNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
};

export function buildRichDescriptionFromMarkdown(markdown: string) {
  const blocks = parseMarkdownBlocks(markdown);
  return buildRichDescriptionFromBlocks(blocks);
}

export function buildRichDescriptionFromBlocks(blocks: RichDescriptionBlock[]) {
  return {
    blocks,
    descriptionJSON: JSON.stringify({
      type: 'doc',
      content: blocks.flatMap((block) => serializeBlock(block)),
    }),
    descriptionText: summarizeBlocks(blocks),
  };
}

export function descriptionDraftFromStored(descriptionJSON: string, descriptionText: string) {
  const blocks = parseStoredDescription(descriptionJSON);
  if (blocks.length > 0) {
    return markdownFromRichDescriptionBlocks(blocks);
  }
  return descriptionText.trim();
}

export function appendRichDescriptionTemplate(currentValue: string, template: RichDescriptionTemplate) {
  const nextSnippet = templateSnippet(template);
  return appendRichDescriptionSnippet(currentValue, nextSnippet);
}

export function applyRichDescriptionTemplateToRange(
  currentValue: string,
  template: RichDescriptionTemplate,
  selection: RichDescriptionSelection,
) {
  return applyRichDescriptionTemplateEdit(
    currentValue,
    template,
    selection,
  ).value;
}

export function applyRichDescriptionTemplateEdit(
  currentValue: string,
  template: RichDescriptionTemplate,
  selection: RichDescriptionSelection,
): RichDescriptionEditResult {
  const range = normalizeSelection(currentValue, selection);
  if (range.start === range.end) {
    return insertRichDescriptionSnippetEdit(
      currentValue,
      templateSnippet(template),
      range,
    );
  }

  const selectedText = currentValue.slice(range.start, range.end);
  const nextSelectedText = formatSelectedTemplate(selectedText, template);
  return replaceRangeWithSelection(currentValue, range, nextSelectedText);
}

export function appendRichDescriptionImage(currentValue: string, url: string, alt?: string) {
  const safeAlt = (alt ?? '').replace(/[\r\n]+/g, ' ').trim();
  return appendRichDescriptionSnippet(
    currentValue,
    `![${escapeMarkdownImageAlt(safeAlt)}](${url})`,
  );
}

export function applyRichDescriptionImageToRange(
  currentValue: string,
  url: string,
  alt: string | undefined,
  selection: RichDescriptionSelection,
) {
  return applyRichDescriptionImageEdit(
    currentValue,
    url,
    alt,
    selection,
  ).value;
}

export function applyRichDescriptionImageEdit(
  currentValue: string,
  url: string,
  alt: string | undefined,
  selection: RichDescriptionSelection,
): RichDescriptionEditResult {
  const safeAlt = (alt ?? '').replace(/[\r\n]+/g, ' ').trim();
  const snippet = `![${escapeMarkdownImageAlt(safeAlt)}](${url})`;
  const range = normalizeSelection(currentValue, selection);
  if (range.start === range.end) {
    return insertRichDescriptionSnippetEdit(currentValue, snippet, range);
  }
  return replaceRangeWithSelection(currentValue, range, snippet);
}

export function appendRichDescriptionLink(
  currentValue: string,
  label: string,
  url: string,
) {
  const safeLabel = label.replace(/[\r\n]+/g, ' ').trim();
  const safeURL = url.replace(/[\r\n]+/g, '').trim();
  return appendRichDescriptionSnippet(
    currentValue,
    `[${safeLabel}](${safeURL})`,
  );
}

export function applyRichDescriptionLinkToRange(
  currentValue: string,
  label: string,
  url: string,
  selection: RichDescriptionSelection,
) {
  return applyRichDescriptionLinkEdit(
    currentValue,
    label,
    url,
    selection,
  ).value;
}

export function applyRichDescriptionLinkEdit(
  currentValue: string,
  label: string,
  url: string,
  selection: RichDescriptionSelection,
): RichDescriptionEditResult {
  const safeLabel = label.replace(/[\r\n]+/g, ' ').trim();
  const safeURL = url.replace(/[\r\n]+/g, '').trim();
  const snippet = `[${safeLabel}](${safeURL})`;
  const range = normalizeSelection(currentValue, selection);
  if (range.start === range.end) {
    return insertRichDescriptionSnippetEdit(currentValue, snippet, range);
  }
  return replaceRangeWithSelection(currentValue, range, snippet);
}

export function insertRichDescriptionSnippetAtRange(
  currentValue: string,
  nextSnippet: string,
  selection: RichDescriptionSelection,
) {
  return insertRichDescriptionSnippetEdit(
    currentValue,
    nextSnippet,
    selection,
  ).value;
}

export function insertRichDescriptionSnippetEdit(
  currentValue: string,
  nextSnippet: string,
  selection: RichDescriptionSelection,
): RichDescriptionEditResult {
  const range = normalizeSelection(currentValue, selection);
  const before = currentValue.slice(0, range.start);
  const after = currentValue.slice(range.end);
  const trimmedSnippet = nextSnippet.trim();
  const prefix = blockBoundaryAfter(before);
  const suffix = blockBoundaryBefore(after);
  const inserted = `${prefix}${trimmedSnippet}${suffix}`;
  const cursor = before.length + inserted.length;

  return {
    value: `${before}${inserted}${after}`,
    selection: { start: cursor, end: cursor },
  };
}

export function markdownFromRichDescriptionBlocks(blocks: RichDescriptionBlock[]) {
  return markdownFromBlocks(blocks);
}

function appendRichDescriptionSnippet(currentValue: string, nextSnippet: string) {
  const trimmed = currentValue.replace(/\s+$/, '');
  return trimmed ? `${trimmed}\n\n${nextSnippet}` : nextSnippet;
}

function normalizeSelection(
  currentValue: string,
  selection: RichDescriptionSelection,
) {
  const start = Math.max(0, Math.min(selection.start, currentValue.length));
  const end = Math.max(0, Math.min(selection.end, currentValue.length));
  return start <= end ? { start, end } : { start: end, end: start };
}

function replaceRange(
  currentValue: string,
  selection: RichDescriptionSelection,
  replacement: string,
) {
  return `${currentValue.slice(0, selection.start)}${replacement}${currentValue.slice(selection.end)}`;
}

function replaceRangeWithSelection(
  currentValue: string,
  selection: RichDescriptionSelection,
  replacement: string,
): RichDescriptionEditResult {
  const cursor = selection.start + replacement.length;
  return {
    value: replaceRange(currentValue, selection, replacement),
    selection: { start: cursor, end: cursor },
  };
}

function blockBoundaryAfter(before: string) {
  if (!before.trim()) {
    return '';
  }
  const newlineRun = before.match(/\n+$/)?.[0].length ?? 0;
  return '\n'.repeat(Math.max(0, 2 - newlineRun));
}

function blockBoundaryBefore(after: string) {
  if (!after.trim()) {
    return '';
  }
  const newlineRun = after.match(/^\n+/)?.[0].length ?? 0;
  return '\n'.repeat(Math.max(0, 2 - newlineRun));
}

function formatSelectedTemplate(
  selectedText: string,
  template: RichDescriptionTemplate,
) {
  if (template === 'link') {
    return selectedText;
  }

  let orderedIndex = 1;
  return selectedText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      if (!line.trim()) {
        return line;
      }

      switch (template) {
        case 'heading':
          return `## ${line}`;
        case 'bullet_list':
          return `- ${line}`;
        case 'checklist':
          return `- [ ] ${line}`;
        case 'callout':
          return `> ${line}`;
        case 'ordered_list': {
          const formatted = `${orderedIndex}. ${line}`;
          orderedIndex += 1;
          return formatted;
        }
      }
    })
    .join('\n');
}

function parseMarkdownBlocks(markdown: string): RichDescriptionBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: RichDescriptionBlock[] = [];

  for (let index = 0; index < lines.length; ) {
    const rawLine = lines[index] ?? '';
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) {
      index += 1;
      continue;
    }

    const headingMatch = trimmedLine.match(/^(#{1,2})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length === 1 ? 1 : 2,
        text: headingMatch[2].trim(),
      });
      index += 1;
      continue;
    }

    const imageMatch = trimmedLine.match(/^!\[(.*?)\]\((.+)\)$/);
    if (imageMatch) {
      const url = imageMatch[2].trim();
      if (url) {
        blocks.push({
          type: 'image',
          url,
          alt: imageMatch[1].trim() || undefined,
        });
      }
      index += 1;
      continue;
    }

    const linkMatch = trimmedLine.match(/^\[(.+?)\]\((https?:\/\/.+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1].trim();
      const url = linkMatch[2].trim();
      if (label && url) {
        blocks.push({
          type: 'link',
          label,
          url,
        });
      }
      index += 1;
      continue;
    }

    if (/^>\s+/.test(trimmedLine)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^>\s+/.test(lines[index]?.trim() ?? '')) {
        quoteLines.push((lines[index] ?? '').trim().replace(/^>\s+/, ''));
        index += 1;
      }
      const callout = quoteLines.join(' ').trim();
      if (callout) {
        blocks.push({ type: 'callout', text: callout });
      }
      continue;
    }

    if (/^[-*]\s+\[[ xX]\]\s+/.test(trimmedLine)) {
      const items: { text: string; checked: boolean }[] = [];
      while (index < lines.length && /^[-*]\s+\[[ xX]\]\s+/.test(lines[index]?.trim() ?? '')) {
        const checklistLine = (lines[index] ?? '').trim();
        const match = checklistLine.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
        if (match) {
          items.push({
            checked: match[1].toLowerCase() === 'x',
            text: match[2].trim(),
          });
        }
        index += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'checklist', items });
      }
      continue;
    }

    if (/^\d+\.\s+/.test(trimmedLine)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\.\s+/.test(lines[index]?.trim() ?? '')) {
        items.push((lines[index] ?? '').trim().replace(/^\d+\.\s+/, '').trim());
        index += 1;
      }
      const filteredItems = items.filter(Boolean);
      if (filteredItems.length > 0) {
        blocks.push({ type: 'ordered_list', items: filteredItems });
      }
      continue;
    }

    if (/^[-*]\s+/.test(trimmedLine)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index]?.trim() ?? '') && !/^[-*]\s+\[[ xX]\]\s+/.test(lines[index]?.trim() ?? '')) {
        items.push((lines[index] ?? '').trim().replace(/^[-*]\s+/, '').trim());
        index += 1;
      }
      const filteredItems = items.filter(Boolean);
      if (filteredItems.length > 0) {
        blocks.push({ type: 'bullet_list', items: filteredItems });
      }
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const currentLine = lines[index] ?? '';
      const currentTrimmedLine = currentLine.trim();
      if (
        !currentTrimmedLine ||
        /^(#{1,2})\s+/.test(currentTrimmedLine) ||
        /^>\s+/.test(currentTrimmedLine) ||
        /^[-*]\s+/.test(currentTrimmedLine)
      ) {
        break;
      }
      paragraphLines.push(currentTrimmedLine);
      index += 1;
    }

    const paragraph = paragraphLines.join(' ').trim();
    if (paragraph) {
      blocks.push({ type: 'paragraph', text: paragraph });
    }
  }

  return blocks;
}

function serializeBlock(block: RichDescriptionBlock): DocNode[] {
  switch (block.type) {
    case 'heading':
      return [
        {
          type: 'heading',
          attrs: { level: block.level },
          content: block.text ? [textNode(block.text)] : [],
        },
      ];
    case 'paragraph':
      return [paragraphNode(block.text)];
    case 'bullet_list':
      return [
        {
          type: 'bulletList',
          content: block.items.map((item) => ({
            type: 'listItem',
            content: [paragraphNode(item)],
          })),
        },
      ];
    case 'ordered_list':
      return [
        {
          type: 'orderedList',
          attrs: { start: 1 },
          content: block.items.map((item) => ({
            type: 'listItem',
            content: [paragraphNode(item)],
          })),
        },
      ];
    case 'checklist':
      return [
        {
          type: 'taskList',
          content: block.items.map((item) => ({
            type: 'taskItem',
            attrs: { checked: item.checked },
            content: [paragraphNode(item.text)],
          })),
        },
      ];
    case 'callout':
      return [
        {
          type: 'blockquote',
          content: [paragraphNode(block.text)],
        },
      ];
    case 'link':
      return [
        {
          type: 'link',
          attrs: {
            href: block.url,
            label: block.label,
          },
        },
      ];
    case 'image':
      return [
        {
          type: 'image',
          attrs: {
            src: block.url,
            alt: block.alt ?? null,
          },
        },
      ];
  }
}

function parseStoredDescription(descriptionJSON: string) {
  const trimmed = descriptionJSON.trim();
  if (!trimmed) {
    return [];
  }

  try {
    const parsed = JSON.parse(trimmed) as DocNode;
    return parseDocNode(parsed);
  } catch {
    return [];
  }
}

function parseDocNode(node: DocNode | null | undefined): RichDescriptionBlock[] {
  if (!node || typeof node !== 'object') {
    return [];
  }

  switch (node.type) {
    case 'doc':
      return Array.isArray(node.content) ? node.content.flatMap((child) => parseDocNode(child)) : [];
    case 'heading': {
      const text = collectNodeText(node).trim();
      if (!text) {
        return [];
      }
      const level = node.attrs?.level === 1 ? 1 : 2;
      return [{ type: 'heading', level, text }];
    }
    case 'paragraph': {
      const text = collectNodeText(node).trim();
      return text ? [{ type: 'paragraph', text }] : [];
    }
    case 'blockquote': {
      const text = collectNodeText(node).trim();
      return text ? [{ type: 'callout', text }] : [];
    }
    case 'link': {
      const url = typeof node.attrs?.href === 'string' ? node.attrs.href.trim() : '';
      const label = typeof node.attrs?.label === 'string' ? node.attrs.label.trim() : '';
      if (!url || !label) {
        return [];
      }
      return [{ type: 'link', label, url }];
    }
    case 'image': {
      const url = typeof node.attrs?.src === 'string' ? node.attrs.src.trim() : '';
      if (!url) {
        return [];
      }
      const alt =
        typeof node.attrs?.alt === 'string' && node.attrs.alt.trim()
          ? node.attrs.alt.trim()
          : undefined;
      return [{ type: 'image', url, alt }];
    }
    case 'bulletList': {
      const items = Array.isArray(node.content)
        ? node.content.map((item) => collectNodeText(item).trim()).filter(Boolean)
        : [];
      return items.length > 0 ? [{ type: 'bullet_list', items }] : [];
    }
    case 'orderedList': {
      const items = Array.isArray(node.content)
        ? node.content.map((item) => collectNodeText(item).trim()).filter(Boolean)
        : [];
      return items.length > 0 ? [{ type: 'ordered_list', items }] : [];
    }
    case 'taskList': {
      const items = Array.isArray(node.content)
        ? node.content
            .map((item) => {
              const text = collectNodeText(item).trim();
              if (!text) {
                return null;
              }
              return {
                text,
                checked: item.attrs?.checked === true,
              };
            })
            .filter((item): item is { text: string; checked: boolean } => Boolean(item))
        : [];
      return items.length > 0 ? [{ type: 'checklist', items }] : [];
    }
    default:
      return [];
  }
}

function collectNodeText(node: DocNode | null | undefined): string {
  if (!node || typeof node !== 'object') {
    return '';
  }
  if (typeof node.text === 'string') {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return '';
  }
  return node.content.map((child) => collectNodeText(child)).join('');
}

function summarizeBlocks(blocks: RichDescriptionBlock[]) {
  return blocks
    .flatMap((block) => {
      switch (block.type) {
        case 'heading':
          return [block.text];
        case 'paragraph':
          return [block.text];
        case 'bullet_list':
          return block.items.map((item) => `- ${item}`);
        case 'ordered_list':
          return block.items.map((item, index) => `${index + 1}. ${item}`);
        case 'checklist':
          return block.items.map((item) => `- [${item.checked ? 'x' : ' '}] ${item.text}`);
        case 'callout':
          return [block.text];
        case 'link':
          return [`${block.label} ${block.url}`];
        case 'image':
          return [block.alt ? `[Image] ${block.alt}` : '[Image]'];
      }
    })
    .join('\n')
    .trim();
}

function markdownFromBlocks(blocks: RichDescriptionBlock[]) {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading':
          return `${'#'.repeat(block.level)} ${block.text}`;
        case 'paragraph':
          return block.text;
        case 'bullet_list':
          return block.items.map((item) => `- ${item}`).join('\n');
        case 'ordered_list':
          return block.items
            .map((item, index) => `${index + 1}. ${item}`)
            .join('\n');
        case 'checklist':
          return block.items.map((item) => `- [${item.checked ? 'x' : ' '}] ${item.text}`).join('\n');
        case 'callout':
          return `> ${block.text}`;
        case 'link':
          return `[${block.label}](${block.url})`;
        case 'image':
          return `![${escapeMarkdownImageAlt(block.alt ?? '')}](${block.url})`;
      }
    })
    .join('\n\n')
    .trim();
}

function templateSnippet(template: RichDescriptionTemplate) {
  switch (template) {
    case 'heading':
      return '## Section title';
    case 'bullet_list':
      return '- Key outcome\n- Constraint';
    case 'checklist':
      return '- [ ] Follow-up action\n- [x] Confirmed decision';
    case 'callout':
      return '> Stakeholder note';
    case 'link':
      return '[Reference link](https://example.com)';
    case 'ordered_list':
      return '1. First step\n2. Second step';
  }
}

function paragraphNode(text: string): DocNode {
  return {
    type: 'paragraph',
    content: text ? [textNode(text)] : [],
  };
}

function textNode(text: string): DocNode {
  return {
    type: 'text',
    text,
  };
}

function escapeMarkdownImageAlt(text: string) {
  return text.replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
}
