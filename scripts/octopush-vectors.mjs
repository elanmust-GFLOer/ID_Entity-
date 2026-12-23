/**
 * Golden vectors for the OctoPush MCP profile (v0.2 lab).
 *
 * Each vector is a complete input plus the decision a conforming host must reach.
 * A host (for example the OctoPush MCP guard) can vendor the JSON as a byte copy
 * and run its own implementation against every case, the way OctoPush already
 * pins the gflo-pie bridge formats. Expected results are written here by hand,
 * never computed from the evaluator.
 *
 *   node scripts/octopush-vectors.mjs   # rewrites vectors/octopush-mcp-v0.2.json
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as f from "../examples/octopush-fixtures.mjs";

const OTHER_AGENT = "octopush:agent:6f1c1a52-1b2e-4c3d-8e4f-5a6b7c8d9eff";
const base = role => structuredClone({
  entities: f.entities, grant: f.grants[role], request: f.requestFor(role), now: f.now
});
const allow = access => ({ decision: "ALLOW_SIMULATION", reason: "exact-grant-match", access, authority: false });
const deny = reason => ({ decision: "DENY", reason, authority: false });

const cases = [
  ["builder adds a note in its agent's thread", "builder",
    s => { s.request.tool = "add_agent_thread_message"; }, allow("write")],
  ["checker reads the agent list", "checker",
    s => { s.request.tool = "list_agents"; }, allow("read")],
  ["narrative lists its agent's threads", "narrative",
    s => { s.request.tool = "list_agent_threads"; }, allow("read")],
  ["grant start is inclusive", "builder", s => { s.now = s.grant.issuedAt; }, allow("write")],
  ["last millisecond before expiry", "builder", s => { s.now = "2026-12-21T22:59:59.999Z"; }, allow("write")],

  ["another AI client uses the builder grant", "builder",
    s => { s.request.mcpClientId = "fixture-client-checker"; }, deny("client-mismatch")],
  ["checker tries to publish a post", "checker",
    s => { s.request.tool = "create_post"; }, deny("tool-not-granted")],
  ["checker tries to send a direct message", "checker",
    s => { s.request.tool = "send_message"; }, deny("tool-not-granted")],
  ["narrative tries to open a new thread", "narrative",
    s => { s.request.tool = "create_agent_thread"; }, deny("tool-not-granted")],
  ["builder reaches another agent's threads", "builder",
    s => { s.request.resource = OTHER_AGENT; }, deny("scope-mismatch")],
  ["builder widens to the whole account", "builder",
    s => { s.request.resource = "octopush:own-account"; }, deny("scope-mismatch")],
  ["grant includes the RED approval gate", "builder",
    s => { s.grant.tools = [...s.grant.tools, "partnr_set_request_status"].sort(); }, deny("human-only-tool")],
  ["expired grant", "builder", s => { s.now = s.grant.expiresAt; }, deny("expired-grant")],
  ["grant not yet valid", "builder", s => { s.now = "2026-12-21T14:59:59.999Z"; }, deny("grant-not-yet-valid")],
  ["revoked grant", "builder", s => { s.grant.revokedAt = "2026-12-21T15:30:00.000Z"; }, deny("revoked-grant")],
  ["agent moved to another controller", "builder",
    s => { s.entities[1].controllerId = "urn:id-entity:lab:person-002"; }, deny("controller-mismatch")],
  ["agent control epoch changed", "builder", s => { s.entities[1].controlEpoch = 2; }, deny("stale-control-epoch")],
  ["agent suspended", "builder", s => { s.entities[1].status = "suspended"; }, deny("inactive-entity")],
  ["agent issues a sub-grant", "builder", s => { s.grant.issuerId = s.entities[2].id; }, deny("unsupported-role")],
  ["unknown delegate", "builder",
    s => { s.grant.delegateId = "urn:id-entity:lab:agent-unknown"; }, deny("unknown-entity")],
  ["request for another agent", "builder",
    s => { s.request.delegateId = s.entities[2].id; }, deny("delegate-mismatch")],
  ["request for another task", "builder",
    s => { s.request.taskId = "urn:id-entity:lab:task-other"; }, deny("task-mismatch")],
  ["tool outside the pinned catalog", "builder",
    s => { s.request.tool = "wallet_sign"; }, deny("invalid-request")],
  ["unsorted tools", "builder", s => { s.grant.tools = [...s.grant.tools].reverse(); }, deny("invalid-grant")],
  ["duplicate tool", "builder",
    s => { s.grant.tools = ["add_agent_thread_message", "add_agent_thread_message"]; }, deny("invalid-grant")],
  ["empty tool list", "builder", s => { s.grant.tools = []; }, deny("invalid-grant")],
  ["wildcard resource", "builder", s => { s.grant.resource = "octopush:*"; }, deny("invalid-grant")],
  ["grant longer than 24 hours", "builder",
    s => { s.grant.expiresAt = "2026-12-22T15:00:00.001Z"; }, deny("invalid-grant")],
  ["unknown grant field", "builder", s => { s.grant.admin = true; }, deny("invalid-grant")],
  ["agent without a client binding", "builder", s => { s.entities[1].mcpClientId = null; }, deny("invalid-entities")],
  ["person carrying a client id", "builder", s => { s.entities[0].mcpClientId = "x"; }, deny("invalid-entities")],
  ["non-canonical clock", "builder", s => { s.now = "2026-12-21T16:00:00+00:00"; }, deny("invalid-clock")]
];

export function buildVectors() {
  return {
    profile: "id-entity.lab.octopush-mcp.v0.2",
    note: "Synthetic lab vectors. Every result has authority: false; the host enforces.",
    vectors: cases.map(([name, role, change, expected]) => {
      const input = base(role);
      change(input);
      return { name, input, expected };
    })
  };
}

export const VECTORS_PATH = new URL("../vectors/octopush-mcp-v0.2.json", import.meta.url);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(VECTORS_PATH, JSON.stringify(buildVectors(), null, 2) + "\n");
  console.log(`wrote ${fileURLToPath(VECTORS_PATH)}`);
}
