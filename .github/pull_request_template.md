## Summary

<!-- What changed and why, with a link to the conversation or issue that asked for it.
     Name the build-plan task when there is one (for example: Phase 2, task 3). -->

## Testing

<!-- Pasted evidence, not "it works": the commands and their output, and links.
     A change to prompts/gift.md, the template's editable files, the build check or the code that
     starts runs also needs a measured run, with Pim's go-ahead since it spends credits (REVIEW.md). -->

- [ ] The repo's checks, once they exist (`npm run lint`, `npm test`, `npm run build`), with output
- [ ] The Deploy Preview builds; link:
- [ ] A screen change: screenshots at 375px and 1280px from the Deploy Preview
- [ ] An agent run change: the run's agent and model, credits used, time to `done`, and the build
      check's result

## Risk

<!-- The tier from REVIEW.md (Low, Medium or High) and the file that sets it.
     The highest tier touched wins; when unsure, go one tier up. -->

**Tier:**

- [ ] High tier only: `/security-review` run, and every finding answered below
- [ ] Nothing here deploys to production, starts an agent run, or changes an environment variable
      without Pim's go-ahead

## How to revert

<!-- Usually "revert this PR", plus anything extra: an environment variable to restore, a token to
     rotate, Blobs data to clean up, or a template deploy to roll back. -->

## Review findings

- [ ] Every review finding (the AI reviewer, `/security-review`, Pim) is fixed, or answered with a reason
