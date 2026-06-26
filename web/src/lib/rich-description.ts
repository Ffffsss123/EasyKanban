export type RichDescriptionBlock =
  | { type: "heading"; text: string; level: 1 | 2 }
  | { type: "paragraph"; text: string }
  | { type: "bullet_list"; items: string[] }
  | { type: "ordered_list"; items: string[] }
  | { type: "checklist"; items: Array<{ text: string; checked: boolean }> }
  | { type: "callout"; text: string }
  | { type: "link"; label: string; url: string }
  | { type: "image"; url: string; alt?: string };

type DocNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
};

export function descriptionBlocksFromStored(
  descriptionJSON?: string | null,
  descriptionText?: string | null,
) {
  const blocks = parseStoredDescription(descriptionJSON ?? "");
  if (blocks.length > 0) {
    return blocks;
  }

  const fallback = (descriptionText ?? "").trim();
  if (!fallback) {
    return [];
  }
  return [{ type: "paragraph", text: fallback }] satisfies RichDescriptionBlock[];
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
  if (!node || typeof node !== "object") {
    return [];
  }

  switch (node.type) {
    case "doc":
      return Array.isArray(node.content)
        ? node.content.flatMap((child) => parseDocNode(child))
        : [];
    case "heading": {
      const text = collectNodeText(node).trim();
      if (!text) {
        return [];
      }
      const level = node.attrs?.level === 1 ? 1 : 2;
      return [{ type: "heading", level, text }];
    }
    case "paragraph": {
      const text = collectNodeText(node).trim();
      return text ? [{ type: "paragraph", text }] : [];
    }
    case "blockquote": {
      const text = collectNodeText(node).trim();
      return text ? [{ type: "callout", text }] : [];
    }
    case "link": {
      const url = typeof node.attrs?.href === "string" ? node.attrs.href.trim() : "";
      const label =
        typeof node.attrs?.label === "string" ? node.attrs.label.trim() : "";
      if (!url || !label) {
        return [];
      }
      return [{ type: "link", label, url }];
    }
    case "image": {
      const url = typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
      if (!url) {
        return [];
      }
      const alt =
        typeof node.attrs?.alt === "string" && node.attrs.alt.trim()
          ? node.attrs.alt.trim()
          : undefined;
      return [{ type: "image", url, alt }];
    }
    case "bulletList": {
      const items = Array.isArray(node.content)
        ? node.content.map((item) => collectNodeText(item).trim()).filter(Boolean)
        : [];
      return items.length > 0 ? [{ type: "bullet_list", items }] : [];
    }
    case "orderedList": {
      const items = Array.isArray(node.content)
        ? node.content.map((item) => collectNodeText(item).trim()).filter(Boolean)
        : [];
      return items.length > 0 ? [{ type: "ordered_list", items }] : [];
    }
    case "taskList": {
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
      return items.length > 0 ? [{ type: "checklist", items }] : [];
    }
    default:
      return [];
  }
}

function collectNodeText(node: DocNode | null | undefined): string {
  if (!node || typeof node !== "object") {
    return "";
  }
  if (typeof node.text === "string") {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return "";
  }
  return node.content.map((child) => collectNodeText(child)).join("");
}
