/** @import {BrowseProps,Filters,Paper,Navigate,Update} from "./types" */
import { useState } from "react";
import { literatureCsv } from "./literature-csv.js";
import {
	Search,
	Sparkles,
	BookOpen,
	Network,
	Quote,
	X,
	Grid3X3,
	List,
	FileText,
	Bookmark,
	GitCompare,
	Library,
	Plus,
	Layers3,
	Trash2,
	Folder,
	Download,
	Upload,
	ChevronRight,
	SlidersHorizontal,
} from "lucide-react";
import {
	search,
	toggleMember,
	workspaceSnapshot,
	MAX_BACKUP_BYTES,
} from "./workspace.js";

/** @param {BrowseProps & {filters: Filters, setFilters:(filters:Filters)=>void,setDialog:(title:string)=>void}} props */
export function Discover({
	ws,
	catalog,
	filters,
	setFilters,
	setDialog,
	...actions
}) {
	const { query, type, view, order } = filters;
	/** @param {Partial<Filters>} part */
	function change(part) {
		setFilters({ ...filters, ...part });
	}
	const results = search(catalog, query, type, order);
	const [showSort, setShowSort] = useState(false);
	return (
		<section className="content">
			<div className="hero">
				<div className="hero-copy">
					<div className="eyebrow">
						<Sparkles size={13} /> RESEARCH INTELLIGENCE
					</div>
					<h1>
						Research, without
						<br />
						<em>the busywork.</em>
					</h1>
					<p>
						Discover papers, understand evidence, compare ideas, and build a
						research trail from one focused workspace.
					</p>
					<div className="hero-actions">
						<button
							type="button"
							className="hero-btn"
							onClick={() => document.getElementById("paper-search")?.focus()}
						>
							<Search size={15} /> Start exploring
						</button>
						<button
							type="button"
							className="ghost-btn"
							onClick={() => setDialog("How it works")}
						>
							<BookOpen size={15} /> How it works
						</button>
					</div>
				</div>
				<div className="hero-visual" aria-hidden="true">
					<div className="visual-ring r1" />
					<div className="visual-ring r2" />
					<div className="visual-ring r3" />
					<div className="visual-core">
						<Sparkles size={25} />
					</div>
					<div className="floating-chip fc1">
						<Network size={13} /> Evidence map
					</div>
					<div className="floating-chip fc2">
						<Quote size={13} /> Source links
					</div>
					<div className="visual-caption">
						<b>Research context</b>
						<span>papers · claims · methods</span>
					</div>
				</div>
			</div>
			<div className="searchbar">
				<Search size={19} />
				<input
					id="paper-search"
					aria-label="Search papers"
					value={query}
					maxLength={300}
					onChange={(e) => change({ query: e.target.value })}
					placeholder="Search papers, authors, DOI or arXiv ID…"
				/>
				{query && (
					<button
						type="button"
						aria-label="Clear search"
						onClick={() => change({ query: "" })}
					>
						<X size={16} />
					</button>
				)}
				<button
					type="button"
					aria-label="Sort options"
					aria-expanded={showSort}
					onClick={() => setShowSort(!showSort)}
				>
					<SlidersHorizontal size={17} />
				</button>
			</div>
			{showSort && (
				<label className="sort">
					Sort by{" "}
					<select
						value={order}
						onChange={(e) => change({ order: e.target.value })}
					>
						<option>Relevance</option>
						<option>Newest</option>
					</select>
				</label>
			)}
			<div className="trending">
				{["AI agents", "Semantic file system", "Operating systems", "RAG"].map(
					(t) => (
						<button
							type="button"
							key={t}
							onClick={() => change({ query: t, type: "All" })}
						>
							{t}
						</button>
					),
				)}
			</div>
			<div className="section-head">
				<div>
					<div className="eyebrow muted-eyebrow">DISCOVER</div>
					<h2>{query ? "Search results" : "Recommended research"}</h2>
					<p aria-live="polite">
						{results.length} {results.length === 1 ? "paper" : "papers"} in this
						workspace
					</p>
				</div>
				<div className="section-controls">
					<div className="segmented">
						{[
							"All",
							"Research",
							"Benchmark",
							"Framework",
							...new Set(ws.imports.map((paper) => paper.type)),
						].map((x) => (
							<button
								type="button"
								className={type === x ? "on" : ""}
								aria-pressed={type === x}
								key={x}
								onClick={() => change({ type: x })}
							>
								{x}
							</button>
						))}
					</div>
					<div className="view-toggle">
						{["grid", "list"].map((x) => (
							<button
								type="button"
								key={x}
								className={view === x ? "on" : ""}
								aria-label={x === "grid" ? "Grid view" : "List view"}
								aria-pressed={view === x}
								onClick={() => change({ view: x })}
							>
								{x === "grid" ? <Grid3X3 size={15} /> : <List size={15} />}
							</button>
						))}
					</div>
				</div>
			</div>
			{results.length ? (
				<div className={view === "grid" ? "paper-grid" : "paper-list"}>
					{results.map((p) => (
						<PaperCard key={p.id} {...{ p, ws, view, ...actions }} />
					))}
				</div>
			) : (
				<Empty
					title="No papers found"
					text="Try another topic or use Import to add a reference."
				/>
			)}
		</section>
	);
}
/** @param {Omit<BrowseProps,"catalog"> & {p:Paper & {score:number|null},view:string}} props */
function PaperCard({
	p,
	ws,
	view,
	compare,
	toggleCompare,
	toggleSave,
	openPaper,
}) {
	const saved = ws.saved.includes(p.id),
		compared = compare.includes(p.id);
	const save = (
		<button
			type="button"
			aria-label={`Bookmark ${p.title}`}
			aria-pressed={saved}
			className={saved ? "icon saved" : "icon"}
			onClick={() => toggleSave(p.id)}
		>
			<Bookmark size={17} fill={saved ? "currentColor" : "none"} />
		</button>
	);
	const compareButton = (
		<button
			type="button"
			aria-label={`Compare ${p.title}`}
			aria-pressed={compared}
			className={compared ? "compare on" : "compare"}
			onClick={() => toggleCompare(p.id)}
		>
			<GitCompare size={16} />
			{view === "grid" && (compared ? "Compared" : "Compare")}
		</button>
	);
	const title = (
		<button type="button" className="paper-link" onClick={() => openPaper(p)}>
			{p.title}
		</button>
	);
	const score = p.score !== null && (
		<span title="Weighted keyword match">
			<span className="score">{p.score}%</span> match
		</span>
	);
	if (view === "list")
		return (
			<article className="list-paper">
				<div className="doc-icon">
					<FileText size={18} />
				</div>
				<div className="list-info">
					<b>{title}</b>
					<span>
						{p.authors} · {p.year ?? "n.d."} {p.venue}
					</span>
					<p>{p.abstract}</p>
				</div>
				<span className="score-pill">{score}</span>
				{save}
				{compareButton}
			</article>
		);
	return (
		<article className={ws.lastRead === p.id ? "paper selected" : "paper"}>
			<div className="paper-top">
				<span className="type">{p.type.toUpperCase()}</span>
				{save}
			</div>
			<div className="paper-meta">
				{p.year ?? "n.d."} {p.venue && ` · ${p.venue}`}
			</div>
			<h3>{title}</h3>
			<p className="authors">{p.authors}</p>
			<p className="abstract">{p.abstract || "No abstract available."}</p>
			<div className="tags">
				{p.tags.map((t) => (
					<span key={t}>{t}</span>
				))}
			</div>
			<div className="paper-foot">
				{score || (
					<span>
						{p.type === "Imported"
							? "Crossref"
							: p.type === "Manual arXiv"
								? "Manual arXiv"
								: "Curated"}
					</span>
				)}
				{compareButton}
			</div>
		</article>
	);
}

