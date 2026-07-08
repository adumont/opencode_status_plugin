# AGENTS.md

Instructions for AI agents working on this codebase.

## Project Overview

This is an opencode plugin that updates the CMD.exe status code of the last opencode interaction. It is designed to be used with the opencode agent framework, which allows for visual feedback of command-line applications.

Set to 🟢 when finished, 🏃‍♂️ when doing something, 🔴 when error

## Verboseness

caveman skill, caveman:ultra mode

## Architecture

```
.opencode/plugins/status.ts    Thin plugin shell: wires status events to core logic + opencode SDK
src/status-core.ts             All testable logic lives here (zero side effects, pure functions)
```

The plugin is deliberately split this way so that `src/status-core.ts` can be tested without mocking the IRC client or the opencode SDK. The plugin file is glue code only.

## Key Design Decisions


## Working with the Code


## Testing

Run tests before committing:

```bash
npm test              # Unit tests (must pass)
npm run test:coverage # Coverage must stay above 80% on all metrics
npm run test:integration  # Needs IRC server on localhost:6667
```

Coverage thresholds are enforced in `vitest.config.ts` (80% statements/branches/functions/lines).

When adding or modifying code, maintain existing tests and add new tests as needed

### Code Quality

Run all of these before considering work complete:

- `bun run typecheck`
- `npx @biomejs/biome check --write .`
- `bun test`

We aim for:

- zero lint errors
- clean formatting
- passing tests
- strong coverage on parsing, normalization, and runtime behavior
  - 90% global coverage is a good target, but focus on critical paths and complex logic first, not trivial getters/setters or simple data structures.
  - 80% per file is a good target, but again, prioritize critical and complex logic over trivial code.


### Test structure

- `tests/unit/irc-core.test.ts` -- Tests all exports from `src/irc-core.ts`
- `tests/integration/run-all.ts` -- Connects real IRC clients and validates end-to-end behavior

### Writing tests

- Unit tests use `vitest` with `vi.fn()` for mocks and `vi.useFakeTimers()` for debounce logic
- Integration tests use `irc-framework` directly to create test clients
- Keep tests focused on behavior, not implementation details

## Dependencies


Dev:
- `vitest` + `@vitest/coverage-v8` -- Test runner with V8 coverage
- `tsx` -- TypeScript execution for integration tests
- `typescript` -- Type checking

## Git Workflow

- `main` branch is the stable base
- Feature branches: `feat/<name>` for new functionality
- Fix branches: `fix/<name>` for bug fixes
- Commits follow conventional commits format
- Run tests before committing; coverage must not regress below 80%


### Plugin hot-reload does not exist

After changing `.opencode/plugins/status.ts`, opencode must be restarted. The running session uses the already-loaded plugin code. Always remind the user to restart after changes.

## Working on an Issue

ALWAYS diagnose and prove the behavior first.

When implementing an issue:

1. identify the real interface or runtime problem
2. make the smallest correct change
3. verify with type checks and tests
4. keep transport details isolated from plugin-facing contracts

## Commits

- clean commits
- do not use `git add .`
- add only touched files
- do not amend unless explicitly requested
