# Project Zidane · AI-assisted CTI workspace

Project Zidane helps analysts decide which cyber threat intelligence deserves limited review time and which evidence-backed defensive questions are relevant to a fictional transportable microreactor program. AI assists with evidence discovery, assessment drafting, technique mapping, case summaries, and combined leadership assessments. Analysts verify the evidence and make the final decisions.

**Production workspace:** [Project Zidane](https://project-zidane-git.vercel.app/)

**In-app manual:** About Zidane → User manual: AI-assisted workflow. The separate Worked example and Combined assessments → Worked example are demonstrations, not completed independent reviews.

## Quick-start user manual

### 1. Add a report and collect evidence

1. Select **Add a report**. Enter the campaign or case name and paste a public report URL.
2. Select **Analyze website with AI** directly below the source URL to automatically read the linked report, or paste the entire article in the visible **Paste the entire article** box and click **Analyze pasted article**. Both options stay available; no automatic reading attempt is required before pasting. Use **Search this entire site** to discover relevant pages on the supplied host.
3. Review the extracted findings by source. Expand **Original source quotation** and compare the text with its summary; check the source itself for context.
4. Select the source reports and findings to keep and click **Save evidence & continue**. Each finding records the original source, quotation, location and plain-language observation.

Use **Add evidence** or **Find more evidence** on a saved source to extend a draft case. New evidence creates a new frozen input snapshot without rewriting earlier snapshots or completed runs.

**Fallback:** Automatic reading supports readable HTML and plain text, not PDFs or every JavaScript-rendered/login-required site. For blocked pages or PDF advisories, open the source yourself, copy the entire article text into the visible box and select **Analyze pasted article**. Up to 27,000 characters per submission are split into bounded sections automatically. Successful sections are preserved if a later section fails; retry continues the remaining sections. Manual evidence entry is still available for specific findings. You can also save the link without AI. Partial coverage, an empty search and unavailable content are limitations, not evidence of absence.

### 2. Analyze reports → Evidence

Select **Fill all 4 sections with AI** to fill the current finding's source check, connection, impact and proposed decision in one action. Review or edit the fields, then confirm before saving. Existing mappings and MISP attributes are preserved.

Select one finding at a time with the source-grouped selector, Previous or Next. The same original quotation and observation stay attached throughout the assessment.

Use **Draft with AI → Fill assessment for review** to prefill a proposed assessment. AI does not mark evidence as verified or choose your final decision. Review the four steps:

| Step | What the analyst does |
| --- | --- |
| Check source | Compare the original quotation with the summary. Record whether it supports the observation, your reasoning, and the reported required access or unknowns. |
| Connect to Zidane | Use **Analyze connection with AI → Fill connection fields** to draft relevance and identify supporting profile details. Verify the connection and distinguish documented details from assumptions. |
| Impact & action | Explain a conditional consequence, relevant function, defensive requirement or information need, and practical next action. |
| Decide | Select Retain, Defer or Exclude with a reason. Open Confidence and unknowns and the Retain requirements checklist as needed. Save progress or save the decision to continue. |

ATT&CK technique suggestions, manual mapping and MISP attributes remain available in the expandable technical details. Mapping is optional in the current beta interface. A retained finding still must satisfy the case's saved evidence, relevance, confidence and translation requirements. Do not invent a Zidane system or exposure.

### 3. Case overview

Select **Generate AI answers**. Use all saved findings or choose an individual source or finding. Review the three question drafts and the supporting evidence, then select **Fill answers for review**, edit and save. Describe the reported incident, affected parties and observed behaviors, not a hypothetical Zidane incident.

### 4. Attack methods

The first part consolidates all saved ATT&CK mappings, grouped by exact technique ID. Expand a technique to inspect its supporting findings and individual mapping explanations. One finding may support multiple techniques; multiple findings may support the same technique. No duplicate evidence entry is required.

- **Find techniques with AI** searches saved original quotations for directly supported techniques. Proposed IDs are checked against the official MITRE catalog. Review the quoted support and mapping reason before adding a suggestion. Already saved mappings are not repeated in the case-wide suggestion list.
- **Add a technique manually** opens the enterprise, ICS or mobile catalog when needed. Select a finding and explain the mapping.
- **Draft summary with AI** fills the editable attack-methods answer with a source-linked draft. Review and correct the text, then select **Save & continue to Zidane relevance**. A narrative can be saved even when the evidence does not justify a technique ID.

Accepted mappings remain analyst-selected classifications, not independently verified findings. Changing a mapping does not establish evidence support or change an analyst's retain/defer/exclude decision.

### 5. Zidane relevance

Select **Generate AI answers**, review the three drafts and their references, and fill the editable fields. This section considers the source evidence, saved analyst judgments and frozen company profile. Explain potential impact, defensive follow-up, confidence and missing information. Do not treat assumptions about systems, suppliers or architecture as established facts.

### 6. Your report and Finish

Review the evidence, seven case answers, technique mappings, proposed solutions, uncertainty and decision status in **Your report**. Download a PDF or Markdown for reading. PDF export includes analyst and any recorded reviewer names, decisions, case answers, all evidence, techniques, validation measurements and limitations. Complete every candidate assessment and all seven summary answers before using **Finish** to freeze the initial analysis. Export the PDF, analysis JSON or MISP event directly.

## Intelligence dashboard: MISP-guided triage

The dashboard deduplicates source reports by canonical URL, collapses repeated passages, groups reports by analyst-assigned campaign and ranks review work. It never overwrites analyst or reviewer records.

- **Retain:** at least one supported, rule-eligible retained finding; independent review is shown separately. **Defer:** unresolved evidence or relevance, incomplete coverage, or conflicting analyses. **Excluded:** complete coverage and exclusion of all recorded passages. Nothing is deleted.
- **Rate source** records distinct Admiralty reliability and information-credibility classifications; unknown ratings earn no points. Defaults in the conceptual 100-point review rubric are relevance 30, evidence confidence 20, source reliability 15, information credibility 15, defensive usefulness 10 and capped distinct publisher labels 10.
- Adjust review priority weights and review capacity in the dashboard. Weights must total 100 and can be restored to defaults. Custom weights persist in the local workspace and full backup. The score ranks the next batch of analyst work, not incident severity, verified corroboration, probability or mitigation spending. These are design choices, not empirically calibrated weights or a MISP scoring standard.
- **Ask AI for help → Suggest a decision** drafts defensive triage reasoning from selected evidence; an analyst still makes and saves the decision.

## Combined assessments

Use the dedicated **Combined assessments** area, rather than re-entering the same evidence.

1. Open **Build assessment** and select at least two campaigns with eligible retained findings.
2. Review the cross-campaign technique comparison. Shared methods are based on exact saved ATT&CK IDs across distinct campaigns; a parent and sub-technique are not assumed equivalent. Deferred, excluded, conflicting and unassessed findings do not support conclusions. Preliminary analyst-retained findings may be included when selected, with independent-review status labeled.
3. Select **Generate AI assessment** for an evidence-linked executive summary, collective insights, prioritized action plan and uncertainties. Verify the cited findings and proposed defensive actions. Analytical follow-up is the present focus; actual mitigation investment requires a separate assessment of confirmed exposure, impact, controls and cost.
4. Save the report locally and use **Download share file** to share a JSON snapshot with the supporting selected cases and analyses. Print/save PDF or download Markdown for reading.
5. Open **Saved & imported reports** to reopen or import a combined JSON. Use **Import supporting cases and analyses** when you want to add the underlying records to the local workspace. Existing conflicting records are not overwritten.

The combined worked example is a separate preliminary demonstration; it does not establish real Zidane exposure or replace an independent analyst review.

## Independent review and collaboration

Source evidence stays separate from judgments. Frozen cases preserve source passages, profile and rules. Independent runs use the same neutral inputs, not one another's answers. Completing a run freezes its initial decisions. A differently named reviewer appends decisions and reasons without rewriting the initial assessment. Quality measurements require review of every candidate; agreement describes consistency, not correctness.

**Review findings** is a disabled placeholder labeled Not featured yet. Previously saved reviewer decisions are preserved. Optional independent comparison is available under Export & share.

Use **Export & share** for:

| Format | Purpose |
| --- | --- |
| Neutral case JSON | Share frozen evidence and context for an independent run. |
| Individual analysis JSON | Share decisions, answers and supporting case data for review. |
| Download all reports | Share multiple case reports and analyses in one portable report pack. |
| Combined assessment JSON | Share a saved leadership report and its selected supporting files. |
| Workspace backup JSON | Preserve the entire local workspace, saved reports and custom weights. Restoring replaces the local workspace after confirmation. |
| CSV, Markdown, direct PDF | Read or present results; these are not editable workspace imports. |
| MISP event JSON | Share eligible retained intelligence with an authorized MISP instance. |

Compatible case, analysis and report-pack JSON imports merge records without silently overwriting conflicts. Combined imports preserve the report snapshot separately; merging its supporting cases is optional. Case fingerprints detect changed content but do not prove source authenticity or authorship.

### MISP interoperability

MISP organizes and shares intelligence. The app prepares a native MISP event with typed attributes, source references, Admiralty grading, context tags and EventReport narrative. It has **no live MISP server connection**. Export requires a completed run and at least one eligible retained finding. Independent review is not required. Findings without review are labeled analyst-assessed. Only retained intelligence is included.

An optional source-backed domain, IP address, URL, SHA-256, filename or text value may be recorded as an External analysis attribute; format checks do not establish source authenticity. Events are unpublished, organization-only, with undefined severity, non-IDS and correlation-disabled attributes. MISP assigns instance-specific identifiers on import. The receiving MISP instance still needs an actual import check.

## AI operation and limitations

The current production site uses the project's server-side OpenAI integration (configured model: `gpt-5.4-mini`). It supports website discovery, extraction, assessment drafts, evidence-scoped questions, ATT&CK suggestions, connection analysis, overview and relevance answers, the attack-methods summary and combined synthesis.

Cloud requests use the project's API credits and send selected public or approved source excerpts and relevant case context to the service. Website discovery additionally retrieves the selected public URL or searches within its domain. The API key remains server-side; do not put keys into browser code or source control. Use only public or approved material. AI-generated drafts must be checked for semantic accuracy, missing context, uncertainty and appropriate defensive recommendations. A valid source reference or ATT&CK ID alone does not prove a correct interpretation.

Certain evidence question and assessment tools also offer on-device WebLLM processing. It requires HTTPS or localhost, WebGPU, hardware acceleration, sufficient graphics memory and a first-use model download. Local models can miss context or return invalid output. Website discovery, dedicated cloud AI mapping and connection/section drafting, and combined AI synthesis use the server-side service. If an AI tool fails, retry using a shorter source selection where supported or continue manually; do not infer that failed extraction proves a finding absent.

## Project scope and methodology

The introductory slides describe a broader goal of 5–8 curated campaigns and working MISP records. The revised beta proposal begins with Volt Typhoon and Sandworm; formal approval of the revised scope has not been recorded. Confirm final submission requirements, including whether ATT&CK mapping is required. A supported general lesson may be retained under the saved rules when assumptions and unknowns are explicit; direct and strongly comparable findings need established essential company context.

The current goal is prioritization of intelligence for analyst review. Prioritizing actual mitigation investment is a distinct future decision. The fictional Zidane scenario does not establish actual networks, accounts, vendors, control architecture or an observed compromise.

The starter cases contain neutral evidence rather than completed findings. The Volt Typhoon worked example is a separate source-checked, AI-assisted walkthrough covering selected passages, not a complete investigation or independently reviewed conclusion.

## Architecture and deployment

```mermaid
flowchart TD
    A["Public report URL or pasted quotation"] --> B["Website reader and AI draft"]
    B --> C["Browser: verify evidence and assess relevance"]
    C --> D["IndexedDB: frozen cases and analyst decisions"]
    D --> E["Independent review"]
    D --> F["Dashboard and combined assessment"]
    E --> G["Reviewed reports and MISP event JSON"]
    F --> H["Shareable combined JSON / PDF / Markdown"]
    C <-->|"Selected evidence and draft response"| I["Vercel AI API"]
    I <-->|"Server-side API key"| J["OpenAI"]
```

The analysis and save workflow runs in the browser, with Vercel serverless functions for cloud AI and public source reading. There is no shared server database, authenticated analyst account system or cloud workspace synchronization. Analyst/reviewer names are self-declared workflow labels, not access controls. Local IndexedDB transactions protect against stale writes; a session-only fallback is disclosed if persistence is unavailable. Clearing browser data removes saved local work, so keep backups.

### Production hosting

Vercel configuration is in `vercel.json`.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run verify:deployment` |
| Install command | `npm ci --ignore-scripts --include=dev` |
| Output directory | `dist` |
| Functions | `api/ai.js`, `api/source.js` |
| Server-side environment | `OpenAI` (preferred); legacy aliases `OPENAI_API_KEY` and `API_Key` supported |

The public website uses the configured server-side key. Redeploy after changing the environment configuration. Production credentials must not be copied into README files, source code, browser storage or public logs. The AI endpoint has same-origin browser guards and instance-local usage limits; these are not authenticated per-user access controls.

### Local or static-only mode

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. This serves the browser files for manual review and compatible on-device AI tools; it does not start the Vercel serverless AI or source-reading endpoints. Full cloud functionality requires the Vercel deployment and configured credentials. Opening index.html through file:// is not supported consistently.

## Source and verification

| File | Responsibility |
| --- | --- |
| `dist/app.js` | Workflow interface, forms, AI controls and import/export actions |
| `dist/core.js` | Frozen records, assessment rules, review and interchange |
| `dist/storage.js` | Transactional IndexedDB persistence |
| `api/ai.js` | Server-side structured OpenAI requests and website-scoped search |
| `api/source.js` | Public website reading, URL and response validation |
| `dist/ai-filter.js`, `dist/assistant.js` | Evidence extraction, assessment and assistant prompts |
| `dist/attack-ai.js`, `dist/attack-catalog.js` | Evidence-linked technique suggestions and catalog validation |
| `dist/connection-ai.js`, `dist/section-ai.js` | Company-relevance drafts and case-question summaries |
| `dist/intelligence.js`, `dist/combined.js` | Review priorities and evidence-based combined analysis |
| `dist/report-sharing.js`, `dist/combined-area.js`, `dist/report.js` | Portable reports, combined archive and exports |
| `dist/seed.json` | Neutral starter evidence, profiles and rules |
| `tests/` | Regression, validation, persistence and interchange checks |

Development verification:

```sh
npm ci --ignore-scripts --include=dev
npm run verify:deployment
```

Automated tests cover rules, evidence integrity, review safeguards, storage, sharing, AI request validation and simulated browser workflows. Passing tests do not certify the correctness of generated threat intelligence. Live model access, website accessibility, on-device GPU compatibility and import into a real MISP instance require separate verification.

Font licenses are in `dist/fonts/`; bundled AI dependency licenses are in `dist/vendor/licenses/`. Rebuild the bundled on-device AI runtime with `npm run build:vendor` after dependency changes.
