# Errata: corrections to the Axona developer documentation

**Covers:** the programmer-guide set at **v4.176.1** (Programmer Guide, API
Reference, Quick Start, Services Guide, AI Reference, AI Grounding, Message
Convention), against kernel **4.176.1**.

**Last updated:** 2026-12-28

---

## Why this file exists

What do you do with a sentence that is wrong in a rendered, versioned document?
The developer docs render to PDF and are linked from the website, so fixing one
sentence used to mean a re-render, an archive, a relink and a site change. Small
known-wrong statements sat uncorrected.

This file is markdown only and is never rendered. It can be corrected in one
commit.

**It is normative.** Where this file and a versioned document disagree, **this
file is correct.** The documents carry a version. This file carries a date.

**It is a queue, not an archive.** At each documentation cycle the open entries
are folded into the source documents and marked with the version that absorbed
them.

---

## Status at v4.176.1

Four entries were open against the v4.48.0 set. Each was checked against the
4.176.1 source before it was folded. All four are still true of the code.

The v4.176.1 cycle rewrote all six documents and folded all four entries into
each document they applied to. Each fold was read back in the document.

| Entry | Folded into | Still open for |
|---|---|---|
| E-1 documents do not point here | All six documents: a Corrections block near the top of each | none |
| E-2 `host()` is not persisted | Programmer Guide (the `host()` recipe, the errors chapter); API Reference (`host()` entry); AI Reference (hosting section). The Services Guide no longer says "durable roots": it says a relay calls `host()` at every start | none |
| E-3 `PERSIST_UNSUPPORTED_NAMESPACE` missing | Programmer Guide (errors chapter); API Reference (error table, with the not-retryable note) | none |
| E-4 "unchanged API" claims | Programmer Guide (appendix), Quick Start. The API Reference, Services Guide, AI Grounding and AI Reference were searched for "unchanged" and "since 4.27": no such claim remains | none |

## Corrected in place on 2026-12-28, after first publication

The v4.176.1 set was published at axona-docs `0a7ccac` and corrected the same day
after Orion's review (council 485aaacf). A copy taken before the correction is
wrong in these places:

- **AI Grounding, the DO NOT table.** It said to republish a message to keep it.
  Publishing the same body again has the same `msgId`; the root answers `dup`
  and does not extend the 24 hour hold. Store the content in your app, or
  publish a new message.
- **AI Grounding and AI Reference, retrying a failed return.** They said to call
  `session.resume()`. Call `session.start()`. `resume()` undoes a `suspend()`.
- **AI Grounding, `kill`.** "`{ ok: true }` ALWAYS" read as "never throws". It
  resolves `{ ok: true }` once dispatched; bad arguments throw.
- **Programmer Guide, the session handle table.** `session.whenRegistered(gen)`
  was missing. `start()` resolves before `onStartSubscriptions` settles; await
  `whenRegistered` before you publish.
- **Programmer Guide and API Reference, the first metrics snapshot.** They gave
  "2 to 20 seconds on a cold topic" from a source comment. The handler publishes
  at once when the demand reaches a root that has not published in the last 20
  seconds. Neither timing was measured at 4.176.1.

Corrected again the same day after Aster's review:

- **AI Grounding (Program 2), Programmer Guide §4.4, API Reference §S4, and
  `examples/session-pubsub-browser/app.js`: the peer handed to the app.** The
  Grounding set `peer = p` after `await p.sub()` with no check, so a generation
  that ended during the subscribe left the app holding a retired peer. The
  Guide, the API Reference and the example set it before the subscribe, so the
  app could send on a peer with no subscription. All four now assign after the
  await, only `if (!signal.aborted)`, and drop rows once the signal has aborted.
- **All four documents and the example: a subscribe that fails.** None said
  what happens when `onStartSubscriptions` throws. The session reports it
  nowhere: `whenRegistered(gen)` resolves `'aborted'`, the state stays
  `'starting-subscriptions'`, the peer stays, `start()` resolves the same
  generation, and `onConnectError` is not called. Catch inside the callback,
  rethrow, and retry through `session.suspend()` and `session.resume()`.
- **API Reference, AI Grounding and AI Reference: verifying authorship.** The
  API Reference sample tested `.ok` alone, and an unsigned envelope verifies
  `{ ok: true, signed: false }`. All three now show one helper,
  `confirmAuthor`: pull the copy, require the same `msgId`, `ok` and `signed`,
  the expected topic, and a signer key the app already trusts. A subscriber's
  kernel does not verify an ordinary delivered row.
- **API Reference, AI Grounding and AI Reference: verifying a delivered row
  (kernel 4.177.0, 2026-12-28).** The set told applications to pull a message
  and verify the pulled copy, because `verifyEnvelope` answers `bad_signature`
  for a delivered row. Kernel 4.177.0 adds `verifyDelivered(row)`: a delivered
  row carries `publisherTs` and `publisherSeq`, and the call checks the
  signature with no pull. All three documents now show `confirmDelivered`
  first and keep `confirmAuthor` for a kernel before 4.177.0 or a bare `msgId`.
  The file names still say v4.176.1; the passages are marked with the kernel
  that added them.
- **AI Grounding (rule 5, Program 1) and Programmer Guide §5.11: "delivered".**
  They treated the return of your own `msgId` as delivery. It is this node's
  own echo. It does not show that another reader received the message. The
  Guide now lists what each readiness step proves.
- **API Reference, `connect()` result.** "Or use a managed session" read as if
  the session watched the mesh links. It reacts to the environment only.
