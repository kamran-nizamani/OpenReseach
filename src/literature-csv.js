/** @import {Paper} from "./types" */

// Quote every field and double embedded quotes. Neutralize common spreadsheet
// formula prefixes, including after leading whitespace/control characters.
// This is a defensive export convention, not a guarantee for all spreadsheet
// importers or files that are later re-saved.
/** @param {string|number|null|undefined} value */
function csvCell(value) {
	const text = value == null ? "" : String(value);
	const safe =
		/^[\s\p{Cc}]*[=+\-@＝＋－＠]/u.test(text) || /^\s*[\t\r\n]/u.test(text)
			? "'" + text
			: text;
	return `"${safe.replaceAll('"', '""')}"`;
}

/** Create a UTF-8 metadata table, not a workspace backup.
 * No notes, abstracts, findings, or collection names are exported.
 * @param {readonly Paper[]} list
 */
export function literatureCsv(list) {
	const headers = [
		"Title",
		"Authors",
		"Year",
		"Venue",
		"DOI",
		"Source URL",
		"Type",
		"Recorded citations",
	];
	const rows = list.map((paper) => [
		paper.title,
		paper.authors,
		paper.year,
		paper.venue,
		paper.doi,
		paper.source,
		paper.type,
		paper.citations,
	]);
	return (
		"\uFEFF" +
		[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") +
		"\r\n"
	);
}
