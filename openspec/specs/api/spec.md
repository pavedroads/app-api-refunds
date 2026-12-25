# api Specification

## Purpose

What refunds promises to merchant-app, which asks for refunds and reads them, and to the card processor, which tells how they went.

## Requirements

### Requirement: Somebody asks, and gets the number of the refund

`POST /refunds` SHALL take the payment, the amount in pence and a reason. It SHALL answer with 202, a number that nobody can guess, and the state `asked`.

#### Scenario: Somebody wants five pounds back

- **WHEN** a café asks for £5.00 of a payment of £12.50
- **THEN** the answer is 202, with the number of the refund and the state `asked`

### Requirement: Never more than was paid

All refunds of a payment together SHALL never be more than the payment, however many people ask at the same moment. A refund that failed SHALL not count.

#### Scenario: Three people press at the same moment

- **WHEN** three people ask for £5.00 of the same £10.00 at the same moment
- **THEN** two of them get a refund
- **AND** the third reads that all of this payment was given back already

#### Scenario: More than is left

- **WHEN** £4.00 of £12.50 were given back, and somebody asks for £10.00
- **THEN** the answer is no, and it says that £8.50 is left

### Requirement: Only a payment that went through

It SHALL ask payments first. A payment that nobody knows, that was declined, or that has no answer yet SHALL not be given back.

#### Scenario: The bank had said no

- **WHEN** somebody asks for money from a payment that was declined
- **THEN** the answer is no, because there is nothing to give back

#### Scenario: Nobody knows this payment

- **WHEN** payments does not know the number
- **THEN** the answer is 404

#### Scenario: payments is down

- **WHEN** payments does not answer
- **THEN** nothing is given back, and the same ask works once payments is there again

### Requirement: Not for ever

A payment SHALL be given back only until the end of the day that comes `REFUND_WINDOW_DAYS` days after it. A no SHALL name this day, so that a café can explain it to the customer.

#### Scenario: A customer comes back after a hundred days

- **WHEN** a customer paid a hundred days ago, and the window is 120 days
- **THEN** they get their money back

#### Scenario: A customer comes back after a hundred and thirty days

- **WHEN** a customer paid 130 days ago, and the window is 120 days
- **THEN** the answer is no, and it says on which day it ended

#### Scenario: The last day counts until midnight

- **WHEN** somebody asks at one minute to midnight on the last day, by the clock in London
- **THEN** they get their money back, and a minute later it is too late

### Requirement: Asking twice is asking once

Every ask SHALL carry an `Idempotency-Key`. The same key with the same ask SHALL give the same refund again. The same key with another ask SHALL be refused.

#### Scenario: Somebody presses the button twice

- **WHEN** the same ask comes twice, one after the other or at the same moment
- **THEN** both answers have the same number, and the money goes back once

#### Scenario: Somebody presses ten times

- **WHEN** somebody presses ten times
- **THEN** each press gets the same answer, and the next person can ask as well as before

#### Scenario: Somebody presses again while payments is down

- **WHEN** the same ask comes again, and payments gives no answer
- **THEN** it gets the answer of the first time

#### Scenario: One key for two refunds

- **WHEN** a key comes again with another amount
- **THEN** the answer is 409, and nothing new is given back

### Requirement: An ask that got its yes is never lost

The refund and its message for `sender` SHALL be written in one step, before the answer goes out.

#### Scenario: The topic is down

- **WHEN** somebody asks while the topic `refund-asked` does not answer
- **THEN** the ask still gets its yes, and the message waits in the database

### Requirement: Everybody does only what app.yaml says

Each route SHALL have an action, and a caller without this action SHALL be refused.

#### Scenario: payouts wants to read

- **WHEN** payouts, which has nothing to do here, reads the refunds of a business
- **THEN** the answer is 403, and it names the line in `app.yaml` that would open it

### Requirement: Everybody who may read sees how it goes

A refund SHALL be readable by its number, and the newest 50 of a business in one call. A refund that failed SHALL say why, in a sentence for a person.

#### Scenario: A café looks at its refunds

- **WHEN** merchant-app reads the refunds of a business
- **THEN** it gets the newest first, each with its amount, its reason, its state and its time

### Requirement: Only the card processor says how it ended

`POST /callbacks/card-processor` SHALL count only with a signature that fits our key and is not older than five minutes. What it says SHALL count once.

#### Scenario: The money arrived

- **WHEN** the card processor says `paid`
- **THEN** the refund is `done`

#### Scenario: The bank did not take the money

- **WHEN** the card processor says `failed`
- **THEN** the refund is `failed` and says why, and its amount can be asked for again
- **AND** `sender` gets a message to put the ledger right

#### Scenario: Somebody else says that the money arrived

- **WHEN** a reply has a wrong signature, or one from six minutes ago
- **THEN** it is refused, and the refund stays as it is

#### Scenario: The same reply twice

- **WHEN** the card processor says the same again
- **THEN** it gets the same answer, and nothing changes
