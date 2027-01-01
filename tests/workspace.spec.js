import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";

const first = "AIOS: LLM Agent Operating System";
const second = /^From Commands to Prompts/;
const button = (page, name) =>
	page.getByRole("button", { name, exact: typeof name === "string" });
const nav = (page, name) =>
	page.getByRole("navigation").getByRole("button", { name });
const notes = (page) => page.getByRole("textbox", { name: "Research notes" });

test.beforeEach(async ({ page }) => {
	await page.goto("./");
	await expect(
		page.getByRole("heading", { name: "Recommended research" }),
	).toBeVisible();
});

test("discover focuses search, searches across fields and filters framework papers", async ({
	page,
}) => {
	await button(page, "Start exploring").click();
	const search = page.getByRole("textbox", { name: "Search papers" });
	await expect(search).toBeFocused();
	await search.fill("Lewis 2020");
	await expect(page.getByRole("article")).toHaveCount(1);
	await expect(page.getByRole("article")).toContainText(
		"Retrieval-Augmented Generation",
	);
	await button(page, "Framework").click();
	await expect(page.getByText("No papers found")).toBeVisible();
	await button(page, "Clear search").click();
	await expect(page.getByRole("article")).toContainText("RAGAS");
	await button(page, "All").click();
	await button(page, "List view").click();
	await button(page, "Sort options").click();
	await page.getByRole("combobox").selectOption("Newest");
	await expect(page.getByRole("article").last()).toContainText("2020");
	await button(page, first).focus();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("heading", { name: first })).toBeVisible();
});

test("notes stay with each paper and survive reloading and removing a bookmark", async ({
	page,
}) => {
	await button(page, first).click();
	await notes(page).fill("Note for AIOS");
	await button(page, "Save").click();
	await button(page, "Research library").click();
	await button(page, second).click();
	await expect(notes(page)).toHaveValue("");
	await notes(page).fill("Note for file systems");
	await page.reload();
	await nav(page, "Reader").click();
	await expect(notes(page)).toHaveValue("Note for file systems");
	await button(page, "Research library").click();
	await button(page, /^Remove bookmark AIOS/).click();
	await nav(page, "Discover").click();
	await button(page, first).click();
	await expect(notes(page)).toHaveValue("Note for AIOS");
	await expect(button(page, "Save")).toBeVisible();
});

test("collections validate names, persist and detach without deleting papers", async ({
	page,
}) => {
	await nav(page, "Library").click();
	await button(page, "Add collection").click();
	const name = page.getByRole("textbox", { name: "Collection name" });
	await name.fill("  rag & AGENTS ");
	await button(page, "Create collection").click();
	await expect(page.getByRole("alert")).toContainText("already exists");
	await name.fill("Thesis");
	await button(page, "Create collection").click();
	await button(page, /^Organize From Commands/).click();
	await page.getByRole("checkbox", { name: "Thesis" }).check();
	await page.reload();
	await button(page, "Thesis").click();
	await expect(button(page, second)).toBeVisible();
	await expect(button(page, /^Windows Agent Arena/)).toHaveCount(0);
	page.once("dialog", (dialog) => dialog.accept());
	await button(page, "Delete collection").click();
	await expect(button(page, "Thesis")).toHaveCount(0);
	await expect(button(page, second)).toBeVisible();
});

test("compare keeps three columns aligned and allows removing a selection", async ({
	page,
}) => {
	const compare = page
		.getByRole("article")
		.getByRole("button", { name: /^Compare / });
	for (let i = 0; i < 4; i++) await compare.nth(i).click();
	await expect(page.getByRole("status")).toContainText("up to 3");
	await nav(page, "Compare").click();
	const headers = page.locator("thead th");
	await expect(headers).toHaveCount(4);
	const tops = await headers.evaluateAll((items) =>
		items.map((item) => item.getBoundingClientRect().top),
	);
	expect(new Set(tops).size).toBe(1);
	await expect(page.getByRole("row", { name: /Approach/ })).toContainText(
		"kernel",
	);
	await button(page, /^Remove AIOS/).click();
	await expect(headers).toHaveCount(3);
	await button(page, second).click();
	await expect(page.getByRole("heading", { name: second })).toBeVisible();
});

test("search shortcut, Escape, reading guide and related papers", async ({
	page,
}) => {
	await button(page, "How it works").click();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await page.keyboard.press("Control+k");
	const input = page.getByRole("searchbox");
	await input.fill("Toolformer");
	await input.press("Enter");
	await expect(page.getByRole("heading", { name: /Toolformer/ })).toBeVisible();
	await button(page, "Open Copilot").click();
	await expect(page.getByRole("dialog")).toContainText("unfamiliar APIs");
	await button(page, "Open in Reader").click();
	await button(page, first).click();
	await expect(page.getByRole("heading", { name: first })).toBeVisible();
	await button(page, "Search workspace").click();
	await button(page, "Continue reading").click();
	await expect(page.getByRole("heading", { name: first })).toBeVisible();
});

