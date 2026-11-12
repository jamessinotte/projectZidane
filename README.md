# Project Zidane · CTI Prototype

A static frontend for translating general threat reporting into evidence-based judgments for the fictional Zidane company. The warm paper/sage interface uses self-hosted Fraunces and DM Sans fonts, an asymmetric campaign desk, and evidence registers rather than decorative dashboard cards.

## Run locally

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. Python here only serves static files; it does not run application logic. A Node-based static server or your editor’s local server works too.

## Hosting

Publish the contents of **`dist/`** to any HTTPS static host. No Python, Streamlit, database server, API keys, Node server, or build step is required. Keep its JavaScript, CSS, fonts and `seed.json` beside `index.html`. Relative asset paths support hosting under a subdirectory; hash routes need no server-side SPA rewrite.

For a host with repository settings:

| Setting | Value |
| --- | --- |
| Build command | Leave empty |
| Publish / output directory | `dist` |
| Runtime environment variables | None |

This repository contains the portable frontend source and tests. Hosting-specific project IDs are omitted so the files can be deployed independently. The existing hosted preview is private to its owner: https://zidane-cti-73b91.jamessinotte.chatgpt.site/.

Serve over HTTP for local development; opening `index.html` with `file://` does not support module loading and starter-data fetches consistently.

## Data and collaboration

Work is saved in this browser's IndexedDB. A transactional workspace revision prevents silent overwrites when two tabs save concurrently. If persistent storage is unavailable, the app explicitly identifies the session-only fallback. Clearing browser data also removes local work. **Download a workspace backup** from Exports & backup to preserve it or move devices.

The hosted frontend has no shared database, authenticated analyst identities, cloud sync, live MISP connection, or automated threat inference. Analyst/reviewer names are self-declared labels; changing a name is not a security boundary. Independent collaboration uses portable files:

1. Export a frozen neutral case from Frozen cases.
2. Another analyst imports that case and creates a blank run in their own browser.
3. Each analyst completes their initial assessments and seven summary responses.
4. Import completed run JSON for review and comparison.

Case and run imports merge compatible records. A full browser backup replaces the local workspace after confirmation. File selection and pasted JSON are both supported. Frozen fingerprints detect changes to case content; they do not prove author identity or source authenticity. The frontend accepts compatible `zidane.case.v1` and `zidane.run.v1` exports from the Python prototype, and `zidane.frontend.workspace.v1` browser backups. A Python SQLite database or ZIP is not a browser backup.

## Analysis and sharing

Source evidence stays separate from judgment. Freeze a case to fix its source passages, profile and rules. Assess behavior, required access, company exposure, targetable function, consequence, defensive requirements and intelligence needs. ATT&CK mappings are optional and there is no finding quota. The deterministic instruction set proposes retain, defer or exclude, while missing support and essential unknowns prevent retention.

Completion freezes initial decisions. A differently named reviewer appends decisions and reasons, preserving the original assessment and review history. Manual quality scores require all candidate decisions to be reviewed. Agreement measures describe agreement, not correctness. The exact sponsor questions and unconfirmed architecture remain explicitly provisional in the starter material.

JSON, CSV and Markdown exports preserve provenance and decision context. The **MISP JSON** export requires a completed run, all candidate reviews, and the reviewed view. It contains reviewed retained findings only. Events are unpublished, organisation-only, with undefined threat severity; analytical attributes are non-IDS and correlation-disabled. Exporting contacts no MISP server. A human still decides whether and where to import or publish the event.

## Source and verification

| File | Responsibility |
| --- | --- |
| `dist/app.js` | Interface, form workflows, import/export controls |
| `dist/core.js` | Records, rules, immutable cases, review, comparison, interchange |
| `dist/storage.js` | IndexedDB transactions and explicit memory fallback |
| `dist/seed.json` | Neutral starter sources, evidence, profiles and rules |
| `dist/editorial.css` | Editorial layout, palette, responsive overrides and fonts |
| `tests/` | Model parity, persistence, validation and interchange checks |

Development tests use Node 24 LTS (or Node 22+) and one development-only IndexedDB implementation:

```sh
npm ci
npm run check
npm test
```

The 65 automated tests cover exact outcomes from ten Python reference cases, independent runs, frozen-input integrity, retention safeguards, reviewer/measurement gates, file interoperability, CSV escaping, MISP identity/defaults, backups, and concurrent/failed storage saves. Browser verification additionally exercised a clearly marked synthetic case through import, assessment, completion, independent review, quality measurement and MISP download; reload persistence was checked. These are software checks, not validation of a real threat assessment.

There are no runtime package or font-CDN requests. Font licenses are included in `dist/fonts/`.
