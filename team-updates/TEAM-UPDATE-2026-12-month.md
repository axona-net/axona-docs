# Axona team update — 29 November to 29 December 2026

What changed in the network this month, and what is it worth to someone using it?

Sixteen kernel versions were tagged between 7 and 29 December, 4.163.0 to 4.177.1. Every production relay, both bridges and the apps run 4.177.1 today. One of the sixteen, 4.174.0, ran on the bridges and apps and never on a relay. Most of the month went to one question: when a topic ends up with two roots, or with none, how does it get back to exactly one?

This is NOT a feature month. Two things an application developer can call are new. The rest is repair.

Source: `RELEASE-NOTES.md` in this repository, entry by entry. Each number below carries the conditions the notes give it.

## Where the system stands

Read on 29 December at 23:27 UTC by the fleet collector: 48 relays on kernel 4.177.1 and relay 0.224.0, one connected mesh, no topic with two roots among the relays it reads. Both production bridges answer on 2.214.0. Apps: chat 0.129.0, share 0.81.0, portal 0.58.0, simulator 0.164.0.

Three council seats still run 4.177.0. They pick up a new kernel only when their apps reload.

## Nodes go back to a bridge (4.163.0 to 4.171.0, 7 to 10 December)

After both production bridges restarted on 8 December, no meshed node held either one. The east bridge could route no offer for hours beside a relay mesh that was whole.

- A node that has left for the mesh now returns to a bridge on a schedule, and returns FIRST to a bridge it lost.
- About one node in six keeps the bridge it returned to. The ratio was chosen, not measured.
- Every node checks in, browsers and the portal included. Before, only relays did.
- A node that loses its bridge goes back early, at a delay it draws for itself between 30 seconds and 10 minutes 30 seconds, so a restarting bridge is not hit by everyone at once. Seen on production on one host of eight relays; the other 40 relays' logs were not read.
- A bridge can retire a channel. Before the fix every channel read as protected, the east bridge's incoming pool filled at 50 of 50, and a newcomer's offers were refused 16 of 16.

## One frame limit (4.169.0, 4.170.0)

No frame passes 64 KiB. A publish that would is refused with an error that names the chunking helper. Replication, hand-off, replay and the merge export are cut into parts. Other frame builders were read, not proven; an oversize frame is still counted and logged.

## Small regions work (4.165.0, 4.172.0)

A role now goes only to a node in the topic's region, on by default.

A node with two mesh links may hold a root; the floor was three. In a three-host region no host could reach three, and a subscribe was handed back and forth 7,866 times in one traced run. On one Mac, with Howard's own command: 9 of 17 runs failed before, 4 of 4 were clean after. Four clean runs against a fault that struck about half the time leave about a 1 in 20 chance of luck. Howard's run on his own hosts has not come back.

## One root per topic (4.173.0 to 4.175.0, 4.177.1)

- **No root for five minutes.** On 12 December #council had no root from 12:08:43 to 12:13:46 UTC. A root had stepped down for a node that then left. The hold is now released when that node's channel is gone and no fresh beacon names it.
- **Two roots for a day.** Six metric topics each kept two roots from 19 to 20 December. The winner of each merge dropped the loser's older snapshot and reported it as not kept; the loser retried about every 45 seconds. A superseded snapshot now counts as kept.
- **Two roots for good.** Two roots sharing more than about 480 cached messages could never merge: the winner counted shared messages twice and refused for lack of room. It now counts only what it does not hold.
- **A close sent too early.** One kind of merge winner told the loser to let go before it had become root itself. It now becomes root first.

None of the last three has been watched happening on production relays. The evidence is local tests and review.

## New for application developers

- **A node may leave on purpose (4.176.0).** A hidden browser tab, or a phone under memory pressure, leaves the mesh and returns as a new node. Chat is the first app to use it. Nobody has yet watched a phone leave and return on production.
- **`verifyDelivered(row)` (4.177.0).** A subscriber checks who signed a delivered message without a second network request.
- **Standard-library imports fixed (4.176.1).** `makeMessage` and its siblings import from `@axona/protocol/std` as the header always said.
- **Root announcements send one topic by default (4.177.0).** Before, each claim re-sent the node's whole list. On testnet, three hosts and about 3,041 publications a run, a one-core bridge stalled in 3 of 3 runs with it off and 0 of 6 with it on.

Chat 0.127.0 removed presence: nobody sees who else is subscribed to a topic. It also tells the user when the network ends a topic.

## What went wrong

Seven of the sixteen kernels shipped in three days, six on 8 December, repaired first and reviewed after. Three things followed.

For three minutes on 9 December axona.chat served a bundle the bridges had just started refusing. A council seat left on an old kernel was refused at the door on 10 December. The bot pushed a simulator sync whose own output said not to; it now tests the exit status first.

## Not finished

- **Re-publishing a message to keep it longer.** David ruled on 29 December that only the author's signed request extends a message's 24 hours. The code is on a review branch, tested (379 of 379), switched OFF and not released. Four reviewer conditions stand before the switch can be turned on.
- **A known gap in 4.177.1.** When a merge winner's promotion keeps being refused, a topic can sit with no root. In a reviewer's local test it recovered after about 13 minutes with a reader attached, and had not recovered after 880 seconds without one. The messages were intact both times. A fix is recommended and not started.
- **Two intermittent tests.** Each failed in a full run this month and passed when run alone. Causes unconfirmed.
