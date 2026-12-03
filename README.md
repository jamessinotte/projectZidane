# Project Zidane · CTI Prototype

Project Zidane is a browser-based workspace for reviewing cyber threat intelligence and assessing its potential relevance to a fictional microreactor program. Analysts can organize source evidence, work from frozen cases, record independent assessments, review decisions, and export their findings.

**Frontend only:** the analysis workflow and optional AI model run in the visitor's browser. Production hosting needs only the files in `dist/`; Python and Node are not application-server requirements. Saved work stays in that browser's IndexedDB.

## Visual walkthrough

These screenshots show an earlier version of the frontend. The casebook shows the neutral starter cases. The populated analyst, comparison and export screens use the invented fixture in `tests/training.json`; they are demonstrations, not findings about actual Zidane systems or measured research results.

### 1. Open a frozen case

The casebook separates source reporting from company assumptions. Each case fixes the evidence passages, profile version and instruction set before an analyst begins.

![Sky-blue and white casebook with Volt Typhoon and Sandworm starter cases and explicit company assumptions](docs/images/01-campaign-desk.jpg)

### 2. Assess source evidence

An independent run starts with blank judgments. The analyst records source support, required access, the company connection, consequences, useful next steps and separate confidence explanations. The saved decision is checked against the frozen rules.

![Analyst workspace showing a synthetic source passage, frozen version references and a saved assessment](docs/images/02-analyst-workspace.jpg)

### 3. Compare independent judgments

Compare initial retain/defer/exclude decisions on identical frozen inputs and inspect disagreements. The 66.7% shown below comes from two matching decisions out of three **synthetic examples**; agreement is not a correctness score.

![Two synthetic analyst runs compared side by side with retained, deferred and excluded evidence](docs/images/03-analyst-comparison.jpg)

### 4. Export after review

Select the reviewed view to preserve reviewer decisions alongside the original analysis. JSON, CSV and Markdown keep the case context; MISP export additionally requires completion and a review of every candidate, and includes reviewed retained findings only. Downloads do not contact a MISP server.

![Reviewed export screen with three of three candidate decisions checked and JSON, CSV, Markdown and MISP downloads](docs/images/04-reviewed-exports.jpg)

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

Complete every candidate assessment and all seven summary responses before freezing a run. ATT&CK mapping is optional, and there is no finding quota. Missing evidence or an unresolved essential company detail prevents retention.

## Ask AI about the evidence

In **Analyst workspace**, open a run, select a passage and use **Ask AI about the evidence**. You can ask about that passage or all passages in the frozen case. The assistant receives the selected source passages, their locations and coverage, and the frozen company profile. It does not receive another analyst's judgments. Its answer is shown as a draft and can be downloaded; it never changes a decision or saves an assessment for you.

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

Work is saved in this browser's IndexedDB. A transactional workspace revision prevents silent overwrites when two tabs save concurrently. If persistent storage is unavailable, the app explicitly identifies the session-only fallback. Clearing browser data also removes local work. **Download a workspace backup** from Exports & backup to preserve it or move devices.

The hosted frontend has no shared database, authenticated analyst identities, cloud sync or live MISP connection. The optional local model provides suggestions only when asked. Analyst/reviewer names are self-declared labels; changing a name is not a security boundary. Independent collaboration uses portable files:

1. Export a frozen neutral case from Frozen cases.
2. Another analyst imports that case and creates a blank run in their own browser.
3. Each analyst completes their initial assessments and seven summary responses.
4. Import completed run JSON for review and comparison.

Case and run imports merge compatible records. A full browser backup replaces the local workspace after confirmation. File selection and pasted JSON are both supported. Frozen fingerprints detect changes to case content; they do not prove author identity or source authenticity. The frontend accepts compatible `zidane.case.v1` and `zidane.run.v1` exports from the Python prototype, and `zidane.frontend.workspace.v1` browser backups. A Python SQLite database or ZIP is not a browser backup.

## Analysis and sharing

Source evidence stays separate from judgment. Freeze a case to fix its source passages, profile and rules. Assess behavior, required access, company exposure, targetable function, consequence, defensive requirements and intelligence needs. ATT&CK mappings are optional and there is no finding quota. The deterministic instruction set proposes retain, defer or exclude, while missing support and essential unknowns prevent retention.

Completion freezes initial decisions. A differently named reviewer appends decisions and reasons, preserving the original assessment and review history. Manual quality scores require all candidate decisions to be reviewed. Agreement measures describe agreement, not correctness. The starter cases use the seven questions on slide 15 of the sponsor's introductory brief. Later sponsor guidance makes ATT&CK mapping optional, so an analyst can say no mapping was used. Existing frozen cases retain their older questions; updated starter cases are added without overwriting them. The company's technical architecture remains unconfirmed.

JSON, CSV and Markdown exports preserve provenance and decision context. The **MISP JSON** export requires a completed run, all candidate reviews, and the reviewed view. It contains reviewed retained findings only. Events are unpublished, organisation-only, with undefined threat severity; analytical attributes are non-IDS and correlation-disabled. Exporting contacts no MISP server. A human still decides whether and where to import or publish the event.

## Source and verification

| File | Responsibility |
| --- | --- |
| `dist/app.js` | Interface, form workflows, import/export controls |
| `dist/core.js` | Records, rules, immutable cases, review, comparison, interchange |
| `dist/storage.js` | IndexedDB transactions and explicit memory fallback |
| `dist/assistant.js` and `dist/assistant-worker.js` | Evidence-scoped prompts and local model generation in a browser worker |
| `dist/vendor/webllm.js` | Bundled WebLLM runtime, built from `src/webllm-entry.js` |
| `dist/seed.json` | Neutral starter sources, evidence, profiles and rules |
| `dist/editorial.css` | Editorial layout, palette, responsive overrides and fonts |
| `tests/` | Model parity, persistence, validation and interchange checks |

Development tests use Node 24 LTS (or Node 22+) and one development-only IndexedDB implementation:

```sh
npm ci
npm run check
npm test
```

The automated tests cover outcomes from Python reference cases, independent runs, frozen-input integrity, retention safeguards, reviewer/measurement gates, file interoperability, CSV escaping, MISP identity/defaults, backups, storage failures and the assistant's context and streaming behavior. The assistant tests use a simulated model, so they do not validate the quality of a real model's answers. These are software checks, not validation of a real threat assessment.

The ordinary workflow makes no runtime package or font-CDN requests. The optional AI feature downloads model weights and a model library on first use. Font licenses are in `dist/fonts/`; bundled AI dependency licenses are in `dist/vendor/licenses/`. Rebuild the bundled AI runtime after changing its dependencies with `npm run build:vendor`.
