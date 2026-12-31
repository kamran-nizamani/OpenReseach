/** @import {Paper,Workspace} from "./types" */
import { arxivId, validManualArxiv } from "./arxiv.js";
import { doiFrom } from "./crossref.js";
import { papers } from "./papers.js";

export const storageKey = "openresearch.workspace.v1";
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
/** @returns {Workspace} */
export function initialWorkspace() {
	return {
		saved: ["lsfs", "arena"],
		imports: [],
		notes: {},
		lastRead: "aios",
		collections: [
			{ name: "AI Operating Systems", ids: ["lsfs"] },
			{ name: "RAG & Agents", ids: ["arena"] },
			{ name: "FYP — VICE OS", ids: [] },
		],
	};
}

/** @param {Paper} p */
function validImport(p) {
	return (
		p &&
		typeof p.id === "string" &&
		[p.problem, p.question, p.approach, p.finding].every(
			(x) => x === undefined,
		) &&
		Array.isArray(p.tags) &&
		p.tags.length === 0 &&
		(validManualArxiv(p) ||
			(doiFrom(p.id) === p.id &&
				p.doi === p.id &&
				p.source === `https://doi.org/${p.id}` &&
				p.type === "Imported" &&
				[p.title, p.authors, p.abstract, p.venue].every(
					(x) => typeof x === "string" && x.length <= 8000,
				) &&
				p.title.trim() &&
				(p.year === null || Number.isInteger(p.year)) &&
				(p.citations === null ||
					(typeof p.citations === "number" &&
						Number.isSafeInteger(p.citations) &&
						p.citations >= 0))))
	);
}
/** @param {string[]} ids @param {Set<string>} known */
function validIds(ids, known) {
	return (
		Array.isArray(ids) &&
		new Set(ids).size === ids.length &&
		ids.every((id) => known.has(id))
	);
}
/** @param {string|null} raw @returns {Workspace} */
export function readWorkspace(raw) {
	if (raw === null) return initialWorkspace();
	/** @type {Workspace} */
	const data = JSON.parse(raw);
	if (!Array.isArray(data?.imports) || !data.imports.every(validImport))
		throw new Error("Invalid imports");
	// Curated catalog IDs are local slugs, whereas imported IDs are DOIs.
	// A backup must not create a second identity for the same paper.
	const curatedDois = new Set(papers.map((paper) => paper.doi).filter(Boolean));
	if (data.imports.some((paper) => curatedDois.has(paper.doi)))
		throw new Error("Invalid imports: duplicate DOI of curated paper");
	const all = [...papers, ...data.imports];
	const known = new Set(all.map((p) => p.id));
	const validNotes =
		data.notes &&
		typeof data.notes === "object" &&
		!Array.isArray(data.notes) &&
		Object.entries(data.notes).every(
			([id, note]) => known.has(id) && typeof note === "string",
		);
	if (
		known.size !== all.length ||
		!known.has(data.lastRead) ||
		!validIds(data.saved, known) ||
		!validNotes
	)
		throw new Error("Invalid library");
	const saved = new Set(data.saved);
	if (
		!Array.isArray(data.collections) ||
		!data.collections.every(
			(c) =>
				typeof c?.name === "string" &&
				c.name.trim() &&
				c.name.length <= 60 &&
				validIds(c.ids, saved),
		) ||
		new Set(data.collections.map((c) => c.name.toLowerCase())).size !==
			data.collections.length
	)
		throw new Error("Invalid collections");
	return data;
}

/** @param {Workspace} ws */
export function workspaceSnapshot(ws) {
	const pretty = `${JSON.stringify(ws, null, 2)}\n`;
	// Keep readable exports whenever possible. Whitespace alone must not
	// push an otherwise mergeable snapshot over the UTF-8 byte limit.
	return new TextEncoder().encode(pretty).byteLength <= MAX_BACKUP_BYTES
		? pretty
		: JSON.stringify(ws);
}

/** @param {string[]} ids @param {string} id */
function toggle(ids, id) {
	return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}
