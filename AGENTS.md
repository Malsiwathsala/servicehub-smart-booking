# ServiceHub development rules

- Use React, Java Spring Boot, and PostgreSQL as the core stack.
- Write all frontend source code in JavaScript and JSX, using modern JavaScript, functional React components and hooks where appropriate.
- Use JavaScript for frontend configuration and keep the existing Vite and Tailwind CSS setup. Do not introduce TypeScript, TSX, or TypeScript build dependencies.
- Keep the architecture simple, secure, and maintainable.
- Avoid unnecessary technologies and overengineering.
- Preserve existing code and Git history.
- Never hardcode or commit credentials.
- Never skip failing tests.

## Milestone execution

Apply these rules to all future development tasks.

- Divide each development phase into small, logical implementation milestones.
- Each milestone must represent a meaningful and independently reviewable change.
- Keep each milestone in a consistent, buildable, and tested state.
- Wait between milestones for the user to manually stage and commit the completed work. An explicit confirmation of the previous manual commit and authorization to proceed in the next milestone prompt are sufficient to begin. Verify the supplied commit, branch, and working tree with Git before making changes. If verification succeeds, proceed without requesting confirmation again.
- Continue autonomously through analysis, implementation, testing, verification, and relevant documentation within the authorized milestone. Keep working after acknowledgments, plans, readiness reports, and intermediate progress updates. Stop only when the milestone is complete or a genuine blocker requires user intervention.
- Respect platform permissions and safety controls throughout execution.

## Git workflow

- Never automatically stage, commit, push, merge, or rewrite Git history.
- Recommend commits only for meaningful, completed, and verified changes.
- Run all relevant tests and builds before recommending a commit.
- After completing each milestone, provide a summary of changes, verification results, the files to stage, exact staging commands, and a natural English commit message.
- Do not commit minor adjustments separately.
- Never include secrets or environment credentials in Git.
- Do not use Conventional Commit prefixes.
- Do not create artificial commits merely to increase the commit count.
- Preserve all existing Git history.
