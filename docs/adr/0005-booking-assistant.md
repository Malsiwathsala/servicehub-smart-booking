# ADR-0005 Booking assistant and explicit confirmation

Keep one Spring AI assistant inside the modular monolith. It interprets requests and calls an allowlist of existing catalog, availability and customer booking tools. This preserves the current authentication, transaction boundaries and role rules without a separate Python service or autonomous multi-agent architecture.

The model can prepare an expiring proposal. A customer-only REST operation executes the reviewed action. PostgreSQL commits the booking mutation, lifecycle event and action result together. The model has no access to confirmation. This keeps retries, ambiguous chat messages and provider failures outside the authorization boundary.
