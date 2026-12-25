# When refunds fails at 3 am

Nobody expects you to mend the code at night. Bring back what worked, then write down what you saw. No refund gets lost while you look: each one stands in the database before a café gets its yes.

1. **Was there a release today?** `pave app status refunds` says so. Then go back, that takes less than five minutes:

   ```sh
   pave release rollback refunds --reason "what you saw"
   ```
2. **No release?** Look at the last lines: `pave app logs refunds`.

   | You read | It means | Do this |
   |---|---|---|
   | `a call failed`, at `src/refund/payments.ts` | payments gives no answer, so nobody can ask for a refund | Look at payments first. Nothing was given back, and the café can press again |
   | `a call failed`, at another place | A mistake in our code, or the database does not answer | Go back if it is new. Else leave it for the morning, if only a few calls fail |
   | Only `POST /refunds` has status 500, each after 5000 ms | No connection to the database is free, because our code keeps them. That was v1.2.0 | Go back. A restart helps only for a while |
   | `waits for an answer`, with `called` | The one that stands there is down: payments, the ledger or the card processor | Nothing here. Refunds wait, and go on by themselves |
   | `message failed`, or `message put aside` | Somebody said no to `sender`: `at` says who. The message comes again after 5 seconds, 30 seconds, 2 minutes and 10 minutes. After the fifth time it is put aside, and the others go on | One can wait for the morning. If all fail, look whether `CARD_PROCESSOR_KEY` is new |
   | `the outbox waits`, `waits for the topic` or `the topic does not answer` | The topic is down. Cafés still get their yes | Nothing, if it ends within minutes. The messages go out later |
   | `waits for the database` | Our own database gives no answer. Nobody can ask for a refund, and nothing is lost | `pave app status refunds` shows it. After ten minutes call Platform |
   | `did not end well` | Something took too long when the program stopped. The platform starts the next one | Nothing, if the next one runs |
   | `failed`, right after a start | The program can't start. `at` says where: a setting, a secret or the database | Compare `app.yaml` with the last version that ran |
   | Status 401 at `/callbacks/card-processor` | The signature does not fit. The key of `api` is not the one of `sender`, or a stranger knocks | Compare the days of both: `pave secret list refunds`. Refunds stay `sent` until then. `sender` asks about them again every ten minutes |
   | `waits for an answer`, and the one in `called` runs | It does not let us in: our pass or our key does not count there. Refunds wait, and go on by themselves once it does | Was `CARD_PROCESSOR_KEY` changed? `pave secret list refunds`. Else call the team of the other app |
   | `could not ask again`, as a warning | A refund is `sent` for more than ten minutes, and nobody could tell us how it ended | Nothing. `sender` asks again every ten minutes |
   | Nothing at all | It may not be this app | Look at payments, the ledger and merchant-app: `pave app status payments` |
3. **It is not this app?** Its page shows whom it calls. The team of that app is on call too.
4. **It goes on hurting somebody?** `pave app pause refunds` stops it and keeps its data. One person is enough for that.

In the morning the team reads what you wrote, and adds a line to this table.
