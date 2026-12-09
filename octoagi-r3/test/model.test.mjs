import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANDIDATE_SCHEMA, MAX_UINT256, ROLES, validCandidate, validObservation,
  isUInt, isUint256, isEvmAddress, isHex32, isScopes, subjectKey,
} from '../src/model.mjs';
import {
  STATES, STATE_PRIORITY, CHECK_STATUSES, REASON_CODES,
  isOpaqueRef, canonicalReasonCodes, createObservation,
} from '../src/result.mjs';
import { assertCandidateTimeWindows } from '../src/time.mjs';

const address = digit => `0x${digit.repeat(40)}`;
const fixture = () => ({
  schema: CANDIDATE_SCHEMA, linkRef: 'fixture:link:1', profileRef: 'fixture:profile:1',
  walletBinding: {
    bindingRef: 'fixture:binding:1', authProjectRef: 'fixture:project:1', chainId: '84532',
    wallet: address('a'), authGeneration: '0', bindingEpoch: '0',
  },
  subject: { namespace: 'eip155', chainId: '84532', registry: address('b'), agentId: MAX_UINT256 },
  actor: { address: address('a'), role: 'OWNER' },
  externalConsent: {
    consentRef: 'fixture:consent:1', purpose: 'EXTERNAL_AGENT_LINK', audience: 'fixture:audience:1',
    scopes: [], nonceRef: 'fixture:nonce:1', entityEpoch: '0', issuedAt: '10', expiresAt: '20',
  },
  authorityObservation: {
    sourceRef: 'fixture:source:1', sourceVersion: '0.1', authorityEpoch: '0', owner: address('a'),
    agentWallet: address('c'), roleEvidenceRef: 'fixture:role:1', blockNumber: '0',
    blockHash: `0x${'ab'.repeat(32)}`, observedAt: '10', freshUntil: '20',
  },
});
const observation = (state = 'UNVERIFIED', reasonCodes = []) => createObservation({
  linkRef: 'fixture:link:1', state, reasonCodes,
});

test('versioned Candidate accepts every allowed role and null binding', () => {
  for (const role of ROLES) {
    const value = fixture(); value.actor.role = role;
    assert.equal(validCandidate(value), true);
    value.walletBinding = null;
    assert.equal(validCandidate(value), true);
  }
});

test('every Candidate object has required fields and rejects extra fields', () => {
  for (const path of [null, 'walletBinding', 'subject', 'actor', 'externalConsent', 'authorityObservation']) {
    const base = fixture();
    for (const key of Object.keys(path === null ? base : base[path])) {
      const value = fixture(); delete (path === null ? value : value[path])[key];
      assert.equal(validCandidate(value), false, `${path}.${key} required`);
    }
    const value = fixture(); (path === null ? value : value[path]).extra = true;
    assert.equal(validCandidate(value), false, `${path} extra`);
    for (const invalid of [[], 1, 'object', undefined]) {
      const value = fixture();
      if (path === null) assert.equal(validCandidate(invalid), false);
      else { value[path] = invalid; assert.equal(validCandidate(value), false); }
    }
  }
});

test('unknown schema, purpose, role, namespace and chain are rejected', () => {
  for (const [path, key, bad] of [
    [null, 'schema', 'octoagi.entity-binding.candidate/0.2'],
    ['actor', 'role', 'ADMIN'], ['externalConsent', 'purpose', 'EXECUTE'],
    ['subject', 'namespace', 'other'], ['subject', 'chainId', '1'],
    ['subject', 'chainId', 84532], ['subject', 'chainId', '084532'],
    ['walletBinding', 'chainId', '1'],
  ]) {
    const value = fixture(); (path === null ? value : value[path])[key] = bad;
    assert.equal(validCandidate(value), false);
  }
});

test('OpaqueRef uses exactly the approved ASCII and length constraints', () => {
  for (const value of ['x', 'x'.repeat(256), 'fixture:a/b', '\u0000', '\n']) assert.equal(isOpaqueRef(value), true);
  for (const value of ['', 'x'.repeat(257), 'é', 1, null, undefined]) assert.equal(isOpaqueRef(value), false);
});

test('canonical lowercase addresses and exact Hex32 lengths', () => {
  assert.equal(isEvmAddress(address('a')), true);
  assert.equal(isEvmAddress(address('0')), true); // Syntax only, no ownership claim.
  for (const value of [address('A'), address('g'), address('a') + '\n', '0x1', 1]) {
    assert.equal(isEvmAddress(value), false);
  }
  for (const digit of ['a', 'A', '0']) assert.equal(isHex32(`0x${digit.repeat(64)}`), true);
  for (const value of ['0x' + 'a'.repeat(63), '0x' + 'a'.repeat(65), '0x' + 'g'.repeat(64),
    '0x' + 'a'.repeat(64) + '\n', null]) assert.equal(isHex32(value), false);
});

