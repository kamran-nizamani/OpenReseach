import assert from "node:assert/strict";
import test from "node:test";
import { papers } from "../src/papers.js";
import {
	search,
	citation,
	toggleSaved,
	importPaper,
	readWorkspace,
	initialWorkspace,
	toggleMember,
	workspaceSnapshot,
	readBackup,
	readBackupBytes,
	mergeWorkspace,
	MAX_BACKUP_BYTES,
} from "../src/workspace.js";
import { doiFrom, fromCrossref, lookup } from "../src/crossref.js";
import { arxivId, manualArxiv } from "../src/arxiv.js";

const entry = {
	DOI: "10.1234/Example.1",
	title: ["Research tools"],
	author: [{ given: "Ann", family: "Lee" }],
	published: { "date-parts": [[2023]] },
	"container-title": ["Tools"],
	"is-referenced-by-count": 0,
};

test("search joins fields, ranks title matches and includes every type", () => {
	assert.equal(search(papers, "  LEWIS   2020  ")[0].id, "rag");
	assert.equal(search(papers, "RAGAs", "Framework")[0].id, "ragas");
	assert.equal(search(papers, "RAG", "Benchmark").length, 0);
	assert.equal(search(papers, "impossible phrase").length, 0);
	assert.deepEqual(
		search(papers, " ").map((p) => p.id),
		papers.map((p) => p.id),
	);
	assert.equal(
		search(
			[{ title: "Else", abstract: "tools" }, { title: "Tools" }],
			"tools",
		)[0].title,
		"Tools",
	);
});
test("seed papers have distinct research questions and links", () => {
	assert.equal(papers.length, 6);
	assert.equal(new Set(papers.map((p) => p.question)).size, 6);
	for (const p of papers) assert.match(p.source, /^https:\/\//);
	assert.match(
		citation(papers.find((p) => p.id === "rag")),
		/Patrick Lewis.*2020.*Retrieval-Augmented.*NeurIPS.*https:/,
	);
});
test("removing a bookmark detaches collection memberships but keeps its note", () => {
	let ws = initialWorkspace();
	ws.notes.aios = "remember";
	ws = toggleSaved(ws, "aios");
	ws = toggleMember(ws, ws.collections[0].name, "aios");
	assert.ok(ws.collections[0].ids.includes("aios"));
	ws = toggleSaved(ws, "aios");
	assert.ok(!ws.saved.includes("aios"));
	assert.ok(!ws.collections[0].ids.includes("aios"));
	assert.equal(ws.notes.aios, "remember");
	assert.deepEqual(readWorkspace(JSON.stringify(ws)), ws);
});
test("storage rejects malformed records and unsuitable imported links", () => {
	assert.throws(() => readWorkspace("{"));
	assert.throws(() => readWorkspace('{"notes":{}}'));
	const ws = initialWorkspace();
	for (const patch of [
		{ saved: ["missing"] },
		{ notes: { aios: 23 } },
		{ imports: [{ source: "javascript:alert(1)" }] },
		{ collections: [null] },
	]) {
		assert.throws(() => readWorkspace(JSON.stringify({ ...ws, ...patch })));
	}
});
test("normalize DOI URLs, reject unrelated URLs and invalid identifiers", () => {
	for (const id of [
		" https://doi.org/10.1234/Example.1 ",
		"doi:10.1234/example.1",
		"10.1234/EXAMPLE.1",
	])
		assert.equal(doiFrom(id), "10.1234/example.1");
	for (const id of [
		"https://example.org/10.1234/x",
		"10.1234/",
		"10.1234/a b",
		"",
		"10.1234/../x",
	])
		assert.equal(doiFrom(id), null);
});
test("malformed DOI code points cannot alias different browser links", async (t) => {
	const malformed = [
		"10.1234/sample\u0000",
		"10.1234/a\u0001b",
		"10.1234/a\ud800",
		"10.1234/a\udc00",
	];
	const mock = t.mock.method(globalThis, "fetch", async () =>
		Response.json({ message: entry }),
	);
	for (const doi of malformed) {
		assert.equal(doiFrom(doi), null);
		assert.equal(fromCrossref({ ...entry, DOI: doi }), null);
		await assert.rejects(lookup(doi), /enter a DOI/i);
		const ws = initialWorkspace();
		const paper = {
			...fromCrossref(entry),
			id: doi,
			doi,
			source: `https://doi.org/${doi}`,
		};
		assert.throws(
			() => readBackup(workspaceSnapshot(importPaper(ws, paper))),
			/invalid/i,
		);
	}
	assert.equal(mock.mock.callCount(), 0);
	assert.equal(doiFrom("10.1234/研究😀"), "10.1234/研究😀");
	assert.equal(
		fromCrossref({ ...entry, DOI: "10.1234/研究😀" }).doi,
		"10.1234/研究😀",
	);
});

test("DOI normalization cannot expand a valid-sized import beyond the workspace limit", async (t) => {
	// U+0130 expands to two UTF-16 code units when lowercased.
	const boundary = `10.1234/${"a".repeat(290)}İ`;
	const overflow = `10.1234/${"a".repeat(291)}İ`;
	assert.equal(boundary.length, 299);
	assert.equal(overflow.length, 300);
	assert.equal(boundary.toLowerCase().length, 300);
	assert.equal(overflow.toLowerCase().length, 301);
	const normalized = doiFrom(boundary);
	assert.equal(normalized, boundary.toLowerCase());
	assert.equal(doiFrom(normalized), normalized);
	const paper = fromCrossref({ ...entry, DOI: boundary });
	const ws = importPaper(initialWorkspace(), paper);
	ws.notes[paper.id] = "Boundary note";
	assert.deepEqual(readBackup(workspaceSnapshot(ws)), ws);
	assert.equal(doiFrom(overflow), null);
	assert.equal(fromCrossref({ ...entry, DOI: overflow }), null);
	const mock = t.mock.method(globalThis, "fetch", async () =>
		Response.json({
			message: {
				items: [
					{ ...entry, DOI: overflow },
					{ ...entry, DOI: boundary },
				],
			},
		}),
	);
	await assert.rejects(lookup(overflow), /enter a DOI/i);
	assert.equal(mock.mock.callCount(), 0);
	assert.deepEqual(await lookup("research tools"), [paper]);
});

test("import normalizes metadata, preserves zero counts and deduplicates by DOI", () => {
	const p = fromCrossref(entry);
	assert.equal(p.source, "https://doi.org/10.1234/example.1");
	assert.equal(p.citations, 0);
	assert.match(citation(p), /Ann Lee.*2023.*Research tools.*Tools/);
	let ws = importPaper(initialWorkspace(), p);
	ws = toggleSaved(ws, p.id);
	ws = importPaper(ws, p);
	assert.equal(ws.imports.length, 1);
	assert.equal(ws.saved.filter((id) => id === p.id).length, 1);
	assert.deepEqual(readWorkspace(JSON.stringify(ws)), ws);
	assert.throws(() =>
		readWorkspace(
			JSON.stringify({
				...ws,
				imports: [{ ...p, source: "javascript:alert(1)" }],
			}),
		),
	);
	assert.equal(fromCrossref({ DOI: "10.1234/a" }), null);
	assert.equal(fromCrossref({ ...entry, DOI: "javascript:alert(1)" }), null);
	assert.equal(
		fromCrossref({ ...entry, abstract: "<jats:p>Details</jats:p>" }).abstract,
		"Details",
	);
});
test("the same published DOI reuses the curated record", () => {
	const ws = importPaper(
		initialWorkspace(),
		fromCrossref({ ...entry, DOI: "10.18653/v1/2024.eacl-demo.16" }),
	);
	assert.equal(ws.imports.length, 0);
	assert.ok(ws.saved.includes("ragas"));
});
test("workspace backup cannot create a duplicate curated paper by DOI", () => {
	const doi = "10.18653/v1/2024.eacl-demo.16";
	const curated = papers.find((paper) => paper.doi === doi);
	assert.ok(curated);
	const duplicate = {
		...fromCrossref(entry),
		id: doi,
		doi,
		source: `https://doi.org/${doi}`,
	};
	const incoming = importPaper(initialWorkspace(), duplicate);
	incoming.notes[doi] = "Conflicting copy of the same curated paper";
	assert.throws(() => readBackup(workspaceSnapshot(incoming)), /invalid/i);
	assert.throws(
		() => readWorkspace(workspaceSnapshot(incoming)),
		/duplicate DOI/i,
	);
	const valid = importPaper(initialWorkspace(), curated);
	valid.notes[curated.id] = "Original curated paper note";
	assert.deepEqual(readBackup(workspaceSnapshot(valid)), valid);
});
test("Crossref handles missing records, rate limits and malformed data", async (t) => {
	const mock = t.mock.method(
		globalThis,
		"fetch",
		async () => new Response(null, { status: 404 }),
	);
	await assert.rejects(lookup(entry.DOI), /not found/i);
	mock.mock.mockImplementation(async () => new Response(null, { status: 429 }));
	await assert.rejects(lookup("tools"), /busy|limit/i);
	mock.mock.mockImplementation(async () => Response.json({ message: {} }));
	await assert.rejects(lookup("tools"), /invalid|unexpected/i);
	mock.mock.mockImplementation(async () =>
		Response.json({ message: { items: [null, entry, entry] } }),
	);
	const result = await lookup("tools");
	assert.equal(result.length, 1);
	assert.equal(result[0].title, "Research tools");
});

test("Crossref caps payloads and refuses a mismatched DOI or invalid JSON", async (t) => {
	const mock = t.mock.method(
		globalThis,
		"fetch",
		async () => new Response("x".repeat(2097153)),
	);
	await assert.rejects(lookup("research"), /too large/i);
	mock.mock.mockImplementation(async () => Response.json({ message: entry }));
	await assert.rejects(lookup("10.1234/different"), /invalid paper/i);
	mock.mock.mockImplementation(async () => new Response("not json"));
	await assert.rejects(lookup("research"), /invalid response/i);
});
test("Crossref rejects duplicate JSON members before selecting metadata", async (t) => {
	const raw = JSON.stringify({ message: entry });
	const conflicts = [
		raw.replace('"message":', '"message":{},"message":'),
		raw.replace('"DOI":', '"DOI":"10.1234/other","\\u0044OI":'),
		raw.replace('"title":', '"title":["Wrong title"],"title":'),
		raw.replace('"family":', '"family":"Wrong author","family":'),
	];
	const mock = t.mock.method(
		globalThis,
		"fetch",
		async () => new Response(raw),
	);
	for (const conflict of conflicts) {
		assert.notEqual(conflict, raw);
		mock.mock.mockImplementation(async () => new Response(conflict));
		await assert.rejects(lookup(entry.DOI), /duplicate JSON field.*Crossref/i);
	}
	// Equal member names in different objects and JSON-like text are valid.
	const quoted = { ...entry, title: ['Title with {"DOI":"not a key"}'] };
	mock.mock.mockImplementation(
		async () =>
			new Response(
				JSON.stringify({
					message: { items: [quoted, { ...entry, DOI: "10.1234/other" }] },
				}),
			),
	);
	assert.equal((await lookup("research"))[0].title, quoted.title[0]);
	assert.equal((await lookup("research")).length, 2);
});

test("cancelling an import cancels the provider request", async (t) => {
	const controller = new AbortController();
	t.mock.method(
		globalThis,
		"fetch",
		(_url, options) =>
			new Promise((_, reject) =>
				options.signal.addEventListener("abort", () =>
					reject(options.signal.reason),
				),
			),
	);
	const request = lookup("research", controller.signal);
	controller.abort();
	await assert.rejects(request, { name: "AbortError" });
});

test("workspace snapshot preserves imports, notes, and collection membership", () => {
	const ws = importPaper(initialWorkspace(), fromCrossref(entry));
	ws.notes.aios = "Unbookmarked paper note";
	ws.notes[entry.DOI.toLowerCase()] = "Imported paper note";
	ws.collections[0].ids.push(entry.DOI.toLowerCase());
	const snapshot = workspaceSnapshot(ws);
	assert.deepEqual(readWorkspace(snapshot), ws);
	assert.equal(JSON.parse(snapshot).notes.aios, "Unbookmarked paper note");
});

test("backup merge never overwrites current notes, imported metadata or reading position", () => {
	const paper = fromCrossref(entry);
	const current = importPaper(initialWorkspace(), paper);
	current.notes.aios = "current note";
	current.notes.lsfs = "";
	current.lastRead = "lsfs";
	const incoming = importPaper(initialWorkspace(), {
		...paper,
		title: "older metadata",
	});
	incoming.saved.push("rag");
	incoming.notes.aios = "older note";
	incoming.notes.lsfs = "older nonempty";
	incoming.notes.rag = "recovered note";
	incoming.collections = [
		{ name: "rag & agents", ids: ["rag", "arena"] },
		{ name: "Recovered", ids: ["rag"] },
	];
	incoming.lastRead = "rag";
	const before = structuredClone(current);
	const backup = readBackup(workspaceSnapshot(incoming));
	const { ws, summary } = mergeWorkspace(current, backup);
	assert.deepEqual(current, before);
	assert.equal(ws.notes.aios, "current note");
	assert.equal(ws.notes.lsfs, "");
	assert.equal(ws.notes.rag, "recovered note");
	assert.equal(ws.imports[0].title, paper.title);
	assert.equal(ws.lastRead, "lsfs");
	assert.deepEqual(ws.collections.find((c) => c.name === "RAG & Agents").ids, [
		"arena",
		"rag",
	]);
	assert.deepEqual(summary, {
		addedBookmarks: 1,
		addedImports: 0,
		addedNotes: 1,
		noteConflicts: 2,
		addedCollections: 1,
		addedMemberships: 2,
	});
	assert.deepEqual(readWorkspace(workspaceSnapshot(ws)), ws);
	assert.deepEqual(mergeWorkspace(ws, backup).ws, ws);
});

test("backup imports deduplicate and accept only validated bounded snapshots", () => {
	const current = initialWorkspace();
	const incoming = importPaper(initialWorkspace(), fromCrossref(entry));
	incoming.notes[incoming.lastRead] = "note for imported paper";
	incoming.imports[0].extra = "not part of a paper";
	const { ws, summary } = mergeWorkspace(
		current,
		readBackup(workspaceSnapshot(incoming)),
	);
	assert.equal(summary.addedImports, 1);
	assert.equal(ws.imports[0].extra, undefined);
	assert.equal(ws.notes[incoming.lastRead], "note for imported paper");
	assert.deepEqual(readWorkspace(workspaceSnapshot(ws)), ws);
	assert.throws(() => readBackup("{"), /invalid/i);
	assert.throws(
		() => readBackup(JSON.stringify({ ...incoming, saved: ["unknown"] })),
		/invalid/i,
	);
	assert.throws(() => readBackup("x".repeat(MAX_BACKUP_BYTES + 1)), /larger/i);
});

test("binary backup decoding preserves UTF-8 and rejects malformed byte sequences", () => {
	const ws = initialWorkspace();
	ws.notes.rag = "سنڌي اردو 中文 �";
	const raw = workspaceSnapshot(ws);
	const encoded = Buffer.from(raw);
	assert.deepEqual(readBackupBytes(encoded), ws);
	assert.deepEqual(
		readBackupBytes(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), encoded])),
		ws,
	);
	const [prefix, suffix] = raw.split(ws.notes.rag);
	for (const malformed of [
		[0xc3, 0x28],
		[0xed, 0xa0, 0x80],
		[0xff],
		[0xe2, 0x82],
	]) {
		const bad = Buffer.concat([
			Buffer.from(prefix),
			Buffer.from(malformed),
			Buffer.from(suffix),
		]);
		assert.throws(() => readBackupBytes(bad), /Invalid UTF-8/);
	}
	assert.throws(
		() => readBackupBytes(new Uint8Array(MAX_BACKUP_BYTES + 1)),
		/larger than 5 MiB/,
	);
	assert.throws(
		() => readBackupBytes(Buffer.from("{")),
		/Invalid OpenResearch/,
	);
});

