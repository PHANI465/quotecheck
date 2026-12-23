# Results

Measured 23 December 2026. Run `npm run eval` to repeat everything except the first-run numbers,
which describe an earlier version of the rules.

## Hand-written cases

Each case is an answer built on real tool results, labeled right or wrong. If wrong, it also names
the problem that should be reported.

**Tuning cases** ([src/eval/cases.ts](../src/eval/cases.ts)) were used while writing the rules. On the
first run they gave 24 of 24 catches and 1 false alarm on 15 right answers.

**Held-out cases** ([src/eval/heldout.ts](../src/eval/heldout.ts)) were written after that and scored
once before any fix:

| | First run | Now |
|---|---|---|
| Faulty answers caught | 22 of 22 | 22 of 22 |
| Caught, but with a different reason than expected | 2 | 0 |
| False alarms on right answers | 4 of 18 | 0 of 18 |

The four false alarms, all fixed:

1. "For example 48, 60 or 72 months" was read as a claim instead of a suggestion.
2. "72 payments of $178.17" was not recognized as stating the loan term.
3. A trade-in used as the down payment was not recognized as stating the down payment.
4. Two different cars with the same year, model and trim were treated as one car.

Because the rules changed in response, these cases are no longer held out. A fair new measurement
needs new cases, ideally from someone else.

## Injected errors

[src/eval/mutate.ts](../src/eval/mutate.ts) takes right answers and breaks each one in a known way, so no
one has to label the result. It finds the numbers to break without using the checker's own code.

| Error | From hand-written answers | From random cars |
|---|---|---|
| Price or payment changed | 59 of 59 | 3,896 of 3,896 |
| Mileage changed | 12 of 12 | 1,950 of 1,950 |
| Rate changed | 10 of 10 | 150 of 150 |
| Number from another car | 30 of 30 | 5,395 of 5,395 |
| Made-up vehicle ID | 34 of 34 | 1,350 of 1,350 |

On its first run this test missed 2 of 145. Both were price ranges ("from $10,890 to $14,190") where
one end was a real price but not the lowest or highest. The checker now has a rule for that.

The random answers use only five layouts, so 12,741 is a count of numbers tested, not of different
ways to write an answer.

## Not measured yet

- Answers from real models. The recorder is tested against scripted replies only.
- How often the checker is wrong in each direction on those answers, by model.
