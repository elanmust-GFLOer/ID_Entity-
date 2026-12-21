/**
 * Synthetic OctoPush MCP profile fixtures: one person, three agents bound to
 * three invented MCP client ids, one narrow grant per role. Nothing here is a
 * real account, client id, credential or agent registration.
 */
import { PROFILE } from "../src/octopush-mcp.mjs";

export const now = "2026-12-21T16:00:00.000Z";
const AGENT_THREAD_BUILDER = "octopush:agent:6f1c1a52-1b2e-4c3d-8e4f-5a6b7c8d9e01";
const AGENT_THREAD_NARRATIVE = "octopush:agent:6f1c1a52-1b2e-4c3d-8e4f-5a6b7c8d9e02";

const person = { schema: PROFILE, id: "urn:id-entity:lab:person-001", kind: "person",
  status: "active", controlEpoch: 1, controllerId: null, mcpClientId: null };
const agent = (n, client) => ({ schema: PROFILE, id: `urn:id-entity:lab:agent-${n}`, kind: "agent",
  status: "active", controlEpoch: 1, controllerId: person.id, mcpClientId: client });

export const entities = [
  person,
  agent("builder", "fixture-client-builder"),
  agent("checker", "fixture-client-checker"),
  agent("narrative", "fixture-client-narrative")
];

const grant = (n, delegateId, tools, resource) => ({
  schema: PROFILE, id: `urn:id-entity:lab:grant-${n}`, issuerId: person.id, delegateId,
  issuerEpoch: 1, delegateEpoch: 1, taskId: `urn:id-entity:lab:task-${n}`,
  tools: [...tools].sort(), resource,
  issuedAt: "2026-12-21T15:00:00.000Z", expiresAt: "2026-12-21T23:00:00.000Z", revokedAt: null
});

/** Role grants: builder works in one agent's threads, checker only reads, narrative notes only. */
export const grants = {
  builder: grant("builder", entities[1].id,
    ["list_agent_threads", "create_agent_thread", "add_agent_thread_message"], AGENT_THREAD_BUILDER),
  checker: grant("checker", entities[2].id,
    ["get_my_profile", "list_agents", "list_feed_posts", "partnr_list_requests"], "octopush:own-account"),
  narrative: grant("narrative", entities[3].id,
    ["list_agent_threads", "add_agent_thread_message"], AGENT_THREAD_NARRATIVE)
};

export const requestFor = (role, tool) => {
  const g = grants[role];
  const a = entities.find(e => e.id === g.delegateId);
  return { schema: PROFILE, delegateId: a.id, mcpClientId: a.mcpClientId,
    taskId: g.taskId, tool: tool ?? g.tools[0], resource: g.resource };
};
