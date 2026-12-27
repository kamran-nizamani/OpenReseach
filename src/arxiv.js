/** @import {Paper} from "./types" */
import { papers } from "./papers.js";

/** Normalize modern arXiv identifiers only; never convert a version to "latest".
 * @param {unknown} value
 */
export function arxivId(value) {
	if (typeof value !== "string" || value.length > 300) return null;
	const term = value.trim();
	const id = term.startsWith("https://arxiv.org/pdf/")
		? term.slice("https://arxiv.org/pdf/".length).replace(/\.pdf$/, "")
		: term.replace(/^(https:\/\/arxiv\.org\/abs\/|arxiv:\s*)/i, "");
	return /^\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}(?:v[1-9]\d{0,8})?$/.test(id)
		? id
		: null;
}

/** @param {string} id */
export function arxivVenue(id) {
	const version = id.match(/v\d+$/)?.[0];
	return version ? `arXiv (version ${version})` : "arXiv (latest, not pinned)";
}

/** @param {string} value @param {string} title @param {string} authors @param {string} year @returns {Paper} */
export function manualArxiv(value, title, authors, year) {
	const id = arxivId(value);
	if (!id)
		throw new Error(
			"Enter a modern arXiv ID or an exact arxiv.org abs/pdf URL.",
		);
	const source = `https://arxiv.org/abs/${id}`;
	const existing = papers.find((p) => arxivId(p.source) === id);
	if (existing) return existing;
	title = title.trim();
	authors = authors.trim();
	year = year.trim();
	if (!title || title.length > 500 || authors.length > 500)
		throw new Error(
			"Enter a paper title and optional authors (up to 500 characters each).",
		);
	if (year && !/^[1-9]\d{3}$/.test(year))
		throw new Error("Enter a four-digit year or leave it blank.");
	return {
		id: `arxiv:${id}`,
		source,
		title,
		authors: authors || "Unknown author",
		year: year ? Number(year) : null,
		venue: arxivVenue(id),
		type: "Manual arXiv",
		abstract: "",
		tags: [],
		citations: null,
	};
}

/** @param {Paper} p */
export function validManualArxiv(p) {
	const id = arxivId(p.source);
	return Boolean(
		id &&
			p.id === `arxiv:${id}` &&
			p.source === `https://arxiv.org/abs/${id}` &&
			p.type === "Manual arXiv" &&
			p.venue === arxivVenue(id) &&
			p.doi === undefined &&
			p.abstract === "" &&
			p.citations === null &&
			typeof p.title === "string" &&
			p.title.trim() &&
			p.title.length <= 500 &&
			typeof p.authors === "string" &&
			p.authors.trim() &&
			p.authors.length <= 500 &&
			(p.year === null ||
				(Number.isInteger(p.year) && p.year >= 1000 && p.year <= 9999)) &&
			!papers.some((paper) => arxivId(paper.source) === id),
	);
}
