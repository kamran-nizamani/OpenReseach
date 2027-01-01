/** @import {Paper,CrossrefRecord} from "./types" */
import { papers } from "./papers.js";
import { hasDuplicateJsonFields } from "./json-fields.js";

/** @param {unknown} value */
export function doiFrom(value) {
	if (typeof value !== "string" || value.length > 300) return null;
	const doi = value
		.trim()
		.toLowerCase()
		.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/, "");
	if (
		// Unicode lowercasing can expand a code point (e.g. U+0130). The
		// normalized identity must still fit the limit used when reloading it.
		doi.length > 300 ||
		!/^10\.\d{4,9}\/[^\s<>"?#\\%]+$/u.test(doi) ||
		// Control and unpaired surrogate code points can be removed or replaced
		// when the DOI becomes a browser URL, changing its identity.
		/[\p{Cc}\p{Cs}]/u.test(doi) ||
		doi.split("/").some((part) => part === "." || part === "..")
	)
		return null;
	return doi;
}

/** @param {unknown} value @param {number} limit */
function plain(value, limit) {
	if (typeof value !== "string") return "";
	// Keep the existing UTF-16 length cap without splitting a valid surrogate
	// pair when a supplementary character crosses the truncation boundary.
	const boundary = value.codePointAt(limit - 1);
	const end = boundary !== undefined && boundary > 0xffff ? limit - 1 : limit;
	return value
		.slice(0, end)
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** @param {CrossrefRecord} record @returns {Paper|null} */
export function fromCrossref(record) {
	const doi = doiFrom(record?.DOI);
	const title = Array.isArray(record?.title) ? plain(record.title[0], 500) : "";
	if (!doi || !title) return null;
	const people = Array.isArray(record.author) ? record.author : [];
	// JSON may contain escaped lone surrogates even after strict UTF-8
	// decoding. Reject damaged metadata before trimming or truncating it:
	// Blob/CSV encoding would otherwise silently emit replacement characters.
	const inspected = [
		record.title?.[0],
		record["container-title"]?.[0],
		record.publisher,
		record.abstract,
		...people
			.slice(0, 5)
			.flatMap((person) => [person?.name, person?.given, person?.family]),
	];
	if (
		inspected.some(
			(value) => typeof value === "string" && /[\p{Cs}]/u.test(value),
		)
	)
		return null;
	const existing = papers.find((p) => p.doi === doi);
	if (existing) return existing;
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
		source: `https://doi.org/${doi}`,
		title,
		authors: names.length
			? names.join(", ") + (people.length > 5 ? ", et al." : "")
			: "Unknown author",
		year:
			typeof year === "number" &&
			Number.isInteger(year) &&
			year > 0 &&
			year < 10000
				? year
				: null,
		venue:
			plain(record["container-title"]?.[0], 180) ||
			plain(record.publisher, 180),
		abstract: plain(record.abstract, 8000),
		citations:
			typeof count === "number" && Number.isSafeInteger(count) && count >= 0
				? count
				: null,
		type: "Imported",
		tags: [],
	};
}

/** @param {string} query @param {AbortSignal} [signal] @returns {Promise<Paper[]>} */
export async function lookup(query, signal = undefined) {
	const term = query.trim();
	if (!term || term.length > 300)
		throw new Error("Enter a title, author or DOI (up to 300 characters).");
	const doi = doiFrom(term);
	if (!doi && /^(?:https?:|doi:|10\.\d+\/)/i.test(term))
		throw new Error("Enter a DOI or a doi.org link.");
	const url = new URL("https://api.crossref.org/works");
	if (doi) url.pathname += `/${encodeURIComponent(doi)}`;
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
	const message = (await readMetadata(response))?.message;
	const records = doi ? [message] : message?.items;
	if (!Array.isArray(records))
		throw new Error("Unexpected response from Crossref.");
	/** @type {Map<string,Paper>} */
	const found = new Map();
	for (const record of records.slice(0, 8)) {
		const paper = fromCrossref(record);
		if (paper && (!doi || paper.doi === doi)) found.set(paper.id, paper);
	}
	if (records.length && !found.size)
		throw new Error("Invalid paper metadata from Crossref.");
	return [...found.values()];
}

/** @param {Response} response */
async function readMetadata(response) {
	if (!response.body) throw new Error("Empty response from Crossref.");
	const reader = response.body.getReader();
	const decoder = new TextDecoder("utf-8", { fatal: true });
	let size = 0;
	let json = "";
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > 2 * 1024 * 1024) {
			await reader.cancel();
			throw new Error(
				"Crossref response too large. Try a more specific search.",
			);
		}
		try {
			json += decoder.decode(value, { stream: true });
		} catch {
			await reader.cancel().catch(() => {});
			throw new Error("Invalid UTF-8 in Crossref response. Try again later.");
		}
	}
	try {
		json += decoder.decode();
	} catch {
		throw new Error("Invalid UTF-8 in Crossref response. Try again later.");
	}
	let metadata;
	try {
		metadata = JSON.parse(json);
	} catch {
		throw new Error("Invalid response from Crossref.");
	}
	// Object member names are decoded before comparison. Do not silently
	// choose a DOI, title or other field from a contradictory response.
	if (hasDuplicateJsonFields(json))
		throw new Error(
			"Duplicate JSON field in Crossref response. Try again later.",
		);
	return metadata;
}
