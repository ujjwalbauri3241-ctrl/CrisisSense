# CrisisSense | AI Emergency Triage Command Center

**Decision-support prototype for a fictional Haldia flood drill. No emergency services are contacted.** Use synthetic messages only. This is a single-operator exercise without a real dispatch service or live geographic data.

## Quick start

Use Node.js 22 or later. Start in the CrisisSense subdirectory. The app and unit tests have no third-party runtime dependencies.

```sh
node --test
node server.js
```

Open http://localhost:8080. Without a server credential the local fallback works immediately. A static host serves the local experience only. The API requires the Node server.

## Try a 90-second demo

1. Select **New report**, **Load sample**, then **Analyze messages**. Each line becomes a separate report. You can also dictate one message on a supported browser. Microphone permission and an online browser speech service may be required.
2. Open the critical report containing “4 jon atke ache”. Examine the evidence, headcount, confidence and suggested resources. **Edit** saves a correction for review. **Confirm** approves the current fields and any selected district. **Reject** removes a case from the active queue. A report without a supported location stays off the map even after review.
3. Compare the two preverified Durgachak fixtures in **Echo Check**. Link only after deciding they refer to the same event. Six and eight are preserved separately. A merged case returns to review. No team is sent.
4. Use **Needs review** to isolate unconfirmed cases. Open **Response plan** for priority-ordered suggestions. Choose a suggested team to preview the assignment, then confirm or cancel. Start **Simulate Night** for six simulated arrivals at eight-second intervals. Pausing, hiding the tab or opening a dialog suspends arrivals. Use the activity log to reset.
5. Inspect **Trust panel** for per-example results. Switch the main controls between English, Hindi and Bengali. Supporting explanations and some secondary controls remain English. Source messages retain their language.
6. Keyboard users can tab between entries and use the queue instead of the map. Arrow keys rotate or pan the focused scene. Plus and minus zoom. Escape closes dialogs. Reduced motion starts the replay paused.

## Architecture and tools

The browser uses ES modules, native dialogs, session storage, the Web Speech API and a custom orthographic Canvas 3D renderer. The Node HTTP server serves allowlisted assets and a same-origin JSON endpoint. Docker runs as a non-root user. Cloud Run uses Cloud Build, Artifact Registry and Secret Manager.

| Stage | Contract and implementation |
| --- | --- |
| Extractor | dist/extraction.js masks common identifiers and dist/intake.js accepts 1–20 lines, each up to 800 characters. gemini.js sends eligible lines in one Gemini generateContent request with a JSON schema. dist/engine.js validates required keys, types, enums, bounds and text lengths. |
| Prioritizer | Gemini suggests a tier and an evidence quote. Local urgency cues constrain downgrades. A small Naive Bayes classifier in dist/triage.js and explicit multilingual rules provide fallback. Category and urgency are distinct decisions. |
| Deduper | dist/triage.js groups verified cases by named district, category and a 45-minute window. Unknown or unverified districts never qualify. Human confirmation is required to link, and dual team assignments block linking. |
| Planner | dist/workflow.js suggests each free specialist team at most once in priority order. Reports awaiting review or a verified district receive a review action. Assignments require confirmation. No automatic dispatch, routing or calls. |
| Auditor | Input checks, schema validation, evidence comparison, nulling of unsupported structured values and manual review gates apply before display and before mapping. dist/evaluation.js measures the local fallback against labelled fixtures. |

### Prompts and Gemini

prompts.js contains five independently versioned policy sections. They are composed into one system instruction. Messages are serialized separately as untrusted JSON. The system uses one generative call with deterministic modules for ranking safeguards, matching, planning and audit. It does not run five independent model agents. The server uses GEMINI_API_KEY and optionally GEMINI_MODEL (default gemini-3.8-flash). Model availability and quotas depend on the provider account.

POST /api/triage accepts a JSON object with a messages array. The results array preserves input order. A null element tells the browser to use local extraction. Missing credentials, suspected injection, timeouts, bad JSON, schema failures and service errors have a fallback. No model text is executed. The model has no tools. Check a newly submitted report for the Gemini or Local fallback label. Built-in fixtures do not call Gemini.

## Deployment

For a Node web service such as Render, set the root directory to `CrisisSense` and the start command to `node server.js`. Set `GEMINI_API_KEY` only in server-side secrets. The app listens on the host's `PORT` and exposes `/healthz`. The included Dockerfile runs the same service. A static upload of `dist` only provides the local fallback.

Check the public URL in a signed-out window, submit fictional messages and inspect the engine shown for each report. A healthy server can still fall back if the key, model or quota is unavailable. Avoid real personal data. The optional Cloud Run script requires an authorized project and can incur charges.

## Repeatable browser checks

Run these commands from the CrisisSense subdirectory. The separate QA package keeps browser tooling out of production.

```sh
npm ci --prefix qa
cd qa
npx playwright install chromium
npm test
```

The browser suite launches a temporary loopback server without a Gemini key. It exercises intake, review, team assignment, map visibility, linking, planning and navigation at 1366 and 360 pixels. It checks for page errors and horizontal overflow, and runs axe-core against eight views per width using WCAG 2.0 and 2.1 A and AA tags. Automated checks cover a subset of accessibility requirements. Manual screen-reader and keyboard testing remain valuable. Set `CHROME_PATH` to test an existing Chromium binary.

## Tests and limitations

Run node --test. The suite covers mixed-language examples, missing locations, merge safeguards, camera projection, status transitions, mock Gemini responses, oversized requests, schema failures and security headers. Live Gemini access has not been verified. Browser microphone recognition depends on the device and provider.

Trust uses 16 synthetic regression cases, not an independent validation set. The local fallback matched all 16 priority, location and headcount labels in this revision, including expected unknowns. The unsupported fact metric counts examples containing an unsupported non-null location or headcount only. It does not measure omissions, injury errors, unsupported classifications or Gemini accuracy. Zero errors on those two fields in this fixture set is not a zero-hallucination guarantee.

Only the predefined Haldia districts and a small alias list are recognized. Ambiguous phrasing, dialects, negations, misspellings, word-based numbers and complex reports can be missed. Confidence values are heuristic. Operator edits can supply external verification. Map positions are schematic and unsuitable for navigation.

The app masks common phones, emails, handles and some labelled names and addresses. It cannot guarantee removal of all personal information. Inputs can reach a speech provider or Gemini. The session and exported briefing contain masked source text. Avoid real personal data. A per-process rate limit and request size cap provide basic abuse controls. Real deployments require stronger authentication, quotas, audit storage, privacy review and independent testing.

Lato and Lucide license files are bundled under dist/assets.