test("Cite and Share write actual source text and handle denied access", async ({
	page,
	context,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await button(page, first).click();
	await notes(page).fill("Do not share");
	await button(page, "Cite").click();
	const read = () => page.evaluate(() => navigator.clipboard.readText());
	await expect.poll(read).toContain("Kai Mei et al. (2025). AIOS:");
	await button(page, "Share source").click();
	await expect.poll(read).toBe("https://arxiv.org/abs/2403.16971");
	await page.evaluate(() => {
		Object.defineProperty(navigator, "clipboard", { value: undefined });
	});
	await button(page, "Cite").click();
	await expect(page.getByRole("status")).toHaveCount(0);
	await expect(page.getByLabel(/Clipboard unavailable/)).toHaveValue(
		/Kai Mei.*COLM/,
	);
});

test("Crossref import survives reload and handles failures and missing abstracts", async ({
	page,
}) => {
	let calls = 0;
	await page.route("https://api.crossref.org/**", (route) => {
		calls++;
		if (calls === 1) return route.fulfill({ status: 429 });
		return route.fulfill({
			json: {
				message: {
					DOI: "10.1234/TEST",
					title: ["Imported paper"],
					author: [{ name: "Author A" }],
				},
			},
		});
	});
	await button(page, "Import").click();
	const query = page.getByLabel("Title, author or DOI");
	await query.fill("https://example.org/");
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText("doi.org");
	expect(calls).toBe(0);
	await query.fill("10.1234/test");
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText("busy");
	await button(page, "Search Crossref").click();
	await button(page, /^Imported paper/).click();
	await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
		"href",
		"https://doi.org/10.1234/test",
	);
	await expect(page.getByText(/no abstract/i)).toBeVisible();
	await page.reload();
	await button(page, "Imported").click();
	await expect(page.getByRole("article")).toHaveCount(1);
	await nav(page, "Library").click();
	await expect(button(page, /^Imported paper/)).toBeVisible();
});

test("damaged storage is preserved and never reported as saved", async ({
	page,
}) => {
	await page.evaluate(() =>
		localStorage.setItem("openresearch.workspace.v1", "{bad"),
	);
	await page.reload();
	await button(page, first).click();
	await notes(page).fill("temporary draft");
	await expect(page.getByRole("alert")).toContainText("only last in this tab");
	await expect(page.getByText("Unsaved", { exact: true })).toBeVisible();
	expect(
		await page.evaluate(() =>
			localStorage.getItem("openresearch.workspace.v1"),
		),
	).toBe("{bad");
});

test("storage write failures and competing tabs do not silently lose notes", async ({
	page,
	context,
}) => {
	await button(page, first).click();
	const other = await context.newPage();
	await other.goto("./");
	await button(other, first).click();
	await page.evaluate(() => localStorage.setItem("unrelated-setting", "1"));
	await expect(other.getByRole("alert")).toHaveCount(0);
	await notes(page).fill("first writer");
	// The warning appears before any stale-tab edit or storage write.
	await expect(other.getByRole("alert")).toContainText("another tab");
	await expect(other.getByRole("alert")).toContainText("Export");
	await notes(other).fill("second writer");
	await expect(other.getByRole("alert")).toContainText("another tab");
	await nav(other, "Library").click();
	const pending = other.waitForEvent("download");
	await button(other, "Export workspace").click();
	const download = await pending;
	const snapshot = JSON.parse(await readFile(await download.path(), "utf8"));
	expect(snapshot.notes.aios).toBe("second writer");
	await page.reload();
	await nav(page, "Reader").click();
	await expect(notes(page)).toHaveValue("first writer");
	await page.evaluate(() => {
		Storage.prototype.setItem = () => {
			throw new DOMException("Quota exceeded");
		};
	});
	await notes(page).fill("draft");
	await expect(page.getByRole("alert")).toContainText("Could not save");
	await expect(notes(page)).toHaveValue("draft");
});

