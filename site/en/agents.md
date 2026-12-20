# Coding agent instructions

These instructions apply to coding agents working in this repository.

## Required frontend stack

Use these technologies for all frontend code.

- Use `preact` for UI components.
- Keep shared reactive state in `@preact/signals`.
- Use `preact-iso` for client-side routing.

## Frontend conventions

- Do not introduce other routers or state managers such as React Router, Zustand or Redux.
- Connect new pages to the `preact-iso` router.
- Keep global application state in signals. Use `signal` and, where appropriate, `computed`.
- Route API calls through shared helpers and handle errors for users.

## Required security review

After adding or changing a feature, always review the security of the affected areas before considering the work complete. Match the scope of the review to the change.

Cover at least the following points.

- Check authentication, authorization and data isolation between users.
- Validate and limit inputs. Check output serialization and ensure that responses and logs do not expose sensitive data.
- Review how the application handles sessions, cookies, tokens, passwords and secrets.
- Consider SQL injection, XSS, CSRF, path traversal, SSRF and misuse of the filesystem or network where relevant.
- Check for brute force attacks and unbounded use of CPU, memory, storage or external services.
- Check that the application handles errors and concurrent operations safely.
- Review new and updated dependencies. Run `bun audit` whenever `package.json` or `bun.lock` changes.

Add regression tests for new security controls. Explicitly document any known or deployment-dependent risks in [`SECURITY_AUDIT.md`](../../SECURITY_AUDIT.md) or the relevant documentation.
