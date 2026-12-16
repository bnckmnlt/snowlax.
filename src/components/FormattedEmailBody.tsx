import React, { useMemo, useState } from 'react';
import { ExternalLink, Eye, FileText, MoreHorizontal, Paperclip } from 'lucide-react';
import type { ParsedMessage } from '../types/inbox';
import {
  type EmailAstNode,
  parseEmailHtmlToDocument,
  parsePlainTextToDocument,
} from '../utils/emailHtmlSanitizer';

interface FormattedEmailBodyProps {
  message: ParsedMessage;
}

function formatBytes(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return '';
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  const kb = sizeBytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

const EmailImageNode: React.FC<{ src: string; alt: string; maxWidthPx?: number }> = ({
  src,
  alt,
  maxWidthPx,
}) => {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <span className="my-2.5 block">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        style={maxWidthPx ? { maxWidth: `${maxWidthPx}px` } : undefined}
        className="h-auto max-h-96 max-w-full rounded-lg border border-slate-100 object-contain"
      />
    </span>
  );
};

function renderAstNodes(nodes: EmailAstNode[], keyPrefix: string): React.ReactNode {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;

    switch (node.type) {
      case 'text':
        return <React.Fragment key={key}>{node.value}</React.Fragment>;

      case 'break':
        return <br key={key} />;

      case 'hr':
        return <hr key={key} className="my-4 border-slate-200" />;

      case 'heading': {
        const children = renderAstNodes(node.children, key);
        if (node.level === 1) {
          return (
            <h3
              key={key}
              className="mt-4 mb-2 font-display text-lg font-bold leading-snug text-slate-900 first:mt-0"
            >
              {children}
            </h3>
          );
        }
        if (node.level === 2) {
          return (
            <h4
              key={key}
              className="mt-3.5 mb-1.5 font-display text-base font-bold leading-snug text-slate-900 first:mt-0"
            >
              {children}
            </h4>
          );
        }
        return (
          <h5
            key={key}
            className="mt-3 mb-1 font-display text-sm font-semibold leading-snug text-slate-900 first:mt-0"
          >
            {children}
          </h5>
        );
      }

      case 'paragraph':
        return (
          <p key={key} className="my-2.5 leading-relaxed text-slate-800 first:mt-0 last:mb-0">
            {renderAstNodes(node.children, key)}
          </p>
        );

      case 'block':
        if (node.callout) {
          return (
            <div
              key={key}
              className="my-3 rounded-lg border border-slate-200 bg-[#F8F9FB] px-4 py-3 text-sm leading-relaxed text-slate-800"
            >
              {renderAstNodes(node.children, key)}
            </div>
          );
        }
        return (
          <div key={key} className="my-2 first:mt-0 last:mb-0">
            {renderAstNodes(node.children, key)}
          </div>
        );

      case 'strong':
        return (
          <strong key={key} className="font-semibold text-slate-900">
            {renderAstNodes(node.children, key)}
          </strong>
        );

      case 'em':
        return (
          <em key={key} className="italic">
            {renderAstNodes(node.children, key)}
          </em>
        );

      case 'underline':
        return (
          <span key={key} className="underline decoration-slate-300 underline-offset-2">
            {renderAstNodes(node.children, key)}
          </span>
        );

      case 'code':
        if (node.inline) {
          return (
            <code
              key={key}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800"
            >
              {node.value}
            </code>
          );
        }
        return (
          <pre
            key={key}
            className="my-3 overflow-x-auto rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 font-mono text-xs leading-relaxed text-slate-800"
          >
            <code>{node.value}</code>
          </pre>
        );

      case 'blockquote':
        return (
          <blockquote
            key={key}
            className="my-3 rounded-lg bg-[#F8F9FB] px-3.5 py-2.5 text-xs leading-relaxed text-slate-600"
          >
            {renderAstNodes(node.children, key)}
          </blockquote>
        );

      case 'list': {
        const ListTag = node.ordered ? 'ol' : 'ul';
        return (
          <ListTag
            key={key}
            className={`my-2.5 space-y-1.5 pl-5 text-slate-800 ${
              node.ordered ? 'list-decimal' : 'list-disc'
            }`}
          >
            {node.items.map((itemChildren, itemIdx) => (
              <li key={`${key}-li-${itemIdx}`} className="leading-relaxed">
                {renderAstNodes(itemChildren, `${key}-li-${itemIdx}`)}
              </li>
            ))}
          </ListTag>
        );
      }

      case 'link':
        if (node.isButton) {
          return (
            <span key={key} className="my-2.5 inline-block mr-2">
              <a
                href={node.href}
                target="_blank"
                rel="noopener noreferrer"
                title={node.domainLabel}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] whitespace-nowrap"
              >
                <span>{renderAstNodes(node.children, key)}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
              </a>
            </span>
          );
        }
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            title={node.domainLabel}
            className="font-medium text-[#0F2942] underline decoration-slate-300 underline-offset-2 transition-colors hover:text-blue-700 hover:decoration-blue-600 break-words"
          >
            {renderAstNodes(node.children, key)}
          </a>
        );

      case 'image':
        return (
          <EmailImageNode
            key={key}
            src={node.src}
            alt={node.alt}
            maxWidthPx={node.maxWidthPx}
          />
        );

      case 'table':
        return (
          <div key={key} className="my-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <tbody className="divide-y divide-slate-200 bg-white">
                {node.rows.map((row, rIdx) => (
                  <tr key={`${key}-r-${rIdx}`}>
                    {row.cells.map((cell, cIdx) => {
                      const CellTag = cell.isHeader ? 'th' : 'td';
                      return (
                        <CellTag
                          key={`${key}-r-${rIdx}-c-${cIdx}`}
                          className={`px-3 py-2 align-top ${
                            cell.isHeader
                              ? 'bg-[#F8F9FB] font-semibold text-slate-900'
                              : 'text-slate-700'
                          }`}
                        >
                          {renderAstNodes(cell.children, `${key}-r-${rIdx}-c-${cIdx}`)}
                        </CellTag>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      default:
        return null;
    }
  });
}

export const FormattedEmailBody: React.FC<FormattedEmailBodyProps> = ({ message }) => {
  const hasHtml = Boolean(message.bodyHtml?.trim());
  const [viewMode, setViewMode] = useState<'formatted' | 'plain'>('formatted');
  const [showQuotedHistory, setShowQuotedHistory] = useState(false);

  const parsedDoc = useMemo(() => {
    if (viewMode === 'formatted' && message.bodyHtml?.trim()) {
      const fromHtml = parseEmailHtmlToDocument(message.bodyHtml);
      if (fromHtml.mainNodes.length > 0 || fromHtml.quotedNodes.length > 0) {
        return fromHtml;
      }
    }
    const fallbackText = message.bodyText || message.snippet || '';
    return parsePlainTextToDocument(fallbackText);
  }, [viewMode, message.bodyHtml, message.bodyText, message.snippet]);

  const attachments = message.attachments ?? [];

  return (
    <div className="mt-3.5">
      {hasHtml && (
        <div className="mb-2.5 flex items-center justify-end">
          <div
            role="group"
            aria-label="Email display format"
            className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setViewMode('formatted')}
              aria-pressed={viewMode === 'formatted'}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'formatted'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Formatted</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('plain')}
              aria-pressed={viewMode === 'plain'}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'plain'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Plain text</span>
            </button>
          </div>
        </div>
      )}

      {viewMode === 'plain' ? (
        <div className="max-w-[70ch] text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
          {message.bodyText || message.snippet || '(No readable message body)'}
        </div>
      ) : parsedDoc.mainNodes.length > 0 ? (
        <div className="max-w-[70ch] text-sm leading-relaxed text-slate-800 break-words">
          {renderAstNodes(parsedDoc.mainNodes, `msg-${message.id}-main`)}
        </div>
      ) : (
        <div className="max-w-[70ch] text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
          {message.bodyText || message.snippet || '(No readable message body)'}
        </div>
      )}

      {/* Collapsible Quoted Thread History */}
      {viewMode === 'formatted' && parsedDoc.quotedNodes.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowQuotedHistory((v) => !v)}
            aria-expanded={showQuotedHistory}
            aria-label={showQuotedHistory ? 'Hide quoted message history' : 'Show quoted message history'}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <MoreHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{showQuotedHistory ? 'Hide quoted history' : 'Show quoted history'}</span>
          </button>

          {showQuotedHistory && (
            <div className="mt-2.5 max-w-[70ch] border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-600 break-words">
              {renderAstNodes(parsedDoc.quotedNodes, `msg-${message.id}-quote`)}
            </div>
          )}
        </div>
      )}

      {/* Quiet Unboxed Attachment Metadata Strip */}
      {attachments.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              {attachments.length} {attachments.length === 1 ? 'attachment' : 'attachments'}:
            </span>
          </span>
          {attachments.map((att, idx) => {
            const sizeLabel = formatBytes(att.sizeBytes);
            return (
              <React.Fragment key={`${att.filename}-${idx}`}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span className="font-mono text-slate-700 tabular-nums">
                  {att.filename}
                  {sizeLabel ? ` (${sizeLabel})` : ''}
                </span>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