test("mobile navigation, search and reading fit a narrow screen", async ({
	page,
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	const fits = async () =>
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(360);
	await fits();
	await button(page, "Open navigation").click();
	await nav(page, "Library").click();
	await fits();
	await button(page, second).click();
	await expect(notes(page)).toBeVisible();
	await fits();
	await button(page, "Open navigation").click();
	await nav(page, "Discover").click();
	await page.getByRole("textbox", { name: "Search papers" }).fill("RAG");
	await button(page, "Clear search").click();
	await expect(page.getByRole("article")).toHaveCount(6);
});

test("export includes current notes even when browser storage cannot save", async ({
	page,
}) => {
	await page.evaluate(() =>
		localStorage.setItem("openresearch.workspace.v1", "{bad"),
	);
	await page.reload();
	await button(page, first).click();
	await notes(page).fill("Keep this unsaved research note");
	await nav(page, "Library").click();
	const pending = page.waitForEvent("download");
	await button(page, "Export workspace").click();
	const download = await pending;
	expect(download.suggestedFilename()).toBe("openresearch-workspace.json");
	const snapshot = JSON.parse(await readFile(await download.path(), "utf8"));
	expect(snapshot.notes.aios).toBe("Keep this unsaved research note");
	expect(snapshot.saved).toContain("lsfs");
	expect(snapshot.collections).toHaveLength(3);
	expect(
		await page.evaluate(() =>
			localStorage.getItem("openresearch.workspace.v1"),
		),
	).toBe("{bad");
});

test("backup merge previews locally, preserves current notes and persists only after apply", async ({
	page,
}) => {
	const current = {
		saved: ["lsfs"],
		imports: [],
		notes: { aios: "current note" },
		lastRead: "aios",
		collections: [{ name: "Existing", ids: ["lsfs"] }],
	};
	await page.evaluate(
		(ws) =>
			localStorage.setItem("openresearch.workspace.v1", JSON.stringify(ws)),
		current,
	);
	await page.reload();
	await nav(page, "Library").click();
	const backup = {
		saved: ["rag"],
		imports: [],
		notes: { aios: "older conflict", rag: "recovered note" },
		lastRead: "rag",
		collections: [{ name: "Existing", ids: ["rag"] }],
	};
	const choose = (content) =>
		page.getByLabel("Workspace JSON file").setInputFiles({
			name: "backup.json",
			mimeType: "application/json",
			buffer: Buffer.from(content),
		});
	await button(page, "Merge workspace").click();
	await choose("{");
	await expect(page.getByRole("alert")).toContainText("Invalid OpenResearch");
	await expect(button(page, "Apply merge")).toHaveCount(0);
	await choose(JSON.stringify(backup));
	await expect(page.getByRole("status")).toContainText(
		"Conflicting current notes kept: 1",
	);
	await button(page, "Close dialog").click();
	expect(
		await page.evaluate(() =>
			JSON.parse(localStorage.getItem("openresearch.workspace.v1")),
		),
	).toEqual(current);
	await button(page, "Merge workspace").click();
	await choose(JSON.stringify(backup));
	await button(page, "Apply merge").click();
	await page.reload();
	const merged = await page.evaluate(() =>
		JSON.parse(localStorage.getItem("openresearch.workspace.v1")),
	);
	expect(merged.notes).toEqual({ aios: "current note", rag: "recovered note" });
	expect(merged.saved).toEqual(["lsfs", "rag"]);
	expect(merged.collections).toEqual([
		{ name: "Existing", ids: ["lsfs", "rag"] },
	]);
	expect(merged.lastRead).toBe("aios");
});

test("backup merge rejects corrupt UTF-8 without changing notes and accepts valid multilingual text", async ({
	page,
}) => {
	const backup = {
		saved: ["rag"],
		imports: [],
		notes: { rag: "اردو 中文 �" },
		lastRead: "rag",
		collections: [],
	};
	await nav(page, "Library").click();
	const stored = () =>
		page.evaluate(() => localStorage.getItem("openresearch.workspace.v1"));
	const before = await stored();
	await button(page, "Merge workspace").click();
	const choose = (buffer) =>
		page.getByLabel("Workspace JSON file").setInputFiles({
			name: "backup.json",
			mimeType: "application/json",
			buffer,
		});
	// A malformed UTF-8 sequence inside an otherwise valid JSON string.
	const [prefix, suffix] = JSON.stringify(backup).split(backup.notes.rag);
	const bad = Buffer.concat([
		Buffer.from(prefix),
		Buffer.from([0xc3, 0x28]),
		Buffer.from(suffix),
	]);
	await choose(bad);
	await expect(page.getByRole("alert")).toContainText("Invalid UTF-8");
	await expect(button(page, "Apply merge")).toHaveCount(0);
	expect(await stored()).toBe(before);
	// A literal replacement character is valid data and must not be rejected.
	await choose(Buffer.from(JSON.stringify(backup)));
	await expect(page.getByRole("alert")).toHaveCount(0);
	await button(page, "Apply merge").click();
	await page.reload();
	expect(JSON.parse(await stored()).notes.rag).toBe(backup.notes.rag);
});

test("large multilingual exports stay complete and warn if the merge limit is exceeded", async ({
	page,
}) => {
	const seed = async (extra) => {
		await page.evaluate((extra) => {
			const ws = {
				saved: ["rag"],
				imports: [],
				notes: { rag: "" },
				lastRead: "rag",
				collections: [{ name: "Research", ids: ["rag"] }],
			};
			const space =
				5 * 1024 * 1024 -
				new TextEncoder().encode(JSON.stringify(ws)).byteLength;
			ws.notes.rag =
				"研".repeat(Math.floor(space / 3)) + "x".repeat((space % 3) + extra);
			localStorage.setItem("openresearch.workspace.v1", JSON.stringify(ws));
		}, extra);
		await page.reload();
		await nav(page, "Library").click();
	};
	const download = async () => {
		const pending = page.waitForEvent("download");
		await button(page, "Export workspace").click();
		return readFile(await (await pending).path());
	};
	await seed(0);
	const data = await download();
	expect(data.byteLength).toBe(5 * 1024 * 1024);
	expect(JSON.parse(data.toString("utf8")).notes.rag).toBe(
		await page.evaluate(
			() =>
				JSON.parse(localStorage.getItem("openresearch.workspace.v1")).notes.rag,
		),
	);
	await page.evaluate(() =>
		localStorage.removeItem("openresearch.workspace.v1"),
	);
	await page.reload();
	await nav(page, "Library").click();
	await button(page, "Merge workspace").click();
	await page.getByLabel("Workspace JSON file").setInputFiles({
		name: "backup.json",
		mimeType: "application/json",
		buffer: data,
	});
	await expect(page.getByRole("dialog").getByRole("status")).toContainText(
		"1 notes",
	);
	await button(page, "Apply merge").click();
	await page.reload();
	expect(
		await page.evaluate(
			() =>
				JSON.parse(localStorage.getItem("openresearch.workspace.v1")).notes.rag,
		),
	).toBe(JSON.parse(data.toString("utf8")).notes.rag);
	await seed(9);
	const archive = await download();
	expect(archive.byteLength).toBeGreaterThan(5 * 1024 * 1024);
	expect(JSON.parse(archive.toString("utf8")).notes.rag).toBe(
		await page.evaluate(
			() =>
				JSON.parse(localStorage.getItem("openresearch.workspace.v1")).notes.rag,
		),
	);
	await expect(page.getByRole("status")).toContainText("too large to merge");
	await button(page, "Merge workspace").click();
	await page.getByLabel("Workspace JSON file").setInputFiles({
		name: "archive.json",
		mimeType: "application/json",
		buffer: archive,
	});
	await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
		"larger than 5 MiB",
	);
	await expect(button(page, "Apply merge")).toHaveCount(0);
});

