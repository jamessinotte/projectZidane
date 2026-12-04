# Project Zidane · CTI Prototype

Project Zidane is a browser-based workspace for reviewing cyber threat intelligence and assessing its potential relevance to a fictional microreactor program. Analysts can organize source evidence, work from frozen cases, record independent assessments, review decisions, and export their findings.

**Frontend only:** the analysis workflow and optional AI model run in the visitor's browser. Production hosting needs only the files in `dist/`; Python and Node are not application-server requirements. Saved work stays in that browser's IndexedDB.


## Executive intelligence dashboard (MISP-guided triage)

Open **Intelligence dashboard** from the main navigation. The report cards show the next action; details, scores and MISP context are expandable. The dashboard deduplicates registered and frozen source reports by canonical URL, collapses repeated passages, groups reports by analyst-assigned campaign, ranks reports and campaigns, and displays shared analytical context. It does not overwrite analyst or reviewer records.

- **Retain:** at least one supported and rule-eligible saved retain decision; independent review is identified separately. **Defer:** unresolved evidence/profile gaps, incomplete coverage or conflicting analyses. **Excluded:** complete coverage and independent exclusion of every recorded passage. Nothing is deleted.
- The local 100-point review priority score uses relevance (30), source reliability (15), information credibility (15), supported evidence confidence (20), defensive usefulness (10), and distinct publisher labels (10). Source ratings can be set with **Rate source** and default to unknown. Report volume is not severity or corroboration; the adjustable review capacity only changes the next batch of work.
- MISP-inspired contextual links identify shared campaign labels and reviewed ATT&CK mappings. The local JSON summary is not a MISP event import. Reviewed-only exports contain a native MISP `Event` with typed `Attribute` records, Admiralty source grading, Zidane context tags, and an `EventReport` with Markdown narrative and attribute references. They remain unpublished, organisation-only, and non-IDS. MISP assigns instance-specific IDs on import. The export is structurally validated locally; actual import must be verified against the receiving MISP instance. No live MISP server is integrated.
- AI triage uses the existing browser-local WebLLM engine, fixed defensive triage instructions, frozen rule configuration and source grades. Its answer remains a draft and cannot modify saved evidence, ratings, priority scores or decisions. Large reports can be analyzed one passage at a time.
- Rubric: `zidane-triage-1.0`. Unit tests: `tests/intelligence.test.mjs`. Source reliability and information credibility are distinct Admiralty Scale classifications, not a claim of verified independence or attribution. The weights and capacity are local design choices, not a MISP standard.

## Use the workspace

1. Read **Project guide** for a plain-language explanation of the assignment. On **Home**, choose a starter or select **Add a report** and give it a name and a source URL.
2. Open the source in a separate tab. Use **Add a passage** to save the report's words, their location, and your observation. Add more passages while the analysis is a draft. Adding evidence creates a new case snapshot; the earlier snapshots and saved assessments remain intact.
3. In **Analyze reports → Evidence**, move through **Report**, **Connection**, **Impact**, and **Decision** for each passage. Choose ATT&CK techniques using the environment, attacker goal/category and technique dropdowns in the Report step. Record a proposed solution and optional specific steps under Impact. Save progress at any step; save a decision to continue to the next unfinished passage. MISP attributes and ATT&CK mappings are optional.
4. Answer the seven questions across **Case overview**, **ATT&CK techniques**, and **Zidane relevance**. Saved passage decisions and answers contribute to the completion indicator. **Your report** organizes the saved sources, answers, evidence, Zidane connection, proposed action, specific steps and unknowns. Print or save it as a PDF from the browser, or download a Markdown draft. It clearly labels incomplete and reviewed decisions.
5. Use **Finish** to freeze the initial decisions. Share the completed analysis JSON with a different analyst, who can import it and use **Review findings**. Open **Export & share** (or the MISP card in Your Report) to see the export readiness checklist and download the MISP JSON once all findings are reviewed and at least one is retained.

The sidebar contains only the main workflow: Home, Intelligence dashboard, Analyze reports, Review findings, Export & share, About Zidane and Worked example. The former reference tools are now available where they are needed: manage source reports and prepared evidence in the Intelligence dashboard, access all saved case versions from Home, choose ATT&CK techniques inside the evidence or ATT&CK step, update company context from About Zidane, and compare independent analyses from Review findings. The dashboard contains the versioned analysis guidelines. Existing case snapshots and completed judgments remain unchanged.

The starter cases contain neutral evidence rather than completed findings. **Worked example** provides a separate source-checked, AI-assisted Volt Typhoon case, with four observed behaviors, ATT&CK references, a tentative relevance rating, three client actions and the seven case questions. It has not received independent human review and does not populate an analyst run. On each passage, the interface explains the source/observation distinction and the assessment choices. The source website is opened directly; the app does not automatically fetch its contents. The example data in `tests/training.json` is synthetic and is used only for testing.

