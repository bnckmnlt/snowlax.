import type { EmailAddress, GmailHeader, GmailMessagePart } from '../types/inbox';

export function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers || headers.length === 0) return '';
  const target = name.toLowerCase();
  const found = headers.find((h) => h.name.toLowerCase() === target);
  return found?.value?.trim() ?? '';
}

export function parseEmailAddress(raw: string): EmailAddress {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { name: 'Unknown Sender', email: '', raw: '' };
  }

  const angleMatch = cleaned.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, '');
    const email = angleMatch[2].trim().toLowerCase();
    return {
      name: rawName || email.split('@')[0] || email,
      email,
      raw: cleaned,
    };
  }

  const emailMatch = cleaned.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch) {
    const email = emailMatch[0].toLowerCase();
    return {
      name: email.split('@')[0] || email,
      email,
      raw: cleaned,
    };
  }

  return { name: cleaned, email: '', raw: cleaned };
}

export function parseAddressList(raw: string): EmailAddress[] {
  if (!raw.trim()) return [];
  const entries: string[] = [];
  let current = '';
  let inQuotes = false;
  let angleDepth = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '"' && raw[i - 1] !== '\\') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === '<' && !inQuotes) {
      angleDepth += 1;
      current += ch;
    } else if (ch === '>' && !inQuotes && angleDepth > 0) {
      angleDepth -= 1;
      current += ch;
    } else if (ch === ',' && !inQuotes && angleDepth === 0) {
      if (current.trim()) entries.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) entries.push(current.trim());

  return entries
    .map((entry) => parseEmailAddress(entry))
    .filter((addr) => addr.email !== '' || addr.name !== 'Unknown Sender');
}

export function decodeBase64Url(data: string): string {
  if (!data) return '';
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLength);

  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  return Buffer.from(padded, 'base64').toString('utf-8');
}

export function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof globalThis.btoa === 'function'
      ? globalThis.btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  const withoutBlocks = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ');

  const withBreaks = withoutBlocks
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ');

  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(stripped)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface ExtractedMessageBodies {
  bodyText: string;
  bodyHtml: string;
  attachments: Array<{
    filename: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}

export function extractMessageBodies(payload?: GmailMessagePart): ExtractedMessageBodies {
  if (!payload) {
    return { bodyText: '', bodyHtml: '', attachments: [] };
  }

  const plainParts: string[] = [];
  const htmlParts: string[] = [];
  const attachments: Array<{ filename: string; mimeType: string; sizeBytes: number }> = [];

  const visit = (part: GmailMessagePart) => {
    const mime = (part.mimeType ?? '').toLowerCase();
    const filename = (part.filename ?? '').trim();

    if (filename && (part.body?.attachmentId || (part.body?.size ?? 0) > 0)) {
      attachments.push({
        filename,
        mimeType: mime || 'application/octet-stream',
        sizeBytes: part.body?.size ?? 0,
      });
    }

    if (mime === 'text/plain' && part.body?.data && !filename) {
      plainParts.push(decodeBase64Url(part.body.data));
      return;
    }
    if (mime === 'text/html' && part.body?.data && !filename) {
      htmlParts.push(decodeBase64Url(part.body.data));
      return;
    }
    if (part.parts && part.parts.length > 0) {
      for (const child of part.parts) {
        visit(child);
      }
      return;
    }
    if (part.body?.data && !mime && !filename) {
      plainParts.push(decodeBase64Url(part.body.data));
    }
  };

  visit(payload);

  const bodyHtml = htmlParts.join('\n\n').trim();
  const bodyText =
    plainParts.length > 0
      ? plainParts
          .join('\n\n')
          .replace(/\r\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      : bodyHtml
      ? stripHtmlToText(bodyHtml)
      : '';

  return {
    bodyText,
    bodyHtml,
    attachments,
  };
}

export function extractMessageBody(payload?: GmailMessagePart): string {
  return extractMessageBodies(payload).bodyText;
}

export interface ReplyMimeInput {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
}

export function buildReplyMimeMessage(input: ReplyMimeInput): string {
  const cleanTo = input.to.replace(/[\r\n]+/g, ' ').trim();
  const baseSubject = input.subject.replace(/[\r\n]+/g, ' ').trim() || '(No subject)';
  const replySubject = /^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`;

  const lines: string[] = [
    `To: ${cleanTo}`,
    `Subject: ${replySubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ];

  if (input.inReplyTo?.trim()) {
    const cleanReplyTo = input.inReplyTo.replace(/[\r\n]+/g, '').trim();
    lines.push(`In-Reply-To: ${cleanReplyTo}`);
    const refList = [input.references?.replace(/[\r\n]+/g, ' ').trim(), cleanReplyTo]
      .filter(Boolean)
      .join(' ');
    lines.push(`References: ${refList}`);
  }

  lines.push('', input.body.trim());
  return encodeBase64Url(lines.join('\r\n'));
}

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, nowMs - timestampMs);
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestampMs));
}

export function formatFullTimestamp(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestampMs));
}

export function formatWaitingDuration(hours: number): string {
  if (hours < 1) return 'under 1h';
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  if (days === 1 && remHours === 0) return '1d';
  if (days < 7 && remHours > 0) return `${days}d ${remHours}h`;
  return `${days}d`;
}