/** @param {BrowseProps & {collection:string,update:Update,nav:Navigate,setDialog:(title:string)=>void}} props */
export function LibraryView({
	catalog,
	ws,
	collection,
	update,
	nav,
	setDialog,
	openPaper,
	toggleSave,
}) {
	const group = ws.collections.find((c) => c.name === collection);
	const bookmarks = new Set(ws.saved);
	const saved = catalog.filter((p) => bookmarks.has(p.id));
	const list = group ? saved.filter((p) => group.ids.includes(p.id)) : saved;
	const [organize, setOrganize] = useState("");
	const [archiveOnly, setArchiveOnly] = useState(false);
	/** @param {Blob} blob @param {string} filename */
	function downloadLocal(blob, filename) {
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = url;
		link.download = filename;
		document.body.appendChild(link);
		try {
			link.click();
		} finally {
			link.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		}
	}
	function exportWorkspace() {
		const blob = new Blob([workspaceSnapshot(ws)], {
			type: "application/json",
		});
		setArchiveOnly(blob.size > MAX_BACKUP_BYTES);
		downloadLocal(blob, "openresearch-workspace.json");
	}
	function exportPapers() {
		const blob = new Blob([literatureCsv(list)], {
			type: "text/csv;charset=utf-8",
		});
		downloadLocal(
			blob,
			group ? "openresearch-collection.csv" : "openresearch-library.csv",
		);
	}
	const exportPapersButton = (
		<button
			type="button"
			className="ghost-btn"
			disabled={!list.length}
			onClick={exportPapers}
			title="Download the currently displayed paper metadata without private notes"
		>
			<Download size={16} /> Export papers CSV
		</button>
	);
	function removeGroup() {
		if (
			!window.confirm("Delete this collection? Papers and notes will be kept.")
		)
			return;
		update({ ...ws, collections: ws.collections.filter((c) => c !== group) });
		nav("Library");
	}
	return (
		<section className="content">
			<div className="page-title">
				<div>
					<div className="eyebrow">
						<Library size={13} /> YOUR LIBRARY
					</div>
					<h1>{group?.name || "Saved research"}</h1>
					{group ? (
						<button
							type="button"
							className="text-btn"
							onClick={() => nav("Library")}
						>
							All saved papers
						</button>
					) : (
						<p>Your curated evidence set, ready for deeper reading.</p>
					)}
				</div>
				{group ? (
					<div className="library-actions">
						{exportPapersButton}
						<button type="button" className="header-btn" onClick={removeGroup}>
							<Trash2 size={16} /> Delete collection
						</button>
					</div>
				) : (
					<div className="library-actions">
						{exportPapersButton}
						<button
							type="button"
							className="ghost-btn"
							onClick={exportWorkspace}
							title="Download an unencrypted copy of your papers and notes"
						>
							<Download size={16} /> Export workspace
						</button>
						<button
							type="button"
							className="ghost-btn"
							onClick={() => setDialog("Merge workspace")}
						>
							<Upload size={16} /> Merge workspace
						</button>
						<button
							type="button"
							className="header-btn"
							onClick={() => setDialog("Add collection")}
						>
							<Plus size={16} /> Add collection
						</button>
					</div>
				)}
			</div>
			{!group && archiveOnly && (
				<p className="warning" role="status">
					This full JSON archive is too large to merge (5 MiB limit). Keep it
					private for manual recovery; no records were omitted.
				</p>
			)}
			<div className="library-stats">
				<Stat icon={<BookOpen />} value={list.length} label="Saved papers" />
				<Stat
					icon={<Layers3 />}
					value={ws.collections.length}
					label="Collections"
				/>
				<Stat
					icon={<FileText />}
					value={list.filter((p) => ws.notes[p.id]?.trim()).length}
					label="With notes"
				/>
			</div>
			{list.length ? (
				<div className="list">
					{list.map((p) => (
						<div key={p.id}>
							<div className="list-row">
								<div className="mini-doc">
									<FileText />
								</div>
								<button
									type="button"
									className="row-main"
									onClick={() => openPaper(p)}
								>
									<b>{p.title}</b>
									<span>
										{p.authors} · {p.year ?? "n.d."}
										{p.type === "Manual arXiv" && ` · ${p.venue}`}
									</span>
								</button>
								<button
									type="button"
									className="icon"
									aria-label={`Organize ${p.title}`}
									aria-expanded={organize === p.id}
									onClick={() => setOrganize(organize === p.id ? "" : p.id)}
								>
									<Folder size={17} />
								</button>
								<button
									type="button"
									className="icon"
									aria-label={`Remove bookmark ${p.title}`}
									onClick={() => toggleSave(p.id)}
								>
									<Trash2 size={16} />
								</button>
								<ChevronRight size={17} />
							</div>
							{organize === p.id && (
								<div className="memberships">
									{ws.collections.map((c) => (
										<label key={c.name}>
											<input
												type="checkbox"
												checked={c.ids.includes(p.id)}
												onChange={() => update(toggleMember(ws, c.name, p.id))}
											/>
											{c.name}
										</label>
									))}
									<button
										type="button"
										className="text-btn"
										onClick={() => setDialog("Add collection")}
									>
										Add collection
									</button>
								</div>
							)}
						</div>
					))}
				</div>
			) : (
				<Empty
					title={
						group ? "No papers in this collection" : "Your library is empty"
					}
					text={
						group
							? "Organize papers using the folder button in All saved papers."
							: "Bookmark papers from Discover or import a paper."
					}
				/>
			)}
		</section>
	);
}
/** @param {{icon:React.ReactNode,value:number,label:string}} props */
function Stat({ icon, value, label }) {
	return (
		<div className="stat">
			<div>{icon}</div>
			<b>{value}</b>
			<span>{label}</span>
		</div>
	);
}
/** @param {{title:string,text:string}} props */
export function Empty({ title, text }) {
	return (
		<div className="empty">
			<div className="empty-icon">
				<FileText />
			</div>
			<h2>{title}</h2>
			<p>{text}</p>
		</div>
	);
}