test("large snapshots omit formatting only when it would exceed the merge limit", () => {
	const ws = initialWorkspace();
	ws.notes.rag = "";
	const baseBytes = Buffer.byteLength(JSON.stringify(ws));
	const available = MAX_BACKUP_BYTES - baseBytes;
	ws.notes.rag =
		"研".repeat(Math.floor(available / 3)) + "x".repeat(available % 3);
	assert.ok(Buffer.byteLength(JSON.stringify(ws, null, 2)) > MAX_BACKUP_BYTES);
	const snapshot = workspaceSnapshot(ws);
	assert.equal(Buffer.byteLength(snapshot), MAX_BACKUP_BYTES);
	assert.deepEqual(readBackup(snapshot), ws);
	ws.notes.rag += "x";
	const archive = workspaceSnapshot(ws);
	assert.ok(Buffer.byteLength(archive) > MAX_BACKUP_BYTES);
	assert.deepEqual(readWorkspace(archive), ws);
	assert.throws(() => readBackup(archive), /larger than 5 MiB/);
});

test("Crossref rejects damaged UTF-8 but preserves valid multilingual metadata", async (t) => {
	const body = JSON.stringify({
		message: { ...entry, title: ["研究 � café"] },
	});
	const bytes = new TextEncoder().encode(body);
	const offset = bytes.indexOf(0xef);
	assert.ok(offset > 0);
	const damaged = bytes.slice();
	damaged[offset + 1] = 0x20;
	const mock = t.mock.method(
		globalThis,
		"fetch",
		async () => new Response(damaged),
	);
	await assert.rejects(lookup(entry.DOI), /invalid UTF-8/i);
	mock.mock.mockImplementation(
		async () => new Response(bytes.slice(0, offset + 1)),
	);
	await assert.rejects(lookup(entry.DOI), /invalid UTF-8/i);
	mock.mock.mockImplementation(
		async () =>
			new Response(
				new ReadableStream({
					start(controller) {
						controller.enqueue(bytes.slice(0, offset + 1));
						controller.enqueue(bytes.slice(offset + 1));
						controller.close();
					},
				}),
			),
	);
	assert.equal((await lookup(entry.DOI))[0].title, "研究 � café");
});

