# How I worked

> Stays in the assessment repo — not transplanted, since the brief says not to touch
> anything outside the three pieces. §1 is the PR description verbatim. §2 records
> only what the code cannot: what the live runs established, and what was left out of
> scope on purpose. The reasoning behind each decision sits in a comment beside the
> decision itself.

---

## 1. HOW I WORKED — the PR description

**Approach.** Read each part's guide before touching its code; small commits; treated the tests as the floor, not the target. Each part had one claim its own tests could not reach, so I closed all three live: created and read back a real Zoom meeting (`create` and `find` do return the same resource); added a Jira workflow rule until `includeUnavailableTransitions` actually changed the response (3 transitions vs 4); ran a real `search.list` with only the essential props.

**Tools.** Claude Code for exploration, drafting and review; throwaway verification scripts kept outside the repo; shipped Activepieces source as precedent wherever a rule was ambiguous. I can explain every line.

**Part 2 — coverage map.** One rule, not a wishlist: for each action list the opaque IDs it needs, then ask what produces them. Five have no producer anywhere — `projectId`, `issueTypeId`, `assigneeId`, `transitionId`, `commentId` — so five atomics; `get_issue` needs a key `search_issues` already returns, so no hole. I built `list_issue_transitions` because its ID cannot be looked up *anywhere*: transition ids are per-issue **and** per-workflow-state, and upstream sources it from a refresher dropdown agents cannot drive. Upstream independently ships two of my other four, and still has none of this one.

**Part 3 — essential props.** The seven that answer what the action exists to answer: `query`, `type`, `order`, `maxResults`, `safeSearch`, `publishedAfter`/`publishedBefore`. Everything else refines a search that already works. `type` stays essential because YouTube returns 400 for a video-only filter without it (verified live); `channelId` is Advanced despite being useful, since it needs an opaque ID the form cannot supply. `advanced: true` is ignored on `section` members, so the groups hold exactly the essential form and all 19 advanced props stay ungrouped.

---

## 2. Verification log

Each part had one claim its own tests could not reach. All three were closed by
changing the setup until the thing became observable, rather than recording it as
unverified.

**Part 1 — do `create` and `find` return the same resource?** The shared
`meetingFields` const assumes they do, and the repo's fixture check only validates
`find-meeting`, so a divergent POST body would leave `create-meeting`'s schema quietly
wrong. Created a real meeting through the vendored action, read it back through the
other, diffed: the create body adds `authentication_option` / `authentication_name` /
`authentication_domains` under `settings`; the find body adds `assistant_id`. All four
are already dropped by the curation, so **no described field is missing from either
payload**. Test meeting deleted afterwards.

**Part 2 — does `includeUnavailableTransitions` do anything?** A first run could not
tell the modes apart, because a default workflow has no blocked transitions. Added a
*"Restrict who can move a work item"* rule on `Any status → Done`, scoped to a role the
account is not in, and re-ran: default returns **3** transitions, the flag returns
**4** with `isAvailable: false`. That also confirmed `isAvailable` varies rather than
being a constant `true`.

**Part 3 — is the essential form sufficient?** `query` alone returns 25 results; all
seven essentials together return results; an advanced prop refines rather than
enables. And `videoDuration` with `type=channel` returns **HTTP 400 from YouTube
itself** — so `run()`'s guard mirrors a real API constraint, which is why `type` has
to be visible before a user reaches the video-only filters.

**Adversarial passes.** The repo's tests check structure, not correctness, so each part
also got a checker for the failures that are silent at runtime: unresolvable or dotted
schema paths and containers named without `children` (Part 1 — this caught a real
error of mine, `settings` has 21 keys, not the 23 I had written); every mapped endpoint
returning 2xx with the fields the map claims (Part 2 — all five); and props that are
both grouped and `advanced`, `width: 'half'` outside a `section`, or an `icon` outside
the allow-list, each of which fails silently (Part 3 — clean).

## 3. Deliberate scope decisions

- **Out of scope per the brief**, each a conscious skip rather than an omission: no
  `package.json` version bump, no `minimumSupportedRelease` change, no OAuth-scope
  check (Jira Cloud is basic auth), no monorepo build.
- **Beyond the brief, and why.** Part 2's atomic ships an `outputSchema` — the atomics
  skill requires one on every atomic *and* forbids guessing it without a captured run,
  so the live capture satisfies both. Part 3 fills eight props that shipped with no
  `description` at all, which the `ux-guidelines` checklist requires.
- **One house-style deviation.** I use field `description`s in the Zoom schema; `gmail`
  and `clickup` use none. Kept, because mine carry enum codes, the id-vs-uuid
  distinction, and the `start_url` ZAK-token warning — meaning a label cannot hold.
  Recorded so it reads as a choice, not as ignorance of the convention.
- **The riskiest call.** Demoting `markdown_to_jira_format` to `'human'` goes against
  upstream, which currently ships it as `'both'`. The rationale in the coverage map
  argues both sides, including the case where I would leave it agent-visible.

## 4. One difference from the real piece

This repo's `httpClient` shim does not throw on non-2xx, unlike
`@activepieces/pieces-common`. So the atomic checks `result.status` explicitly for
401/403/404/429 — without that, an error body would be returned as though it were a
successful transitions list. On transplant the real client throws, and the piece's own
actions rely on that propagation.
