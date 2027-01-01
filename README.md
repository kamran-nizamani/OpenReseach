# OpenResearch

OpenResearch is a personal research workspace built with React and Vite. Explore six curated papers on AI agents and retrieval, import papers from [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/), compare studies and keep notes in your browser.

## Run locally

Use Node.js 24 and npm. The minimum supported Node version is 22.13. The GitHub repository and Vite base path use the spelling `OpenReseach`.

```sh
git clone https://github.com/kamran-nizamani/OpenReseach.git
cd OpenReseach
npm ci
npm run dev
```

Open the URL printed by Vite, normally [localhost:5173/OpenReseach/](http://localhost:5173/OpenReseach/). No environment variables, tokens, database or login are required.

## Research workflow

- **Discover** searches the six starter papers and any imported records locally. All search terms must match. A term in the title, authors or tags earns two points. Other searchable fields earn one. The displayed match percentage uses two points per term as the maximum. A complete DOI or arXiv identifier (including supported DOI/abs/PDF link forms) instead matches the exact local source identity at 100%; v1 never matches v10, and an unversioned ID only matches an unpinned catalog record. A missing exact record shows no results rather than substituting another version. No request is made. Filter by type, sort by year or switch to list view.
- **Import** looks up a DOI, a doi.org link or a bibliographic query. Choose a result to add it to the local catalog and library. Importing the same DOI again reuses the existing record.
- **Library** starts with two bookmarks and three editable collections. Use the folder control on a saved paper to change membership. Removing a bookmark removes its memberships and keeps the paper and notes in Discover. Deleting a collection keeps its papers.
- **Import → Manual arXiv** saves user-entered title, optional authors/year, and a modern or legacy arXiv ID or exact arxiv.org abs/pdf URL locally. An explicit version (e.g. `2609.28586v2`) is preserved in source links, citations, CSV, and backups; versions are distinct records, and an unversioned ID follows the latest revision rather than pinning it ([arXiv version guidance](https://info.arxiv.org/help/versions.html#citing-versions)). Equivalent URLs reuse the same record and keep existing notes/metadata. An exact curated arXiv source is reused. No DOI, abstract, citation count or author is fetched or invented; legacy IDs (e.g. `hep-th/9901001`) preserve archive and version; supported two-letter class aliases normalize to the archive-only identity ([arXiv identifier guidance](https://info.arxiv.org/help/arxiv_identifier_for_services.html)). The legacy format validates syntax and the historical date range, not whether a paper or archive exists. Check the source for metadata accuracy.
- **Export papers CSV** downloads a local UTF-8 literature-review table for the current saved library or selected collection. Columns include title, recorded author display, year, venue, DOI, source URL, type, and recorded citation count (unknown values are blank). Notes, abstracts, findings and collection names are excluded; no network request or workspace change occurs. The CSV quotes fields and prefixes potentially formula-like values for safer spreadsheet import; import as text and do not assume this prevents formulas in every spreadsheet or after re-saving ([CSV injection limitations](https://owasp.org/www-community/attacks/CSV_Injection)). Citation counts are snapshots, not live metrics.
- **Export workspace** in Library downloads the current notes, bookmarks, collections, imported paper metadata and last-read paper as JSON, including changes that could not be saved to browser storage. Exports use readable JSON unless compact formatting is needed to fit the merge limit. If even the compact export exceeds 5 MiB, the complete file is still available for manual recovery and the Library warns that it is too large to merge. Keep the unencrypted file private. **Merge workspace** accepts an exported UTF-8 JSON file up to 5 MiB, rejects malformed UTF-8 and JSON-escaped lone surrogates in imported metadata, notes or collection names rather than silently replacing damaged characters, and rejects duplicate JSON object fields (including escaped equivalent keys) rather than silently keeping the last value. It validates locally, previews additions and keeps conflicting current notes and existing paper details. It adds missing records and unions bookmarks/collection memberships without deleting anything or changing the current reading position. Keep the original backup to recover skipped conflicting notes separately. An ambiguous or Unicode-damaged backup is not merged; existing local snapshots remain readable for recovery and are not silently repaired. If browser storage is unavailable, the merge remains in memory and the warning stays visible; export before closing.
- **Reader** opens the last selected paper. Each paper has its own notes. Cite copies a short plain-text reference, and Share copies the public source URL. If clipboard access fails, both offer manual copying.
- **Compare** accepts two or three papers. An em dash indicates unavailable metadata. The comparison selection lasts until the page reloads.
- **Ctrl+K** or **Cmd+K** opens workspace search. It uses the same local keyword and exact identifier search. Enter opens the first match and Escape closes the dialog.

The bundled research briefs, evidence summaries, questions and Copilot prompts are curated reading aids. Related papers share topic tags. These links do not establish citation or support relationships. Imported abstracts and citation counts come from Crossref when available and can be incomplete. Check the publication linked in Reader before relying on a finding or submitting a citation. The app has no live language model or full-text PDF extraction.

## Architecture and privacy

| Area | Responsibility |
| --- | --- |
| `src/main.jsx` | React state, navigation, shortcuts and browser storage |
| `src/papers.js` | Curated records, research signals and source links |
| `src/workspace.js` | Search, citations, library updates and stored data validation |
| `src/crossref.js` | DOI normalization, requests and metadata validation |
| `src/Browse.jsx`, `src/Reader.jsx`, `src/Dialogs.jsx` | Discovery, collections, reading, comparison and dialogs |
| `src/types.d.ts`, `src/styles.css` | Shared types for checked JavaScript and responsive styles |

The browser stores notes, bookmarks, collections, imports and the last paper in `localStorage` under `openresearch.workspace.v1`. Data is local to the browser profile and origin. Development and preview ports have separate workspaces. Clearing site data removes the workspace. Storage is unencrypted and shared by pages on the same origin. Keep sensitive material elsewhere.

Use one editing tab. When a saved snapshot changes in another tab, the warning appears immediately when the browser delivers its storage event. The stale tab stops saving; export its current workspace from Library before reloading. A pre-write comparison remains as a fallback. Simultaneous writes are not transactional. If storage is blocked, corrupt or full, changes may last only in memory. Large libraries are limited by browser storage and synchronous local writes. There is no server backup or account sync. Export a local workspace snapshot before clearing browser data or closing a tab with a storage warning.

### External API

The app exposes no backend API. Only an explicit Import search sends the entered query to Crossref. Local search and note editing work without the provider.

| Request | Result |
| --- | --- |
| `GET https://api.crossref.org/works/{doi}` | One matching DOI record |
| `GET https://api.crossref.org/works?query.bibliographic=…&rows=8&select=…` | Up to eight bibliographic matches |

Crossref import requires network access; manual arXiv references work offline. Responses are limited to 2 MiB and requests time out after 15 seconds. Duplicate JSON object members (including escaped equivalent keys) in Crossref responses are rejected before any candidate is offered, instead of silently selecting the final field value. This checks response integrity, not the accuracy of the provider's metadata. Closing the dialog cancels an in-flight request. Crossref can rate-limit requests, omit abstracts or lack a DOI. For a live smoke test, import `10.1038/nature14539` and verify that *Deep learning* opens with a DOI link and appears in Library after reload.

## Quality checks

```sh
npm run check
npm audit
npx playwright install chromium
npm run test:e2e
```

`npm run check` runs Biome lint and format checks, strict TypeScript checking of the JavaScript app, Node unit tests and the Vite production build. Individual commands are `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`.

Playwright starts a preview of the existing build at port 4273. Rebuild after editing source files. Browser tests intercept Crossref requests so they can run independently of the live service. To use an installed Google Chrome instead of downloading Chromium, set `PLAYWRIGHT_CHANNEL=chrome` in the shell. For PowerShell use `$env:PLAYWRIGHT_CHANNEL = "chrome"`.

## Build and GitHub Pages

```sh
npm run build
npm run preview
```

Serve the generated `dist/` directory under `/OpenReseach/`. The base path is set in `vite.config.js`.

The [workflow](.github/workflows/deploy-pages.yml) verifies pull requests targeting `main`. Pushes to `main` and manual runs on `main` also publish a successful build to GitHub Pages. Only the deploy job receives Pages write and identity-token permissions.

Before the first deployment, select **Settings → Pages → Build and deployment → Source → GitHub Actions** in the repository. A missing Pages site can cause a `Get Pages site failed` error even after a successful build. See [GitHub’s publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

DOI import rejects control characters and unpaired UTF-16 surrogates before a lookup or backup merge, preventing malformed identifiers from becoming different browser links. Valid multilingual DOI text is preserved. Both the input and normalized DOI must fit the 300 UTF-16 code-unit limit; case expansion that exceeds it is rejected before a lookup or import, so the newly saved workspace can be read on reload. This prevents new invalid identities and does not repair previously saved data.

Workspace backup validation also refuses imported records whose DOI already belongs to a curated paper. The original backup is left intact; notes under conflicting IDs are not silently combined.

Crossref metadata length caps preserve complete supplementary Unicode characters at the cutoff. A character that would cross the existing UTF-16 limit is omitted as a whole rather than stored as a broken surrogate or exported as a replacement character. This is not a general guarantee that external metadata is accurate.

Crossref records with lone UTF-16 surrogates in inspected metadata fields (including JSON-escaped surrogates in valid UTF-8) are rejected before import. A search may still return other valid records; a malformed exact DOI response reports a metadata error. Valid supplementary characters are retained within the existing caps. Existing saved records are not rewritten.
