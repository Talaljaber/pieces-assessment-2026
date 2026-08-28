# How I worked

> **This file stays in the assessment repo — it is not part of the PR.** The brief
> says not to touch anything outside the three pieces, so nothing here is
> transplanted. Part 1 is the PR description, verbatim; Part 2 is the long-form
> working notes behind it.

---

## 1. HOW I WORKED — the PR description

**Approach.** Read each part's vendored guide before touching its code; small
commits; treated the structural tests as the floor, not the target. Each part had one
claim its own tests could not reach, so I closed all three against live APIs: created
and read back a real Zoom meeting to prove `create` and `find` return the same
resource (they do — the only differing keys are ones the curation already drops);
added a Jira workflow restriction until `includeUnavailableTransitions` genuinely
changed the response (3 transitions vs 4, with `isAvailable: false`); and ran a real
`search.list` using only the essential props to prove the short form stands alone.

**Tools.** Claude Code for exploration, drafting and review; throwaway verification
scripts kept outside the repo; and the shipped Activepieces source as precedent
whenever a rule was ambiguous. I can explain every line.

**Part 2 — coverage map.** One rule rather than a wishlist: for each existing action,
list the opaque IDs it needs, then ask whether anything on the surface produces them.
Five do not exist anywhere — `projectId`, `issueTypeId`, `assigneeId`, `transitionId`,
`commentId` — giving five atomics; `get_issue` needs a key `search_issues` already
returns, so no hole. I implemented `list_issue_transitions` because it is the only one
that cannot be looked up *anywhere*: transition ids are per-issue **and**
per-workflow-state, and upstream's `transition_issue` sources it from a refresher
dropdown agents cannot drive. Upstream independently ships two of my other four, and
still has no `list-issue-transitions`.

**Part 3 — essential props.** Kept the seven that answer what the action exists to
answer: what to search for (`query`), what kind (`type`), sorted how (`order`), how
many (`maxResults`), how strictly filtered (`safeSearch`), how recent
(`publishedAfter`/`publishedBefore`). Everything else refines a search that already
works. `type` stays essential because YouTube itself returns 400 for a video-only
filter without it (verified live). `channelId` goes to Advanced despite being useful:
it needs an opaque ID the form cannot help you obtain. Note that `advanced: true` is
ignored on `section` members, so the groups hold exactly the essential form and all
19 advanced props stay ungrouped.

---

## 2. Working notes

Long-form reasoning behind the above — the judgment calls, what each live run
established, and what was deliberately left out of scope.

## Part 1 — Zoom `outputSchema`

**Where it lives.** `src/part1-zoom/output-schemas.ts`, not inline in the actions.
Both actions return the same Zoom meeting resource, so one shared `meetingFields`
const backs both exported schemas. This matches the shipped `gmail`/`google-docs`
layout and maps 1:1 onto the real target file, so the transplant is a copy.

**Authored from the fixture, not from docs.** Every path was resolved against
`fixtures/meeting.json` at its own scope. `children` paths are kept relative to
their parent (`host_video`, never `settings.host_video`) — the reference calls this
the most common correctness bug in hand-written schemas.

**Curation, not transcription.** An omitted field is a hidden field, so the cut list
is the real work:

- Dropped `h323_password` / `pstn_password` / `encrypted_password` — encoded
  restatements of the same passcode. Three near-duplicate secrets in the data
  selector is noise; the canonical `password` is kept.
- `settings` carries 21 keys. Naming it *without* `children` would make the renderer
  drill all 21 generically — worse than omitting it entirely. So it is described
  explicitly and narrowed to the 10 settings a flow would realistically read back
  (video, waiting room, join-before-host, recording, auth, encryption).

**Two calls worth flagging:**

- `duration` uses `format: 'number'` with the unit in the label, not
  `format: 'duration'`. Zoom returns whole minutes; the duration format renders
  elapsed time and would mis-scale an integer minute count.
- `start_url` is kept — it is a documented output users need — but its description
  flags that it embeds a ZAK host token and must not be sent to participants. The
  guide's rule is never to surface credentials; this is the edge of that rule, so it
  is called out rather than silently included.

**A deliberate deviation from house style.** I use `description` on 14 fields. The two
shipped schema files I checked — `gmail` (the one the README says to copy) and
`clickup` (which the skill calls the richest) — use it on **none**. I kept it anyway:
the framework types it as "optional; helps AI/MCP consumers", and mine carry meaning a
label cannot — the `type` and `approval_type` enum codes, the id-vs-uuid distinction
that bites on recurring meetings, and the `start_url` credential warning. A reader who
knows those files will notice the difference, so it is recorded as a choice rather
than left to look like ignorance of the convention.

