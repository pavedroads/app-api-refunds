# refunds

Gives a customer their money back. The app belongs to the team Checkout of Paved Roads, a payments company that we invented.

A café presses "give back" in merchant-app. `api` looks whether that is allowed, writes it down and says yes. Then `sender` asks the card processor for the money and tells the ledger. Some seconds later the card processor says how it went.

```mermaid
flowchart LR
  merchant-app -- ask, read --> api
  api -- read --> payments
  api -- refund-asked --> sender
  sender -- read --> payments
  sender --> card-processor
  sender -- write --> ledger
  card-processor -- signed reply --> api
```

## Who may call it

[app.yaml](app.yaml) says it. A caller shows the pass of its app, and each route needs one action.

| Call | Action | Answer |
|---|---|---|
| `POST /refunds` `{"payment": "pay_…", "amount": 500, "reason": "cold coffee"}`, with an `Idempotency-Key` | `ask` | 202 `{"refund": "ref_…", "state": "asked"}` |
| `GET /refunds/ref_…` | `read` | the refund |
| `GET /refunds?business=biz_…` | `read` | `{"refunds": […]}`, the newest 50. `&before=ref_…` gives the 50 before that one |
| `POST /callbacks/card-processor`, port 8082, signed | `reply` | 200 |

A refund is `asked`, then `sent`, then `done` or `failed`. An amount is a whole number of pence.

## When the answer is no

| You read | What it means |
|---|---|
| Only £8.50 of this payment is left to give back | The refunds of a payment are never more than the payment |
| This payment could be given back until 24 April 2027 | That day is `REFUND_WINDOW_DAYS` after the payment. The setting stands in `app.yaml` |
| We do not know yet whether this payment worked | payments still waits for the card processor. Ask again in a minute |
| This Idempotency-Key was used before | A new refund needs a new key |

## Try it

You need Node 26. The last command also needs Docker and [`pave`](https://github.com/pavedroads/platform-pave/blob/main/docs/install.md).

```sh
npm ci
npm test
pave app run
```

The last command starts both components on your laptop, with a database and a topic of their own. It prints the name of a file with the pass of merchant-app. With it you give £5.00 back:

```sh
curl -H @<that file> -H 'Idempotency-Key: my-first-refund' -H 'content-type: application/json' \
  -d '{"payment": "pay_coffeeandcake001", "amount": 500, "reason": "cold coffee"}' http://localhost:8080/refunds
```

payments, the ledger and the card processor are played from [tests/stand-ins/](tests/stand-ins/). Nobody plays the reply of the card processor, so a refund stays `sent` there.

## Change it

What the app promises stands in [openspec/specs/](openspec/specs/), and each scenario has a test of the same name. So a change begins there. The rules about money are plain functions in [src/refund/](src/refund/).

A merge into `main` runs in development by itself, and then in staging. Production needs a yes: `pave release promote refunds`. Then it gets 10, 50 and 100 of 100 calls.

How to run it: [docs/run.md](docs/run.md). When it fails: [docs/when-it-fails.md](docs/when-it-fails.md). The code is free to use under the [MIT licence](LICENSE).