test("Crossref refuses damaged metadata before importing and allows retry", async ({
	page,
}) => {
	const good = Buffer.from(
		JSON.stringify({
			message: { DOI: "10.1234/test", title: ["研究 � café"] },
		}),
	);
	const offset = good.indexOf(Buffer.from("�"));
	const damaged = Buffer.from(good);
	damaged[offset + 1] = 0x20;
	let requests = 0;
	await page.route("https://api.crossref.org/**", (route) =>
		route.fulfill({
			contentType: "application/json",
			body: ++requests === 1 ? damaged : good,
		}),
	);
	await button(page, "Import").click();
	await page.getByLabel("Title, author or DOI").fill("10.1234/test");
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText("Invalid UTF-8");
	await expect(page.getByRole("button", { name: /研究/ })).toHaveCount(0);
	await button(page, "Search Crossref").click();
	await button(page, /^研究 � café/).click();
	await expect(
		page.getByRole("heading", { name: "研究 � café" }),
	).toBeVisible();
	await page.reload();
	await nav(page, "Reader").click();
	await expect(
		page.getByRole("heading", { name: "研究 � café" }),
	).toBeVisible();
});

test("Crossref rejects malformed DOI identity before import and retry works", async ({
	page,
}) => {
	let calls = 0;
	await page.route("https://api.crossref.org/**", (route) =>
		route.fulfill({
			json: {
				message: {
					items: [
						{
							DOI: ++calls === 1 ? "10.1234/test\u0000" : "10.1234/test",
							title: ["Identity test"],
						},
					],
				},
			},
		}),
	);
	await button(page, "Import").click();
	await page.getByLabel("Title, author or DOI").fill("identity test");
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText("Invalid paper metadata");
	await expect(button(page, /^Identity test/)).toHaveCount(0);
	await button(page, "Search Crossref").click();
	await button(page, /^Identity test/).click();
	await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
		"href",
		"https://doi.org/10.1234/test",
	);
});

