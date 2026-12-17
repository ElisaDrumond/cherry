# Cherry — contributor instructions

Read [Engineering Standards](docs/12-engineering-standards.md) first, plus the relevant docs and ADRs linked from [README](README.md). Treat the issue and approved requirements as the scope. Inspect existing code before editing. Follow official conventions for the selected technology and use the simplest cohesive implementation; avoid speculative files, dependencies, duplication and unrelated refactors.

Keep domain rules, presentation, persistence and integrations separate. Preserve security, typed boundaries and test coverage. Never hide failures or weaken checks to make them pass. Use short branches, atomic and semantically cohesive Conventional Commits, and PR review. Do not bundle independent changes into one issue-wide commit; group related files and their required tests/configuration. Follow the canonical commit policy in Engineering Standards and report the commit sequence. Update affected docs and tests. Report changed files, tests actually run, assumptions, risks and remaining work. Do not claim completion without evidence.

For visual work see [Design System](docs/07-design-system.md) and [brand assets](docs/brand/README.md). For Cleo behavior see [voice guide](docs/13-cleo-voice.md) and [AI strategy](docs/11-ai-strategy.md). These are canonical sources; do not duplicate their rules here.
