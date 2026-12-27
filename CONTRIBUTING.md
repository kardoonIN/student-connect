# Help build Student Connect

Bug reports, fixes, translations and set-up reports from other colleges are all welcome.

## Report a problem

Open an issue with what you did, what you expected and what happened. Never post real student data, not even in a screenshot. Report a security problem privately: on GitHub, open **Security**, then **Report a vulnerability**.

## Send a change

1. For anything bigger than a small fix, open an issue first so we can agree on it.
2. Read [docs/architecture.md](docs/architecture.md).
3. Make the change on a branch, with a test. Every access rule needs a test that proves the wrong person is refused.
4. Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`.
5. Open a pull request that says what changed and why.

## Rules

- Nothing about one real college goes into the code. It belongs in `src/college/`, and the version here stays made up.
- Never weaken an access rule to make a feature work.
- Design for a 360 px phone first.