test("backup with duplicate curated DOI is rejected before merge", async ({
	page,
}) => {
	const doi = "10.18653/v1/2024.eacl-demo.16";
	const backup = {
		saved: [doi],
		imports: [
			{
				id: doi,
				doi,
				source: `https://doi.org/${doi}`,
				title: "Duplicate curated paper",
				authors: "Test Author",
				year: 2024,
				venue: "Test",
				abstract: "",
				citations: 1,
				type: "Imported",
				tags: [],
			},
		],
		notes: { [doi]: "Do not silently combine this note" },
		lastRead: doi,
		collections: [],
	};
	const current = await page.evaluate(() =>
		localStorage.getItem("openresearch.workspace.v1"),
	);
	await nav(page, "Library").click();
	await button(page, "Merge workspace").click();
	await page.getByLabel("Workspace JSON file").setInputFiles({
		name: "duplicate.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(backup)),
	});
	await expect(page.getByRole("alert")).toContainText("Invalid OpenResearch");
	await expect(button(page, "Apply merge")).toHaveCount(0);
	expect(
		await page.evaluate(() =>
			localStorage.getItem("openresearch.workspace.v1"),
		),
	).toBe(current);
});

test("literature CSV exports only saved metadata in the current scope without modifying notes", async ({
	page,
}) => {
	const doi = "10.1234/csv-fixture";
	const workspace = {
		saved: ["lsfs", "arena", doi],
		imports: [
			{
				id: doi,
				doi,
				source: `https://doi.org/${doi}`,
				title: '  =1+2, "研究"',
				authors: "Kamran Test",
				year: null,
				venue: "Example venue",
				abstract: "PRIVATE ABSTRACT NOT EXPORTED",
				citations: 0,
				type: "Imported",
				tags: [],
			},
		],
		notes: { lsfs: "PRIVATE NOTE NOT EXPORTED" },
		lastRead: "lsfs",
		collections: [
			{ name: "Literature review", ids: ["lsfs", doi] },
			{ name: "Empty research", ids: [] },
		],
	};
	const original = JSON.stringify(workspace);
	await page.evaluate((value) => {
		localStorage.setItem("openresearch.workspace.v1", value);
	}, original);
	await page.reload();
	await nav(page, "Library").click();
	const networkRequests = [];
	page.on("request", (request) => {
		if (/^https?:/.test(request.url())) networkRequests.push(request.url());
	});
	const csv = async (filename) => {
		const pending = page.waitForEvent("download");
		await button(page, "Export papers CSV").click({ timeout: 3000 });
		const file = await pending;
		expect(file.suggestedFilename()).toBe(filename);
		return readFile(await file.path(), "utf8");
	};
	const all = await csv("openresearch-library.csv");
	expect(all).toContain("Windows Agent Arena");
	expect(all).toContain("From Commands to Prompts");
	expect(all).toContain('"' + "'  =1+2, " + '""研究"""');
	expect(all).not.toContain("PRIVATE NOTE");
	expect(all).not.toContain("PRIVATE ABSTRACT");
	await button(page, "Literature review").click();
	const selected = await csv("openresearch-collection.csv");
	expect(selected).toContain("From Commands to Prompts");
	expect(selected).toContain(doi);
	expect(selected).not.toContain("Windows Agent Arena");
	await button(page, "Empty research").click();
	await expect(button(page, "Export papers CSV")).toBeDisabled();
	expect(networkRequests).toEqual([]);
	expect(
		await page.evaluate(() =>
			localStorage.getItem("openresearch.workspace.v1"),
		),
	).toBe(original);
});

test("manual arXiv references preserve versions and notes without network lookup", async ({
	page,
}) => {
	const requests = [];
	page.on("request", (request) => {
		if (!request.url().startsWith("http://127.0.0.1:4273/"))
			requests.push(request.url());
	});
	const save = async (id, title) => {
		await button(page, "Import").click();
		await button(page, "Manual arXiv").click({ timeout: 3000 });
		await page.getByLabel("arXiv ID or URL").fill(id);
		await page.getByLabel("Paper title").fill(title);
		await button(page, "Save arXiv reference").click();
	};
	await save("https://arxiv.org/pdf/2609.28586v1.pdf", "Version one fixture");
	await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
		"href",
		"https://arxiv.org/abs/2609.28586v1",
	);
	await notes(page).fill("First version note");
	await save("arXiv:2609.28586v2", "Version two fixture");
	await expect(notes(page)).toHaveValue("");
	await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
		"href",
		"https://arxiv.org/abs/2609.28586v2",
	);
	await save("2609.28586v1", "Do not overwrite title");
	await expect(notes(page)).toHaveValue("First version note");
	await expect(
		page.getByRole("heading", { name: "Version one fixture" }),
	).toBeVisible();
	await save("2609.28586", "Unversioned fixture");
	await expect(
		page.getByText("arXiv (latest, not pinned)").first(),
	).toBeVisible();
	await page.reload();
	await nav(page, "Library").click();
	await expect(button(page, /^Version one fixture/)).toBeVisible();
	await expect(button(page, /^Version two fixture/)).toBeVisible();
	const pending = page.waitForEvent("download");
	await button(page, "Export papers CSV").click();
	const csv = await readFile(await (await pending).path(), "utf8");
	expect(csv).toContain("https://arxiv.org/abs/2609.28586v1");
	expect(csv).toContain("https://arxiv.org/abs/2609.28586v2");
	expect(csv).not.toContain("First version note");
	expect(requests).toEqual([]);
});

