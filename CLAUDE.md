# Session Initialization (CRITICAL)

At the start of EVERY new session, before responding to the user's first message or taking any action, you MUST immediately invoke the following skills using the Skill tool:
1. `/ponytail`
2. `/coding-guidelines`

Do not skip this step, and do not wait for the user to ask. Apply the rules and constraints loaded from both skills throughout the entire session.

# Working in this repo

Always use the `coding-guidelines` skill for any code change, review or plan:

- Think before coding: state assumptions, and ask when a request can be read more than one way.
- Simplicity first: the minimum code that solves the request, nothing speculative.
- Surgical changes: every changed line traces to the request; mention unrelated issues instead of fixing them.
- Goal-driven: define how success is checked, and verify before calling work done.

# Shipping changes

Merge changes directly into `main` once the checks pass (tests, type-check, lint, tour check, build); don't open pull requests.
