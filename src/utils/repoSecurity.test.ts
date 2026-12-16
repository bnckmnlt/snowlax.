import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSecurityHeaders,
  createSlidingWindowRateLimiter,
  hasJsonContentType,
  sanitizeGeminiError,
  verifySameOriginRequest,
} from './serverSecurity';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function collectTrackedSourceFiles(dirPath: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirPath)) return results;

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.git' ||
      entry.name === '.aistudio' ||
      entry.name === '.playwright-cli'
    ) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTrackedSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|html|json|md)$/i.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

test('retro guard: zero hardcoded Google API keys, OAuth client secrets, or PAT tokens in source files', () => {
  const filesToScan = [
    ...collectTrackedSourceFiles(path.join(REPO_ROOT, 'src')),
    path.join(REPO_ROOT, 'server.ts'),
    path.join(REPO_ROOT, 'index.html'),
    path.join(REPO_ROOT, 'firebase-applet-config.example.json'),
  ].filter((f) => fs.existsSync(f));

  // Build secret detection patterns dynamically so this file never triggers scanners itself
  const googleApiKeyRe = new RegExp(`${'AI'}${'za'}[0-9A-Za-z_-]{33,}`);
  const googleClientSecretRe = new RegExp(`${'GOC'}${'SPX'}-[0-9A-Za-z_-]{16,}`);
  const githubPatRe = new RegExp(`(${'gh'}${'p_'}[A-Za-z0-9]{30,}|${'github_'}${'pat_'}[A-Za-z0-9_]{30,})`);

  const violations: string[] = [];
  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(REPO_ROOT, filePath);
    if (googleApiKeyRe.test(content)) {
      violations.push(`${rel}: matched Google API key literal`);
    }
    if (googleClientSecretRe.test(content)) {
      violations.push(`${rel}: matched Google OAuth Client Secret literal`);
    }
    if (githubPatRe.test(content)) {
      violations.push(`${rel}: matched GitHub personal access token literal`);
    }
  }

  assert.deepEqual(violations, []);
});

test('retro guard: .gitignore protects firebase-applet-config.json, .env, and temporary chat uploads', () => {
  const gitignorePath = path.join(REPO_ROOT, '.gitignore');
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');

  assert.ok(
    gitignore.includes('firebase-applet-config.json'),
    '.gitignore must exclude firebase-applet-config.json'
  );
  assert.ok(gitignore.includes('.env'), '.gitignore must exclude .env files');
  assert.ok(
    gitignore.includes('public/assets/aistudio/'),
    '.gitignore must exclude temporary AI Studio chat attachments'
  );
});

test('retro guard: zero dangerouslySetInnerHTML or raw innerHTML assignments across src/', () => {
  const srcFiles = collectTrackedSourceFiles(path.join(REPO_ROOT, 'src')).filter(
    (f) => !f.endsWith('repoSecurity.test.ts')
  );
  const unsafeDomSinkRe = new RegExp(
    `(${'dangerouslySet'}${'InnerHTML'}|\\.innerHTML\\s*=|document\\.write\\s*\\()`
  );

  const violations: string[] = [];
  for (const filePath of srcFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    if (unsafeDomSinkRe.test(content)) {
      violations.push(path.relative(REPO_ROOT, filePath));
    }
  }

  assert.deepEqual(violations, []);
});

test('serverSecurity: verifySameOriginRequest allows same-origin, proxy host, and Tauri v2 while blocking cross-origin CSRF', () => {
  // Same-origin browser request
  assert.equal(
    verifySameOriginRequest({
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
    }).allowed,
    true
  );

  // Reverse-proxy X-Forwarded-Host match
  assert.equal(
    verifySameOriginRequest({
      origin: 'https://snowlax.example.com',
      host: '127.0.0.1:3000',
      'x-forwarded-host': 'snowlax.example.com',
    }).allowed,
    true
  );

  // Tauri v2 desktop webview origins
  assert.equal(
    verifySameOriginRequest({
      origin: 'tauri://localhost',
      host: 'localhost:3000',
    }).allowed,
    true
  );
  assert.equal(
    verifySameOriginRequest({
      origin: 'http://tauri.localhost',
      host: 'localhost:3000',
    }).allowed,
    true
  );

  // Cross-origin attacker site attempting CSRF POST -> BLOCKED
  const blocked = verifySameOriginRequest({
    origin: 'https://evil-attacker.example',
    host: 'localhost:3000',
  });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reason?.includes('Cross-origin'));
});

test('serverSecurity: sliding-window rate limiter enforces burst cap and computes Retry-After', () => {
  const limiter = createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 3,
  });

  const t0 = 1_700_000_000_000;
  assert.equal(limiter.check('203.0.113.10', t0).allowed, true);
  assert.equal(limiter.check('203.0.113.10', t0 + 100).allowed, true);
  assert.equal(limiter.check('203.0.113.10', t0 + 200).allowed, true);

  const fourth = limiter.check('203.0.113.10', t0 + 500);
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.remaining, 0);
  assert.ok(fourth.retryAfterSeconds >= 59);

  // Different IP remains unaffected
  assert.equal(limiter.check('198.51.100.42', t0 + 500).allowed, true);

  // Window expiry restores quota
  assert.equal(limiter.check('203.0.113.10', t0 + 61_000).allowed, true);
});

test('serverSecurity: sanitizeGeminiError masks unexpected internal 500 stack/SDK messages', () => {
  const internalLeak = new Error(
    'Internal ECONNREFUSED /app/secrets/internal-node-stack trace details'
  );
  const sanitized500 = sanitizeGeminiError(internalLeak);
  assert.equal(sanitized500.status, 500);
  assert.equal(sanitized500.message.includes('ECONNREFUSED'), false);
  assert.equal(sanitized500.message.includes('/app/secrets'), false);

  const missingKeyErr = Object.assign(new Error('Gemini API key is not configured.'), {
    statusCode: 503,
  });
  assert.equal(sanitizeGeminiError(missingKeyErr).status, 503);
  assert.equal(
    sanitizeGeminiError(new Error('429 RESOURCE_EXHAUSTED quota')).status,
    429
  );
  assert.equal(hasJsonContentType({ 'content-type': 'application/json; charset=utf-8' }), true);
  assert.equal(hasJsonContentType({ 'content-type': 'text/plain' }), false);
});

test('serverSecurity: buildSecurityHeaders sets defense-in-depth headers while staying iframe & OAuth popup compatible', () => {
  const headers = buildSecurityHeaders(true);
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.ok(headers['Permissions-Policy'].includes('camera=()'));
  assert.ok(headers['Content-Security-Policy'].includes("object-src 'none'"));
  assert.equal('X-Frame-Options' in headers, false);
});
