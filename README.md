# CrisisSense · AI Emergency Triage Command Center

[Open the live dashboard](https://crisissense-beta.vercel.app/) · [Project guide](CrisisSense/README.md) · [Tests](CrisisSense/test)

**Try it in one minute.** Select **New report → Load sample → Analyze messages → Needs review**. Four fictional reports appear. Open a report to inspect its evidence and correct its details. The public demo runs the classifier in your browser. It does not send reports to Gemini.

## Chosen vertical and persona

**Emergency response and disaster management.** The user is a control-room operator in a fictional Haldia flood drill. They receive overlapping messages in English, Hindi, Bengali and mixed or romanized text. They need to decide which report to review first, which facts need confirmation, and whether two reports describe the same incident.

CrisisSense sorts the queue, shows the signal behind each priority and suggests available teams. Every decision stays with the operator. The app uses fictional data and never contacts emergency services.

## Run the current version

Use Node.js 22 or later and Git. The local classifier and unit tests need no API key or third-party runtime packages.

```sh
git clone https://github.com/ujjwalbauri3241-ctrl/CrisisSense.git
cd CrisisSense/CrisisSense
node --test
node server.js
```

Open [the dashboard](http://localhost:8080). Start with **New report**, paste the three fictional lines below, and choose **Analyze messages**.

```text
Durgachak 4 jon atke ache in flood, boat lagbe
पानी में ३ लोग फंसे हैं
রানিচক ৫ জন খাবার দরকার
```

## How the assistant uses context

| What the operator sees | Decision and supporting evidence |
| --- | --- |
| The Durgachak report has four people and a boat request | The local classifier recognizes flood context and the phrase “atke”. The queue places it in Critical and keeps it off the map until confirmation. |
| The Hindi report also appears as Critical | The message describes trapped people but gives no location. The operator can review it without inventing a district. |
| The Ranichak message requests food | The assistant retains the supplied headcount and resource. The message has no explicit critical cue. |
| Two preloaded Durgachak reports disagree about six versus eight people | Open **Echo Check** to compare them. A link preserves both estimates, clears the conflicting total and returns the combined case to review. |
| A specialist team is already in use | **Response plan** excludes busy teams and suggests each available team at most once. Selecting a suggestion opens a preview. Confirmation records the simulated assignment. |

Use **Needs review** to find unconfirmed reports. **Edit** saves a pending correction, **Confirm** accepts reviewed facts and **Reject** removes a case from the active queue. **Simulate Night** adds fictional messages while the drill is active. **Export briefing** saves the evidence and operator decisions for a handover.

## Approach and implementation

| Step | Logic | Source |
| --- | --- | --- |
| Intake | Accept up to 20 messages of 800 characters each. Mask common contact details and preserve message order. | [Intake](CrisisSense/dist/intake.js) · [Extraction](CrisisSense/dist/extraction.js) |
| Prioritization | Use a small Naive Bayes category classifier and multilingual urgency cues. Rank by priority, then recency and report ID. | [Triage](CrisisSense/dist/triage.js) · [Workflow](CrisisSense/dist/workflow.js) |
| Evidence checking | Validate structured results, reject unsupported facts and preserve a local fallback for missing or invalid responses. | [Audit](CrisisSense/dist/engine.js) · [Provider adapter](CrisisSense/gemini.js) |
| Duplicate review | Require verified matching districts, the same known category, active status and timestamps within 45 minutes. Linking needs an operator decision. | [Matching](CrisisSense/dist/triage.js) |
| Planning and handover | Recalculate suggestions against available teams and retain the masked source alongside reviewed facts. | [Planning](CrisisSense/dist/workflow.js) · [Briefing](CrisisSense/dist/briefing.js) |

## Assumptions and limits

- A single operator works in one browser tab. The data is session-based. There is no shared dispatch database.
- Districts and team types come from a [fixed directory](CrisisSense/dist/directory.js). The map is schematic. It cannot provide navigation.
- Unknown details remain unknown. A missing headcount differs from zero. Confidence is a heuristic, and dialect, spelling and negation can change interpretation.
- Use fictional reports only. Masking is best effort. Optional speech recognition may involve the browser's speech service.
- The local demo runs without a cloud service. The repository includes an optional Gemini adapter. Its automated tests use simulated responses. No live Gemini result is claimed.

## Reproduce the checks

Run `node --test` inside the application directory. The [test suite](CrisisSense/test) covers multilingual extraction, ambiguous numbers, duplicate conflicts, invalid inputs, resource allocation and security headers. The **Trust panel** shows 16 synthetic regression examples. They measure the local rules on those examples only.

The [browser suite](CrisisSense/qa/browser.cjs) exercises eight views at 1366 and 360 pixels, checks horizontal overflow and applies automated accessibility checks. The queue provides a keyboard alternative to the map. Reduced motion starts the replay paused. See the [project guide](CrisisSense/README.md) for browser setup and limitations.

## Deployment and verification

The public demo serves [the static dashboard](CrisisSense/dist). The source also includes a [Vercel adapter](api/triage.js) and a [Node server](CrisisSense/server.js) for separate server-backed deployments. An environment flag alone cannot establish that a cloud model responded. Check the engine label on each report.

Run `npm test` and `npm run build` at the repository root to check the application and create the browser build. The provider tests use synthetic replies and require no credentials. Keep secrets out of Git and client code.
