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
   | `waits for an answer`, topic `refund-asked` | payments, the ledger or the card processor is down | Nothing here. Refunds wait, and go on by themselves |
   | `message failed` | Somebody said no to `sender`: `at` says who. The message comes five times, and is then put aside | One can wait for the morning. If all fail, look whether `CARD_PROCESSOR_KEY` is new |
   | `the outbox waits` | The topic is down. Cafés still get their yes | Nothing, if it ends within minutes. The messages go out later |
   | `failed`, right after a start | The program can't start. `at` says where: a setting, a secret or the database | Compare `app.yaml` with the last version that ran |
   | Status 401 at `/callbacks/card-processor` | The signature does not fit. The key of `api` is not the one of `sender`, or a stranger knocks | Compare the days of both: `pave secret list refunds`. Refunds stay `sent` until then |
   | Nothing at all | It may not be this app | Look at payments, the ledger and merchant-app: `pave app status payments` |
3. **It is not this app?** Its page shows whom it calls. The team of that app is on call too.
4. **It goes on hurting somebody?** `pave app pause refunds` stops it and keeps its data. One person is enough for that.

In the morning the team reads what you wrote, and adds a line to this table.