test("legacy arXiv IDs use one canonical version-specific record", async ({
	page,
}) => {
	const requests = [];
	page.on("request", (request) => {
		if (!request.url().startsWith("http://127.0.0.1:4273/"))
			requests.push(request.url());
	});
	const save = async (id, title) => {
		await button(page, "Import").click();
		await button(page, "Manual arXiv").click();
		await page.getByLabel("arXiv ID or URL").fill(id);
		await page.getByLabel("Paper title").fill(title);
		await button(page, "Save arXiv reference").click();
	};
	await save("https://arxiv.org/pdf/math.CA/0611800v2.pdf", "Legacy fixture");
	await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
		"href",
		"https://arxiv.org/abs/math/0611800v2",
	);
	await notes(page).fill("Legacy version note");
	await save("math/0611800v2", "Duplicate alias");
	await expect(notes(page)).toHaveValue("Legacy version note");
	await expect(
		page.getByRole("heading", { name: "Legacy fixture" }),
	).toBeVisible();
	await page.reload();
	await nav(page, "Library").click();
	await expect(button(page, /^Legacy fixture/)).toHaveCount(1);
	await expect(button(page, /^Duplicate alias/)).toHaveCount(0);
	const pending = page.waitForEvent("download");
	await button(page, "Export papers CSV").click();
	const csv = await readFile(await (await pending).path(), "utf8");
	expect(csv).toContain("https://arxiv.org/abs/math/0611800v2");
	expect(csv).not.toContain("Legacy version note");
	expect(requests).toEqual([]);
});

test("exact local source search distinguishes arXiv v1 from v10 and accepts source links", async ({
	page,
}) => {
	const requests = [];
	page.on("request", (request) => {
		if (!request.url().startsWith("http://127.0.0.1:4273/"))
			requests.push(request.url());
	});
	for (const [id, title] of [
		["2609.28586v1", "First exact fixture"],
		["2609.28586v10", "Tenth exact fixture"],
	]) {
		await button(page, "Import").click();
		await button(page, "Manual arXiv").click();
		await page.getByLabel("arXiv ID or URL").fill(id);
		await page.getByLabel("Paper title").fill(title);
		await button(page, "Save arXiv reference").click();
	}
	await nav(page, "Discover").click();
	const search = page.getByRole("textbox", { name: "Search papers" });
	await search.fill("2609.28586v1");
	await expect(page.getByRole("article")).toHaveCount(1);
	await expect(page.getByRole("article")).toContainText("First exact fixture");
	await search.fill("2609.28586");
	await expect(page.getByText("No papers found")).toBeVisible();
	await search.fill("https://doi.org/10.18653/v1/2024.eacl-demo.16");
	await expect(page.getByRole("article")).toHaveCount(1);
	await expect(page.getByRole("article")).toContainText("RAGAS");
	await button(page, "Search workspace").click();
	await page
		.getByRole("searchbox", { name: "Find paper" })
		.fill("https://arxiv.org/pdf/2609.28586v1.pdf");
	await page.keyboard.press("Enter");
	await expect(
		page.getByRole("heading", { name: "First exact fixture" }),
	).toBeVisible();
	await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
		"href",
		"https://arxiv.org/abs/2609.28586v1",
	);
	expect(requests).toEqual([]);
});