test("literature CSV preserves metadata and defends against spreadsheet formula prefixes", async () => {
	const { literatureCsv } = await import("../src/literature-csv.js");
	const paper = {
		id: "10.1234/demo",
		title: '  =1+2, "研究"',
		authors: "Author A, Author B",
		year: null,
		venue: "Line 1\nLine 2",
		doi: "10.1234/demo",
		source: "https://doi.org/10.1234/demo",
		type: "Imported",
		citations: 0,
		abstract: "private abstract",
		tags: [],
	};
	const header =
		'\uFEFF"Title","Authors","Year","Venue","DOI","Source URL","Type","Recorded citations"\r\n';
	assert.equal(literatureCsv([]), header);
	assert.equal(
		literatureCsv([paper]),
		header +
			'"\'  =1+2, ""研究""","Author A, Author B","","Line 1\nLine 2","10.1234/demo","https://doi.org/10.1234/demo","Imported","0"\r\n',
	);
	for (const value of [
		"=1+2",
		"+3",
		"-4",
		"@x",
		"\ttext",
		"  \ttext",
		"\rtext",
		"\ntext",
		" ＝2",
		"＋a",
		"－b",
		"＠c",
		"\u0000=1",
	]) {
		assert.ok(
			literatureCsv([{ ...paper, title: value }]).startsWith(
				header + "\"'" + value + '"',
			),
		);
	}
	assert.equal(paper.title, '  =1+2, "研究"');
});

