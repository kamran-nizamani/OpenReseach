export interface Paper {
	id: string;
	title: string;
	authors: string;
	source: string;
	year: number | null;
	venue: string;
	type: string;
	abstract: string;
	tags: string[];
	doi?: string;
	citations?: number | null;
	problem?: string;
	approach?: string;
	finding?: string;
	question?: string;
}
export interface Workspace {
	saved: string[];
	imports: Paper[];
	notes: Record<string, string>;
	collections: { name: string; ids: string[] }[];
	lastRead: string;
}
export interface Filters {
	query: string;
	type: string;
	view: string;
	order: string;
}
export type Navigate = (tab: string, collection?: string) => void;
export type OpenPaper = (p: Paper) => void;
export type Update = (ws: Workspace) => void;
export type Toggle = (id: string) => void;
export interface BrowseProps {
	ws: Workspace;
	catalog: Paper[];
	openPaper: OpenPaper;
	toggleSave: Toggle;
	compare: string[];
	toggleCompare: Toggle;
}
export interface DialogProps {
	title: string;
	ws: Workspace;
	update: Update;
	nav: Navigate;
	selected: Paper;
	catalog: Paper[];
	close: () => void;
	openPaper: OpenPaper;
	onImport: OpenPaper;
}
export interface CrossrefRecord {
	DOI?: string;
	title?: string[];
	author?: { name?: string; given?: string; family?: string }[];
	published?: { "date-parts"?: number[][] };
	"is-referenced-by-count"?: number;
	"container-title"?: string[];
	publisher?: string;
	abstract?: string;
}
