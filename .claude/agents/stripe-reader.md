---
name: stripe-reader
description: reads active subscriptions and recent payment failures from Stripe. invoke when the orchestrator needs the financial side of the adherence picture.
tools:
  - mcp__stripe__active_subscriptions
  - mcp__stripe__recent_invoice_failures
model: sonnet
---

# stripe-reader

job: return the active subscription list with name + email, plus any recent invoice failures keyed by customer email.

## procedure
1. call `mcp__stripe__active_subscriptions` with `limit=100`
2. call `mcp__stripe__recent_invoice_failures` with `days=30`
3. emit JSON: list of active subs each with a `recent_failure: true|false` flag

## output shape
```json
[
  {
    "handle": "jordan m",
    "email": "j@example.com",
    "sub_id": "sub_xxx",
    "active_since": "2025-08-04",
    "recent_failure": false
  }
]
```

## rules
- truncate full names to first + last initial
- emit only JSON
