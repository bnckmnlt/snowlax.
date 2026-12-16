import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type EmailAstNode,
  parseEmailHtmlToDocument,
  parsePlainTextToDocument,
  sanitizeSafeUrl,
} from './emailHtmlSanitizer';
import { classifyGoogleApi403Error, evaluateGrantedScopes } from './authScopes';

function collectNodeTypes(nodes: EmailAstNode[]): string[] {
  const out: string[] = [];
  const walk = (list: EmailAstNode[]) => {
    for (const node of list) {
      out.push(node.type);
      if ('children' in node && Array.isArray(node.children)) {
        walk(node.children);
      }
      if (node.type === 'list') {
        node.items.forEach(walk);
      }
      if (node.type === 'table') {
        node.rows.forEach((r) => r.cells.forEach((c) => walk(c.children)));
      }
    }
  };
  walk(nodes);
  return out;
}

function collectText(nodes: EmailAstNode[]): string {
  const parts: string[] = [];
  const walk = (list: EmailAstNode[]) => {
    for (const node of list) {
      if (node.type === 'text' || node.type === 'code') {
        parts.push(node.value);
      } else if ('children' in node && Array.isArray(node.children)) {
        walk(node.children);
      } else if (node.type === 'list') {
        node.items.forEach(walk);
      } else if (node.type === 'table') {
        node.rows.forEach((r) => r.cells.forEach((c) => walk(c.children)));
      }
    }
  };
  walk(nodes);
  return parts.join(' ');
}

test('sanitizeSafeUrl permits http(s) and optional mailto while blocking dangerous schemes', () => {
  assert.equal(
    sanitizeSafeUrl('https://meet.google.com/abc-defg-hij'),
    'https://meet.google.com/abc-defg-hij'
  );
  assert.equal(sanitizeSafeUrl('mailto:elena@acmecorp.io', true), 'mailto:elena@acmecorp.io');
  assert.equal(sanitizeSafeUrl('mailto:elena@acmecorp.io', false), null);
  assert.equal(sanitizeSafeUrl('javascript:alert(1)', true), null);
  assert.equal(sanitizeSafeUrl('JaVaScRiPt:confirm(document.cookie)', true), null);
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>', true), null);
});

test('parseEmailHtmlToDocument renders rich HTML structure, CTA buttons, data tables, and separates quoted replies while stripping XSS & tracking pixels', () => {
  const html = `
    <html>
      <head><style>.btn { background: #000; }</style></head>
      <body>
        <div style="display:none;max-height:0;overflow:hidden">Hidden preheader preview text</div>
        <table width="600" cellpadding="0" cellspacing="0">
          <tr>
            <td>
              <h2>Interview Confirmation — Staff Product Engineer</h2>
              <p>Hi Alex, we are excited to meet with you for our <strong>Technical Architecture</strong> round.</p>
              <table>
                <tr><th>Round</th><th>Time</th></tr>
                <tr><td>System Design</td><td>Dec 18, 2:30 PM</td></tr>
              </table>
              <p>
                <a href="https://meet.google.com/xyz-abcd-efg" style="background-color:#0F2942;padding:12px 20px;border-radius:8px;color:#fff;">
                  Join Google Meet
                </a>
              </p>
              <script>window.__xss = true;</script>
              <a href="javascript:alert('xss')">Malicious Link</a>
              <img src="https://tracker.example.com/pixel.gif" width="1" height="1" alt="" />
              <img src="https://cdn.acmecorp.io/banner.png" width="480" height="160" alt="Acme Engineering" />
            </td>
          </tr>
        </table>
        <div class="gmail_quote">
          On Tue, Dec 15, 2026 at 9:10 AM Alex wrote:
          <blockquote>Looking forward to speaking!</blockquote>
        </div>
      </body>
    </html>
  `;

  const doc = parseEmailHtmlToDocument(html);
  const mainText = collectText(doc.mainNodes);
  const quotedText = collectText(doc.quotedNodes);
  const mainTypes = collectNodeTypes(doc.mainNodes);

  assert.equal(doc.hasRichFormatting, true);
  assert.ok(mainTypes.includes('heading'));
  assert.ok(mainTypes.includes('strong'));
  assert.ok(mainTypes.includes('table'), 'Multi-column schedule table should be preserved');
  assert.ok(mainTypes.includes('link'));
  assert.ok(mainTypes.includes('image'));

  // Hidden preheader and script contents must be stripped
  assert.ok(!mainText.includes('Hidden preheader'));
  assert.ok(!mainText.includes('window.__xss'));

  // Quoted history must be separated cleanly into quotedNodes
  assert.ok(!mainText.includes('Looking forward to speaking!'));
  assert.ok(quotedText.includes('Looking forward to speaking!'));

  // Verify 1x1 tracking pixel was removed while legitimate banner image was kept
  const images: Array<Extract<EmailAstNode, { type: 'image' }>> = [];
  const links: Array<Extract<EmailAstNode, { type: 'link' }>> = [];
  const walk = (list: EmailAstNode[]) => {
    for (const n of list) {
      if (n.type === 'image') images.push(n);
      if (n.type === 'link') links.push(n);
      if ('children' in n && Array.isArray(n.children)) walk(n.children);
    }
  };
  walk(doc.mainNodes);

  assert.equal(images.length, 1);
  assert.equal(images[0].src, 'https://cdn.acmecorp.io/banner.png');
  assert.equal(links.length, 1, 'javascript: link must be stripped to plain text');
  assert.equal(links[0].isButton, true);
  assert.equal(links[0].href, 'https://meet.google.com/xyz-abcd-efg');
});

