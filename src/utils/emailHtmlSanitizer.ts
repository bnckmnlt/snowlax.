import { decodeHtmlEntities } from './gmailFormat';

export type EmailAstNode =
  | { type: 'text'; value: string }
  | { type: 'break' }
  | { type: 'hr' }
  | { type: 'heading'; level: 1 | 2 | 3 | 4; children: EmailAstNode[] }
  | { type: 'paragraph'; children: EmailAstNode[] }
  | { type: 'block'; callout?: boolean; children: EmailAstNode[] }
  | { type: 'strong'; children: EmailAstNode[] }
  | { type: 'em'; children: EmailAstNode[] }
  | { type: 'underline'; children: EmailAstNode[] }
  | { type: 'code'; inline: boolean; value: string }
  | { type: 'blockquote'; children: EmailAstNode[] }
  | { type: 'list'; ordered: boolean; items: EmailAstNode[][] }
  | {
      type: 'link';
      href: string;
      isButton: boolean;
      domainLabel: string;
      children: EmailAstNode[];
    }
  | {
      type: 'image';
      src: string;
      alt: string;
      maxWidthPx?: number;
    }
  | {
      type: 'table';
      rows: Array<{
        cells: Array<{
          isHeader: boolean;
          children: EmailAstNode[];
        }>;
      }>;
    };

export interface ParsedEmailDocument {
  mainNodes: EmailAstNode[];
  quotedNodes: EmailAstNode[];
  hasRichFormatting: boolean;
}

const DROPPED_TAGS = new Set([
  'script',
  'style',
  'head',
  'meta',
  'link',
  'title',
  'noscript',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'svg',
  'math',
  'canvas',
  'video',
  'audio',
  'base',
]);

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const TRACKING_URL_PATTERNS =
  /(\/pixel\b|\/track(ing)?\b|open\.substack\.com\/pub\/.*\/o\?|list-manage\.com\/track\/open|sendgrid\.net\/wf\/open|spacer\.gif|1x1\.gif|pixel\.gif|beacon)/i;

const QUOTED_CONTAINER_CLASS_RE =
  /\b(gmail_quote|gmail_extra|yahoo_quoted|moz-cite-prefix|protonmail_quote|outlookMessageHeader)\b/i;

const PLAIN_QUOTE_HEADER_RE =
  /^(On .{6,120} wrote:|-{3,}\s*Original Message\s*-{3,}|From:\s+.+\nSent:\s+.+)$/im;

/**
 * Validates untrusted URLs from email links/images, allowing strictly http(s)
 * (and mailto: for anchor links only) while blocking javascript:, data:, file:, blob:, etc.
 */
export function sanitizeSafeUrl(rawUrl: string, allowMailto = false): string | null {
  if (!rawUrl) return null;
  const decoded = decodeHtmlEntities(rawUrl)
    .replace(/[\u0000-\u001F\u007F\s]+/g, '')
    .trim();
  if (!decoded) return null;

  try {
    const parsed = new URL(decoded);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'https:' || protocol === 'http:') {
      return parsed.toString();
    }
    if (allowMailto && protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatFriendlyUrlLabel(safeUrl: string): string {
  try {
    const parsed = new URL(safeUrl);
    if (parsed.protocol === 'mailto:') {
      return parsed.pathname;
    }
    const host = parsed.hostname.replace(/^www\./i, '');
    const cleanPath = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
    const truncatedPath =
      cleanPath.length > 26 ? `${cleanPath.slice(0, 24)}…` : cleanPath;
    return `${host}${truncatedPath}`;
  } catch {
    return 'External link';
  }
}

interface RawHtmlElement {
  kind: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: RawHtmlNode[];
}

interface RawHtmlText {
  kind: 'text';
  value: string;
}

type RawHtmlNode = RawHtmlElement | RawHtmlText;

function parseAttributes(attrChunk: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrChunk)) !== null) {
    const key = match[1].toLowerCase();
    if (key.startsWith('on')) continue; // strip all event handlers at parse time
    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(rawVal);
  }
  return attrs;
}