test("manual modern arXiv identifiers normalize exact versions without spoofing", () => {
	for (const value of [
		"2609.28586v2",
		"arXiv:2609.28586v2",
		"https://arxiv.org/abs/2609.28586v2",
		"https://arxiv.org/pdf/2609.28586v2.pdf",
	])
		assert.equal(arxivId(value), "2609.28586v2");
	for (const value of [
		"https://arxiv.org.evil/abs/2609.28586v2",
		"https://arxiv.org/abs/2609.28586v2?x=1",
		"https://arxiv.org/abs/2609.28586v2.pdf",
		"https://arxiv.org/pdf/../2609.28586v2",
		"https://arxiv.org@evil/abs/2609.28586v2",
		"2600.28586",
		"2613.28586",
		"2609.28586v0",
		"2609.28586v01",
		"2609.28586v 1",
		"2609.28586\u0000",
	])
		assert.equal(arxivId(value), null, value);
	assert.throws(() => manualArxiv("2609.28586v2", "", "", ""));
	assert.throws(() => manualArxiv("2609.28586v2", "Fixture", "", "26"));
	assert.equal(
		manualArxiv("2403.16971", "Do not duplicate", "", "").id,
		"aios",
	);
});

test("manual arXiv versions and DOI records roundtrip and merge without replacing existing notes", () => {
	const first = manualArxiv("2609.28586v1", "First", "A. Example", "2026");
	const second = manualArxiv("2609.28586v2", "Second", "", "");
	const latest = manualArxiv("2609.28586", "Latest", "", "");
	let ws = importPaper(initialWorkspace(), first);
	ws.notes[first.id] = "Existing note";
	ws = importPaper(
		ws,
		manualArxiv("https://arxiv.org/pdf/2609.28586v1.pdf", "Changed", "", ""),
	);
	assert.equal(ws.imports.length, 1);
	assert.equal(ws.imports[0].title, "First");
	const incoming = importPaper(
		importPaper(importPaper(initialWorkspace(), second), latest),
		fromCrossref(entry),
	);
	const result = mergeWorkspace(ws, readBackup(workspaceSnapshot(incoming))).ws;
	assert.equal(result.imports.length, 4);
	assert.equal(result.notes[first.id], "Existing note");
	const saved = readBackup(workspaceSnapshot(result));
	assert.equal(
		saved.imports.find((p) => p.id === second.id).source,
		"https://arxiv.org/abs/2609.28586v2",
	);
	assert.deepEqual(
		search(result.imports, "2609.28586v2").map((p) => p.id),
		[second.id],
	);
	assert.match(citation(second), /2609\.28586v2$/);
	assert.match(citation(latest), /latest, not pinned/);
	for (const patch of [
		{ source: "https://arxiv.org/abs/2609.28586v1" },
		{ venue: "arXiv (latest, not pinned)" },
		{ doi: "10.1234/fake" },
		{ citations: 1 },
		{ abstract: "invented" },
		{ year: 0 },
		{ finding: "invented" },
	]) {
		assert.throws(
			() =>
				readBackup(
					JSON.stringify({
						...incoming,
						imports: incoming.imports.map((p) =>
							p.id === second.id ? { ...p, ...patch } : p,
						),
					}),
				),
			/Invalid OpenResearch/,
		);
	}
	const curatedDuplicate = {
		...latest,
		id: "arxiv:2403.16971",
		source: "https://arxiv.org/abs/2403.16971",
	};
	assert.throws(() =>
		readBackup(
			JSON.stringify(importPaper(initialWorkspace(), curatedDuplicate)),
		),
	);
});

