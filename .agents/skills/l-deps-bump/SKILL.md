---
name: l-deps-bump
description: Review first-party and third-party updates together with npm advisories.
---
Follow scripts/agent-workflows/dependencies.md in composite mode in one invocation. Run `node scripts/agent-workflows/resolve-bumps.mjs --composite` with supplied flags. Reuse its first-party plan. Complete the human compatibility and remediation review before any explicit apply.