test('scopes allow empty list, unique tokens and exactly 32 elements', () => {
  for (const value of [[], ['a'], ['x'.repeat(128)], Array.from({ length: 32 }, (_, i) => `scope:${i}`)]) {
    assert.equal(isScopes(value), true);
  }
  for (const value of [['a', 'a'], [''], ['a b'], ['é'], ['a\n'], ['x'.repeat(129)],
    Array.from({ length: 33 }, (_, i) => `s${i}`), new Array(1), [1], null, 'a']) {
    assert.equal(isScopes(value), false);
  }
});

test('unsigned decimal syntax, zero and uint256 boundaries without Number conversion', () => {
  for (const value of ['0', '1', '9007199254740993', MAX_UINT256]) {
    assert.equal(isUInt(value), true); assert.equal(isUint256(value), true);
    const candidate = fixture(); candidate.subject.agentId = value;
    assert.equal(validCandidate(candidate), true);
    assert.equal(JSON.parse(subjectKey(candidate.subject))[3], value);
  }
  const overflow = (BigInt(MAX_UINT256) + 1n).toString();
  assert.equal(isUInt(overflow), true); assert.equal(isUint256(overflow), false);
  const value = fixture(); value.subject.agentId = overflow;
  assert.equal(validCandidate(value), false);
  for (const bad of ['00', '01', '-1', '+1', '1.0', '1e3', ' 1', '1\n', '١', 1, 1n, null]) {
    assert.equal(isUInt(bad), false); assert.equal(isUint256(bad), false);
  }
});

test('epochs, generations and blockNumber have no invented upper bound', () => {
  for (const [parent, key] of [['walletBinding', 'authGeneration'], ['walletBinding', 'bindingEpoch'],
    ['externalConsent', 'entityEpoch'], ['authorityObservation', 'authorityEpoch'],
    ['authorityObservation', 'blockNumber']]) {
    for (const good of ['0', '1', '9'.repeat(100)]) {
      const value = fixture(); value[parent][key] = good;
      assert.equal(validCandidate(value), true);
    }
    for (const bad of [0, -1, '01', '1\n']) {
      const value = fixture(); value[parent][key] = bad;
      assert.equal(validCandidate(value), false);
    }
  }
});

test('full subject identity distinguishes registry and agentId, rejects unsupported chain', () => {
  const subject = fixture().subject;
  assert.notEqual(subjectKey(subject), subjectKey({ ...subject, registry: address('c') }));
  assert.notEqual(subjectKey(subject), subjectKey({ ...subject, agentId: '0' }));
  assert.deepEqual(JSON.parse(subjectKey(subject)), ['eip155', '84532', address('b'), MAX_UINT256]);
  assert.throws(() => subjectKey({ ...subject, chainId: '1' }), TypeError);
});

test('all reference, address, hash, scope and time fields are actually validated', () => {
  for (const [parent, keys, bad] of [
    [null, ['linkRef', 'profileRef'], ''],
    ['walletBinding', ['bindingRef', 'authProjectRef'], ''],
    ['walletBinding', ['wallet'], 'bad'], ['subject', ['registry'], 'bad'],
    ['actor', ['address'], 'bad'],
    ['externalConsent', ['consentRef', 'audience', 'nonceRef'], ''],
    ['externalConsent', ['scopes'], ['duplicate', 'duplicate']],
    ['externalConsent', ['issuedAt', 'expiresAt'], 10],
    ['authorityObservation', ['sourceRef', 'sourceVersion', 'roleEvidenceRef'], ''],
    ['authorityObservation', ['owner', 'agentWallet', 'blockHash'], 'bad'],
    ['authorityObservation', ['observedAt', 'freshUntil'], '9007199254740992'],
  ]) for (const key of keys) {
    const value = fixture(); (parent === null ? value : value[parent])[key] = bad;
    assert.equal(validCandidate(value), false, `${parent}.${key}`);
  }
});

test('malformed intervals differ from structurally valid expired and future intervals', () => {
  for (const [parent, start, end] of [['externalConsent', 'issuedAt', 'expiresAt'],
    ['authorityObservation', 'observedAt', 'freshUntil']]) {
    for (const finish of ['9', '10']) {
      const value = fixture(); value[parent][end] = finish;
      assert.equal(validCandidate(value), false);
    }
    const future = fixture(); future[parent][start] = '16';
    assert.equal(validCandidate(future), true);
    assert.throws(() => assertCandidateTimeWindows(future, '15'), RangeError);
  }
  assert.equal(validCandidate(fixture()), true);
  assert.throws(() => assertCandidateTimeWindows(fixture(), '20'), RangeError);
});