test("legacy arXiv identities preserve archive, version and existing notes", () => {
	for (const value of [
		"math/0611800v2",
		"arXiv:math.CA/0611800v2",
		"https://arxiv.org/abs/math.CA/0611800v2",
		"https://arxiv.org/pdf/math/0611800v2.pdf",
	])
		assert.equal(arxivId(value), "math/0611800v2");
	assert.equal(arxivId("hep-th/9901001"), "hep-th/9901001");
	assert.equal(arxivId("cs/0703001v1"), "cs/0703001v1");
	assert.equal(arxivId("hep-th/9107001"), "hep-th/9107001");
	for (const invalid of [
		"cs/0704001",
		"cs/9106001",
		"cs/0013001",
		"cs/0012000",
		"cs/9901001v0",
		"cs/../0611800",
		"math.EVIL/0611800v2",
		"hep-th.CA/9901001",
		"https://arxiv.org.evil/abs/cs/0611800v2",
		"https://arxiv.org/pdf/cs/0611800v2.pdf?x=1",
	])
		assert.equal(arxivId(invalid), null, invalid);
	const first = manualArxiv("math.CA/0611800v2", "Legacy fixture", "", "");
	let ws = importPaper(initialWorkspace(), first);
	ws.notes[first.id] = "Pinned evidence";
	ws = importPaper(
		ws,
		manualArxiv("math/0611800v2", "Do not overwrite", "", ""),
	);
	ws = importPaper(
		ws,
		manualArxiv("math/0611800v1", "Earlier fixture", "", ""),
	);
	assert.equal(ws.imports.length, 2);
	const restored = readBackup(workspaceSnapshot(ws));
	assert.equal(restored.notes[first.id], "Pinned evidence");
	assert.equal(
		restored.imports.find((p) => p.id === first.id).title,
		"Legacy fixture",
	);
	assert.match(citation(first), /https:\/\/arxiv\.org\/abs\/math\/0611800v2$/);
});

