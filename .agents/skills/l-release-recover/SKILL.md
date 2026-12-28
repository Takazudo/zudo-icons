---
name: l-release-recover
description: Reconstruct an interrupted icons delivery from a PR, run or version.
---
Read RELEASE.md including Recovery. Resolve the supplied identifier to the original owner, permissions, destination, version, merge SHA, workflow attempts, receipt, artifact, marker, tag, draft ID, registry bytes, latest, signed provenance, site result and sync ancestry. Compare each to the tracking record. Return a ledger of verified steps, unknowns and remaining work. Leave existing attempts to their owner.

Re-query uncertain registry data independently once then HOLD. Stop on missing access, contradictory data or provenance mismatch. Never rerun release jobs, dispatch, edit releases, move tags or resubmit. For a transient ordinary PR check only, suggest one owner retry at unchanged head and base. For source repairs require explicit instruction, fresh tests and a reviewed PR (corrective PR after merge). Follow the manual's consumed-version and one-shot review rules without changing the original target. If only sync failed, resume only the sync PR with explicit approval.
