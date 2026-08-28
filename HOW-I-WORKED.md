# How I worked

Working notes, written as I go. This is the source for the HOW-I-WORKED section of
the PR description — kept tight on purpose.

**Approach across all three parts:** read the vendored guide for a part before
touching its code, work on a branch with small commits, and treat the structural
tests as the floor rather than the target. AI assistance (Claude Code) was used for
exploration, drafting, and review; every decision below is one I can defend line by
line, and the judgment calls are documented at the point of the code rather than
buried here.

---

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
- `settings` carries 23 keys. Naming it *without* `children` would make the renderer
  drill all 23 generically — worse than omitting it entirely. So it is described
  explicitly and narrowed to the ~10 settings a flow would realistically read back
  (video, waiting room, join-before-host, recording, auth, encryption).

**Two calls worth flagging:**

- `duration` uses `format: 'number'` with the unit in the label, not
  `format: 'duration'`. Zoom returns whole minutes; the duration format renders
  elapsed time and would mis-scale an integer minute count.
- `start_url` is kept — it is a documented output users need — but its description
  flags that it embeds a ZAK host token and must not be sent to participants. The
  guide's rule is never to surface credentials; this is the edge of that rule, so it
  is called out rather than silently included.

**Verification.** `npm run build` clean; both Part 1 checks green. Live Zoom
verification was skipped deliberately — the fixture is the captured response, and a
Marketplace OAuth app was not worth the time budget. Enum meanings and units were
cross-checked against the Zoom Meeting API reference instead.
