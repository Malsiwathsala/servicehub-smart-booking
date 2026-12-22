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

- Never automatically stage, commit, or push changes.
- Recommend commits only for meaningful, completed, and verified changes.
- Run all relevant tests and builds before recommending a commit.
- When a milestone is ready, provide a summary of changes, the files to stage, and a suggested commit message.
- Wait for the user to manually stage and commit the changes.
- Do not commit minor adjustments separately.
- Never include secrets or environment credentials in Git.
- Use descriptive Conventional Commit messages for recommendations.
