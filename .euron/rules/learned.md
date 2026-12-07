<!-- Written by Euron Code after each task. It is rewritten automatically: put your own rules in
     another file in .euron/rules/. -->

# Learned in this project

- Tests: `cd "/Users/bipin/Desktop/Folders Container/astropro/backend" && npx jest src/modules/notifications 2>&1 | sed 's/\x1b\[…` works here (passed 6x, last 2026-12-07). Use it to verify changes.
- Tests: `cd "/Users/bipin/Desktop/Folders Container/astropro/backend" && npx jest src/modules/documents 2>&1 | sed 's/\x1b\[[0-9…` works here (passed 5x, last 2026-12-06). Use it to verify changes.
- Lint / type check: `cd "/Users/bipin/Desktop/Folders Container/astropro/backend" && npx tsc --noEmit 2>&1 | head -10` works here (passed 3x, last 2026-12-07). Use it to verify changes.
- Lint / type check: `cd "/Users/bipin/Desktop/Folders Container/astropro/backend" && npx tsc --noEmit 2>&1 | grep "payments" | head -10; ech…` works here (passed 2x, last 2026-12-06). Use it to verify changes.
- Build: `npm install 2>&1 | tail -4 && npm run build 2>&1 | tail -30` works here (passed 2x, last 2026-12-06). Use it to verify changes.
- Build: `cd "/Users/bipin/Desktop/Folders Container/astropro/backend" && grep -n "multer" package.json; npm run build 2>&1 | tai…` works here (passed 1x, last 2026-12-06). Use it to verify changes.

## Security (from .euron/security/assessment.md)
- This code base has had: hard-coded password or secret (SEC004). Move the value to an environment variable or secret manager; never commit real credentials. Do not add more; fix the existing ones when you touch those files.
