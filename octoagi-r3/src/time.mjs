/** Canonical UnixSeconds for R3 v0.1. No clock, coercion, or unit conversion. */
export const MAX_UNIX_SECONDS = '9007199254740991';

/** Validate the JSON string representation and return an exact comparison value.
 * Native TypeError/RangeError exceptions are API diagnostics, not reasonCodes.
 */
export function parseUnixSeconds(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]*)(?![\s\S])/.test(value)) {
    throw new TypeError('UnixSeconds must be a canonical ASCII decimal string');
  }
  if (value.length > MAX_UNIX_SECONDS.length ||
      (value.length === MAX_UNIX_SECONDS.length && value > MAX_UNIX_SECONDS)) {
    throw new RangeError('UnixSeconds exceeds 9007199254740991');
  }
  return BigInt(value);
}

/** Require start <= now < end. All three arguments are explicit UnixSeconds. */
export function assertTimeWindow(start, now, end) {
  const lower = parseUnixSeconds(start);
  const current = parseUnixSeconds(now);
  const upper = parseUnixSeconds(end);
  if (!(lower <= current && current < upper)) {
    throw new RangeError('Required time relation: start <= now < end');
  }
}

/** Validate both candidate time relations without evaluating observation state. */
export function assertCandidateTimeWindows(candidate, now) {
  assertTimeWindow(candidate.externalConsent.issuedAt, now,
    candidate.externalConsent.expiresAt);
  assertTimeWindow(candidate.authorityObservation.observedAt, now,
    candidate.authorityObservation.freshUntil);
}
