import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isTooLate, lastDay, lastDayInWords } from '../src/refund/window.ts'

test('The last day counts until midnight', () => {
  const paidAt = new Date('2026-12-25T18:30:00Z')
  assert.equal(lastDay(paidAt, 90).toString(), '2027-03-25')
  assert.equal(isTooLate(paidAt, 90, new Date('2027-03-25T23:59:59Z')), false)
  assert.equal(isTooLate(paidAt, 90, new Date('2027-03-26T00:00:00Z')), true)
})

test('The answer names the last day', () => {
  assert.equal(lastDayInWords(new Date('2026-12-25T18:30:00Z'), 120), '24 April 2027')
})

test('In summer midnight comes an hour earlier than in UTC', () => {
  const paidAt = new Date('2027-06-01T12:00:00Z')
  assert.equal(isTooLate(paidAt, 1, new Date('2027-06-02T22:59:59Z')), false)
  assert.equal(isTooLate(paidAt, 1, new Date('2027-06-02T23:00:00Z')), true)
})