/**
 * Lightweight, zero-DOM-execution HTML tokenizer that builds a tree identically
 * in Node unit tests and browser runtimes without ever invoking innerHTML.
 */
function tokenizeHtmlToTree(rawHtml: string): RawHtmlElement {
  const cleaned = rawHtml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<(script|style|head|title|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  const root: RawHtmlElement = { kind: 'element', tag: 'root', attrs: {}, children: [] };
  const stack: RawHtmlElement[] = [root];

  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      const textSlice = cleaned.slice(lastIndex, match.index);
      if (textSlice) {
        stack[stack.length - 1].children.push({
          kind: 'text',
          value: decodeHtmlEntities(textSlice),
        });
      }
    }

    const fullMatch = match[0];
    const tag = match[1].toLowerCase();
    const attrPart = match[2] ?? '';
    const isClosing = fullMatch.startsWith('</');
    const isSelfClosing = fullMatch.endsWith('/>') || VOID_TAGS.has(tag);

    if (isClosing) {
      for (let i = stack.length - 1; i >= 1; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
    } else if (!DROPPED_TAGS.has(tag)) {
      // Auto-close sibling <p> or <li> when a new one starts without closing tag
      if (tag === 'li' && stack[stack.length - 1].tag === 'li') {
        stack.pop();
      } else if (tag === 'p' && stack[stack.length - 1].tag === 'p') {
        stack.pop();
      } else if ((tag === 'td' || tag === 'th') && (stack[stack.length - 1].tag === 'td' || stack[stack.length - 1].tag === 'th')) {
        stack.pop();
      } else if (tag === 'tr' && stack[stack.length - 1].tag === 'tr') {
        stack.pop();
      }

      const el: RawHtmlElement = {
        kind: 'element',
        tag,
        attrs: parseAttributes(attrPart),
        children: [],
      };
      stack[stack.length - 1].children.push(el);
      if (!isSelfClosing) {
        stack.push(el);
      }
    }

    lastIndex = tagRe.lastIndex;
  }

  if (lastIndex < cleaned.length) {
    const tail = cleaned.slice(lastIndex);
    if (tail) {
      stack[stack.length - 1].children.push({
        kind: 'text',
        value: decodeHtmlEntities(tail),
      });
    }
  }

  return root;
}

function getPlainTextOfElement(node: RawHtmlNode): string {
  if (node.kind === 'text') return node.value;
  if (node.tag === 'br') return '\n';
  return node.children.map(getPlainTextOfElement).join('');
}

function isHiddenStyle(style: string): boolean {
  if (!style) return false;
  return /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\b|font-size\s*:\s*0(px)?\b|max-height\s*:\s*0\b/i.test(
    style
  );
}

function isTrackingOrTinyImage(el: RawHtmlElement, safeSrc: string): boolean {
  if (TRACKING_URL_PATTERNS.test(safeSrc)) return true;
  const style = el.attrs.style ?? '';
  if (isHiddenStyle(style)) return true;

  const w = Number.parseInt(el.attrs.width ?? '', 10);
  const h = Number.parseInt(el.attrs.height ?? '', 10);
  if ((Number.isFinite(w) && w <= 3) || (Number.isFinite(h) && h <= 3)) {
    return true;
  }
  if (/\bwidth\s*:\s*[012]px\b|\bheight\s*:\s*[012]px\b/i.test(style)) {
    return true;
  }
  return false;
}

