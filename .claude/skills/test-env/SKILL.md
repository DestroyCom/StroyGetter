---
name: test-env
description: Set up an isolated Docker environment to test a pull request or a branch by hand, guide the tests, write a test report, and clean up. Use when asked to test a PR, prepare or remove a test environment, or write a test report.
---

# Test environment

Everything goes through `node scripts/test-env.mjs` (details in `docs/test-env.md`). Speak the user's language.

## 1. Set up

1. If no PR is named, list the open ones and ask which to test.
2. Run `node scripts/test-env.mjs up <pr>`. The first build takes several minutes: use a long timeout or run it in the background.
3. If it fails, read the output. Docker not running is the usual cause: ask the user to start it. Do not work around a build error, it is a test result.
4. Give the user the URL it prints.

## 2. Guide the tests

Build a short checklist from the PR description (its "Testing" section names what was never tested) and from the diff. Include one download of an existing source, to catch regressions. If the user has their own checklist, use that one.

- Go through it a few items at a time and note each answer: OK, failed, or not tested.
- On a failure, note the link used and the exact message, and look at `node scripts/test-env.mjs logs <pr>`.
- For limits or disabled platforms, run `up <pr> KEY=VALUE` (see `docs/env-vars.md`), then `up <pr>` to go back to the defaults.
- To see analytics events without sending any, have the user paste this in the browser console on the home page, before submitting a link: `window.umami = { track: (...args) => console.log("umami", ...args) }`.
- Never mark a test as passed unless the user confirmed it or you checked it yourself. Say which.
- Report bugs, do not fix them in the test environment.

## 3. Report

1. Run `node scripts/test-env.mjs report <pr>`. It prints the path of a Markdown file.
2. Fill in the Results table from the answers, "not tested" included. Start the file with a one-line summary, such as "9 passed, 1 failed, 2 not tested".
3. Under the table, describe each failure: steps, link, expected, actual, and the log lines that match.
4. Remove from the log section what has nothing to do with the tests, and anything private (tokens, cookies, private links).
5. Show the whole report in a code block, ready to copy, and give its path.

Do not post it on GitHub unless the user asks.

## 4. Clean up

When the user is done, run `node scripts/test-env.mjs down <pr>`. Reports are kept.
