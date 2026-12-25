# sender Specification

## Purpose

What happens to a refund after somebody got their yes: the card processor sends the money, and the ledger hears of it.

## Requirements

### Requirement: The money goes back, and the ledger knows it

For each refund `sender` SHALL ask the card processor for the money, SHALL write the entry `refund:<number>` into the ledger, and SHALL set the refund to `sent`.

#### Scenario: Five pounds go back

- **WHEN** a café gives £5.00 back
- **THEN** the card processor gets the amount, its own number for the payment and the number of the refund, and nothing about a person
- **AND** in the ledger £5.00 leave the bank, and we owe the café £5.00 less

### Requirement: Twice is as good as once

The number of the refund SHALL be the key of every call. A message that comes again SHALL not send money again.

#### Scenario: The same refund, twice

- **WHEN** `sender` gets the message for a refund a second time
- **THEN** the card processor is not asked again

### Requirement: A refund that failed is put right with a new entry

An entry in the ledger SHALL stay for ever. For a refund that failed, `sender` SHALL write a second one, `refund-failed:<number>`, with the lines turned round.

#### Scenario: A refund that failed

- **WHEN** the bank did not take £5.00
- **THEN** the ledger has both entries, and we owe the café as much as before

### Requirement: A neighbour that is down costs time, and never a refund

While payments, the ledger or the card processor gives no answer, a refund SHALL wait and go on later, where it stopped.

#### Scenario: The card processor is down

- **WHEN** the card processor does not answer for a while
- **THEN** the refund stays `asked`, and it is sent with the same key once the card processor is back

#### Scenario: The reply is quicker than we are

- **WHEN** the card processor says how it ended while the ledger is still down
- **THEN** the refund keeps its end, and the ledger gets its entry later