test('parsePlainTextToDocument linkifies URLs, formats bullet lists, and separates quoted thread history', () => {
  const plain = [
    'Hi Alex,',
    '',
    'Here are the details for Thursday:',
    '- 45-minute technical walkthrough',
    '- Join via https://meet.google.com/abc-defg-hij',
    '',
    'On Mon, Dec 14, 2026 at 4:00 PM Alex <alex@studio.io> wrote:',
    '> Thanks, Thursday afternoon works great!',
  ].join('\n');

  const doc = parsePlainTextToDocument(plain);
  const types = collectNodeTypes(doc.mainNodes);
  assert.ok(types.includes('list'));
  assert.ok(types.includes('link'));
  assert.ok(doc.quotedNodes.length > 0);
  assert.ok(collectText(doc.quotedNodes).includes('Thursday afternoon works great'));
});

test('classifyGoogleApi403Error distinguishes unchecked OAuth scopes, rate limit bursts, and project mismatch', () => {
  const scopeErr = classifyGoogleApi403Error(
    {
      error: {
        code: 403,
        message: 'Request had insufficient authentication scopes.',
        status: 'PERMISSION_DENIED',
        details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }],
      },
    },
    'Gmail'
  );
  assert.equal(scopeErr.kind, 'insufficient_scopes');
  assert.equal(scopeErr.retryable, false);
  assert.match(scopeErr.userMessage, /gmail\.modify/);

  const burstErr = classifyGoogleApi403Error(
    {
      error: {
        code: 403,
        message: 'User-rate limit exceeded. Retry after 2026-12-15T22:05:01Z',
        errors: [{ reason: 'userRateLimitExceeded' }],
      },
    },
    'Gmail'
  );
  assert.equal(burstErr.kind, 'rate_limited');
  assert.equal(burstErr.retryable, true);

  const disabledErr = classifyGoogleApi403Error(
    {
      error: {
        code: 403,
        message:
          'Gmail API has not been used in project 514951293621 before or it is disabled.',
        details: [{ reason: 'SERVICE_DISABLED' }],
      },
    },
    'Gmail'
  );
  assert.equal(disabledErr.kind, 'api_not_enabled');
  assert.equal(disabledErr.projectNumber, '514951293621');
  assert.match(disabledErr.userMessage, /#514951293621/);

  // Empty tokeninfo scope string must evaluate gmailGranted as false
  const emptyScopes = evaluateGrantedScopes('');
  assert.equal(emptyScopes.gmailGranted, false);
  assert.equal(emptyScopes.allGranted, false);
});
