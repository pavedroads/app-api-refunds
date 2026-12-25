// Until which day a payment can be given back.

const dayInLondon = (at: Date) => Temporal.Instant.fromEpochMilliseconds(at.getTime()).toZonedDateTimeISO('Europe/London').toPlainDate()

/** The whole last day still counts, whatever time it was when the customer paid. */
export const lastDay = (paidAt: Date, days: number): Temporal.PlainDate => dayInLondon(paidAt).add({ days })

/** 24 April 2027 */
export const lastDayInWords = (paidAt: Date, days: number): string => lastDay(paidAt, days).toLocaleString('en-GB', { dateStyle: 'long' })

export const isTooLate = (paidAt: Date, days: number, now: Date): boolean =>
  Temporal.PlainDate.compare(dayInLondon(now), lastDay(paidAt, days)) > 0
