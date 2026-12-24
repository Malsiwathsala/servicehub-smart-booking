# ADR-0003 Administrative access and catalog restrictions

## Context

Administrator controls must revoke existing sessions, enforce public visibility independently of provider edits, and preserve historical appointments and auditability.

## Decision

Reuse the existing ADMIN route boundary, current-account authorization and refresh families. Lock the account during a status change and revoke its refresh families in that transaction. The login flow already locks the account while issuing a family. Every administrator account is protected from workspace status changes, and the database operator retains role and administrator provisioning authority.

Use an administrative flag on the provider profile. Existing provider profile edits omit the flag. Public profile reads, public catalog reads and booking eligibility honor it. The administrative update locks the same profile row used by booking writes, allowing an in-flight booking to finish in its established order. Existing booking history and eligible lifecycle actions remain available to appointment owners.

Record administrative mutations in an append-only application audit trail in the same transaction as each change. Use redacted dedicated read models for cross-platform account, service and booking data. Administrator access to bookings is read-only.

## Consequences

Re-enabling an account does not restore revoked sessions. Removing a provider restriction makes the provider eligible for public visibility again when the normal account, profile, service and category rules are met. Categories retain the existing slug uniqueness contract. A fixture cleanup transaction removes its audit rows before removing its temporary administrator identity.