test("local identifier search returns exact version and DOI identities, not substrings", () => {
	const first = manualArxiv("2609.28586v1", "First fixture", "", "");
	const tenth = manualArxiv("2609.28586v10", "Tenth fixture", "", "");
	const latest = manualArxiv("2609.28586", "Unpinned fixture", "", "");
	const legacy = manualArxiv("math/0611800v2", "Legacy fixture", "", "");
	const imported = fromCrossref(entry);
	const catalog = [...papers, tenth, first, latest, legacy, imported];
	for (const [query, id] of [
		["2609.28586v1", first.id],
		["https://arxiv.org/pdf/2609.28586v1.pdf", first.id],
		[" arXiv:2609.28586v10 ", tenth.id],
		["2609.28586", latest.id],
		["https://arxiv.org/abs/math.CA/0611800v2", legacy.id],
		["2403.16971", "aios"],
		["https://arxiv.org/pdf/2403.16971.pdf", "aios"],
		["https://doi.org/10.1234/Example.1", imported.id],
		["DOI:10.18653/v1/2024.eacl-demo.16", "ragas"],
	]) {
		assert.deepEqual(
			search(catalog, query).map((p) => p.id),
			[id],
			query,
		);
		assert.equal(search(catalog, query)[0].score, 100);
	}
	assert.deepEqual(search(catalog, "2609.28586v1", "Research"), []);
	assert.deepEqual(
		search(catalog, "2609.28586v1", "Manual arXiv", "Newest").map((p) => p.id),
		[first.id],
	);
	assert.deepEqual(search([tenth], "2609.28586v1"), []);
	assert.deepEqual(search([first, tenth], "2609.28586"), []);
	assert.deepEqual(search(catalog, "10.1234/example"), []);
});