/** @param {Workspace} ws @param {string} id */
export function toggleSaved(ws, id) {
	return {
		...ws,
		saved: toggle(ws.saved, id),
		collections: ws.collections.map((c) => ({
			...c,
			ids: c.ids.filter((x) => x !== id),
		})),
	};
}
/** @param {Workspace} ws @param {string} name @param {string} id */
export function toggleMember(ws, name, id) {
	return {
		...ws,
		collections: ws.collections.map((c) =>
			c.name === name ? { ...c, ids: toggle(c.ids, id) } : c,
		),
	};
}
/** @param {Workspace} ws @param {Paper} p */
export function importPaper(ws, p) {
	const imports =
		papers.some((item) => item.id === p.id) ||
		ws.imports.some((item) => item.id === p.id)
			? ws.imports
			: [p, ...ws.imports];
	return {
		...ws,
		imports,
		saved: ws.saved.includes(p.id) ? ws.saved : [...ws.saved, p.id],
		lastRead: p.id,
	};
}
/** @param {Paper} p */
export function citation(p) {
	return [
		`${p.authors} (${p.year ?? "n.d."}).`,
		`${p.title}.`,
		p.venue ? `${p.venue}.` : "",
		p.source,
	]
		.filter(Boolean)
		.join(" ");
}
/** @param {Paper[]} catalog @param {string} query */
export function search(catalog, query, type = "All", order = "Relevance") {
	// A complete DOI or arXiv reference names one exact source identity.
	// Do not fall back to substring matches: v1 is not v10 or latest.
	const arxiv = arxivId(query);
	const doi = doiFrom(query);
	const terms = [
		...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean)),
	];
	const result = [];
	for (const paper of catalog) {
		if (type !== "All" && type !== paper.type) continue;
		if (arxiv || doi) {
			if (arxiv ? arxivId(paper.source) === arxiv : doiFrom(paper.doi) === doi)
				result.push({ ...paper, score: 100 });
			continue;
		}
		const primary = [paper.title, paper.authors, paper.tags?.join(" ")]
			.join(" ")
			.toLowerCase();
		const rest = [
			paper.venue,
			paper.year,
			paper.abstract,
			paper.doi,
			paper.type === "Manual arXiv" ? paper.id : "",
			paper.type,
			paper.question,
		]
			.join(" ")
			.toLowerCase();
		/** @type {number[]} */
		const weights = terms.map((term) =>
			primary.includes(term) ? 2 : rest.includes(term) ? 1 : 0,
		);
		if (weights.includes(0)) continue;
		const score = terms.length
			? Math.round(
					(100 * weights.reduce((a, b) => a + b, 0)) / (2 * terms.length),
				)
			: null;
		result.push({ ...paper, score });
	}
	return result.sort((a, b) =>
		order === "Newest"
			? (b.year ?? 0) - (a.year ?? 0)
			: (b.score ?? 0) - (a.score ?? 0),
	);
}

/** Inspect object member names after JSON.parse has established valid syntax.
 * Only decode keys (including escaped equivalents), not string values.
 * @param {string} raw
 */
function rejectDuplicateBackupKeys(raw) {
	/** @type {(Set<string>|null)[]} */
	const stack = [];
	let stringStart = 0;
	let stringEnd = 0;
	for (let i = 0; i < raw.length; i++) {
		switch (raw[i]) {
			case '"':
				stringStart = i;
				for (i++; raw[i] !== '"'; i++) {
					if (raw[i] === "\\") i++;
				}
				stringEnd = i + 1;
				break;
			case "{":
				stack.push(new Set());
				break;
			case "[":
				stack.push(null);
				break;
			case "}":
			case "]":
				stack.pop();
				break;
			case ":": {
				const keys = stack.at(-1);
				// Valid JSON guarantees this string is an object key.
				const key = JSON.parse(raw.slice(stringStart, stringEnd));
				if (keys?.has(key))
					throw new Error(
						"Duplicate JSON field in workspace backup. Keep the original file.",
					);
				keys?.add(key);
				break;
			}
		}
	}
}