test("Crossref long multilingual metadata stays valid through storage and CSV export", async ({
	page,
}) => {
	const title = `سنڌي ${"x".repeat(494)}`;
	const venue = `سنڌي ${"x".repeat(173)}🧾`;
	const author = `Author ${"x".repeat(92)}`;
	await page.route("https://api.crossref.org/**", (route) =>
		route.fulfill({
			json: {
				message: {
					DOI: "10.1234/unicode-boundary",
					title: [`${title}🧾tail`],
					author: [{ name: `${author}🧾tail` }],
					"container-title": [`${venue}tail`],
				},
			},
		}),
	);
	await button(page, "Import").click();
	await page
		.getByLabel("Title, author or DOI")
		.fill("10.1234/unicode-boundary");
	await button(page, "Search Crossref").click();
	await button(page, /^سنڌي x/).click();
	const stored = () =>
		page.evaluate(
			() =>
				JSON.parse(localStorage.getItem("openresearch.workspace.v1"))
					.imports[0],
		);
	expect((await stored()).title).toBe(title);
	expect((await stored()).venue).toBe(venue);
	expect((await stored()).authors).toBe(author);
	await page.reload();
	await nav(page, "Library").click();
	await expect(button(page, /^سنڌي x/)).toBeVisible();
	const pending = page.waitForEvent("download");
	await button(page, "Export papers CSV").click();
	const csv = await readFile(await (await pending).path(), "utf8");
	expect(csv).toContain(title);
	expect(csv).toContain(venue);
	expect(csv.includes("\uFFFD")).toBe(false);
});

test("escaped invalid Unicode in a Crossref response cannot be imported", async ({
	page,
}) => {
	let invalid = true;
	await page.route("https://api.crossref.org/works/**", (route) =>
		route.fulfill({
			json: {
				message: {
					DOI: "10.1234/invalid-unicode",
					title: [invalid ? "Damaged سنڌي\ud800 title" : "Valid سنڌي اردو 🧾"],
				},
			},
		}),
	);
	await button(page, "Import").click();
	await page.getByLabel("Title, author or DOI").fill("10.1234/invalid-unicode");
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText(
		"Invalid paper metadata from Crossref.",
	);
	await expect(button(page, /^Damaged/)).toHaveCount(0);
	expect(
		await page.evaluate(() =>
			localStorage.getItem("openresearch.workspace.v1"),
		),
	).toBe(null);
	invalid = false;
	await button(page, "Search Crossref").click();
	await button(page, /^Valid سنڌي/).click();
	const stored = await page.evaluate(() =>
		JSON.parse(localStorage.getItem("openresearch.workspace.v1")),
	);
	expect(stored.imports[0].title).toBe("Valid سنڌي اردو 🧾");
});

test("overlong normalized DOI cannot make a saved library unreadable", async ({
	page,
}) => {
	await button(page, first).click();
	await notes(page).fill("Previous research note");
	const stored = () =>
		page.evaluate(() => localStorage.getItem("openresearch.workspace.v1"));
	const before = await stored();
	const overflow = `10.1234/${"a".repeat(291)}İ`;
	const boundary = `10.1234/${"a".repeat(290)}İ`;
	let invalid = true;
	await page.route("https://api.crossref.org/**", (route) =>
		route.fulfill({
			json: {
				message: {
					items: [
						{
							DOI: invalid ? overflow : boundary,
							title: [invalid ? "Overflow candidate" : "Boundary reference"],
						},
					],
				},
			},
		}),
	);
	await button(page, "Import").click();
	await page.getByLabel("Title, author or DOI").fill("research tools");
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText(
		"Invalid paper metadata from Crossref.",
	);
	await expect(button(page, /^Overflow candidate/)).toHaveCount(0);
	expect(await stored()).toBe(before);

	invalid = false;
	await button(page, "Search Crossref").click();
	await button(page, /^Boundary reference/).click();
	const persisted = JSON.parse(await stored());
	expect(persisted.imports[0].doi).toBe(boundary.toLowerCase());
	expect(persisted.imports[0].doi.length).toBe(300);
	expect(persisted.notes.aios).toBe("Previous research note");
	await page.reload();
	await expect(page.getByRole("alert")).toHaveCount(0);
	await nav(page, "Library").click();
	await expect(button(page, /^Boundary reference/)).toBeVisible();
	expect(JSON.parse(await stored()).notes.aios).toBe("Previous research note");
});

