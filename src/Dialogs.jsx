/** @import {DialogProps,Paper,Workspace} from "./types" */
import { useEffect, useRef, useState } from "react";
import { Search, X, BookOpen, Library } from "lucide-react";
import { manualArxiv } from "./arxiv.js";
import { lookup } from "./crossref.js";
import {
	search,
	readBackupBytes,
	mergeWorkspace,
	MAX_BACKUP_BYTES,
} from "./workspace.js";

/** @param {DialogProps} props */
export function WorkspaceDialog({
	title,
	close,
	selected,
	catalog,
	ws,
	update,
	nav,
	onImport,
	openPaper,
}) {
	const ref = useRef(/** @type {HTMLDialogElement|null} */ (null));
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		element.showModal();
		element.querySelector("input")?.focus();
		return () => element.close();
	}, []);
	return (
		<dialog
			className="command-palette"
			ref={ref}
			aria-label={title}
			onCancel={close}
		>
			<div className="modal-head">
				<h2>{title}</h2>
				<button
					type="button"
					className="icon"
					aria-label="Close dialog"
					onClick={close}
				>
					<X size={19} />
				</button>
			</div>
			{title === "Search" && (
				<CommandPalette {...{ selected, catalog, nav, openPaper }} />
			)}
			{title === "Import paper" && <ImportOptions onImport={onImport} />}
			{title === "Merge workspace" && (
				<MergeWorkspace {...{ ws, update, close }} />
			)}
			{title === "Add collection" && (
				<AddCollection {...{ ws, update, close }} />
			)}
			{title === "How it works" && (
				<div className="instructions">
					<p>
						Search the workspace by title, topic, author or year. Import
						searches Crossref by keyword or DOI, or saves an arXiv reference
						locally.
					</p>
					<p>
						Bookmark papers to organize them into collections. Select two or
						three papers to compare.
					</p>
					<p>
						Open a paper to check its original source, copy a citation or record
						a note. Your library and notes stay in this browser.
					</p>
				</div>
			)}
			{title === "Research Copilot" && (
				<div className="instructions">
					<b>{selected.title}</b>
					<p>
						{selected.finding ||
							selected.abstract ||
							"Review the source to identify the main claim."}
					</p>
					<b>Question for your notes</b>
					<p>
						{selected.question ||
							"What evidence supports the main claim in this paper?"}
					</p>
					<p>
						{selected.finding
							? "Curated reading guide"
							: selected.type === "Manual arXiv"
								? "Manually entered metadata and reading prompt"
								: "Crossref metadata and reading prompt"}
					</p>
					<button
						type="button"
						className="header-btn"
						onClick={() => openPaper(selected)}
					>
						Open in Reader
					</button>
				</div>
			)}
		</dialog>
	);
}

/** @param {Pick<DialogProps,"selected"|"catalog"|"nav"|"openPaper">} props */
function CommandPalette({ selected, catalog, nav, openPaper }) {
	const [query, setQuery] = useState("");
	const results = search(catalog, query);
	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				if (results.length) openPaper(results[0]);
			}}
		>
			<div className="cp-search">
				<Search size={18} />
				<input
					type="search"
					aria-label="Find paper"
					value={query}
					maxLength={300}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search your research workspace…"
				/>
				<kbd>ESC</kbd>
			</div>
			<div className="cp-group">
				{!query && (
					<>
						<button type="button" onClick={() => nav("Discover")}>
							<Search /> Discover papers
						</button>
						<button type="button" onClick={() => nav("Library")}>
							<Library /> Open library
						</button>
						<button type="button" onClick={() => openPaper(selected)}>
							<BookOpen /> Continue reading
						</button>
					</>
				)}
				<span>PAPERS</span>
				{results.slice(0, 10).map((p) => (
					<button type="button" key={p.id} onClick={() => openPaper(p)}>
						{p.title}
					</button>
				))}
				{!results.length && <p>No papers found</p>}
			</div>
		</form>
	);
}

