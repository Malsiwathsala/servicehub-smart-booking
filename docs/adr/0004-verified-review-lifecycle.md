# ADR-0004 Verified review lifecycle

Only the owner of a completed, ended booking may publish its review. The review references the booking, and the booking determines the customer, provider and service. The unique booking foreign key stays in place when the author withdraws the review.

Customer edits preserve the current status. Administrators can hide published reviews and restore hidden reviews. Withdrawal is terminal for administrators and customers. A row lock and an expected version prevent stale edits and concurrent moderation from overwriting each other. Moderation and its audit entry commit together.

Public lists, distributions and discovery summarize published reviews for services that satisfy the current catalog visibility rules. A provider average weights each individual eligible review equally. Visibility changes do not rewrite historical associations. Public cards identify the reviewer as a verified customer without revealing their name or account identifier.
