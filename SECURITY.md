# Security Policy

NexoEdu stores personal data about students, many of them minors, so we take
security reports seriously. This policy explains how to report a problem and
what we do with it.

## Supported versions

| Branch    | Environment                        | Supported |
| --------- | ---------------------------------- | --------- |
| `main`    | Production (Alcaldía) and demos    | Yes       |
| `develop` | Test environment                   | Yes       |
| Others    | Feature branches                   | No        |

## Reporting a vulnerability

**Do not open a public issue, pull request or discussion for a security problem.**

Report it privately through GitHub:

1. Go to the **Security** tab of this repository.
2. Click **Report a vulnerability**.
3. Describe the problem, the steps to reproduce it and the impact you expect.

Please do not include real personal data in the report. If you need an example,
use fake data.

## What happens next

- We confirm we received the report within **3 business days**.
- We tell you whether we accept it and how we plan to fix it within **10 business days**.
- We fix critical and high severity issues before any other work.
- When the fix is deployed, we can credit you in the advisory if you want.

## Scope

In scope: the API (`apps/api`), the web app (`apps/web`), the deployment files
in this repository and the test environment that runs from `develop`.

Out of scope: the NexoEdu v1 repositories, third-party services (Vercel, Render,
Supabase, Brevo) and the Alcaldía's own infrastructure. Report those to their
owners.

Please do not run automated scans that degrade the service, do not try to
access data from other schools or users, and do not keep any data you obtain.

## How we work

The team follows the [OWASP Top 10:2025](https://owasp.org/Top10/2025/): every
user story has security acceptance criteria, and CI runs CodeQL, dependency
review and `pnpm audit` on every pull request. Personal data is handled under
Colombia's Law 1581 of 2012.