**Verification.** `npm run build` clean; both Part 1 checks green. Beyond the repo's
tests, I re-validated adversarially: the repo only checks *one* of the two schemas and
only that keys exist, so I resolved every path in **both** at its correct scope —
top-level against the root, `children` against the parent object, `listItems` against
one array item. Clean: no dotted child paths (the reference's #1 correctness bug), no
container named without `children` (which would silently drill every key), and every
format consistent with the actual value type. That pass also caught a factual error of
mine — `settings` has 21 keys, not the 23 I had written — fixed in a follow-up commit.

**Proving the shared field set against live Zoom.** The design rests on one claim the
repo cannot test: that `create-meeting` and `find-meeting` return the *same* meeting
resource, which is why both schemas share one `meetingFields` const. The repo's
fixture check only validates `find-meeting`, so a divergent POST body would leave
`create-meeting`'s schema quietly wrong. I built a Server-to-Server OAuth app, created
a real meeting through the vendored action, read it back through the other, and
diffed:

| | keys unique to it |
|---|---|
| create `201` body | none at root; `authentication_option`, `authentication_name`, `authentication_domains` under `settings` |
| find `200` body | `assistant_id` |

Every one of those is a field the curation already drops, so **no described field is
absent from either payload**, and both schemas resolve every path against their own
live body. The shared field set is verified rather than assumed. The test meeting was
deleted afterwards — the skill's rule about not leaving artefacts on a real account.

---

## Part 2 — Jira agent atomics

**The audit method.** Rather than brainstorming nice-to-have actions, I applied one
rule: *for every existing action, list the opaque IDs it requires as input, then ask
whether anything on the surface can produce that ID.* Every unobtainable ID is a
coverage hole, because these IDs come from dropdowns in the visual builder — an
agent has nothing to click. Five holes fell out, and they generated the map:

| existing action | unobtainable input | atomic |
|---|---|---|
| `create_issue` | `projectId` | `find_project_by_name` |
| `create_issue` | `issueTypeId` | `list_project_issue_types` |
| `assign_issue` | `assigneeId` | `find_user_by_name` |
| `transition_issue` | `transitionId` | `list_issue_transitions` |
| `delete_issue_comment` | `commentId` | `list_issue_comments` |

`get_issue` needs an issue key, but `search_issues` already produces one — no hole,
which is what makes the method a test rather than a wishlist.

**Why I built `list_issue_transitions` of the five.** It is the only hole where the
missing ID cannot be looked up *anywhere*, even by a human with the docs open: Jira
transition ids are per-issue *and* per-workflow-state. The other four resolve IDs
that are at least stable per project or per user. So `transition_issue` — a shipped
action — is not merely awkward for an agent but uncallable. Highest severity first.

**Classification calls.** All nine follow the guide's precedence table, read from the
API each action calls rather than its name. Two are worth defending: `transition_issue`
is WRITE not DESTRUCTIVE because a status change is recoverable by transitioning
back, and `markdown_to_jira_format` is READ under the explicit rule that pure
in-flow transforms are READ.

The atomic itself is READ rather than SEARCH. The guide's split is *how you address
data*, and rather than argue it from the rule alone I checked the shipped Gmail
atomics the phase-3 skill names as its canonical reference — they draw exactly that
line:

| shipped action | classification | addressing |
|---|---|---|
| `gmail_get_thread` | READ | required `thread_id`, returns a **collection** of messages |
| `gmail_get_label` | READ | required `label_id` |
| `gmail_list_drafts` | SEARCH | no required id, optional query |
| `gmail_list_labels` | SEARCH | no props, enumerates the whole mailbox |

A required id means READ even when the result is a list — `gmail_get_thread` is our
exact shape. So this is precedent, not preference.

**Checked against the real piece.** Three things I could only learn by reading
upstream `jira-cloud`, and all three sharpened the work:

- **`transition_issue` takes `transitionId: issueStatusIdProp('Transition', true)`** —
  a refresher dropdown. The framework reference states that "agents can't drive
  refresher dropdowns, which is the whole reason these variants exist." The gap I
  built for is real in the shipped code, not just in the exercise's framing.
- **Upstream already ships `find-user.ts` and `list-issue-comments.ts`** — two of my
  five mapped gaps, reached independently by the maintainers. Good corroboration
  that the ID-resolution method finds holes real people also decided were worth
  filling. It ships **no** `list-issue-transitions`, so the one I implemented is
  still genuinely open.
- **`jira-cloud` has no `classification` field on any action yet**, which is exactly
  why the assessment asks for the audit — this piece has not had the pass.

**The one demotion, and the case against it.** `markdown_to_jira_format` → `'human'`.
This is deliberately *not* the atomics demotion gate ("only if your atomics fully
cover its agent-relevant intents") — none of my atomics touch it. It is the separate
audience rule reserving `'human'` for "generic data transforms the agent does
natively". The action makes no API call; an LLM converts Markdown to Jira markup
without a tool call.

I checked this one against upstream too, and upstream currently ships it as
`audience: 'both'`. Per `RUBRIC.md` that is a bulk-pass default rather than a
judgement — the curation pass wrote `'both'` on every action and explicitly deferred
`'human'` exceptions to a separate codemod driven by `ai_irrelevant_actions.csv`. The
genuine counter-argument is different: upstream's version converts to **ADF JSON**,
not wiki markup, and a deterministic converter beats an LLM emitting a structured
schema by hand. If this action produced ADF I would leave it agent-visible. On the
wiki-markup transform the exercise describes, I demote — and the rationale in the map
says so, counter-argument included, rather than presenting it as obvious.

Everything else is skipped, per the skill's "when in doubt, don't".

**Live verification.** Ran against a real Jira Cloud site, and two things were
checked, not one:

- The atomic itself, four ways — the normal path, the include-unavailable flag, a
  nonexistent issue (confirming the 404 message), and a raw `fetch` of the vendor
  body so the mapped output could be diffed against what Jira actually sent. The
  skill's warning is that a call can return 200 while shipping the wrong body, so
  reading the payload matters more than the status.
- **All five mapped endpoints**, swept for a 2xx *and* the presence of every field
  name the map claims an atomic would read. All five passed. This is the skill's
  mandated adversarial review of the coverage map, done with evidence rather than a
  doc read — it exists because that review rejected 5 of 40 maps in the real waves.

**Proving the mode prop, not just wiring it.** A first run could not distinguish the
two modes, because a default workflow has no blocked transitions — both returned the
same four. Rather than ship "wired but unverified", I added a *"Restrict who can move
a work item"* rule to the `Any status → Done` transition, restricted to a role I am
not in, and re-ran:

| mode | count | Done |
|---|---|---|
| default | 3 | absent |
| `includeUnavailableTransitions: true` | 4 | present, `isAvailable: false` |

That is the whole contract in one diff. It also confirms two things that were
inferences until then: `isAvailable` genuinely varies rather than being a constant
`true`, and the default correctly hides transitions the caller would fail on — which
is why the default is the safe one for an agent and the flag is opt-in for
diagnosis.

**Deliberately out of scope**, per the README's "no version bumps, no monorepo
build": the OAuth-scope-expansion check (Jira Cloud is basic auth, so it does not
apply), the `package.json` patch bump, `minimumSupportedRelease`, and `src/index.ts`
registration — that happens at transplant time.

**One deliberate difference from the real piece.** This repo's `httpClient` shim does
not throw on non-2xx, unlike `@activepieces/pieces-common`. So `run()` checks
`result.status` explicitly for 401/403/404/429 — without that, an error body would
be returned as though it were a successful transitions list. On transplant, the real
client's throwing behaviour makes this a `try/catch`, which is how the piece's other
actions are written.

---

## Part 3 — YouTube step-settings UI

**The rule that shaped the whole design.** `property-ui-selection.md` §4: *"Only
ungrouped props honour `advanced: true` — members of `tabs` and `section` groups are
always essential; the flag is ignored on them."* So a prop cannot be both grouped and
advanced — grouping an advanced prop silently promotes it back into the first-run
form. The three `section` groups therefore hold **exactly** the essential form, and
all 19 advanced props stay ungrouped. `section` is also the only display that keeps an
Advanced section at all: one `builder` or `footer` group would disable it form-wide
and neutralise every flag.

**The seven essentials, and the test I used.** Does the first-run form answer the
question the action exists to answer — *what am I searching for, what kind of thing,
sorted how, how many, how recent?* Everything else refines a search that already
works.

| section | props |
|---|---|
| **Search** | `query` (full width), `type` + `order` (half each) |
| **Results** | `maxResults` + `safeSearch` |
| **Published** | `publishedAfter` + `publishedBefore` |

Two calls worth defending:

- **`type` is essential** even though it is optional. Nine props are video-only and
  `run()` throws if any is set without it. Rather than trust that reading, I checked
  live: YouTube returns **HTTP 400** for `videoDuration` with `type=channel`. The
  guard mirrors a real API constraint, so the prop that satisfies it belongs in front
  of the user, not behind a collapsed section.
- **`channelId` is advanced despite being genuinely useful.** It takes an opaque
  channel ID this form cannot help you obtain, and the first anti-pattern in both
  guides is making users type opaque IDs. A first-run form should not require
  homework. It gets a `placeholder` so the format is at least obvious.

**`width: 'half'` only inside sections.** §3 says it takes effect nowhere else, so
applying it to ungrouped props would be dead metadata. Six half-width fields, all
inside groups, all in natural pairs.

**Scope note.** Eight props shipped with no `description` at all. Filling those is
beyond the three bullets the brief lists, but the `ux-guidelines.md` checklist —
a named resource for this part — requires *"every prop has a description explaining
what it is and how to find it"*, so they are written to teach rather than restate the
label. No prop name, type, or `run()` line was touched.

**Verification.** All 7 repo tests green. Beyond them, an adversarial pass for the
failures that are silent at runtime and invisible to those tests: a prop both grouped
and advanced (ignored flag), `advanced` on a required prop, `width: 'half'` outside a
section, an `icon` outside the §5 allow-list (anything else "renders nothing"), and a
`builder`/`footer` group coexisting with advanced props. Clean. Then live against the
YouTube Data API: `query` alone returns 25 results, all seven essentials together
return results, an advanced prop refines rather than enables, and the video-only
constraint rejects as expected. **The essential form is sufficient, and nothing in
Advanced is secretly required.**