## Analysis workflow

Independent runs share neutral inputs, not each other's answers. Comparison uses the initial decisions; a different reviewer appends decisions and reasons without rewriting them.

```mermaid
flowchart TD
    Sources["Register source passages"] --> Case["Freeze evidence, profile and rules"]
    Config["Version company profile and instruction set"] --> Case
    Case --> A["Analyst A: independent run"]
    Case --> B["Analyst B: independent run"]
    A --> Compare["Compare initial decisions and explain disagreements"]
    B --> Compare
    A --> Review["Different reviewer checks every candidate"]
    B --> Review
    Review --> Reports["Reviewed JSON, CSV and Markdown"]
    Review --> MISP["MISP JSON: reviewed retained findings only"]
```

Complete every candidate assessment and all seven summary responses before freezing a run. ATT&CK mapping is optional in this prototype; the introductory slides call for a mapped case, so confirm the submission requirements. A supported Tier 3 general lesson may be retained when its Zidane assumptions and unknowns are explicitly described. A direct or strongly analogous finding still needs its essential company connection established.

## Ask AI about the evidence

In **Analyze**, open a run, select a passage and expand **Ask AI about the evidence**. You can ask about that passage or all passages in the frozen case. The assistant receives the selected source passages, their locations and coverage, and the frozen company profile. It does not receive another analyst's judgments. Its answer is shown as a draft and can be downloaded; it never changes a decision or saves an assessment for you.

The model runs in your browser through WebLLM. The first use downloads the model files from Hugging Face and a model-specific WebAssembly library from the WebLLM project; these downloads can take time and use substantial disk space. You need a secure page (`https://` or `localhost`), WebGPU, hardware acceleration and enough graphics memory. The default Llama 3.2 3B model needs roughly 2.3 GB of graphics memory; the 1B option is smaller. The exact download and memory requirements depend on the browser and model version. No API key is needed, and the question and evidence are processed on your device rather than sent to a model API.

Local models can miss context or invent details. Check every claim against the original report, keep Zidane assumptions separate from reported facts, and make your own assessment. If AI assistance is used in an independent comparison, record that use in the analyst notes so the review can account for it. The model sees only the passages entered into the case; it does not fetch or read an entire report from its link. If a case exceeds the local model's context limit, select a single passage or prepare a smaller case.

## Browser architecture

The static host supplies the interface and starter files. Application logic, saves and interchange run in the browser; collaboration uses manually transferred files.

```mermaid
flowchart TD
    Host["Static host: HTML, JavaScript, CSS, fonts and seed"] --> UI["Browser interface: app.js"]
    UI --> Core["core.js: rules, snapshots, comparison and exports"]
    UI --> Storage["storage.js: revision-checked atomic saves"]
    Storage --> DB["IndexedDB in this browser"]
    Storage --> Memory["Session-only fallback if storage is unavailable"]
    UI <--> Files["Local JSON imports and file downloads"]
    Files <-->|Manual transfer| Other["Another analyst browser"]
```

Analyst and reviewer names are local labels, not authenticated identities. The app has no shared server database, cloud synchronization or live MISP connection. Download backups to preserve work across devices.

## Run locally

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. Python here only serves static files; it does not run application logic. A Node-based static server or your editor’s local server works too.

## Hosting

Publish the contents of **`dist/`** to any HTTPS static host, preserving its folders. No Python, Streamlit, database server, API keys, Node server, or build step is required. Relative asset paths support hosting under a subdirectory; hash routes need no server-side SPA rewrite.

For a host with repository settings:

| Setting | Value |
| --- | --- |
| Build command | Leave empty |
| Publish / output directory | `dist` |
| Runtime environment variables | None |