/** @param {Pick<DialogProps,"ws"|"update"|"close">} props */
function AddCollection({ ws, update, close }) {
	const [name, setName] = useState(""),
		[error, setError] = useState("");
	/** @param {React.SyntheticEvent<HTMLFormElement>} event */
	function submit(event) {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return setError("Enter a collection name.");
		if (
			ws.collections.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())
		)
			return setError("That collection already exists.");
		update({
			...ws,
			collections: [...ws.collections, { name: trimmed, ids: [] }],
		});
		close();
	}
	return (
		<form className="instructions" onSubmit={submit}>
			<label>
				Collection name
				<input
					required
					maxLength={60}
					value={name}
					onChange={(e) => setName(e.target.value)}
				/>
			</label>
			{error && <p role="alert">{error}</p>}
			<button type="submit" className="hero-btn">
				Create collection
			</button>
		</form>
	);
}

/** @param {Pick<DialogProps,"onImport">} props */
function ImportOptions({ onImport }) {
	const [manual, setManual] = useState(false);
	return (
		<>
			<div className="segmented">
				<button
					type="button"
					aria-pressed={!manual}
					className={!manual ? "on" : ""}
					onClick={() => setManual(false)}
				>
					Crossref
				</button>
				<button
					type="button"
					aria-pressed={manual}
					className={manual ? "on" : ""}
					onClick={() => setManual(true)}
				>
					Manual arXiv
				</button>
			</div>
			{manual ? (
				<ManualArxiv onImport={onImport} />
			) : (
				<ImportPaper onImport={onImport} />
			)}
		</>
	);
}

/** @param {Pick<DialogProps,"onImport">} props */
function ManualArxiv({ onImport }) {
	const [id, setId] = useState("");
	const [title, setTitle] = useState("");
	const [authors, setAuthors] = useState("");
	const [year, setYear] = useState("");
	const [error, setError] = useState("");
	return (
		<form
			className="instructions"
			onSubmit={(event) => {
				event.preventDefault();
				try {
					onImport(manualArxiv(id, title, authors, year));
				} catch (err) {
					setError(
						err instanceof Error ? err.message : "Invalid arXiv reference.",
					);
				}
			}}
		>
			<p>
				Save metadata you enter locally, including older archive IDs such as
				hep-th/9901001. Include v1, v2, etc. to pin an exact version. Without a
				version, the source tracks the latest revision. No lookup or PDF
				download occurs.
			</p>
			<label>
				arXiv ID or URL
				<input
					required
					maxLength={300}
					value={id}
					onChange={(e) => setId(e.target.value)}
					placeholder="2609.28586v2"
				/>
			</label>
			<label>
				Paper title
				<input
					required
					maxLength={500}
					value={title}
					onChange={(e) => setTitle(e.target.value)}
				/>
			</label>
			<label>
				Authors (optional)
				<input
					maxLength={500}
					value={authors}
					onChange={(e) => setAuthors(e.target.value)}
				/>
			</label>
			<label>
				Year (optional)
				<input
					maxLength={4}
					inputMode="numeric"
					value={year}
					onChange={(e) => setYear(e.target.value)}
				/>
			</label>
			{error && <p role="alert">{error}</p>}
			<button type="submit" className="hero-btn">
				Save arXiv reference
			</button>
		</form>
	);
}