test('closed registry preserves named R2 codes and canonical ASCII ordering', () => {
  assert.deepEqual(REASON_CODES, [...new Set(REASON_CODES)].sort());
  for (const code of ['WALLET_BINDING_MISSING', 'CONSENT_EXPIRED', 'SOURCE_FRESHNESS_EXPIRED']) {
    assert.ok(REASON_CODES.includes(code));
  }
  assert.deepEqual(canonicalReasonCodes([...REASON_CODES].reverse().concat(REASON_CODES)), REASON_CODES);
  for (const bad of [['UNKNOWN'], ['toString'], ['CONSENT_EXPIRED\n'], [undefined], new Array(1), null]) {
    assert.throws(() => canonicalReasonCodes(bad), TypeError);
  }
  assert.deepEqual(CHECK_STATUSES, ['PASS', 'FAIL', 'NOT_EVALUATED']);
  assert.deepEqual(STATE_PRIORITY, ['SUSPENDED', 'EXPIRED', 'UNVERIFIED', 'OBSERVED_CURRENT']);
});

test('every constructed state has all mandatory non-authorizing constants', () => {
  for (const state of STATES) {
    const value = observation(state);
    assert.equal(validObservation(value), true);
    for (const key of ['authority', 'bindingActivated', 'persistentBindingAuthorized',
      'canonicalXpAuthorized', 'reusable']) assert.equal(value[key], false);
    assert.deepEqual(value.mutationCapabilities, []); assert.deepEqual(value.entitlements, []);
    assert.equal(value.signatureVerification, 'NOT_PERFORMED');
    assert.equal(value.evidenceClass, 'SYNTHETIC_FIXTURE');
    assert.deepEqual(value.reasonCodes, []); // No automatic signature exclusion.
    assert.ok(Object.isFrozen(value)); assert.ok(Object.isFrozen(value.reasonCodes));
    assert.throws(() => value.entitlements.push('execute'), TypeError);
    assert.throws(() => { value.authority = true; }, TypeError);
  }
});

test('observation schema, required fields, order, duplicates and constants are strict', () => {
  const base = observation();
  for (const key of Object.keys(base)) {
    const value = { ...base }; delete value[key];
    assert.equal(validObservation(value), false, key);
  }
  assert.equal(validObservation({ ...base, extra: true }), false);
  for (const [key, bad] of [
    ['schema', 'unknown'], ['linkRef', ''], ['state', 'AUTHORIZED'],
    ['reasonCodes', ['UNKNOWN']], ['reasonCodes', ['CONSENT_EXPIRED', 'CONSENT_EXPIRED']],
    ['reasonCodes', ['WALLET_BINDING_MISSING', 'CONSENT_EXPIRED']],
    ['evidenceClass', 'VERIFIED'], ['signatureVerification', 'VERIFIED'],
    ...['authority', 'bindingActivated', 'persistentBindingAuthorized', 'canonicalXpAuthorized',
      'reusable'].map(key => [key, true]),
    ['mutationCapabilities', ['execute']], ['entitlements', ['xp']],
    ['mutationCapabilities', null], ['entitlements', {}],
  ]) assert.equal(validObservation({ ...base, [key]: bad }), false, key);
  assert.throws(() => observation('AUTHORIZED'), TypeError);
  assert.throws(() => observation('UNVERIFIED', ['UNKNOWN']), TypeError);
  assert.throws(() => createObservation({ linkRef: 'fixture:1', state: 'UNVERIFIED',
    reasonCodes: [], authority: true }), TypeError);
  assert.throws(() => createObservation(null), TypeError);
  const input = ['WALLET_BINDING_MISSING', 'CONSENT_EXPIRED', 'CONSENT_EXPIRED'];
  const result = observation('UNVERIFIED', input);
  assert.deepEqual(result.reasonCodes, ['CONSENT_EXPIRED', 'WALLET_BINDING_MISSING']);
  input.push('UNKNOWN');
  assert.deepEqual(result.reasonCodes, ['CONSENT_EXPIRED', 'WALLET_BINDING_MISSING']);
});

test('null binding and missing-parent reason never produce authority or activation', () => {
  const value = fixture(); value.walletBinding = null;
  assert.equal(validCandidate(value), true);
  delete value.walletBinding;
  assert.equal(validCandidate(value), false);
  const result = observation('UNVERIFIED', ['WALLET_BINDING_MISSING']);
  assert.equal(validObservation(result), true);
  assert.equal(result.authority, false); assert.equal(result.bindingActivated, false);
  // Parent lookup and current-state eligibility intentionally belong to later evaluation.
});