test("backup escaped lone surrogates cannot enter the library or alter saved notes", async ({
	page,
}) => {
	await button(page, first).click();
	await notes(page).fill("Original research note");
	await nav(page, "Library").click();
	const stored = () =>
		page.evaluate(() => localStorage.getItem("openresearch.workspace.v1"));
	const before = await stored();
	const doi = "10.1234/backup-unicode";
	const title = "Valid سنڌي اردو 🧾 �";
	const backup = {
		saved: [doi],
		imports: [
			{
				id: doi,
				doi,
				source: `https://doi.org/${doi}`,
				title,
				authors: "Author 🧾",
				year: 2026,
				venue: "Journal",
				abstract: "",
				citations: 0,
				type: "Imported",
				tags: [],
			},
		],
		notes: { [doi]: "Recovered سندھ 🧾 �" },
		lastRead: doi,
		collections: [{ name: "Research 🧾 �", ids: [doi] }],
	};
	const choose = (value) =>
		page.getByLabel("Workspace JSON file").setInputFiles({
			name: "backup.json",
			mimeType: "application/json",
			buffer: Buffer.from(JSON.stringify(value)),
		});
	await button(page, "Merge workspace").click();
	for (const patch of [
		(value) => {
			value.imports[0].title += "\ud800";
		},
		(value) => {
			value.notes[doi] += "\udfff";
		},
		(value) => {
			value.collections[0].name += "\ud800";
		},
	]) {
		const damaged = structuredClone(backup);
		patch(damaged);
		await choose(damaged);
		await expect(page.getByRole("alert")).toContainText(
			"Invalid Unicode in workspace backup",
		);
		await expect(button(page, "Apply merge")).toHaveCount(0);
		expect(await stored()).toBe(before);
	}
	await choose(backup);
	await expect(page.getByRole("alert")).toHaveCount(0);
	await button(page, "Apply merge").click();
	await page.reload();
	const merged = JSON.parse(await stored());
	expect(merged.notes.aios).toBe("Original research note");
	expect(merged.notes[doi]).toBe(backup.notes[doi]);
	expect(merged.imports[0].title).toBe(title);
	await nav(page, "Library").click();
	await expect(button(page, /^Valid سنڌي/)).toBeVisible();
	const pending = page.waitForEvent("download");
	await button(page, "Export papers CSV").click();
	const csv = await readFile(await (await pending).path(), "utf8");
	expect(csv).toContain(title);
	expect(csv).not.toContain(backup.notes[doi]);
});

test("ambiguous backup JSON cannot silently discard notes", async ({
	page,
}) => {
	await button(page, first).click();
	await notes(page).fill("Original research note");
	await nav(page, "Library").click();
	const stored = () =>
		page.evaluate(() => localStorage.getItem("openresearch.workspace.v1"));
	const before = await stored();
	const backup = {
		saved: ["rag"],
		imports: [],
		notes: { rag: 'Recovered note with "title": and {}[]' },
		lastRead: "rag",
		collections: [{ name: "Recovery", ids: ["rag"] }],
	};
	const valid = JSON.stringify(backup);
	const choose = (raw) =>
		page.getByLabel("Workspace JSON file").setInputFiles({
			name: "backup.json",
			mimeType: "application/json",
			buffer: Buffer.from(raw),
		});
	await button(page, "Merge workspace").click();
	for (const raw of [
		valid.replace('"notes":{', '"notes":{},"notes":{'),
		valid.replace('"rag":', '"rag":"Different note","\\u0072ag":'),
	]) {
		await choose(raw);
		await expect(page.getByRole("alert")).toContainText("Duplicate JSON field");
		await expect(button(page, "Apply merge")).toHaveCount(0);
		expect(await stored()).toBe(before);
	}
	await choose(valid);
	await expect(page.getByRole("alert")).toHaveCount(0);
	await button(page, "Apply merge").click();
	await page.reload();
	const merged = JSON.parse(await stored());
	expect(merged.notes.aios).toBe("Original research note");
	expect(merged.notes.rag).toBe(backup.notes.rag);
});

test("ambiguous Crossref JSON never offers an import and valid retry preserves notes", async ({
	page,
}) => {
	await button(page, first).click();
	await notes(page).fill("Existing research note");
	const stored = () =>
		page.evaluate(() => localStorage.getItem("openresearch.workspace.v1"));
	const before = await stored();
	const doi = "10.1234/duplicate-json";
	const valid = JSON.stringify({
		message: { DOI: doi, title: ["Valid reference"] },
	});
	let body = valid.replace(
		'"title":',
		'"title":["Different reference"],"title":',
	);
	await page.route("https://api.crossref.org/**", (route) =>
		route.fulfill({ contentType: "application/json", body }),
	);
	await button(page, "Import").click();
	await page.getByLabel("Title, author or DOI").fill(doi);
	await button(page, "Search Crossref").click();
	await expect(page.getByRole("alert")).toContainText(
		"Duplicate JSON field in Crossref response",
	);
	await expect(button(page, /^Valid reference/)).toHaveCount(0);
	expect(await stored()).toBe(before);
	body = valid;
	await button(page, "Search Crossref").click();
	await button(page, /^Valid reference/).click();
	const saved = JSON.parse(await stored());
	expect(saved.notes.aios).toBe("Existing research note");
	expect(saved.imports[0].doi).toBe(doi);
	expect(saved.imports[0].title).toBe("Valid reference");
	await page.reload();
	await nav(page, "Library").click();
	await expect(button(page, /^Valid reference/)).toBeVisible();
});
