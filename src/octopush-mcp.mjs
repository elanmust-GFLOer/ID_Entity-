/**
 * OctoPush MCP profile (lab, v0.2): one human principal delegates named OctoPush
 * MCP tools to an agent that is bound to one MCP OAuth client id.
 *
 * Pure and stateless like policy.mjs: the caller supplies ALL state and the clock.
 * The result is a simulation with authority: false. The host (OctoPush) enforces;
 * a grant is not a credential, not a signature, not proof of work and never XP.
 */
import { time, isId } from "./model.mjs";

export const PROFILE = "id-entity.lab.octopush-mcp.v0.2";

/**
 * Tool names and access classes, pinned to octopush-huaios
 * src/lib/mcp/tool-catalog.ts at commit d11dd28 (2026-12-19).
 * Re-pin when that catalog changes; an unknown tool is always refused.
 */
export const OCTOPUSH_MCP_TOOLS = Object.freeze({
  get_my_profile: "read",
  list_feed_posts: "read",
  create_post: "write",
  list_conversations: "read",
  list_messages: "read",
  send_message: "write",
  list_agents: "read",
  list_agent_threads: "read",
  create_agent_thread: "write",
  add_agent_thread_message: "write",
  partnr_decide: "write",
  partnr_answer_clarification: "write",
  partnr_consult_specialists: "write",
  partnr_list_requests: "read",
  partnr_set_request_status: "write"
});

/**
 * Never delegable to an agent: partnr_set_request_status is the human approval
 * gate for RED OctoPartnR decisions ("Only set 'approved' when the user has
 * explicitly said so"). A grant that names it is refused as a whole.
 */
export const HUMAN_ONLY_TOOLS = Object.freeze(["partnr_set_request_status"]);

/** Grants are short-lived; a lab grant lasts at most 24 hours. */
export const MAX_GRANT_MS = 24 * 3600000;

const deny = reason => Object.freeze({ decision: "DENY", reason, authority: false });
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const resourcePattern = new RegExp(`^octopush:(own-account|(agent|thread|project):${uuid})$`);
const clientPattern = /^[\x21-\x7e]{1,200}$/;
const epoch = v => Number.isSafeInteger(v) && v > 0;
const exact = (v, fields) => v !== null && typeof v === "object" && !Array.isArray(v) &&
  Object.keys(v).length === fields.length && fields.every(k => Object.hasOwn(v, k));
const isTool = v => typeof v === "string" && Object.hasOwn(OCTOPUSH_MCP_TOOLS, v);

export const isResource = v => typeof v === "string" && resourcePattern.test(v);
export const isClientId = v => typeof v === "string" && clientPattern.test(v);

export function validEntity(v) {
  return exact(v, ["schema", "id", "kind", "status", "controlEpoch", "controllerId", "mcpClientId"]) &&
    v.schema === PROFILE && isId(v.id) &&
    ["person", "organization", "agent", "service"].includes(v.kind) &&
    ["active", "suspended"].includes(v.status) && epoch(v.controlEpoch) &&
    (v.kind === "agent"
      ? isId(v.controllerId) && v.controllerId !== v.id && isClientId(v.mcpClientId)
      : v.controllerId === null && v.mcpClientId === null);
}

export function validGrant(v) {
  if (!exact(v, ["schema", "id", "issuerId", "delegateId", "issuerEpoch", "delegateEpoch",
    "taskId", "tools", "resource", "issuedAt", "expiresAt", "revokedAt"])) return false;
  const start = time(v.issuedAt), end = time(v.expiresAt), revoked = time(v.revokedAt);
  const tools = v.tools;
  return v.schema === PROFILE && [v.id, v.issuerId, v.delegateId, v.taskId].every(isId) &&
    epoch(v.issuerEpoch) && epoch(v.delegateEpoch) &&
    Array.isArray(tools) && tools.length > 0 && tools.every(isTool) &&
    // Sorted and unique, so one grant has exactly one canonical form.
    tools.every((t, i) => i === 0 || tools[i - 1] < t) &&
    isResource(v.resource) && start !== null && end !== null && end > start &&
    end - start <= MAX_GRANT_MS &&
    (v.revokedAt === null || (revoked !== null && revoked >= start));
}

