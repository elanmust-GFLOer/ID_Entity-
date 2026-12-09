import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_UNIX_SECONDS, parseUnixSeconds, assertTimeWindow,
  assertCandidateTimeWindows,
} from '../src/time.mjs';

test('canonical UnixSeconds: zero, positive and maximum values', () => {
  for (const value of ['0', '1', '1000', '1700000000', MAX_UNIX_SECONDS]) {
    assert.equal(parseUnixSeconds(value), BigInt(value));
  }
  // A millisecond-looking value is interpreted verbatim, never divided by 1000.
  assert.equal(parseUnixSeconds('1700000000000'), 1700000000000n);
});

test('reject noncanonical representations and non-string inputs', () => {
  for (const value of [
    '', '00', '01', '-0', '-1', '+1', ' 1', '1 ', '1\n', '1\r\n',
    '\t1', '1.0', '1e3', '0x10', '1_000', '١', '１', '1\u0000',
    0, 1, 9007199254740991, 1n, null, undefined, true, [], {},
    new String('1'), { toString: () => '1' },
  ]) {
    assert.throws(() => parseUnixSeconds(value), TypeError);
  }
});

test('reject values beyond the exact UnixSeconds upper bound', () => {
  for (const value of ['9007199254740992', '9999999999999999', '1'.repeat(1000)]) {
    assert.throws(() => parseUnixSeconds(value), RangeError);
  }
});

test('inclusive start and exclusive expiry, including adjacent seconds', () => {
  assert.doesNotThrow(() => assertTimeWindow('10', '10', '20'));
  assert.doesNotThrow(() => assertTimeWindow('10', '19', '20'));
  for (const now of ['9', '20', '21']) {
    assert.throws(() => assertTimeWindow('10', now, '20'), RangeError);
  }
  assert.doesNotThrow(() => assertTimeWindow('0', '0', '1'));
  assert.doesNotThrow(() => assertTimeWindow('9007199254740990',
    '9007199254740990', MAX_UNIX_SECONDS));
  assert.throws(() => assertTimeWindow('0', MAX_UNIX_SECONDS,
    MAX_UNIX_SECONDS), RangeError);
});

test('empty and reversed windows fail', () => {
  assert.throws(() => assertTimeWindow('10', '10', '10'), RangeError);
  assert.throws(() => assertTimeWindow('20', '15', '10'), RangeError);
});

test('all window arguments require canonical strings; no clock fallback', () => {
  for (let index = 0; index < 3; index++) {
    for (const invalid of [undefined, null, 10, '01', '9007199254740992']) {
      const args = ['10', '15', '20'];
      args[index] = invalid;
      assert.throws(() => assertTimeWindow(...args));
    }
  }
  assert.throws(() => assertTimeWindow('10'), TypeError);
});

const candidate = () => ({
  externalConsent: { issuedAt: '10', expiresAt: '20' },
  authorityObservation: { observedAt: '10', freshUntil: '20' },
});

test('candidate windows accept both starts and the last valid second', () => {
  for (const now of ['10', '19']) {
    assert.doesNotThrow(() => assertCandidateTimeWindows(candidate(), now));
  }
});

test('future issuedAt and future observedAt fail independently', () => {
  const futureConsent = candidate();
  futureConsent.externalConsent.issuedAt = '16';
  assert.throws(() => assertCandidateTimeWindows(futureConsent, '15'), RangeError);
  const futureObservation = candidate();
  futureObservation.authorityObservation.observedAt = '16';
  assert.throws(() => assertCandidateTimeWindows(futureObservation, '15'), RangeError);
});

test('each exclusive upper bound is enforced independently', () => {
  for (const now of ['20', '21']) {
    const expiredConsent = candidate();
    expiredConsent.authorityObservation.freshUntil = '30';
    assert.throws(() => assertCandidateTimeWindows(expiredConsent, now), RangeError);
    const staleObservation = candidate();
    staleObservation.externalConsent.expiresAt = '30';
    assert.throws(() => assertCandidateTimeWindows(staleObservation, now), RangeError);
  }
  assert.throws(() => assertCandidateTimeWindows(candidate()), TypeError);
});
