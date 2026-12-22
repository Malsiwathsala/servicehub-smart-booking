# ServiceHub development rules

- Use React, Java Spring Boot, and PostgreSQL as the core stack.
- Write all frontend source code in JavaScript and JSX, using modern JavaScript, functional React components and hooks where appropriate.
- Use JavaScript for frontend configuration and keep the existing Vite and Tailwind CSS setup. Do not introduce TypeScript, TSX, or TypeScript build dependencies.
- Keep the architecture simple, secure, and maintainable.
- Avoid unnecessary technologies and overengineering.
- Preserve existing code and Git history.
- Never hardcode or commit credentials.
- Never skip failing tests.

## Git workflow

Apply these rules to all future development tasks.

- Divide each development phase into small, logical implementation milestones.
- Each milestone must represent a meaningful and independently reviewable change.
- Do not implement an entire development phase before requesting a manual commit.
- Keep each milestone in a consistent, buildable, and tested state.
- Never automatically stage, commit, merge, or push changes.
- Recommend commits only for meaningful, completed, and verified changes.
- Run all relevant tests and builds before recommending a commit.
- After completing each milestone, provide a summary of changes, verification results, the files to stage, exact staging commands, and a natural English commit message.
- Wait for the user to manually stage and commit the changes, and stop until the user confirms the manual commit is complete before implementing the next milestone.
- Do not commit minor adjustments separately.
- Never include secrets or environment credentials in Git.
- Do not use Conventional Commit prefixes.
- Do not create artificial commits merely to increase the commit count.
- Update relevant documentation when necessary.
- Preserve all existing Git history.
