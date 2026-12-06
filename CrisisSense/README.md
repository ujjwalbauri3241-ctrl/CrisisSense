# CrisisSense | AI Emergency Triage Command Center

One caller reports six people trapped near a school. A second caller reports eight. Should a dispatcher count fourteen, send a second team, or check whether the reports describe the same roof?

**Echo Check** brings those two accounts together for a human decision. The operator can keep them separate or link them under one incident. Linking retains both messages, both estimates, the higher review priority and the existing team. The app never adds the counts together.

CrisisSense is a single-operator training simulation set in Haldia, West Bengal. Use only fictional data. It has no dispatch integration, live location feed, validated medical model or shared incident database.

## Run in under a minute

Install Node.js 22 or later. No npm packages, external API keys or model downloads are required. In this folder run

```sh
node --test
node server.js
```

Open [localhost on port 8080](http://localhost:8080). Do not open the HTML directly because the application uses JavaScript modules. Set PORT to change the port.

## Explore the live 3D simulation

Drag to rotate and tilt the city. Select **Pan** to move, use + and − to zoom, or expand the map. Keyboard users can focus the map and use the arrow keys. Select a marker or its matching queue entry to review a report.

The English interface starts a fictional event every 90 seconds of active drill time, up to six events. Pause with the header control or advance with **Next event**. Motion-sensitive browser settings start the drill paused. Reports stop arriving while a dialog is open or the tab is hidden. Traffic lights illustrate activity only. They do not track real vehicles.

## A 60-second walkthrough

1. Start with eight open incidents. Compare the two Durgachak reports using **Echo Check**. The figures of six and eight come from the supplied headcount fields.
2. Choose **Link reports**. Seven cases remain and four teams stay assigned. Open **Rooftop rescue request** to inspect both original accounts.
3. Choose **New report**, then **Load sample**. The English sample is classified as Flood. The word “trapped” triggers Critical review. Add it to the queue and inspect the new match.
4. Open **Medical assistance needed** and select **Medic 02**. Save, then check **Response teams** and **Activity log**. Resolve the incident to return the team to the available pool.
5. Choose **Export briefing** to download the source messages and pending comparisons. Use **Activity log** and **Reset drill** to replay.

## Design and trade-offs

| Component | Implementation |
| --- | --- |
| Category prediction | A multinomial Naive Bayes model with additive smoothing, six categories and 24 hand-written multilingual training examples. Training and inference happen in the browser. The UI uses English samples and asks for English input. Its script check cannot distinguish languages written with the same Latin letters. |
| Human review | Priority comes from transparent phrase rules and category defaults. Unknown or closely tied categories remain unclassified. The operator can edit category, priority, status and team. |
| Matching | Group open, classified cases by selected area and category. Compare reports within 45 minutes, showing conflicting nonempty headcounts first. Two assigned cases must be reviewed before linking. |
| Resource control | A team cannot be simultaneously allocated to two incidents. Setting a case to Pending or Resolved releases the team. |
| Interface | Text labels accompany severity colours. Search, status filters, keyboard focus, native dialogs and a queue equivalent to the schematic map help operators review the drill. |
| Data | Session storage preserves the current drill across refreshes in the same tab. Exported plain text contains original messages. Closing the session or resetting loses state. |
| Efficiency | The app precomputes vocabulary counts and builds a deterministic 3D city. Separate canvas layers keep traffic motion independent from buildings. Grouped matching can be quadratic within one crowded area. A drill accepts up to 150 source reports. |
| Server | A dependency-free Node server preloads approved public files. GET and HEAD only. No request path is passed into filesystem access. Security headers restrict scripts, framing and outgoing browser connections. The Docker image runs as an unprivileged user. |

### Known limits

The small training vocabulary cannot reliably handle dialects, misspellings, mixed language, negation or multi-hazard messages. Priorities are demonstration labels. The app does not translate reports or infer a numeric headcount from prose. Areas are selected manually. The schematic map is an illustration, unsuitable for navigation. A match can be wrong in either direction. No accuracy or response-time improvement has been established. Never use this demo for real emergency decisions.

### Code map

- **dist/triage.js** holds the training examples, classifier, review rules, duplicate logic and assignment guards.
- **dist/scenario.js** holds the fictional exercise, channels, area coordinates and team roster.
- **dist/app.js** controls intake, review, map navigation, state changes and export.
- **dist/map.js** projects the 3D city and clickable case markers.
- **dist/live.js** contains the finite event sequence and the input script check.
- **server.js** and **Dockerfile** serve the application on the platform-provided port.
- **test/** contains automated Node tests for decisions, team constraints, asset serving and security headers. GitHub Actions runs the tests on pushes and pull requests.

### Deploy to Google Cloud Run

Use a project with billing enabled and permission to deploy from source, enable APIs and allow public access. Review costs and IAM requirements first. From the extracted project root in Cloud Shell, run

```sh
bash deploy.sh YOUR_PROJECT_ID
```

The script runs tests, enables Cloud Build, Artifact Registry and Cloud Run, and deploys the public service **crisissense** in **asia-south1**. It checks the health endpoint and the homepage before printing the public URL. A second parameter changes the region. Use a fresh project or check that no existing service with this name will be replaced. Public access may be restricted by your organisation. Scale-to-zero and a maximum of two instances do not guarantee zero cost. After judging, remove unused services and stored build images if appropriate.

[Cloud Run source deployment](https://docs.cloud.google.com/run/docs/deploying-source-code) · [Public access](https://docs.cloud.google.com/run/docs/authenticating/public)

### Credits

The typeface is a web subset of Lato under the SIL Open Font License. The interface includes Lucide icons. Both licences are in dist/assets. All incident reports were written for this simulation.
