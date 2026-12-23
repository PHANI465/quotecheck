# Design

Approved 23 December 2026.

## Why

AI assistants now shop for people. When one quotes a price or a monthly payment, the
retailer needs to know that the number came from its own systems. This project shows one
way to check that, on synthetic data. It is independent work and is not based on any
retailer's systems.

## What it must do

1. Give an agent read-only tools (MCP) and apps the same answers (GraphQL), from one set
   of functions.
2. Check an agent's final answer against what the tools returned, and say exactly which
   claim is wrong and why.
3. Give quotes that a customer can verify without trusting the agent.
4. Measure the checker honestly: misses and false alarms, on answers it was not tuned on.

## Decisions

| Decision | Reason |
|---|---|
| Every number is tied to a car and a field | The right price on the wrong car is a likely real mistake |
| Customer numbers only count as inputs (budget, down payment, APR, term) | "I saw it for $18,000" must not make $18,000 true |
| A payment without its APR, term and down payment fails | The number can be right and still mislead |
| An APR the customer never gave must be presented as an assumption | The agent chose it, not the customer |
| Quotes are signed and carry an expiry time | The retailer cannot see what an outside agent tells a customer |
| The checker uses rules, not a model | Same answer every time, runs in CI and in the browser |
| Numbers the checker cannot classify are listed, not hidden | Gaps in coverage stay visible |

## Approaches considered

- **Rules only (chosen).** Repeatable and explainable. Misses unusual phrasing.
- **A model as the judge.** Handles any phrasing, but needs its own evaluation and can
  itself be wrong. Worth adding later as a second opinion, measured against the rules.
- **Force the agent to answer in structured fields.** The strongest guarantee, but only
  works for an agent the retailer controls.

## Not included

Database, message queues, sign-in, and any action that changes data.
