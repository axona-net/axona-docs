# Republish extends the hold — v0.4

**Status:** stage 1 of five is built on a review branch, axona-protocol `feat/republish-refresh` at `a62eb744b257`. Not merged, not released. David's rulings of 2026-12-28 stand: option A; "Refresh by name."; "Yes, ship the refresh switch off until the fleet is updated."

**What changed since v0.3:** building stage 1 corrected the note in two places. This version records both and says what is built. v0.3's rule at the root, its signed-only limit and its activation plan are unchanged. v0.2's site table still lists where the work is.

## What tells a newer copy from an older one, below the root?

The publisher's SIGNED time. Not the root's stamp.

v0.2 and v0.3 said a relay, a replica or a subscriber replaces a held id when a copy arrives with a HIGHER ROOT STAMP. That is wrong on a network that splits. Two roots of one topic each stamp the same envelope. A subscriber that hears one root and later the other would see the same publication at two stamps and, by that rule, receive it twice. Splits are what this project is still fixing.

A publication is one envelope, and its signed time does not change with who stamps it. So:

- **Subscriber.** Exactly-once per publication. A copy of a delivered id is delivered again only when its signed time is later than the one delivered. A copy stamped at or below a kill the application has seen is never delivered, however late its signed time.
- **Relay.** A held id is re-cached and passed down only for a copy with a higher root stamp AND a later signed time AND a valid signature. The relay's DELIVER path does not otherwise verify bodies. A replacement is verified there, so a forged frame cannot swap a held body.
- **Replica and merge** (not built): the same test. For an id two holders both have, the copy with the later signed time is the one kept.

The cost at the subscriber is one more `JSON.parse` of each delivered body, to read its signed time.

## A refresh of a killed message

v0.3 said: "A killed message is not revived by a refresh." That misread the kernel.

Since 4.131.0 an author may publish a killed body again, and a publish stamped after the kill is a new publication. A kill also removes the entry, so the root no longer holds the id. A refresh of an id the root does not hold is an ordinary first publication. So a refresh after a kill does what a plain publish after a kill does, and this change does not touch that rule. The three `fence_republish_after_kill` suites pass unchanged.

## Built in stage 1

| Where | What |
|---|---|
| `peer.pub` | `{ refresh: true }`. Carried in the PUB frame beside the envelope and on every re-send of that publication. |
| Root, `_ingestPublish` | A held id is `dup` unless a refresh was asked, the switch is on, the envelope is signed and its signed time is later. Then the held entry is dropped and the publish takes a new stamp and the next `seq`. Refused, with no acknowledgement, while a merge round gates the role or pins the id. |
| The switch | `republishRefresh`, env `REPUBLISH_REFRESH`, default OFF. Off, a refresh is a plain repeat. |
| Relay, DELIVER | As above. |
| Subscriber, `_deliverToApp` | As above. |

`test/fence_republish_refresh.mjs`, 42 checks on real peers over the sim transport: two peers with the switch on, two with it off, and five with `maxDirect` 2 so the refresh crosses a relay to a subscriber below it. It failed before the change. Twenty mutants; one survived (the relay's signature check) and a forged-copy check now catches it. `npm test` passes 374 of 374 on this source.

The first full run did NOT pass. `fence_kill_claims_state` APPb failed: a later-signed copy stamped below a kill the application had already seen was delivered. That is the kill rule in the subscriber bullet above. It is fixed and the refresh fence now holds the case itself.

## Not built

1. **Replicas.** A replica that holds the id keeps its older copy and reports the id retained (`wireHandlers.js` 1071, 1281 in v0.2's table). After a refresh a promoted replica would bring back the older copy and its older hold.
2. **The receipt probe and the pending confirmation.** A writer that lost the acknowledgement of a refresh asks "do you hold this id?" and is told yes, of the OLD copy. A subscribed publisher's echo of the old copy can settle a pending refresh.
3. **The merge.** Six sites in `mergeMachine.js`, none read yet against this rule.
4. **Documents.** The Guide's retry paragraph, `pub` in the API Reference, the errata.

Until 1 to 3 are in, the switch must stay off everywhere, including on a testnet used to judge the feature.

## Still open from v0.3

The council has not yet answered on: the request travelling outside the signature; signed messages only; no way for an application to re-send an earlier refresh after a restart. Stage 1 is built to v0.3's proposal on each. Any of the three can still change without touching the rule above.
