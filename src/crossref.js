import { papers } from "./papers.js";

export function doiFrom(value) {
	if (typeof value !== "string" || value.length > 300) return null;
	const doi = value
		.trim()
		.toLowerCase()
		.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/, "");
	if (
		!/^10\.\d{4,9}\/[^\s<>"?#\\%]+$/u.test(doi) ||
		doi.split("/").some((part) => part === "." || part === "..")
	)
		return null;
	return doi;
}

function plain(value, limit) {
	return typeof value === "string"
		? value
				.slice(0, limit)
				.replace(/<[^>]*>/g, " ")
				.replace(/\s+/g, " ")
				.trim()
		: "";
}

export function fromCrossref(record) {
	const doi = doiFrom(record?.DOI);
	const title = plain(record?.title?.[0], 500);
	if (!doi || !title) return null;
	const existing = papers.find((p) => p.doi === doi);
	if (existing) return existing;
	const people = Array.isArray(record.author) ? record.author : [];
	const names = people
		.slice(0, 5)
		.map(
			(person) =>
				plain(person?.name, 100) ||
				[plain(person?.given, 50), plain(person?.family, 50)]
					.filter(Boolean)
					.join(" "),
		)
		.filter(Boolean);
	const year = record.published?.["date-parts"]?.[0]?.[0];
	const count = record["is-referenced-by-count"];
	return {
		id: doi,
		doi,
		source: "https://doi.org/" + doi,
		title,
		authors:
			names.join(", ") + (people.length > 5 ? ", et al." : "") ||
			"Unknown author",
		year: Number.isInteger(year) && year > 0 && year < 10000 ? year : null,
		venue:
			plain(record["container-title"]?.[0], 180) ||
			plain(record.publisher, 180),
		abstract: plain(record.abstract, 8000),
		citations: Number.isSafeInteger(count) && count >= 0 ? count : null,
		type: "Imported",
		tags: [],
	};
}

export async function lookup(query, signal = undefined) {
	const term = query.trim();
	if (!term || term.length > 300)
		throw new Error("Enter a title, author or DOI (up to 300 characters).");
	const doi = doiFrom(term);
	if (!doi && /^(?:https?:|doi:|10\.\d+\/)/i.test(term))
		throw new Error("Enter a DOI or a doi.org link.");
	const url = new URL("https://api.crossref.org/works");
	if (doi) url.pathname += "/" + encodeURIComponent(doi);
	else
		url.search = new URLSearchParams({
			"query.bibliographic": term,
			rows: "8",
			select:
				"DOI,title,author,published,container-title,publisher,abstract,is-referenced-by-count",
		}).toString();
	const timeout = AbortSignal.timeout(15000);
	const response = await fetch(url, {
		signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
		referrerPolicy: "no-referrer",
	});
	if (response.status === 404) throw new Error("DOI not found in Crossref.");
	if (response.status === 429)
		throw new Error("Crossref is busy. Try again later.");
	if (!response.ok)
		throw new Error("Crossref is unavailable. Try again later.");
	const message = (await response.json()).message;
	const records = doi ? [message] : message?.items;
	if (!Array.isArray(records))
		throw new Error("Unexpected response from Crossref.");
	const found = new Map();
	for (const record of records.slice(0, 8)) {
		const paper = fromCrossref(record);
		if (paper && (!doi || paper.doi === doi)) found.set(paper.id, paper);
	}
	if (records.length && !found.size)
		throw new Error("Invalid paper metadata from Crossref.");
	return [...found.values()];
}
