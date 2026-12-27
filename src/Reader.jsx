/** @import {Paper,BrowseProps,Update,Navigate,OpenPaper,Toggle} from "./types" */
import { useState } from "react";
import {
	ArrowLeft,
	Bookmark,
	Share2,
	Quote,
	ArrowUpRight,
	Sparkles,
	GitCompare,
	X,
} from "lucide-react";
import { citation } from "./workspace.js";
import { Empty } from "./Browse.jsx";

/** @param {BrowseProps & {p:Paper,update:Update,error:string,notify:(message:string)=>void,back:()=>void}} props */
export function Reader({
	p,
	ws,
	update,
	error,
	notify,
	toggleSave,
	openPaper,
	catalog,
	back,
}) {
	const saved = ws.saved.includes(p.id),
		notes = ws.notes[p.id] ?? "";
	const [manual, setManual] = useState(
		/** @type {{id:string,text:string}|null} */ (null),
	);
	const related = catalog.filter(
		(other) =>
			p.id !== other.id && other.tags.some((tag) => p.tags.includes(tag)),
	);
	/** @param {string} text @param {string} success */
	async function copy(text, success) {
		try {
			await navigator.clipboard.writeText(text);
			setManual(null);
			notify(success);
		} catch {
			notify("");
			setManual({ id: p.id, text });
		}
	}
	return (
		<section className="content reader">
			<button type="button" className="back-btn" onClick={back}>
				<ArrowLeft size={14} /> Research library
			</button>
			<div className="reader-head">
				<div>
					<div className="reader-labels">
						<span className="type">{p.type.toUpperCase()}</span>
						<a
							className="verified"
							href={p.source}
							target="_blank"
							rel="noreferrer"
						>
							View source <ArrowUpRight size={13} />
						</a>
					</div>
					<h1>{p.title}</h1>
					<p>
						{p.authors} · {p.year ?? "n.d."} {p.venue}
					</p>
				</div>
				<div className="actions">
					<button
						type="button"
						className="header-btn"
						aria-pressed={saved}
						onClick={() => toggleSave(p.id)}
					>
						<Bookmark size={16} fill={saved ? "currentColor" : "none"} />
						{saved ? "Saved" : "Save"}
					</button>
					<button
						type="button"
						className="header-btn"
						onClick={() => copy(citation(p), "Citation copied")}
					>
						<Quote size={16} /> Cite
					</button>
					<button
						type="button"
						aria-label="Share source"
						className="icon large"
						onClick={() => copy(p.source, "Source link copied")}
					>
						<Share2 size={17} />
					</button>
				</div>
			</div>
			{manual?.id === p.id && (
				<label className="manual">
					Clipboard unavailable. Copy this text manually.
					<textarea
						readOnly
						value={manual.text}
						onFocus={(e) => e.target.select()}
					/>
				</label>
			)}
			<div className="reader-layout">
				<article className="paper-body">
					<div className="ai-summary">
						<div className="ai-badge">
							<Sparkles size={16} />
						</div>
						<div>
							<div className="summary-title">
								<b>
									{p.type === "Manual arXiv"
										? "Reference"
										: p.doi === p.id
											? "Abstract"
											: "Research brief"}
								</b>
								<span>
									{p.type === "Manual arXiv"
										? "Manually entered metadata"
										: p.doi === p.id
											? "Crossref metadata"
											: "Curated summary"}
								</span>
							</div>
							<p>
								{p.abstract ||
									(p.type === "Manual arXiv"
										? "No abstract was imported. Check the linked arXiv paper."
										: "Crossref has no abstract for this paper. Check the linked publication.")}
							</p>
							<div className="brief-stats">
								{p.citations != null && (
									<span>
										Crossref citations <b>{p.citations}</b>
									</span>
								)}
								{p.year && (
									<span>
										Published <b>{p.year}</b>
									</span>
								)}
							</div>
						</div>
					</div>
					{p.problem && (
						<div className="reader-section">
							<div className="section-number">01</div>
							<div>
								<h2>Research signals</h2>
								<div className="signals">
									<div>
										<span>PROBLEM</span>
										<p>{p.problem}</p>
									</div>
									<div>
										<span>APPROACH</span>
										<p>{p.approach}</p>
									</div>
									<div>
										<span>OPEN QUESTION</span>
										<p>{p.question}</p>
									</div>
								</div>
							</div>
						</div>
					)}
					<div className="reader-section">
						<div className="section-number">{p.problem ? "02" : "01"}</div>
						<div>
							<h2>Evidence map</h2>
							<div className="evidence">
								<a
									className="node main"
									href={p.source}
									target="_blank"
									rel="noreferrer"
								>
									{p.venue || "Source"} ↗
								</a>
								{p.finding && <p>{p.finding}</p>}
								{p.doi && <span>DOI {p.doi}</span>}
								{related.length > 0 && (
									<>
										<b>Related by topic</b>
										{related.map((other) => (
											<button
												type="button"
												className="node"
												key={other.id}
												onClick={() => openPaper(other)}
											>
												{other.title}
											</button>
										))}
									</>
								)}
							</div>
						</div>
					</div>
				</article>
				<aside className="notes">
					<div className="notes-head">
						<div>
							<b>Research notes</b>
							<span>This browser</span>
						</div>
						<span className="autosave">
							{error ? "Unsaved" : notes ? "Saved locally" : "Local only"}
						</span>
					</div>
					<textarea
						aria-label="Research notes"
						value={notes}
						onChange={(e) =>
							update({ ...ws, notes: { ...ws.notes, [p.id]: e.target.value } })
						}
						placeholder="Write a note, hypothesis, or follow-up question…"
					/>
					<div className="note-suggest">
						<Sparkles size={14} />
						<span>
							{p.question ||
								"Which claim can you check against the original paper?"}
						</span>
					</div>
				</aside>
			</div>
		</section>
	);
}
/** @type {Array<[string,keyof Paper]>} */
const dimensions = [
	["Year", "year"],
	["Venue", "venue"],
	["Authors", "authors"],
	["Crossref citations", "citations"],
	["Focus", "tags"],
	["Summary or abstract", "abstract"],
	["Approach", "approach"],
	["Evidence", "finding"],
	["Open question", "question"],
];
/** @param {{papers:Paper[],openPaper:OpenPaper,toggleCompare:Toggle,nav:Navigate}} props */
export function Compare({ papers, openPaper, toggleCompare, nav }) {
	return (
		<section className="content">
			<div className="page-title">
				<div>
					<div className="eyebrow">
						<GitCompare size={13} /> EVIDENCE MATRIX
					</div>
					<h1>Compare research</h1>
					<p>Put papers side by side to compare methods, evidence and gaps.</p>
				</div>
				<button
					type="button"
					className="header-btn"
					onClick={() => nav("Discover")}
				>
					Discover papers
				</button>
			</div>
			{papers.length > 0 && (
				<div className="matrix">
					<table aria-label="Paper comparison">
						<thead>
							<tr>
								<th>Dimension</th>
								{papers.map((p) => (
									<th key={p.id}>
										<button
											type="button"
											className="paper-link"
											onClick={() => openPaper(p)}
										>
											{p.title}
										</button>
										<button
											type="button"
											aria-label={`Remove ${p.title}`}
											className="icon"
											onClick={() => toggleCompare(p.id)}
										>
											<X size={16} />
										</button>
									</th>
								))}
							</tr>
						</thead>
						{papers.length >= 2 && (
							<tbody>
								{dimensions.map(([label, key]) => (
									<tr key={key}>
										<th scope="row">{label}</th>
										{papers.map((p) => (
											<td key={p.id}>
												{key === "tags"
													? p.tags.join(" · ") || "—"
													: p[key] === 0
														? 0
														: p[key] || "—"}
											</td>
										))}
									</tr>
								))}
							</tbody>
						)}
					</table>
				</div>
			)}
			{papers.length < 2 && (
				<Empty
					title="Select at least two papers"
					text="Use Compare on paper cards to build a comparison set."
				/>
			)}
		</section>
	);
}
