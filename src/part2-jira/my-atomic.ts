import { createAction, Property } from '../ap/framework.js';
import { HttpMethod, httpClient } from '../ap/http.js';
import { listIssueTransitionsOutputSchema } from './output-schemas.js';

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
      'Not the atomics demotion gate (no atomic in this map covers it) — this is the separate audience rule in ai-metadata-guide.md, which reserves audience: human for generic data transforms and flow control the agent does natively. The action makes no API call at all: an LLM can convert Markdown to Jira markup itself without a tool call, so keeping it on the agent surface spends agent context on a tool it does not need. Checked against upstream, which currently ships this action as audience: both — but per RUBRIC.md that value comes from the bulk curation pass, which wrote both on every action and explicitly deferred human exceptions to a separate codemod driven by ai_irrelevant_actions.csv, so it reflects a default rather than a judgement that agents need it. The honest counter-argument: upstream converts to ADF JSON rather than wiki markup, and a deterministic converter is more reliable than an LLM emitting a structured schema by hand — if this action produced ADF I would leave it on the agent surface. On the wiki-markup transform described here, I demote.',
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
type JiraAuth = {
  instanceUrl: string;
  email: string;
  apiToken: string;
};

/** Shape of one transition in Jira's `GET .../transitions` response. */
type JiraTransition = {
  id: string;
  name: string;
  isAvailable?: boolean;
  hasScreen?: boolean;
  to?: {
    id?: string;
    name?: string;
    statusCategory?: {
      key?: string;
    };
  };
};

/** Jira wraps the transitions array in an envelope — never return this raw. */
type JiraTransitionsResponse = {
  expand?: string;
  transitions?: JiraTransition[];
};

export const myAtomic = createAction({
  name: 'list_issue_transitions',
  // Convention: classification goes immediately after name.
  classification: 'READ',
  // READ, not SEARCH. The guide's split is about *how* data is addressed (by id
  // vs by query), and the shipped gmail atomics — the pilot the phase-3 skill
  // names as its canonical reference — draw exactly that line:
  //   gmail_get_thread    READ    required thread_id, returns a COLLECTION of messages
  //   gmail_get_label     READ    required label_id
  //   gmail_list_drafts   SEARCH  no required id, optional query
  //   gmail_list_labels   SEARCH  no props, enumerates the whole mailbox
  // So a required id means READ even when the result is a list. That is this
  // action exactly: one required issueIdOrKey returning that issue's transitions.
  displayName: 'List Issue Transitions',
  description: 'Lists the workflow transitions currently available for a specific Jira issue.',
  audience: 'ai',
  aiMetadata: {
    // Deliberately does NOT restate the human `description` above (the RUBRIC's
    // first "do not"): that one answers "what is this" in a builder dropdown,
    // this one answers "when should I pick this". The second clause names the
    // include-unavailable mode, since the RUBRIC requires a materially different
    // mode of operation to be named or the agent never learns the option exists.
    description:
      'Resolves the workflow moves a specific Jira issue can make from its current status, together with the transition id each one requires; by default only transitions the caller may execute are returned, with an option to include blocked ones for diagnosis. Call it before Transition Issue, whose transition id is per-issue and workflow-state-dependent and so cannot be guessed, looked up elsewhere, or reused across issues. Read-only and idempotent.',
    idempotent: true,
  },
  // Authored from the live captured run, per the skill's "never a guessed shape".
  outputSchema: listIssueTransitionsOutputSchema,
  props: {
    issueIdOrKey: Property.ShortText({
      displayName: 'Issue ID or Key',
      description:
        'The issue to list transitions for (e.g. "PROJ-123"). Obtain from Search Issues or Get Issue.',
      required: true,
    }),
    includeUnavailableTransitions: Property.Checkbox({
      displayName: 'Include Unavailable Transitions',
      description:
        'When enabled, also returns transitions the current user cannot execute (e.g. blocked by conditions or permissions). Useful for diagnosing why an expected status is unreachable.',
      required: false,
      defaultValue: false,
    }),
  },
  async run(context) {
    const auth = context.auth as JiraAuth;
    const { issueIdOrKey, includeUnavailableTransitions } = context.propsValue as {
      issueIdOrKey: string;
      includeUnavailableTransitions?: boolean;
    };

    const baseUrl = auth.instanceUrl.replace(/\/+$/, '');
    const authHeader = `Basic ${Buffer.from(`${auth.email}:${auth.apiToken}`).toString('base64')}`;

    const queryParams: Record<string, string> = {};
    if (includeUnavailableTransitions) {
      queryParams['includeUnavailableTransitions'] = 'true';
    }

    const result = await httpClient.sendRequest<JiraTransitionsResponse>({
      method: HttpMethod.GET,
      url: `${baseUrl}/rest/api/3/issue/${encodeURIComponent(issueIdOrKey)}/transitions`,
      headers: {
        Authorization: authHeader,
      },
      queryParams,
    });

    // The shim in ap/http.ts does NOT throw on a non-2xx response (unlike the
    // real @activepieces/pieces-common httpClient, which throws) — it just
    // returns { status, body }. So every non-2xx status has to be checked
    // explicitly here, or a 401/403/404/429 would silently fall through and
    // get returned (or mis-parsed) as if it were a successful transitions list.
    if (result.status === 401) {
      throw new Error('Jira authentication failed (401): check the email and API token.');
    }
    if (result.status === 403) {
      throw new Error('Jira denied permission (403): the account cannot browse this issue.');
    }
    if (result.status === 404) {
      throw new Error(
        `Jira returned 404 for issue "${issueIdOrKey}": Jira conflates "no such issue" with "no browse permission" on this endpoint, so either the issue does not exist or the account lacks access to it.`,
      );
    }
    if (result.status === 429) {
      throw new Error('Jira rate limit exceeded (429): retry after a delay.');
    }
    if (result.status < 200 || result.status >= 300) {
      throw new Error(`Jira request failed with status ${result.status}.`);
    }

    // Never return Jira's raw { expand, transitions } envelope — flatten it,
    // and flatten each transition's nested to.statusCategory too.
    const rawTransitions = result.body.transitions ?? [];
    const transitions = rawTransitions.map((t) => ({
      id: t.id,
      name: t.name,
      toStatusId: t.to?.id ?? null,
      toStatusName: t.to?.name ?? null,
      toStatusCategory: t.to?.statusCategory?.key ?? null,
      isAvailable: t.isAvailable ?? true,
      hasScreen: t.hasScreen ?? false,
    }));

    return {
      issueIdOrKey,
      count: transitions.length,
      transitions,
    };
  },
});
