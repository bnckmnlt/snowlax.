import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOGO_CONCEPT,
  SNOWLUX_LOGO_CONCEPTS,
  type SnowluxLogoConcept,
  buildFaviconDataUri,
  buildSnowluxSvg,
  getLogoDimensions,
  isValidLogoConcept,
} from './brandAssets';
import {
  CALENDAR_EVENTS_SCOPE,
  GMAIL_MODIFY_SCOPE,
  evaluateGrantedScopes,
} from './authScopes';

test('SNOWLUX_LOGO_CONCEPTS defaults to abstract-dawn and exposes all 3 distinct concepts', () => {
  assert.equal(DEFAULT_LOGO_CONCEPT, 'abstract-dawn');
  assert.equal(SNOWLUX_LOGO_CONCEPTS.length, 3);
  const ids = SNOWLUX_LOGO_CONCEPTS.map((c) => c.id);
  assert.deepEqual(ids, ['abstract-dawn', 's-monogram', 'sl-ligature']);
  for (const id of ids) {
    assert.equal(isValidLogoConcept(id), true);
  }
  assert.equal(isValidLogoConcept('unknown'), false);
});

test('buildSnowluxSvg generates distinct transparent SVGs without background rect across all 3 concepts and lockups', () => {
  const concepts: SnowluxLogoConcept[] = ['s-monogram', 'sl-ligature', 'abstract-dawn'];
  const markOutputs = new Set<string>();

  for (const concept of concepts) {
    for (const variant of ['mark', 'horizontal', 'vertical'] as const) {
      const svg = buildSnowluxSvg({ variant, theme: 'brand', concept });
      assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
      assert.ok(
        svg.includes('fill="none"'),
        `${concept}/${variant} must use fill="none" root for transparency`
      );
      assert.ok(
        !svg.includes('<rect'),
        `${concept}/${variant} must not render an opaque background rect`
      );
      if (variant === 'mark') {
        markOutputs.add(svg);
      }
    }
  }

  assert.equal(markOutputs.size, 3, 'each of the 3 logo concepts must produce distinct vector geometry');
  const abstractSvg = buildSnowluxSvg({
    variant: 'mark',
    theme: 'brand',
    concept: 'abstract-dawn',
  });
  assert.ok(
    abstractSvg.includes('fill-rule="evenodd"'),
    'abstract-dawn must carve its twin-peaked negative-space mask via evenodd'
  );
});

test('horizontal and vertical lockups include snowlax. wordmark while mark-only omits text', () => {
  const markSvg = buildSnowluxSvg({ variant: 'mark', theme: 'brand' });
  const horizontalSvg = buildSnowluxSvg({
    variant: 'horizontal',
    theme: 'brand',
  });
  const verticalSvg = buildSnowluxSvg({
    variant: 'vertical',
    theme: 'mono-light',
  });

  assert.equal(markSvg.includes('<text'), false);
  assert.ok(horizontalSvg.includes('>snowlax<tspan'));
  assert.ok(verticalSvg.includes('>snowlax<tspan'));
  assert.deepEqual(getLogoDimensions('mark'), { width: 64, height: 64 });
  assert.deepEqual(getLogoDimensions('horizontal'), { width: 264, height: 64 });
  assert.deepEqual(getLogoDimensions('vertical'), { width: 220, height: 152 });
});

test('buildFaviconDataUri encodes transparent mark SVG as valid data URI for each concept', () => {
  for (const concept of ['s-monogram', 'sl-ligature', 'abstract-dawn'] as const) {
    const uri = buildFaviconDataUri(concept);
    assert.ok(uri.startsWith('data:image/svg+xml;utf8,'));
    assert.ok(decodeURIComponent(uri).includes('viewBox="0 0 64 64"'));
  }
});

test('evaluateGrantedScopes detects full Gmail + Google Calendar authorization', () => {
  const status = evaluateGrantedScopes(
    `openid email profile ${GMAIL_MODIFY_SCOPE} ${CALENDAR_EVENTS_SCOPE}`
  );
  assert.equal(status.gmailGranted, true);
  assert.equal(status.calendarGranted, true);
  assert.equal(status.allGranted, true);
  assert.deepEqual(status.missingScopes, []);
});

test('evaluateGrantedScopes flags missing Calendar scope for seamless incremental enablement', () => {
  const status = evaluateGrantedScopes(`openid email ${GMAIL_MODIFY_SCOPE}`);
  assert.equal(status.gmailGranted, true);
  assert.equal(status.calendarGranted, false);
  assert.equal(status.allGranted, false);
  assert.deepEqual(status.missingScopes, [CALENDAR_EVENTS_SCOPE]);
});