test("Crossref metadata caps never split a supplementary Unicode character", () => {
	const boundary = (limit) => `${"x".repeat(limit - 1)}🧾tail`;
	const paper = fromCrossref({
		...entry,
		title: [boundary(500)],
		author: [{ name: boundary(100) }, { given: boundary(50), family: "Name" }],
		"container-title": [boundary(180)],
		abstract: boundary(8000),
	});
	assert.equal(paper.title, "x".repeat(499));
	assert.equal(paper.authors, `${"x".repeat(99)}, ${"x".repeat(49)} Name`);
	assert.equal(paper.venue, "x".repeat(179));
	assert.equal(paper.abstract, "x".repeat(7999));
	assert.equal(JSON.stringify(paper).includes("\\ud83e"), false);
	const fits = fromCrossref({ ...entry, title: [`${"x".repeat(498)}🧾tail`] });
	assert.equal(fits.title, `${"x".repeat(498)}🧾`);
	assert.equal(fits.title.length, 500);
	const restored = readBackup(
		workspaceSnapshot(importPaper(initialWorkspace(), fits)),
	);
	assert.equal(restored.imports[0].title, fits.title);
});

test("Crossref rejects escaped lone surrogates in metadata rather than saving damaged text", async (t) => {
	const malformed = [
		{ title: ["سنڌي\ud800 title"] },
		{ author: [{ name: "Name\udc00" }] },
		{ author: [{ given: "A\ud800", family: "B" }] },
		{ author: [{ family: "B\udc00" }] },
		{ "container-title": ["Venue\ud800"] },
		{ "container-title": [], publisher: "Publisher\udc00" },
		{ abstract: "Abstract\ud800" },
		{ title: [`${"x".repeat(501)}\udc00`] },
	];
	for (const patch of malformed)
		assert.equal(
			fromCrossref({ ...entry, ...patch }),
			null,
			Object.keys(patch).join(),
		);
	const valid = {
		...entry,
		title: ["سنڌي اردو 🧾"],
		author: [{ name: "نام 𐐷" }],
	};
	assert.equal(fromCrossref(valid).title, valid.title[0]);
	let direct = false;
	t.mock.method(globalThis, "fetch", async () =>
		Response.json({
			message: direct
				? { ...entry, ...malformed[0] }
				: {
						items: [
							{ ...entry, ...malformed[0], DOI: "10.1234/damaged" },
							valid,
						],
					},
		}),
	);
	assert.deepEqual(await lookup("research tools"), [fromCrossref(valid)]);
	direct = true;
	await assert.rejects(lookup(entry.DOI), /Invalid paper metadata/);
});

