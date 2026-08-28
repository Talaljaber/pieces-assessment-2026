import { createAction, Property } from '../ap/framework.js';

/**
 * PART 2 — step 2 of 2: give the agent a tool it's missing.
 *
 * This mirrors the team's real AI-actions (Phase 3) work: net-new
 * `audience: 'ai'` actions ("agent atomics") added BESIDE the existing ones,
 * so an AI agent gets affordances humans never asked for.
 *
 * READ FIRST (all vendored in this repo):
 *   resources/ai-action-skills/phase-3-atomics/SKILL.md          — the method
 *   resources/ai-action-skills/phase-3-atomics/atomic-templates.md — the 7 archetypes
 *   resources/ai-action-skills/ai-ready-curation/RUBRIC.md       — the aiMetadata bar
 */

/**
 * Coverage-map audit method: for every existing action in actions.ts, list the
 * opaque IDs it requires as input, then ask whether anything on the current
 * surface can actually produce that ID. Every ID an agent cannot obtain from
 * another action's output is a coverage hole, and the action needing it is
 * effectively uncallable by an agent — even though it is perfectly callable by
 * a human, because these IDs come from dropdowns in the visual flow builder
 * (populated by the UI, not by any action output). An agent has nothing to
 * click, so it needs an action that returns the ID instead.
 *
 * Applying it to the 9 actions in actions.ts:
 *  - create_issue needs `projectId` (nothing produces it)      -> find_project_by_name
 *  - create_issue needs `issueTypeId` (nothing produces it)    -> list_project_issue_types
 *  - assign_issue needs `assigneeId` (nothing produces it)     -> find_user_by_name
 *  - transition_issue needs `transitionId` (nothing produces it) -> list_issue_transitions
 *  - delete_issue_comment needs `commentId` (nothing produces it) -> list_issue_comments
 *  - get_issue needs an issue id/key, but search_issues already produces one -> no hole
 */

export type AtomicArchetype =
  | 'find-by-name'
  | 'list-with-context'
  | 'upsert'
  | 'batch'
  | 'missing-verb'
  | 'partial-update'
  | 'async-job';

export type CoverageMapEntry = {
  kind: 'add' | 'demote' | 'skip';
  /** For 'add': your atomic's snake_case name. For 'demote'/'skip': the existing action's name. */
  name: string;
  archetype?: AtomicArchetype; // required for 'add'
  /** For 'add': the real vendor endpoint, e.g. 'GET /rest/api/3/project/search'. */
  vendorEndpoint?: string;
  rationale: string;
};

export const coverageMap: CoverageMapEntry[] = [
  {
    kind: 'add',
    name: 'list_issue_transitions',
    archetype: 'list-with-context',
    vendorEndpoint: 'GET /rest/api/3/issue/{issueIdOrKey}/transitions',
    rationale:
      'transition_issue requires a transitionId that no existing action can produce; transition ids are per-issue and workflow-state-dependent, so this is the only hole that even a human cannot resolve without calling this exact endpoint first.',
  },
  {
    kind: 'add',
    name: 'find_project_by_name',
    archetype: 'find-by-name',
    vendorEndpoint: 'GET /rest/api/3/project/search',
    rationale:
      'create_issue requires a projectId that today is only a human-facing dropdown; this unblocks create_issue by letting an agent resolve a project key or name to the projectId it needs.',
  },
  {
    kind: 'add',
    name: 'list_project_issue_types',
    archetype: 'list-with-context',
    vendorEndpoint: 'GET /rest/api/3/issue/createmeta/{projectIdOrKey}/issuetypes',
    rationale:
      'create_issue also requires an issueTypeId with no producer on the current surface; this unblocks create_issue by listing the issue types valid for a given project so the agent can pick a real id.',
  },
  {
    kind: 'add',
    name: 'find_user_by_name',
    archetype: 'find-by-name',
    vendorEndpoint: 'GET /rest/api/3/user/search',
    rationale:
      'assign_issue requires an assigneeId (accountId) that is only ever a dropdown in the human flow builder; this unblocks assign_issue by letting an agent resolve a name or email to an accountId.',
  },
  {
    kind: 'add',
    name: 'list_issue_comments',
    archetype: 'list-with-context',
    vendorEndpoint: 'GET /rest/api/3/issue/{issueIdOrKey}/comment',
    rationale:
      'delete_issue_comment requires a commentId with no producer today; this unblocks delete_issue_comment, and it also fills a genuine read gap since the piece can add and delete comments but never read them back.',
  },
  {
    kind: 'demote',
    name: 'markdown_to_jira_format',
    rationale:
      'Not the atomics demotion gate (no atomic in this map covers it) — this is the separate audience rule in ai-metadata-guide.md, which reserves audience: human for generic data transforms and flow control the agent does natively. The action makes no API call at all: an LLM can convert Markdown to Jira markup itself without a tool call, so keeping it on the agent surface is pure clutter.',
  },
  {
    kind: 'skip',
    name: 'search_issues',
    rationale:
      'Already agent-shaped: a JQL query in, a list of issue keys out. It is the entry point that produces the issue keys every other action consumes, so it needs no wrapper.',
  },
  {
    kind: 'skip',
    name: 'get_issue',
    rationale:
      'READ by a known issue key, directly callable once an agent has a key from search_issues. No opaque id it cannot already obtain.',
  },
  {
    kind: 'skip',
    name: 'update_issue',
    rationale:
      'Its contract ("only the fields you pass change") is already a correct partial update — the exact bug class atomic-templates.md §6 flags as recurring — so there is nothing to fix by re-wrapping it.',
  },
];

/**
 * Auth: Jira Cloud uses basic auth. `context.auth` here is
 * `{ instanceUrl: string; email: string; apiToken: string }` — build the header with
 * `Authorization: Basic base64(email + ':' + apiToken)`.
 * (Free test site: https://www.atlassian.com/software/jira/free)
 */
export const myAtomic = createAction({
  name: 'todo_rename_me', // TODO (task B)
  displayName: 'TODO',
  description: 'TODO',
  audience: 'ai',
  // classification: TODO
  // aiMetadata: TODO
  props: {
    // TODO — narrow, single-purpose, every prop described
  },
  async run(context) {
    // TODO — call the real endpoint; return flat, well-shaped output
    throw new Error('not implemented');
  },
});