function looksLikeCtaButton(el: RawHtmlElement, parentTag?: string, parentAttrs?: Record<string, string>): boolean {
  const style = el.attrs.style ?? '';
  const cls = el.attrs.class ?? '';
  const parentStyle = parentAttrs?.style ?? '';
  const parentBg = parentAttrs?.bgcolor ?? '';

  if (/\b(btn|button|cta)\b/i.test(cls)) return true;

  const hasButtonBg =
    /background(-color)?\s*:\s*(?!transparent|none|#fff(?:fff)?\b|white\b|rgba?\(255,\s*255,\s*255)/i.test(
      style
    ) && /padding|inline-block|border-radius/i.test(style);

  if (hasButtonBg) return true;

  if (
    (parentTag === 'td' || parentTag === 'div') &&
    (Boolean(parentBg && !/^#?f{3,6}$|^white$/i.test(parentBg)) ||
      /background(-color)?\s*:\s*(?!transparent|none|#fff(?:fff)?\b|white\b)/i.test(parentStyle))
  ) {
    const labelLen = getPlainTextOfElement(el).trim().length;
    if (labelLen >= 2 && labelLen <= 48) {
      return true;
    }
  }

  return false;
}

function looksLikeCalloutBox(el: RawHtmlElement): boolean {
  const style = el.attrs.style ?? '';
  const bg = el.attrs.bgcolor ?? '';
  const hasTint =
    Boolean(bg && !/^#?f{6}$|^white$/i.test(bg.trim())) ||
    /background(-color)?\s*:\s*(?!transparent|none|#fff(?:fff)?\b|white\b)/i.test(style);
  const hasBoxCue = /padding|border/i.test(style) || Boolean(bg);
  const textLen = getPlainTextOfElement(el).trim().length;
  return hasTint && hasBoxCue && textLen >= 16 && textLen <= 900;
}

function hasMeaningfulContent(nodes: EmailAstNode[]): boolean {
  return nodes.some((n) => {
    if (n.type === 'text') return n.value.trim().length > 0;
    if (n.type === 'image' || n.type === 'hr' || n.type === 'table' || n.type === 'code') return true;
    if (n.type === 'list') return n.items.length > 0;
    if ('children' in n) return hasMeaningfulContent(n.children);
    return false;
  });
}

function normalizeInlineWhitespace(nodes: EmailAstNode[]): EmailAstNode[] {
  const merged: EmailAstNode[] = [];
  for (const node of nodes) {
    if (node.type === 'text') {
      const normalized = node.value.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ');
      if (!normalized) continue;
      const prev = merged[merged.length - 1];
      if (prev?.type === 'text') {
        prev.value = `${prev.value}${normalized}`.replace(/ {2,}/g, ' ');
      } else {
        merged.push({ type: 'text', value: normalized });
      }
    } else {
      merged.push(node);
    }
  }
  return merged;
}

function collectTableRows(tableEl: RawHtmlElement): RawHtmlElement[] {
  const rows: RawHtmlElement[] = [];
  const walk = (el: RawHtmlElement) => {
    for (const child of el.children) {
      if (child.kind !== 'element') continue;
      if (child.tag === 'tr') {
        rows.push(child);
      } else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') {
        walk(child);
      }
    }
  };
  walk(tableEl);
  return rows;
}

function isQuotedContainer(el: RawHtmlElement): boolean {
  const cls = el.attrs.class ?? '';
  const id = el.attrs.id ?? '';
  if (QUOTED_CONTAINER_CLASS_RE.test(cls)) return true;
  if (/^(appendonsend|divRplyFwdMsg|gmail_quote)$/i.test(id)) return true;
  if (el.tag === 'blockquote' && (cls.includes('gmail_quote') || el.attrs.type === 'cite')) {
    return true;
  }
  return false;
}

export function parseEmailHtmlToDocument(rawHtml: string): ParsedEmailDocument {
  const tree = tokenizeHtmlToTree(rawHtml);
  const quotedNodes: EmailAstNode[] = [];
  let richMarkerCount = 0;

  const convertChildren = (
    children: RawHtmlNode[],
    parentTag?: string,
    parentAttrs?: Record<string, string>,
    insideQuote = false
  ): EmailAstNode[] => {
    const out: EmailAstNode[] = [];
    for (const child of children) {
      const converted = convertNode(child, parentTag, parentAttrs, insideQuote);
      out.push(...converted);
    }
    return normalizeInlineWhitespace(out);
  };

  const convertNode = (
    node: RawHtmlNode,
    parentTag?: string,
    parentAttrs?: Record<string, string>,
    insideQuote = false
  ): EmailAstNode[] => {
    if (node.kind === 'text') {
      if (!node.value) return [];
      return [{ type: 'text', value: node.value }];
    }

    const style = node.attrs.style ?? '';
    if (isHiddenStyle(style) || node.attrs.hidden !== undefined) {
      // Skip hidden preheader text & invisible blocks
      return [];
    }

    if (!insideQuote && isQuotedContainer(node)) {
      const qChildren = convertChildren(node.children, node.tag, node.attrs, true);
      if (hasMeaningfulContent(qChildren)) {
        quotedNodes.push({ type: 'block', children: qChildren });
      }
      return [];
    }

    const tag = node.tag;

    if (tag === 'br') {
      return [{ type: 'break' }];
    }

    if (tag === 'hr') {
      richMarkerCount += 1;
      return [{ type: 'hr' }];
    }

    if (tag === 'img') {
      const safeSrc = sanitizeSafeUrl(node.attrs.src ?? '', false);
      if (!safeSrc || isTrackingOrTinyImage(node, safeSrc)) {
        return [];
      }
      richMarkerCount += 1;
      const parsedW = Number.parseInt(node.attrs.width ?? '', 10);
      return [
        {
          type: 'image',
          src: safeSrc,
          alt: (node.attrs.alt ?? '').trim() || 'Email illustration',
          maxWidthPx: Number.isFinite(parsedW) && parsedW >= 24 && parsedW <= 700 ? parsedW : undefined,
        },
      ];
    }

    if (tag === 'a') {
      const safeHref = sanitizeSafeUrl(node.attrs.href ?? '', true);
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      const textContent = getPlainTextOfElement(node).trim();

      if (!safeHref) {
        return children;
      }

      richMarkerCount += 1;
      const isButton = looksLikeCtaButton(node, parentTag, parentAttrs);
      const effectiveChildren: EmailAstNode[] = hasMeaningfulContent(children)
        ? children
        : [{ type: 'text', value: textContent || formatFriendlyUrlLabel(safeHref) }];

      return [
        {
          type: 'link',
          href: safeHref,
          isButton,
          domainLabel: formatFriendlyUrlLabel(safeHref),
          children: effectiveChildren,
        },
      ];
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      richMarkerCount += 1;
      const levelNum = Math.min(4, Math.max(1, Number(tag[1]) || 3)) as 1 | 2 | 3 | 4;
      return [{ type: 'heading', level: levelNum, children }];
    }

    if (tag === 'strong' || tag === 'b') {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      richMarkerCount += 1;
      return [{ type: 'strong', children }];
    }

    if (tag === 'em' || tag === 'i') {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      richMarkerCount += 1;
      return [{ type: 'em', children }];
    }

    if (tag === 'u') {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      return [{ type: 'underline', children }];
    }

    if (tag === 'code' || tag === 'pre') {
      const rawCode = getPlainTextOfElement(node).replace(/^\n+|\n+$/g, '');
      if (!rawCode.trim()) return [];
      richMarkerCount += 1;
      return [{ type: 'code', inline: tag === 'code' && parentTag !== 'pre', value: rawCode }];
    }

    if (tag === 'ul' || tag === 'ol') {
      const items: EmailAstNode[][] = [];
      for (const child of node.children) {
        if (child.kind === 'element' && child.tag === 'li') {
          const itemChildren = convertChildren(child.children, 'li', child.attrs, insideQuote);
          if (hasMeaningfulContent(itemChildren)) {
            items.push(itemChildren);
          }
        }
      }
      if (items.length === 0) return [];
      richMarkerCount += 1;
      return [{ type: 'list', ordered: tag === 'ol', items }];
    }

    if (tag === 'blockquote') {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      richMarkerCount += 1;
      return [{ type: 'blockquote', children }];
    }

    if (tag === 'table') {
      const role = (node.attrs.role ?? '').toLowerCase();
      const rawRows = collectTableRows(node);
      if (rawRows.length === 0) {
        return convertChildren(node.children, tag, node.attrs, insideQuote);
      }

      const cellCounts = rawRows.map(
        (r) =>
          r.children.filter(
            (c): c is RawHtmlElement => c.kind === 'element' && (c.tag === 'td' || c.tag === 'th')
          ).length
      );
      const maxCols = Math.max(0, ...cellCounts);
      const hasNestedTables = rawRows.some((r) =>
        r.children.some(
          (cell) =>
            cell.kind === 'element' &&
            cell.children.some((inner) => inner.kind === 'element' && inner.tag === 'table')
        )
      );
      const hasHeaderCells = rawRows.some((r) =>
        r.children.some((c) => c.kind === 'element' && c.tag === 'th')
      );

      // Unwrap 1-column or presentation layout tables cleanly into vertical blocks
      const isLayoutTable =
        role === 'presentation' ||
        maxCols <= 1 ||
        hasNestedTables ||
        (maxCols === 2 && rawRows.length === 1 && !hasHeaderCells);

      if (isLayoutTable) {
        const blocks: EmailAstNode[] = [];
        for (const r of rawRows) {
          for (const cell of r.children) {
            if (cell.kind === 'element' && (cell.tag === 'td' || cell.tag === 'th')) {
              const cellNodes = convertChildren(cell.children, cell.tag, cell.attrs, insideQuote);
              if (hasMeaningfulContent(cellNodes)) {
                blocks.push({
                  type: 'block',
                  callout: looksLikeCalloutBox(cell),
                  children: cellNodes,
                });
              }
            }
          }
        }
        return blocks;
      }

      // Genuine multi-column data table (e.g., interview agenda, schedule, receipt items)
      const parsedRows = rawRows
        .map((r) => {
          const cells = r.children
            .filter(
              (c): c is RawHtmlElement => c.kind === 'element' && (c.tag === 'td' || c.tag === 'th')
            )
            .map((c) => ({
              isHeader: c.tag === 'th',
              children: convertChildren(c.children, c.tag, c.attrs, insideQuote),
            }));
          return { cells };
        })
        .filter((r) => r.cells.some((c) => hasMeaningfulContent(c.children)));

      if (parsedRows.length === 0) return [];
      richMarkerCount += 2;
      return [{ type: 'table', rows: parsedRows }];
    }

    if (tag === 'p') {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      return [{ type: 'paragraph', children }];
    }

    if (
      tag === 'div' ||
      tag === 'section' ||
      tag === 'article' ||
      tag === 'header' ||
      tag === 'footer' ||
      tag === 'main' ||
      tag === 'center'
    ) {
      const children = convertChildren(node.children, tag, node.attrs, insideQuote);
      if (!hasMeaningfulContent(children)) return [];
      return [
        {
          type: 'block',
          callout: looksLikeCalloutBox(node),
          children,
        },
      ];
    }

    // Default inline/container pass-through (span, font, tbody, tr, td, etc.)
    return convertChildren(node.children, tag, node.attrs, insideQuote);
  };

  const mainNodes = convertChildren(tree.children);
  return {
    mainNodes,
    quotedNodes,
    hasRichFormatting: richMarkerCount > 0,
  };
}

function linkifyPlainTextLine(line: string): EmailAstNode[] {
  const urlRe = /(https?:\/\/[^\s<>")]+)/gi;
  const nodes: EmailAstNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = urlRe.exec(line)) !== null) {
    if (match.index > lastIdx) {
      nodes.push({ type: 'text', value: line.slice(lastIdx, match.index) });
    }
    let candidate = match[1];
    let trailingPunct = '';
    while (/[.,!?;:)\]]$/.test(candidate)) {
      trailingPunct = candidate.slice(-1) + trailingPunct;
      candidate = candidate.slice(0, -1);
    }
    const safeHref = sanitizeSafeUrl(candidate, false);
    if (safeHref) {
      const friendly = formatFriendlyUrlLabel(safeHref);
      const isMeetingUrl = /(meet\.google\.com|zoom\.us|teams\.microsoft\.com|calendly\.com)/i.test(
        safeHref
      );
      nodes.push({
        type: 'link',
        href: safeHref,
        isButton: isMeetingUrl && line.trim() === match[0].trim(),
        domainLabel: friendly,
        children: [{ type: 'text', value: candidate.length > 56 ? friendly : candidate }],
      });
    } else {
      nodes.push({ type: 'text', value: candidate });
    }
    if (trailingPunct) {
      nodes.push({ type: 'text', value: trailingPunct });
    }
    lastIdx = urlRe.lastIndex;
  }

  if (lastIdx < line.length) {
    nodes.push({ type: 'text', value: line.slice(lastIdx) });
  }

  return nodes.length > 0 ? nodes : [{ type: 'text', value: line }];
}

function convertPlainChunkToNodes(textChunk: string): EmailAstNode[] {
  const normalized = textChunk.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const out: EmailAstNode[] = [];

  for (const rawBlock of blocks) {
    const trimmed = rawBlock.trim();
    if (!trimmed) continue;

    if (/^[-=_*]{4,}$/.test(trimmed)) {
      out.push({ type: 'hr' });
      continue;
    }

    const lines = trimmed.split('\n');
    const allQuoted = lines.every((l) => /^\s*>/.test(l));
    if (allQuoted) {
      const stripped = lines.map((l) => l.replace(/^\s*>+\s?/, '')).join('\n');
      out.push({
        type: 'blockquote',
        children: convertPlainChunkToNodes(stripped),
      });
      continue;
    }

    const bulletRe = /^\s*(?:[-*•]|\d+[.)])\s+\S/;
    let paragraphBuffer: string[] = [];
    let bulletBuffer: string[] = [];

    const flushParagraph = () => {
      if (paragraphBuffer.length === 0) return;
      const inlineChildren: EmailAstNode[] = [];
      paragraphBuffer.forEach((line, idx) => {
        if (idx > 0) inlineChildren.push({ type: 'break' });
        inlineChildren.push(...linkifyPlainTextLine(line));
      });
      out.push({ type: 'paragraph', children: inlineChildren });
      paragraphBuffer = [];
    };

    const flushBullets = () => {
      if (bulletBuffer.length === 0) return;
      const ordered = /^\s*\d+[.)]\s+/.test(bulletBuffer[0]);
      const items = bulletBuffer.map((l) =>
        linkifyPlainTextLine(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))
      );
      out.push({ type: 'list', ordered, items });
      bulletBuffer = [];
    };

    for (const line of lines) {
      if (bulletRe.test(line)) {
        flushParagraph();
        bulletBuffer.push(line);
      } else {
        flushBullets();
        paragraphBuffer.push(line);
      }
    }
    flushParagraph();
    flushBullets();
  }

  return out;
}

/**
 * Formats plain-text emails cleanly with paragraphs, clickable condensed URLs,
 * bullet lists, and collapsible quoted reply history.
 */
export function parsePlainTextToDocument(plainText: string): ParsedEmailDocument {
  const cleaned = plainText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return { mainNodes: [], quotedNodes: [], hasRichFormatting: false };
  }

  const quoteMatch = PLAIN_QUOTE_HEADER_RE.exec(cleaned);
  if (quoteMatch && quoteMatch.index > 20) {
    const mainText = cleaned.slice(0, quoteMatch.index).trim();
    const quotedText = cleaned.slice(quoteMatch.index).trim();
    return {
      mainNodes: convertPlainChunkToNodes(mainText),
      quotedNodes: convertPlainChunkToNodes(quotedText),
      hasRichFormatting: false,
    };
  }

  return {
    mainNodes: convertPlainChunkToNodes(cleaned),
    quotedNodes: [],
    hasRichFormatting: false,
  };
}
