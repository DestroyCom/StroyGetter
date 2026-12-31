# Test environments for pull requests

`scripts/test-env.mjs` builds the real Docker image of a pull request and runs it next to everything else. With Claude Code, ask "set up a test environment for PR 285" or run `/test-env 285`.

```bash
pnpm test:env up 285                          # http://localhost:10285 (10000 + PR number)
pnpm test:env up 285 ENABLE_TWITCH=false      # same, with environment variables
pnpm test:env logs 285
pnpm test:env report 285                      # Markdown report: commit, system, log errors
pnpm test:env down 285                        # removes the container, image, data and files
pnpm test:env list
```

It needs Docker with Compose 2.24.4 or later. A branch name works too (`up master`, on port 10000: one branch at a time).

- Files go to `../<repo folder>-test-envs/`, as a git worktree. Your checkout is not touched. Reports are kept in its `reports/` folder after `down`.
- Running `up` again fetches the latest commit and resets the variables to the ones given. Cached files and the database are kept until `down`.
- Your own `.env` is not used, so tests send nothing to Umami and use no cookies. The API rate limit is off.
- The page only answers on your own machine.
