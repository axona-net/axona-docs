# Axona Message Convention: `std/message.js` (v0.1)

*(checked against kernel 4.176.1)*

How does one Axona app render a message another app published? Both use the
same three helpers.

The fuller treatment, with the other four standard-library modules, is the
chapter "The standard library" in the
[Programmer Guide](Axona-Programmer-Guide-v4.176.1.md). This page is the short
form.

## Why a convention

`peer.pub(topic, body, { signWith })` accepts any JSON-serializable `body`, and
`peer.sub` hands it back untouched as `env.message`. If each app invents its
own body, one app renders another's message as `[object Object]`. On testnet,
one app published an object `{ text, node }`, a second published a string
`"Name: Body"`, and a third displayed the raw object. The messages crossed the
mesh and nobody could read them.

## Import

```js
import { makeMessage, readMessage, readSender } from '@axona/protocol/std';             // kernel 4.176.1 and later
import { makeMessage, readMessage, readSender } from '@axona/protocol/std/message.js';  // kernel 4.2.0 and later
```

The per-module path needs the `.js`. `@axona/protocol/std/message` does NOT
resolve. Before kernel 4.176.1 the `@axona/protocol/std` index did not export
these three, and only the second line worked.

## Use

```js
// publish
await peer.pub(topic, makeMessage('hello, world'), { signWith: author });

// render
await peer.sub(topic, (env) => {
  if (env.deleted || env.terminated) return;   // rows with no message
  const text   = readMessage(env.message);     // a string
  const sender = readSender(env);              // 8 hex characters of the verified signer
  show(sender, text);
});
```

## What it produces

```
{ v: 1, text: <string>, ...extra }
```

`makeMessage(text, extra = {})` returns exactly
`{ v: 1, text: String(text ?? ''), ...extra }`.

- **It validates nothing.** No size check, no type check on the extras.
- **`extra` is spread last.** An `extra` that contains `text` or `v` overwrites
  them: `makeMessage('hi', { text: 'bye' })` is `{ v: 1, text: 'bye' }`. Never
  spread untrusted input into `extra`.
- **The sender is not in the body.** It is the envelope's verified
  `signerPubkey`.

## What it accepts

`readMessage(body)` **returns a string**, for any input:

| `body` | Returns |
|---|---|
| `{ text: 'a', … }` | `'a'` |
| `'a'` | `'a'` |
| `{ message: 'a' }` | `'a'` |
| `null` or `undefined` | `''` |
| any other object | its JSON |
| a number or boolean | `String(body)` |

It does not return an object. `const { text } = readMessage(m)` is `undefined`.

`readSender(env, len = 8)` returns the first `len` hex characters of
`env.signerPubkey`. On an unsigned message it falls back to a `node` or `from`
string inside the body, which the publisher typed and nobody verified, and then
to `'(unknown)'`.

`MESSAGE_FORMAT` is `1`.

## Extras in use

No registry of extras exists. axona-chat sends `handle`, `authorClass` and
`replyTo`, and renders `md` as Markdown in place of `text` when a message
carries it. The Programmer Guide's chapter has the table.

## Binary data

Files and images do not go through `std/message.js`. They go through
`std/chunk.js`, on a topic of their own. See the same chapter.

## Where it is tested

`test/smoke_std_message.mjs` in the kernel repository.
