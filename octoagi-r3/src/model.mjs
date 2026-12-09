import { parseUnixSeconds } from './time.mjs';
import {
  OBSERVATION_SCHEMA, STATES, canonicalReasonCodes, isOpaqueRef,
} from './result.mjs';

export const CANDIDATE_SCHEMA = 'octoagi.entity-binding.candidate/0.1';
export const ROLES = Object.freeze(['OWNER', 'REGISTRY_OPERATOR', 'SCOPED_DELEGATE', 'AGENT_WALLET']);
export const FIXTURE_CHAIN_ID = '84532';
export const MAX_UINT256 = '115792089237316195423570985008687907853269984665640564039457584007913129639935';

const exact = (value, keys) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
  Reflect.ownKeys(value).length === keys.length && keys.every(key =>
    Object.hasOwn(value, key) && Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'));
export const isUInt = value => typeof value === 'string' &&
  /^(?:0|[1-9][0-9]*)(?![\s\S])/.test(value);
export const isUint256 = value => isUInt(value) && (value.length < MAX_UINT256.length ||
  (value.length === MAX_UINT256.length && value <= MAX_UINT256));
export const isEvmAddress = value => typeof value === 'string' &&
  /^0x[0-9a-f]{40}(?![\s\S])/.test(value);
export const isHex32 = value => typeof value === 'string' &&
  /^0x[0-9a-fA-F]{64}(?![\s\S])/.test(value);
// Scope token grammar retained from the P1 decision proposal; no grant semantics.
export const isScopes = value => Array.isArray(value) && value.length <= 32 &&
  Array.from(value).every(scope => typeof scope === 'string' && scope.length >= 1 &&
    scope.length <= 128 && !/[^A-Za-z0-9._:/-]/.test(scope)) &&
  new Set(value).size === value.length;
const interval = (start, end) => {
  try { return parseUnixSeconds(start) < parseUnixSeconds(end); }
  catch { return false; }
};
export const validSubject = subject => exact(subject, ['namespace', 'chainId', 'registry', 'agentId']) &&
  subject.namespace === 'eip155' && subject.chainId === FIXTURE_CHAIN_ID &&
  isEvmAddress(subject.registry) && isUint256(subject.agentId);

/** Validate EntityBindingCandidateV01.
 * Structural validation only: no clock, parent lookup, proof or lifecycle check.
 * Epoch/generation/blockNumber have canonical nonnegative decimal syntax, with
 * no invented upper bound. Only agentId has the specified uint256 bound.
 * Valid old/future intervals remain structurally valid; time.mjs checks now.
 */
export function validCandidate(value) {
  if (!exact(value, ['schema', 'linkRef', 'profileRef', 'walletBinding', 'subject',
    'actor', 'externalConsent', 'authorityObservation'])) return false;
  const { walletBinding: binding, subject, actor, externalConsent: consent,
    authorityObservation: source } = value;
  return value.schema === CANDIDATE_SCHEMA && isOpaqueRef(value.linkRef) &&
    isOpaqueRef(value.profileRef) &&
    (binding === null || (exact(binding, ['bindingRef', 'authProjectRef', 'chainId',
      'wallet', 'authGeneration', 'bindingEpoch']) &&
      isOpaqueRef(binding.bindingRef) && isOpaqueRef(binding.authProjectRef) &&
      binding.chainId === FIXTURE_CHAIN_ID && isEvmAddress(binding.wallet) &&
      isUInt(binding.authGeneration) && isUInt(binding.bindingEpoch))) &&
    validSubject(subject) &&
    exact(actor, ['address', 'role']) && isEvmAddress(actor.address) && ROLES.includes(actor.role) &&
    exact(consent, ['consentRef', 'purpose', 'audience', 'scopes', 'nonceRef',
      'entityEpoch', 'issuedAt', 'expiresAt']) &&
    isOpaqueRef(consent.consentRef) && consent.purpose === 'EXTERNAL_AGENT_LINK' &&
    isOpaqueRef(consent.audience) && isScopes(consent.scopes) && isOpaqueRef(consent.nonceRef) &&
    isUInt(consent.entityEpoch) && interval(consent.issuedAt, consent.expiresAt) &&
    exact(source, ['sourceRef', 'sourceVersion', 'authorityEpoch', 'owner', 'agentWallet',
      'roleEvidenceRef', 'blockNumber', 'blockHash', 'observedAt', 'freshUntil']) &&
    isOpaqueRef(source.sourceRef) && isOpaqueRef(source.sourceVersion) &&
    isUInt(source.authorityEpoch) && isEvmAddress(source.owner) &&
    isEvmAddress(source.agentWallet) && isOpaqueRef(source.roleEvidenceRef) &&
    isUInt(source.blockNumber) && isHex32(source.blockHash) &&
    interval(source.observedAt, source.freshUntil);
}

/** Full subject identity, never an agentId-only identity or Number conversion. */
export function subjectKey(subject) {
  if (!validSubject(subject)) throw new TypeError('Invalid subject');
  return JSON.stringify([subject.namespace, subject.chainId, subject.registry, subject.agentId]);
}

export function validObservation(value) {
  if (!exact(value, ['schema', 'linkRef', 'state', 'reasonCodes', 'evidenceClass',
    'signatureVerification', 'authority', 'bindingActivated', 'persistentBindingAuthorized',
    'canonicalXpAuthorized', 'mutationCapabilities', 'entitlements', 'reusable'])) return false;
  let codes;
  try { codes = canonicalReasonCodes(value.reasonCodes); } catch { return false; }
  return value.schema === OBSERVATION_SCHEMA && isOpaqueRef(value.linkRef) &&
    STATES.includes(value.state) && codes.length === value.reasonCodes.length &&
    codes.every((code, index) => code === value.reasonCodes[index]) &&
    value.evidenceClass === 'SYNTHETIC_FIXTURE' && value.signatureVerification === 'NOT_PERFORMED' &&
    ['authority', 'bindingActivated', 'persistentBindingAuthorized', 'canonicalXpAuthorized',
      'reusable'].every(key => value[key] === false) &&
    ['mutationCapabilities', 'entitlements'].every(key =>
      Array.isArray(value[key]) && value[key].length === 0);
}