export function validRequest(v) {
  return exact(v, ["schema", "delegateId", "mcpClientId", "taskId", "tool", "resource"]) &&
    v.schema === PROFILE && isId(v.delegateId) && isClientId(v.mcpClientId) &&
    isId(v.taskId) && isTool(v.tool) && isResource(v.resource);
}

/** One hop; exact task, tool and resource; no replay protection or authentication. */
export function evaluateOctoPushCall(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return deny("invalid-input");
  const { entities, grant, request, now } = input;
  const instant = time(now);
  if (instant === null) return deny("invalid-clock");
  if (!Array.isArray(entities) || !entities.every(validEntity)) return deny("invalid-entities");
  if (new Set(entities.map(e => e.id)).size !== entities.length) return deny("duplicate-entity-id");
  if (!validGrant(grant)) return deny("invalid-grant");
  if (grant.tools.some(t => HUMAN_ONLY_TOOLS.includes(t))) return deny("human-only-tool");
  if (!validRequest(request)) return deny("invalid-request");
  const issuer = entities.find(e => e.id === grant.issuerId);
  const agent = entities.find(e => e.id === grant.delegateId);
  if (!issuer || !agent) return deny("unknown-entity");
  if (!["person", "organization"].includes(issuer.kind) || agent.kind !== "agent") return deny("unsupported-role");
  if (issuer.status !== "active" || agent.status !== "active") return deny("inactive-entity");
  if (agent.controllerId !== issuer.id) return deny("controller-mismatch");
  if (issuer.controlEpoch !== grant.issuerEpoch || agent.controlEpoch !== grant.delegateEpoch)
    return deny("stale-control-epoch");
  if (grant.revokedAt !== null) return deny("revoked-grant");
  if (instant < time(grant.issuedAt)) return deny("grant-not-yet-valid");
  if (instant >= time(grant.expiresAt)) return deny("expired-grant");
  if (request.delegateId !== agent.id) return deny("delegate-mismatch");
  // The calling MCP client must be the one the agent is bound to.
  if (request.mcpClientId !== agent.mcpClientId) return deny("client-mismatch");
  if (request.taskId !== grant.taskId) return deny("task-mismatch");
  if (!grant.tools.includes(request.tool)) return deny("tool-not-granted");
  if (request.resource !== grant.resource) return deny("scope-mismatch");
  return Object.freeze({
    decision: "ALLOW_SIMULATION",
    reason: "exact-grant-match",
    access: OCTOPUSH_MCP_TOOLS[request.tool],
    authority: false
  });
}

/**
 * Agents with the same controller are one operator, not independent reviewers
 * (Douceur, The Sybil Attack, 2002; GFLO SEC-REF-001). This only refuses the
 * obvious case; "independent" here is not proof of real-world independence.
 */
export function assessReviewerIndependence({ entities, authorId, reviewerId } = {}) {
  if (!Array.isArray(entities) || !entities.every(validEntity))
    return Object.freeze({ independent: false, reason: "invalid-entities" });
  // Ambiguous identity state is never resolved by list order (same rule as evaluateOctoPushCall).
  if (new Set(entities.map(e => e.id)).size !== entities.length)
    return Object.freeze({ independent: false, reason: "duplicate-entity-id" });
  const author = entities.find(e => e.id === authorId);
  const reviewer = entities.find(e => e.id === reviewerId);
  if (!author || !reviewer) return Object.freeze({ independent: false, reason: "unknown-entity" });
  if (author.id === reviewer.id) return Object.freeze({ independent: false, reason: "self-review" });
  const operator = e => (e.kind === "agent" ? e.controllerId : e.id);
  if (operator(author) === operator(reviewer))
    return Object.freeze({ independent: false, reason: "same-operator" });
  return Object.freeze({ independent: true, reason: "distinct-operators-claimed" });
}
