# First issue · Test when a repeated practice hint becomes eligible again

Milestone **M1 · Reliable practice sessions**. Suggested label **agent-ready** once the architect confirms the base. Copy from “### Outcome” through “None” below into the fork's issue tracker. The helper expects these six headings.

### Outcome

Give a predictable answer to the question “When can the same practice hint appear again?” Lock down both sides of the 15-second boundary without waiting in real time.

### Context

Start from the branch that contains the FreeLogic add-on and this workflow. The function hintStream in freelogic-hints/hints.mjs takes an injectable clock. The existing duplicate suppression test in freelogic-hints/verify.mjs checks an immediate duplicate and one after 15,001 ms. It does not establish what happens at exactly 15,000 ms or whether a rejected duplicate restarts the timer.

### Constraints

Change only freelogic-hints/verify.mjs. Use existing synthetic event helpers and an injected clock. Keep the input text identical across all three requests and use different request IDs. Leave network, credentials, native code and UI untouched. If a test exposes a production bug, record the failing case for the architect.

### Acceptance criteria

- [ ] The first complete hint is emitted at elapsed time zero.
- [ ] A repeat at 14,999 ms returns null.
- [ ] The same hint is allowed at exactly 15,000 ms measured from the first display, even after the rejected repeat.
- [ ] The test runs without timers, live audio, provider keys or new dependencies.

### Verification

Run `node --test freelogic-hints/verify.mjs` twice. Both runs must pass. Show the new test name and counts. Review the diff for a single test file. Record any broader checks skipped in the PR.

### Dependencies

None