test("backup rejects JSON-escaped lone surrogates without locking legacy workspace reads", () => {
	const ws = importPaper(
		importPaper(initialWorkspace(), fromCrossref(entry)),
		manualArxiv("hep-th/9901001v2", "سنڌي اردو 🧾 �", "Author 🧾", "1999"),
	);
	ws.notes.rag = "سنڌي اردو 中文 🧾 �";
	ws.collections[0].name = "Research 🧾 �";
	assert.deepEqual(readBackupBytes(Buffer.from(workspaceSnapshot(ws))), ws);
	for (const bad of ["\ud800", "\udfff"]) {
		for (const patch of [
			(value) => {
				value.imports[1].title += bad;
			},
			(value) => {
				value.imports[1].authors += bad;
			},
			(value) => {
				value.imports[1].venue += bad;
			},
			(value) => {
				value.imports[1].abstract += bad;
			},
			(value) => {
				value.imports[0].title += bad;
			},
			(value) => {
				value.imports[0].authors += bad;
			},
			(value) => {
				value.notes.rag += bad;
			},
			(value) => {
				value.collections[0].name += bad;
			},
		]) {
			const damaged = structuredClone(ws);
			patch(damaged);
			const raw = workspaceSnapshot(damaged);
			// The escaped JSON is valid UTF-8, but decoding reveals invalid text.
			assert.deepEqual(readWorkspace(raw), damaged);
			assert.throws(
				() => readBackup(raw),
				/Invalid Unicode in workspace backup/,
			);
			assert.throws(
				() => readBackupBytes(Buffer.from(raw)),
				/Invalid Unicode in workspace backup/,
			);
		}
	}
});

test("backup rejects duplicate JSON object members before preview", () => {
	const ws = importPaper(initialWorkspace(), fromCrossref(entry));
	ws.notes.rag = 'Note with a quoted key "title": and braces {}[]';
	const valid = workspaceSnapshot(ws);
	// Repeated field names in separate objects and key-shaped text inside
	// note strings are ordinary data, not duplicate members.
	assert.deepEqual(readBackup(valid), ws);
	for (const raw of [
		valid.replace('"notes": {', '"notes": {}, "notes": {'),
		valid.replace('"rag":', '"rag": "Discarded note", "\\u0072ag":'),
		valid.replace('"title":', '"title": "Discarded title", "title":'),
		valid.replace('"name":', '"name": "Discarded collection", "name":'),
	]) {
		assert.notEqual(raw, valid);
		// JSON.parse picks the last value, while the first could contain
		// an entirely different note or citation.
		assert.deepEqual(readWorkspace(raw), ws);
		assert.throws(() => readBackup(raw), /Duplicate JSON field/);
		assert.throws(
			() => readBackupBytes(Buffer.from(raw)),
			/Duplicate JSON field/,
		);
	}
});