/** @param {Pick<DialogProps,"onImport">} props */
function ImportPaper({ onImport }) {
	const [query, setQuery] = useState("");
	const [results, setResults] = useState(/** @type {Paper[]|null} */ (null));
	const [error, setError] = useState(""),
		[busy, setBusy] = useState(false);
	const request = useRef(/** @type {AbortController|null} */ (null));
	useEffect(() => () => request.current?.abort(), []);
	/** @param {React.SyntheticEvent<HTMLFormElement>} event */
	async function submit(event) {
		event.preventDefault();
		if (busy) return;
		setBusy(true);
		setResults(null);
		setError("");
		const controller = new AbortController();
		request.current = controller;
		try {
			setResults(await lookup(query, controller.signal));
		} catch (err) {
			if (controller.signal.aborted) return;
			const message =
				err instanceof Error && err.name === "TimeoutError"
					? "Crossref timed out. Try again."
					: "Cannot reach Crossref. Check your connection and try again.";
			setError(
				err instanceof Error && err.name === "Error" ? err.message : message,
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<form className="instructions" onSubmit={submit}>
			<label>
				Title, author or DOI
				<input
					required
					maxLength={300}
					disabled={busy}
					value={query}
					onChange={(e) => {
						setQuery(e.target.value);
						setResults(null);
						setError("");
					}}
					placeholder="10.1038/nature14539"
				/>
			</label>
			<p>
				Only this search is sent to Crossref. Choose a result to save it to your
				library.
			</p>
			<button
				type="submit"
				className="hero-btn"
				disabled={busy || !query.trim()}
			>
				{busy ? "Searching…" : "Search Crossref"}
			</button>
			{error && <p role="alert">{error}</p>}
			{results?.length === 0 && <p role="status">No papers found</p>}
			{results?.map((p) => (
				<button
					type="button"
					className="import-result"
					key={p.id}
					onClick={() => onImport(p)}
				>
					<b>{p.title}</b>
					<span>
						{p.authors} · {p.year ?? "n.d."}
					</span>
					<span>{p.doi}</span>
				</button>
			))}
		</form>
	);
}

/** @param {Pick<DialogProps,"ws"|"update"|"close">} props */
function MergeWorkspace({ ws, update, close }) {
	const [backup, setBackup] = useState(/** @type {Workspace|null} */ (null));
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	/** @param {React.ChangeEvent<HTMLInputElement>} event */
	async function choose(event) {
		const file = event.target.files?.[0];
		setBackup(null);
		setError("");
		if (!file) return;
		if (file.size > MAX_BACKUP_BYTES) {
			setError("Workspace backup is larger than 5 MiB.");
			return;
		}
		setBusy(true);
		try {
			setBackup(readBackupBytes(await file.arrayBuffer()));
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Cannot read workspace backup.",
			);
		} finally {
			setBusy(false);
		}
	}
	const preview = backup ? mergeWorkspace(ws, backup) : null;
	const hasChanges =
		preview &&
		preview.summary.addedBookmarks +
			preview.summary.addedImports +
			preview.summary.addedNotes +
			preview.summary.addedCollections +
			preview.summary.addedMemberships >
			0;
	return (
		<div className="instructions">
			<p>
				Choose your exported OpenResearch JSON file. Nothing is uploaded.
				Existing notes and paper details stay unchanged; only missing records
				are added.
			</p>
			<label>
				Workspace JSON file
				<input
					type="file"
					accept=".json,application/json"
					disabled={busy}
					onChange={choose}
				/>
			</label>
			{error && <p role="alert">{error}</p>}
			{busy && <p role="status">Reading backup…</p>}
			{preview && (
				<>
					<p role="status">
						Add {preview.summary.addedBookmarks} bookmarks,{" "}
						{preview.summary.addedImports} imported papers,{" "}
						{preview.summary.addedNotes} notes,{" "}
						{preview.summary.addedCollections} collections and{" "}
						{preview.summary.addedMemberships} memberships. Conflicting current
						notes kept: {preview.summary.noteConflicts}.
					</p>
					<p>
						Review the backup before merging. Export your current workspace
						first if you need a separate copy. The original backup file remains
						unchanged.
					</p>
					<button
						type="button"
						className="hero-btn"
						disabled={!hasChanges}
						onClick={() => {
							if (!backup || !hasChanges) return;
							update(mergeWorkspace(ws, backup).ws);
							close();
						}}
					>
						Apply merge
					</button>
				</>
			)}
		</div>
	);
}
