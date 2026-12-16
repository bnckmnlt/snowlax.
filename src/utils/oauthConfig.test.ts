import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRuntimeOriginInfo,
  maskClientId,
  validateGoogleClientId,
} from './oauthConfig';

test('validateGoogleClientId accepts valid public Google Web Client IDs', () => {
  const res = validateGoogleClientId(
    '  514951293621-hp0releek8a1o1eegvpebv5pn7d6q072.apps.googleusercontent.com  '
  );
  assert.equal(res.valid, true);
  assert.equal(
    res.normalized,
    '514951293621-hp0releek8a1o1eegvpebv5pn7d6q072.apps.googleusercontent.com'
  );
  assert.equal(res.error, null);
});

test('validateGoogleClientId explicitly blocks accidental Client Secrets and API Keys', () => {
  const syntheticClientSecret = ['GOCSPX', '-synthetic_unit_test_fixture_0000'].join('');
  const secretRes = validateGoogleClientId(syntheticClientSecret);
  assert.equal(secretRes.valid, false);
  assert.ok(secretRes.error?.includes('Client Secret'));

  const syntheticApiKey = ['AIza', 'SyntheticUnitTestFixtureNotRealKey00'].join('');
  const apiKeyRes = validateGoogleClientId(syntheticApiKey);
  assert.equal(apiKeyRes.valid, false);
  assert.ok(apiKeyRes.error?.includes('API Key'));
});

test('maskClientId shortens long client IDs while keeping prefix and suffix recognizable', () => {
  const masked = maskClientId(
    '514951293621-hp0releek8a1o1eegvpebv5pn7d6q072.apps.googleusercontent.com'
  );
  assert.equal(masked, '514951…6q072.apps.googleusercontent.com');
});

test('detectRuntimeOriginInfo includes current origin plus Tauri v2 and local ports', () => {
  const info = detectRuntimeOriginInfo({
    location: { origin: 'https://snowlux.local.app' },
    __TAURI_INTERNALS__: {},
  });
  assert.equal(info.isTauriDesktop, true);
  assert.equal(info.currentOrigin, 'https://snowlux.local.app');
  assert.ok(info.recommendedOrigins.includes('https://snowlux.local.app'));
  assert.ok(info.recommendedOrigins.includes('http://localhost:1420'));
  assert.ok(info.recommendedOrigins.includes('http://localhost:3000'));
});
