# SAP BTP Integration Guardrail

A security-console style tool that scores fictional API, event and file integrations, surfaces control gaps by severity, and drafts an architecture decision record for each one.

**Live Interactive Demo: [Launch App](https://btpguardrail.productbyronee.me)**

**Full Executive Portfolio: [productbyronee.me](https://productbyronee.me)**

## Preview

![Desktop preview](docs/preview-desktop.png)

![Phone preview](docs/preview-phone.png)

## Overview

Independent portfolio demo with fictional sample data. Not affiliated with SAP. No real SAP system, data or credentials.

Integration teams often debate patterns, authentication and error handling in documents that nobody re-reads. This app turns those choices into a visible guardrail score, a prioritised list of control gaps with concrete fixes, and a copyable architecture decision record, so a design review can start from evidence rather than opinion.

## Audience

Product leaders, integration architects and platform teams reviewing an integration landscape, plus interviewers who want to see product judgement about enterprise integration controls in a working artefact.

## Key Capabilities

- Six fictional sample integrations spanning API, event and file patterns.
- Add your own integration with pattern, source, target, data sensitivity, authentication, daily volume, error handling, monitoring, idempotency, retry strategy and a personal-data flag, with inline validation.
- Guardrail score out of 100 with a grade from A to F and a transparent points breakdown, including penalties for personal or restricted data behind weak authentication.
- Control gaps generated from your answers, ordered critical, high, medium, low, each with a recommended fix.
- Architecture decision record generator producing copyable Markdown.
- Filter by grade, delete entries, reset the fictional samples, export CSV and copy a landscape summary.
- Entries persist in browser local storage, with a light and dark theme toggle. No account, no payments, no external assets.

## Tech Stack

Vanilla HTML, CSS and JavaScript ES modules. Pure scoring logic in `assets/logic.js`, DOM wiring in `assets/app.js`, tests with the built-in Node.js test runner. No frameworks, fonts, CDNs or build step.

## Quickstart

Open `index.html` in a browser, or serve the folder with any static file server.

Run the tests:

```bash
npm test
```

## Examples

- The fictional Order Status API uses OAuth 2.0, a dead-letter queue, dashboards with alerts, idempotency and exponential backoff, so it scores 100 and grade A with no gaps.
- The fictional Legacy Price Feed has no authentication, no monitoring and unbounded retries at high volume, so it scores grade F with critical and high gaps and an ADR that requires remediation before go-live.
- Add a confidential API with basic authentication and personal data to see the penalty, the critical personal-data gap and the recommended move to OAuth 2.0 or mutual TLS.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please keep sample data fictional and never add real system names, credentials or personal data.

## Licence

MIT. See [LICENSE](LICENSE).
