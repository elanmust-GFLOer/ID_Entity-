import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  evaluateOctoPushCall, assessReviewerIndependence, validGrant,
  OCTOPUSH_MCP_TOOLS, HUMAN_ONLY_TOOLS
} from "../src/octopush-mcp.mjs";
import { evaluateDelegation } from "../src/policy.mjs";
import * as f from "../examples/octopush-fixtures.mjs";
import { buildVectors, VECTORS_PATH } from "../scripts/octopush-vectors.mjs";

const file = JSON.parse(readFileSync(VECTORS_PATH, "utf8"));

test("the committed vectors match their generator (no silent drift)", () => {
  assert.deepEqual(file, JSON.parse(JSON.stringify(buildVectors())));
});

for (const v of file.vectors) test(`vector: ${v.name}`, () => {
  assert.deepEqual(evaluateOctoPushCall(structuredClone(v.input)), v.expected);
});

test("every decision keeps authority false", () => {
  for (const v of file.vectors) assert.equal(evaluateOctoPushCall(v.input).authority, false);
});

test("vectors cover allows and every deny reason the profile can give", () => {
  const reasons = new Set(file.vectors.map(v => v.expected.reason));
  for (const r of ["exact-grant-match", "client-mismatch", "tool-not-granted", "scope-mismatch",
    "human-only-tool", "expired-grant", "grant-not-yet-valid", "revoked-grant", "controller-mismatch",
    "stale-control-epoch", "inactive-entity", "unsupported-role", "unknown-entity",
    "delegate-mismatch", "task-mismatch", "invalid-request", "invalid-grant", "invalid-entities",
    "invalid-clock"]) assert.ok(reasons.has(r), r);
});

test("the three role grants are valid and do not overlap in write access", () => {
  for (const g of Object.values(f.grants)) assert.equal(validGrant(g), true);
  const writes = g => g.tools.filter(t => OCTOPUSH_MCP_TOOLS[t] === "write");
  assert.deepEqual(writes(f.grants.checker), []);
  assert.equal(f.grants.builder.resource === f.grants.narrative.resource, false);
});

test("human-only tools are in the catalog and never in a role grant", () => {
  for (const t of HUMAN_ONLY_TOOLS) assert.ok(Object.hasOwn(OCTOPUSH_MCP_TOOLS, t));
  for (const g of Object.values(f.grants))
    for (const t of HUMAN_ONLY_TOOLS) assert.equal(g.tools.includes(t), false);
});

test("missing or malformed outer input is denied", () => {
  for (const v of [undefined, null, [], "text", 1])
    assert.deepEqual(evaluateOctoPushCall(v), { decision: "DENY", reason: "invalid-input", authority: false });
});

test("the evaluator does not mutate its input", () => {
  const input = structuredClone(file.vectors[0].input);
  const copy = structuredClone(input);
  evaluateOctoPushCall(input);
  assert.deepEqual(input, copy);
});

test("v0.1 records are not accepted by the v0.2 profile and the reverse", () => {
  const v02 = structuredClone(file.vectors[0].input);
  assert.equal(evaluateDelegation(v02).decision, "DENY");
  const mixed = { ...v02, grant: { ...v02.grant, schema: "id-entity.lab.v0.1" } };
  assert.equal(evaluateOctoPushCall(mixed).reason, "invalid-grant");
});

test("agents of one operator are not independent reviewers", () => {
  const [, builder, checker] = f.entities;
  assert.deepEqual(
    assessReviewerIndependence({ entities: f.entities, authorId: builder.id, reviewerId: checker.id }),
    { independent: false, reason: "same-operator" });
  assert.deepEqual(
    assessReviewerIndependence({ entities: f.entities, authorId: f.entities[0].id, reviewerId: checker.id }),
    { independent: false, reason: "same-operator" });
  assert.equal(
    assessReviewerIndependence({ entities: f.entities, authorId: builder.id, reviewerId: builder.id }).reason,
    "self-review");
});

test("distinct operators are only claimed independent, never proven", () => {
  const other = { ...f.entities[0], id: "urn:id-entity:lab:person-002" };
  const otherAgent = { ...f.entities[2], id: "urn:id-entity:lab:agent-other",
    controllerId: other.id, mcpClientId: "fixture-client-other" };
  const entities = [...f.entities, other, otherAgent];
  assert.deepEqual(
    assessReviewerIndependence({ entities, authorId: f.entities[1].id, reviewerId: otherAgent.id }),
    { independent: true, reason: "distinct-operators-claimed" });
  assert.equal(assessReviewerIndependence({ entities, authorId: "x", reviewerId: "y" }).reason, "unknown-entity");
  assert.equal(assessReviewerIndependence().reason, "invalid-entities");
});

test("duplicate entity ids are refused, whatever their order (Codex review)", () => {
  const [, builder, checker] = f.entities;
  const other = { ...f.entities[0], id: "urn:id-entity:lab:person-002" };
  const forged = { ...checker, controllerId: other.id };
  for (const entities of [[forged, ...f.entities, other], [...f.entities, other, forged]])
    assert.deepEqual(
      assessReviewerIndependence({ entities, authorId: builder.id, reviewerId: checker.id }),
      { independent: false, reason: "duplicate-entity-id" });
});
