# CRM integration evidence

The [integration spec](integration-spec.md) defines the scope of this port. The
[feature guide](../README.md) documents public operations and setup. Verification
results are recorded in [verification.md](verification.md); the one-page [status](status.md) separates
working CRM behavior from missing shared-story dependencies.

The source CRM exercise implementation remains in the separate `vibe-coding-crm`
repository. Historical JWT and external-bridge test counts are not results for
this shared-app port. This change reuses native Admin & Identity server operations
and canonical Customer IDs rather than forwarding a second auth service's cookie.
