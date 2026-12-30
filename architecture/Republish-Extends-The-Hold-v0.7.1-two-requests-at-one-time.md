# Republish extends the hold — v0.7.1: two requests at one time

**Status:** a clarification of v0.7, "Later". It changes no rule. Built in `feat/republish-refresh-r10`.
**Asked for by:** Aster 6adcda99: "Document convergence of the final choice separately from delivery count."

## Do two holders that see the same two requests end the same way?

In what they HOLD, yes. In how many times they DELIVERED, not always. These are two properties and v0.7 ran them together.

One author signs two refresh requests for one message in the same millisecond, on two devices. Call them the lesser and the greater, by `opId` as a string.

**What each holder ends up holding: the same.** Requests are ordered by `ts`, and two at one `ts` by `opId`. Whichever arrives first, every holder that sees both ends with the greater one on the entry. A holder that sees only one of them holds that one until the other arrives.

**How many times each holder passed the message on: it depends on the order.**

- Lesser first, then greater: each was later than what the entry held when it came. Two refreshes, two deliveries.
- Greater first, then lesser: the lesser is not later than the greater. One refresh, one delivery; the lesser is a duplicate.

`test/fence_refresh_request.mjs`, scene 11, runs both orders at one root and asserts both: the same final request, and a fan-out count of 2 in one order and 1 in the other.

## What follows

A subscriber under one holder may see the message once more than a subscriber under another. Both end with the same message under the same request. No subscriber misses the refresh.

An application that counts deliveries will count differently in different places. One that keys on the message id will not notice.

The hold is the same everywhere in the end: it runs from the stamp the ROOT gave when it took the request it holds. Two roots in a split that each took a different one of the pair settle at the merge, on the greater, by the staged-install rule.

## What would make this wrong

A holder that orders by anything other than `(ts, opId)`. That is one function, `refreshLater`, used at every decision point.

Two requests at one `ts` from ONE device do not happen: a device's request times strictly advance.