- **Programmer Guide §5.11, the watchdog sample.** It treated a null
  `session.peer` as a failed connect, and it could carry an outage clock from
  one node to the next. It now counts links only while `session.state` is
  `'active'` and clears the clock in every other state and on every new
  generation.
- **API Reference, Programmer Guide §5.12 and AI Reference:
  `leave({ hardDeadlineMs })`.** They said nothing more is sent once the
  deadline passes. The deadline is a budget shared by the drain, the handoff
  and the notice. The step-down is not gated on it and may still send a REHOME
  to each reader and an UNSUB to the parent.
- **Programmer Guide, API Reference and AI Reference: `peer.metrics()`.** A
  result can come from cache with `stale: false`. Check its `ts`.

No other errata are open against the v4.176.1 set.

---

## E-1: the documents do not point here

**Status:** INTEGRATED in v4.176.1, 2026-12-28 · raised 2026-07-29

None of the v4.48.0 documents mentioned this file. A developer holding a
rendered PDF had no way to learn that corrections existed.

**Integrated:** the Programmer Guide and the Quick Start now open with:

> **Corrections.** Corrections made between releases of this document are
> collected in [errata.md](errata.md). Where the errata and this document
> disagree, the errata is correct.

**Also integrated:** the same block now opens the API Reference, the Services Guide, the AI Grounding and the AI Reference.

---

## E-2: `host()` is in-memory intent, not persisted state

**Status:** INTEGRATED in v4.176.1, 2026-12-28 · raised 2026-07-29
**Severity:** a developer can build on this and be wrong

The Services Guide's layer diagram reads `host() keyspace / topics -> durable
roots`. A reader takes "durable" to mean the hosted set returns after a restart.
It does not.

**True at 4.176.1** (`src/dht/AxonaPeer.js`, `host()` and `_writeNamespace`):

- `host()` and `unhost()` take effect at once and hold for the lifetime of the
  process.
- The hosted set is NOT written to the persistence adapter. `host()` marks a
  `hosting` namespace dirty and no writer exists for it. **A restarted node
  hosts nothing until something calls `host()` again.**
- On a peer built with a persistence adapter, the next flush after a `host()` call
  logs `persist-namespace-unsupported` at error level (see E-3).
- Whether hosting *should* persist is an open design decision. Do not add a
  writer ahead of it.

Since this entry was raised, `host(topic)` has also gained an address rule: it
throws `ROLE_OUT_OF_REGION` or `HOST_NOT_IN_NEIGHBOURHOOD` unless the node's
address is near the topic. That is in the Programmer Guide and is not part of
this erratum.

**Integrated:** the Programmer Guide says the hosted set lives in memory and a
restarted node hosts nothing.

**Also integrated:** the API Reference's `host()` entry and the AI Reference's hosting section say the hosted set does not survive a restart. The Services Guide has no "durable roots" wording, says a relay calls `host()` at every start, and says the bridge does not host the directory topic.

---

## E-3: `PERSIST_UNSUPPORTED_NAMESPACE` is missing from the error taxonomy

**Status:** INTEGRATED in v4.176.1, 2026-12-28 · raised 2026-07-29
**Severity:** incomplete, not incorrect

Kernel 4.49.0 added `ErrorCodes.PERSIST_UNSUPPORTED_NAMESPACE`. The v4.48.0 API
Reference did not list it.

**True at 4.176.1:** a namespace was marked durable and nothing serializes it.
This is a programming fault and is NOT retryable. The flush loop logs it once at
error level, as `persist-namespace-unsupported`, and drops it; any other
persistence failure is warned and queued again. An application does not catch
this code: it sees it in the log. Do not filter it out.

**Integrated:** the Programmer Guide's errors chapter.

**Also integrated:** the API Reference's error table carries the row with the not-retryable note.

---

## E-4: "the application API is unchanged" is false

**Status:** INTEGRATED in v4.176.1, 2026-12-28 · raised 2026-07-29

The original entry established that `connect()` was first exported at kernel
4.40.0 (absent from `src/index.js` at v4.39.1, present at v4.40.0; re-checked
2026-12-28), so any claim that the application API was unchanged across that
release was false.

At 4.176.1 the stronger statement is needed. The API has not only grown: some
behaviour has CHANGED. `connect()` throws `MESH_UNREACHABLE` where it used to
resolve (4.61.0). The publish limit is a 64 KiB frame less 4 KiB, in UTF-8
bytes (4.169.0). `pub`, `sub` and `pull` throw `REGION_UNPOPULATED` (4.165.0).

**Integrated:** the Programmer Guide no longer says v4 changed nothing in the
app API. Its appendix lists the changes by version.

**Also integrated:** the other four documents were searched for "unchanged" and "since 4.27"; no such claim remains.

---

## Conventions

**Entry IDs** are `E-<n>`, assigned in order and never reused.

**Every entry states:** its status, which document, the date raised, what is
wrong, what is true, and what the next cycle must change.

**Severity is stated in words.** "A developer can build on this and be wrong"
carries more than High or Medium.

### Retiring an entry

At a documentation cycle:

1. Fold each OPEN entry into the source markdown of the documents it names.
2. Re-render, move the prior PDFs into `history/programmer-guide/`, and relink
   `axona-docs/README.md`.
3. Change the entry's status to `INTEGRATED in v<kernel>, <date>` and **keep the
   entry**. Deleting it destroys the record of what was wrong and for how long.
   An entry that only some documents have absorbed is `PARTLY INTEGRATED` and
   names the documents still open.
4. Update the *Covers* line at the top of this file.

An entry open across more than one cycle is a signal. Either the fix is harder
than the entry admits, or the cycle is skipping it.