This repository contains the portable frontend source and tests. Hosting-specific project IDs are omitted so the files can be deployed independently. The existing [hosted workspace](https://zidane-cti-73b91.jamessinotte.chatgpt.site/) may not include the latest changes in this repository.

Serve over HTTP for local development; opening `index.html` with `file://` does not support module loading and starter-data fetches consistently.

### Free hosting: Cloudflare Pages

Cloudflare Pages has a Free plan and can deploy from a **private GitHub repository**. Connect `jamessinotte/projectZidane` to a Pages project, then use these settings:

| Cloudflare Pages setting | Value |
| --- | --- |
| Framework preset | None |
| Production branch | `main` |
| Build command | `exit 0` |
| Build output directory | `dist` |
| Root directory | Repository root |
| Runtime environment variables | None |

Open **Workers & Pages**, create a **Pages** project, connect the GitHub repository, apply the settings above, and deploy. Cloudflare supplies a `pages.dev` address and can redeploy when `main` changes. A custom domain is optional.

For a manual deployment without Git integration, use Pages **Direct Upload** and upload the `dist` folder, with `index.html` at the uploaded root.

The repository can remain private while the website is public. Frontend files delivered to visitors are viewable by those visitors; the app's locally saved analyses and backups are not uploaded by hosting `dist/`.

GitHub Pages on GitHub Free requires a public repository; Pages from a private repository requires an eligible paid GitHub plan. Cloudflare Pages avoids that constraint for this static prototype.

Official setup references: [Cloudflare static HTML deployment](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/), [private-repository integration](https://developers.cloudflare.com/pages/get-started/git-integration/), [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/), [Free-plan limits](https://developers.cloudflare.com/pages/platform/limits/), and [GitHub Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Data and collaboration

Work is saved in this browser's IndexedDB. A transactional workspace revision prevents silent overwrites when two tabs save concurrently. If persistent storage is unavailable, the app explicitly identifies the session-only fallback. Clearing browser data also removes local work. **Download a workspace backup** from Export & share to preserve it or move devices.

The hosted frontend has no shared database, authenticated analyst identities, cloud sync or live MISP connection. The optional local model provides suggestions only when asked. Analyst/reviewer names are self-declared labels; changing a name is not a security boundary. Independent collaboration uses portable files:

1. Download a neutral case from **Home → All saved case versions**, or from **Export & share**.
2. Another analyst imports that case and creates a blank run in their own browser.
3. Each analyst completes their initial assessments and seven summary responses.
4. Import completed run JSON for review and comparison.

Case and run imports merge compatible records. A full browser backup replaces the local workspace after confirmation. File selection and pasted JSON are both supported. Frozen fingerprints detect changes to case content; they do not prove author identity or source authenticity. The frontend accepts compatible `zidane.case.v1` and `zidane.run.v1` exports from the Python prototype, and `zidane.frontend.workspace.v1` browser backups. A Python SQLite database or ZIP is not a browser backup.

## Analysis and sharing

Source evidence stays separate from judgment. Freeze a case to fix its source passages, profile and rules. Assess behavior, required access, company exposure, targetable function, consequence, defensive requirements and intelligence needs. The current slide-aligned instruction set proposes retain, defer or exclude, while the analyst selects and explains the actual decision. Older frozen cases retain the rules they were created with.

Completion freezes initial decisions. A differently named reviewer appends decisions and reasons, preserving the original assessment and review history. Manual quality scores require all candidate decisions to be reviewed. Agreement measures describe agreement, not correctness. The starter cases use the seven questions on slide 15 of the introductory brief. Scenario-level facts are identified separately from the company's unconfirmed technical architecture. Existing frozen cases, profiles and decisions are not overwritten when newer starters are added.

JSON, CSV and Markdown exports preserve provenance and decision context, including any analyst-entered MISP attribute. The **MISP JSON** export requires a completed run, all candidate reviews, and the reviewed view. It contains reviewed retained findings only. An optional domain, source/destination IP, URL, SHA-256, filename or text value is exported as a typed External analysis attribute after basic format validation; the analyst and reviewer must check its source. Events are unpublished, organisation-only, with undefined threat severity; all attributes are non-IDS and correlation-disabled. Exporting contacts no MISP server. A human still decides whether and where to import or publish the event.

## Source and verification

| File | Responsibility |
| --- | --- |
| `dist/app.js` | Interface, form workflows, import/export controls |
| `dist/core.js` | Records, rules, immutable cases, review, comparison, interchange |
| `dist/storage.js` | IndexedDB transactions and explicit memory fallback |
| `dist/assistant.js` and `dist/assistant-worker.js` | Evidence-scoped prompts and local model generation in a browser worker |
| `dist/vendor/webllm.js` | Bundled WebLLM runtime, built from `src/webllm-entry.js` |
| `dist/seed.json` | Neutral starter sources, evidence, profiles and rules |
| `dist/editorial.css` | Workspace layout, palette and responsive styles |
| `tests/` | Model parity, persistence, validation and interchange checks |

Development tests use Node 24 LTS (or Node 22+) and one development-only IndexedDB implementation:

```sh
npm ci
npm run check
npm test
```

The automated tests cover outcomes from Python reference cases, independent runs, frozen-input integrity, retention safeguards, reviewer/measurement gates, file interoperability, CSV escaping, MISP identity/defaults, backups, storage failures and the assistant's context and streaming behavior. The assistant tests use a simulated model, so they do not validate the quality of a real model's answers. These are software checks, not validation of a real threat assessment.

The ordinary workflow makes no runtime package or font-CDN requests. The optional AI feature downloads model weights and a model library on first use. Font licenses are in `dist/fonts/`; bundled AI dependency licenses are in `dist/vendor/licenses/`. Rebuild the bundled AI runtime after changing its dependencies with `npm run build:vendor`.
