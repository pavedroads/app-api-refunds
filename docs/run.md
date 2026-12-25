# How to run refunds

## On your laptop

| Command | What it does |
|---|---|
| `npm ci` | Fetches the packages, exactly as they stand in `package-lock.json` |
| `npm test` | Checks the types and runs every test. It takes seconds and needs nothing else |
| `npm run build` | Puts everything the image needs into `build/` |
| `pave app run` | Starts the app with a small database of its own and made-up secrets |
| `pave app check` | The same checks as on a pull request, and a plan of what would change |

The tests use a small PostgreSQL inside Node, which does one thing after the other. Two people at the same moment are only real with a real one: `DB_URL=postgresql://… npm test`.

## In our environments

A merge into `main` runs in development by itself, and then in staging. For production somebody asks, and an approver says yes: `pave release promote refunds`.

| What you want to know | Where |
|---|---|
| Does it run, and which version? | `pave app status refunds` |
| What does it print? | `pave app logs refunds` |
| Everything on one page | `pave app open refunds` |

## How it starts and stops

The platform starts the image with the name of a component from `app.yaml`. The program makes the tables that are missing, answers `/health`, and prints `ready`. `/ready` says whether its database answers. When it has to stop, it takes nothing new, finishes what it began, and ends.

`api` answers other apps at port 8080, and the card processor at port 8082.

## Settings and secrets

| Name | What for |
|---|---|
| `REFUND_WINDOW_DAYS` | How many days after a payment somebody can ask for a refund |
| `CARD_PROCESSOR_KEY` | `sender` shows it to the card processor, and `api` checks with it who signed a reply. So both need the same value |

```sh
pave secret set refunds/CARD_PROCESSOR_KEY --env staging --component api
pave secret set refunds/CARD_PROCESSOR_KEY --env staging --component sender
```

Development and production need one too, each place its own. Neither component starts before its key is there.