/** Validate an explicitly selected local JSON backup before previewing it.
 * @param {string} raw @returns {Workspace}
 */
export function readBackup(raw) {
	if (
		raw.length > MAX_BACKUP_BYTES ||
		new TextEncoder().encode(raw).byteLength > MAX_BACKUP_BYTES
	)
		throw new Error("Workspace backup is larger than 5 MiB.");
	let ws;
	try {
		ws = readWorkspace(raw);
	} catch {
		throw new Error("Invalid OpenResearch workspace backup.");
	}
	// JSON.parse silently overwrites repeated object members. Reject ambiguous
	// backups before previewing or merging, without changing legacy reads.
	rejectDuplicateBackupKeys(raw);
	// Strict UTF-8 decoding alone cannot detect JSON-escaped lone surrogates.
	// Check text that a merge would retain; do not lock legacy local snapshots
	// or silently substitute replacement characters in imported metadata.
	const text = [
		...ws.imports.flatMap((p) => [p.title, p.authors, p.venue, p.abstract]),
		...Object.values(ws.notes),
		...ws.collections.map((c) => c.name),
	];
	if (text.some((value) => /[\p{Cs}]/u.test(value)))
		throw new Error(
			"Invalid Unicode in workspace backup. Keep the original file.",
		);
	return ws;
}

/** Decode a local backup without silently replacing corrupt bytes in notes.
 * @param {ArrayBuffer|Uint8Array} bytes @returns {Workspace}
 */
export function readBackupBytes(bytes) {
	if (bytes.byteLength > MAX_BACKUP_BYTES)
		throw new Error("Workspace backup is larger than 5 MiB.");
	let raw;
	try {
		raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		throw new Error(
			"Invalid UTF-8 in workspace backup. Keep the original file.",
		);
	}
	return readBackup(raw);
}

/** Merge only missing data. Current notes, paper metadata and reading position
 * are never replaced by a backup. Both workspaces must already be validated.
 * @param {Workspace} current @param {Workspace} incoming
 */
export function mergeWorkspace(current, incoming) {
	const saved = [...new Set([...current.saved, ...incoming.saved])];
	const imported = new Set(current.imports.map((p) => p.id));
	const additions = incoming.imports
		.filter((p) => !imported.has(p.id))
		.map((p) => ({
			id: p.id,
			doi: p.doi,
			source: p.source,
			title: p.title,
			authors: p.authors,
			year: p.year,
			venue: p.venue,
			abstract: p.abstract,
			citations: p.citations,
			type: p.type,
			tags: [],
		}));
	const notes = { ...current.notes };
	let addedNotes = 0,
		noteConflicts = 0;
	for (const [id, note] of Object.entries(incoming.notes)) {
		if (!Object.hasOwn(notes, id)) {
			notes[id] = note;
			addedNotes++;
		} else if (notes[id] !== note) noteConflicts++;
	}
	const collections = current.collections.map((c) => ({
		name: c.name,
		ids: [...c.ids],
	}));
	const names = new Map(collections.map((c) => [c.name.toLowerCase(), c]));
	let addedCollections = 0,
		addedMemberships = 0;
	for (const c of incoming.collections) {
		const key = c.name.toLowerCase();
		const existing = names.get(key);
		if (existing) {
			const ids = [...new Set([...existing.ids, ...c.ids])];
			addedMemberships += ids.length - existing.ids.length;
			existing.ids = ids;
		} else {
			const added = { name: c.name, ids: [...c.ids] };
			collections.push(added);
			names.set(key, added);
			addedCollections++;
			addedMemberships += added.ids.length;
		}
	}
	/** @type {Workspace} */
	const ws = {
		saved,
		imports: [...current.imports, ...additions],
		notes,
		collections,
		lastRead: current.lastRead,
	};
	return {
		ws,
		summary: {
			addedBookmarks: saved.length - current.saved.length,
			addedImports: additions.length,
			addedNotes,
			noteConflicts,
			addedCollections,
			addedMemberships,
		},
	};
}
