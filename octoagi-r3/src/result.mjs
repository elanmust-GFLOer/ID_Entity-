/** Unsigned offline laboratory results. No state evaluator or authorization. */
export const OBSERVATION_SCHEMA = 'octoagi.entity-binding.observation/0.1';
export const STATES = Object.freeze(['UNVERIFIED', 'OBSERVED_CURRENT', 'SUSPENDED', 'EXPIRED']);
export const STATE_PRIORITY = Object.freeze(['SUSPENDED', 'EXPIRED', 'UNVERIFIED', 'OBSERVED_CURRENT']);
export const CHECK_STATUSES = Object.freeze(['PASS', 'FAIL', 'NOT_EVALUATED']);

/** Closed P1 registry. Codes do not themselves select a state.
 * CANDIDATE_INVALID: malformed schema, fields, subject, role or primitive.
 * CONSENT_TIME_INVALID: malformed/empty/reversed interval or future issuedAt.
 * CONSENT_EXPIRED: well-formed interval with now >= expiresAt.
 * SOURCE_TIME_INVALID: malformed/empty/reversed interval or future observedAt.
 * SOURCE_FRESHNESS_EXPIRED: well-formed interval with now >= freshUntil.
 * WALLET_BINDING_MISSING: null/absent parent cannot establish a parent relation.
 * WALLET_BINDING_INVALID: malformed or mismatched parent.
 * WALLET_BINDING_NOT_EVALUATED: parent relation has not been checked.
 * These descriptions reserve meanings; P1 does not perform parent evaluation.
 * Signature NOT_PERFORMED is a mandatory field, not an automatic failure code.
 */
export const REASON_CODES = Object.freeze([
  'CANDIDATE_INVALID', 'CONSENT_EXPIRED', 'CONSENT_TIME_INVALID',
  'SOURCE_FRESHNESS_EXPIRED', 'SOURCE_TIME_INVALID',
  'WALLET_BINDING_INVALID', 'WALLET_BINDING_MISSING', 'WALLET_BINDING_NOT_EVALUATED',
]);

export function canonicalReasonCodes(codes) {
  if (!Array.isArray(codes) || !Array.from(codes).every(code => REASON_CODES.includes(code))) {
    throw new TypeError('Unknown reasonCode or invalid reasonCodes list');
  }
  return Object.freeze([...new Set(codes)].sort());
}

export function isOpaqueRef(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 256 &&
    !/[^\x00-\x7f]/.test(value);
}

/** Construct EntityBindingObservationV01.
 * Explicit state is supplied by the caller, not inferred or authenticated.
 */
export function createObservation(input) {
  const keys = ['linkRef', 'state', 'reasonCodes'];
  if (input === null || typeof input !== 'object' || Array.isArray(input) ||
      Reflect.ownKeys(input).length !== keys.length || !keys.every(key =>
        Object.hasOwn(input, key) && Object.hasOwn(Object.getOwnPropertyDescriptor(input, key), 'value'))) {
    throw new TypeError('Expected exactly linkRef, state and reasonCodes');
  }
  const { linkRef, state, reasonCodes } = input;
  if (!isOpaqueRef(linkRef) || !STATES.includes(state)) {
    throw new TypeError('Invalid observation linkRef or state');
  }
  return Object.freeze({
    schema: OBSERVATION_SCHEMA, linkRef, state,
    reasonCodes: canonicalReasonCodes(reasonCodes),
    evidenceClass: 'SYNTHETIC_FIXTURE', signatureVerification: 'NOT_PERFORMED',
    authority: false, bindingActivated: false, persistentBindingAuthorized: false,
    canonicalXpAuthorized: false, mutationCapabilities: Object.freeze([]),
    entitlements: Object.freeze([]), reusable: false,
  });
}
