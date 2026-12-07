# CrisisSense · Emergency triage command center

CrisisSense turns multilingual messages into a priority queue for a fictional Haldia flood drill. An operator checks the evidence, resolves duplicates and reviews available teams. All locations and assignments are simulated. No emergency services are contacted.

## Run locally

Use Node.js 22 or later. No API key is needed for the local fallback.

```sh
cd CrisisSense
node --test
node server.js
```

Open [the dashboard](http://localhost:8080). To test Gemini, configure the server-side secret described in the [project guide](CrisisSense/README.md). Use fictional data only.

## Try the review workflow

1. Open **New report**, choose **Load sample** and select **Analyze messages**. The queue shows a reason for each priority.
2. Select **Needs review**. Open the mixed-language Durgachak report, check the headcount and confirm its location. Verify that it appears on the map. Reports without a confirmed location stay off the map.
3. Open **Echo Check**. Compare the six-person and eight-person accounts. Linking preserves both estimates and sends the case back for review.
4. Open **Response plan**. Each available specialist team is suggested at most once. Selecting a suggestion previews it. Confirmation records a simulated assignment.
5. Open **Trust panel** to inspect local regression examples. **Export briefing** includes source messages alongside reviewed values.

## Where to inspect the implementation

| Responsibility | Source |
| --- | --- |
| Batch validation, masking and extraction | [Intake](CrisisSense/dist/intake.js) · [Extraction](CrisisSense/dist/extraction.js) |
| Structured Gemini request and evidence checks | [Server adapter](CrisisSense/gemini.js) · [Audit](CrisisSense/dist/engine.js) |
| Priority, matching and source preservation | [Triage](CrisisSense/dist/triage.js) |
| Operator edits and team availability | [Workflow](CrisisSense/dist/workflow.js) |
| Regression and accessibility checks | [Node tests](CrisisSense/test) · [Browser tests](CrisisSense/qa/browser.cjs) |

The [project guide](CrisisSense/README.md) covers deployment, optional browser checks and known limitations. The synthetic examples measure the local fallback only.
