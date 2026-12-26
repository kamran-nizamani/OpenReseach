/** @import {Paper,Workspace,Navigate,BrowseProps} from "./types" */
import { useState, useMemo, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
	Search,
	BookOpen,
	Library,
	GitCompare,
	ChevronRight,
	Sparkles,
	Plus,
	Menu,
	X,
	ArrowUpRight,
	Command,
} from "lucide-react";
import { papers } from "./papers.js";
import {
	importPaper,
	initialWorkspace,
	readWorkspace,
	storageKey,
	toggleSaved,
} from "./workspace.js";
import { Discover, LibraryView } from "./Browse.jsx";
import { Reader, Compare } from "./Reader.jsx";
import { WorkspaceDialog } from "./Dialogs.jsx";
import "./styles.css";

function loadWorkspace() {
	try {
		const raw = localStorage.getItem(storageKey);
		return { ws: readWorkspace(raw), raw, error: "" };
	} catch {
		return {
			ws: initialWorkspace(),
			raw: undefined,
			error:
				"Cannot read browser storage. Changes will only last in this tab. Existing data has been left untouched.",
		};
	}
}
const conflictWarning =
	"The workspace changed in another tab. Export your current workspace from Library before reloading. This tab is no longer saving.";

function useWorkspace() {
	const [state, setState] = useState(loadWorkspace);
	const snapshot = useRef(state.raw);
	const warning = useRef(state.error);
	useEffect(() => {
		/** @param {StorageEvent} event */
		function storageChanged(event) {
			if (snapshot.current === undefined) return;
			if (event.key !== storageKey && event.key !== null) return;
			try {
				if (
					event.storageArea !== localStorage ||
					localStorage.getItem(storageKey) === snapshot.current
				)
					return;
			} catch {
				// If storage became inaccessible, the next attempted save handles it.
				return;
			}
			snapshot.current = undefined;
			warning.current = conflictWarning;
			setState((previous) => ({
				...previous,
				error: conflictWarning,
				raw: undefined,
			}));
		}
		window.addEventListener("storage", storageChanged);
		return () => window.removeEventListener("storage", storageChanged);
	}, []);
	/** @param {Workspace} ws */
	function update(ws) {
		let error = warning.current;
		if (snapshot.current !== undefined) {
			try {
				if (localStorage.getItem(storageKey) !== snapshot.current) {
					error = conflictWarning;
					snapshot.current = undefined;
				} else {
					const raw = JSON.stringify(ws);
					localStorage.setItem(storageKey, raw);
					snapshot.current = raw;
					error = "";
				}
			} catch {
				error =
					"Could not save to this browser. Copy your notes before closing this tab.";
			}
		}
		warning.current = error;
		setState({ ws, error, raw: snapshot.current });
	}
	return { ws: state.ws, error: state.error, update };
}

/** @param {{mobile:boolean,setMobile:(open:boolean)=>void,tab:string,nav:Navigate,ws:Workspace,compare:string[],collection:string,setDialog:(title:string)=>void}} props */
function Sidebar({
	mobile,
	setMobile,
	tab,
	nav,
	ws,
	compare,
	collection,
	setDialog,
}) {
	const saved = ws.saved;
	return (
		<aside className={mobile ? "sidebar open" : "sidebar"} id="navigation">
			<div className="brand">
				<div className="logo">
					<Sparkles size={17} />
				</div>
				<div>
					<b>OpenResearch</b>
					<span>Research workspace</span>
				</div>
				<button
					type="button"
					aria-label="Close navigation"
					className="close"
					onClick={() => setMobile(false)}
				>
					<X />
				</button>
			</div>
			<div className="workspace-label">WORKSPACE</div>
			<nav>
				{["Discover", "Library", "Reader", "Compare"].map((x) => (
					<button
						type="button"
						key={x}
						aria-current={tab === x ? "page" : undefined}
						className={tab === x ? "nav active" : "nav"}
						onClick={() => nav(x)}
					>
						{x === "Discover" ? (
							<Search />
						) : x === "Library" ? (
							<Library />
						) : x === "Reader" ? (
							<BookOpen />
						) : (
							<GitCompare />
						)}
						{x}
						<span>
							{x === "Library" && saved.length
								? saved.length
								: x === "Compare" && compare.length
									? compare.length
									: ""}
						</span>
					</button>
				))}
			</nav>
			<div className="workspace-label collections-label">COLLECTIONS</div>
			{ws.collections.map((c, i) => (
				<button
					type="button"
					className="collection"
					key={c.name}
					aria-pressed={tab === "Library" && c.name === collection}
					onClick={() => nav("Library", c.name)}
				>
					<span className={`dot d${i % 3}`} />
					{c.name}
				</button>
			))}
			<div className="side-card">
				<div className="side-icon">
					<Sparkles size={15} />
				</div>
				<b>Research Copilot</b>
				<p>Review findings and explore questions for your current paper.</p>
				<button type="button" onClick={() => setDialog("Research Copilot")}>
					Open Copilot <ArrowUpRight size={13} />
				</button>
			</div>
			<div className="profile">
				<div className="avatar">R</div>
				<div>
					<b>Researcher</b>
					<span>Local workspace</span>
				</div>
			</div>
		</aside>
	);
}

function App() {
	const { ws, update, error } = useWorkspace();
	const [tab, setTab] = useState("Discover"),
		[mobile, setMobile] = useState(false);
	const [dialog, setDialog] = useState(""),
		[collection, setCollection] = useState("");
	const [compare, setCompare] = useState(/** @type {string[]} */ ([])),
		[toast, notify] = useState("");
	const [filters, setFilters] = useState({
		query: "",
		type: "All",
		view: "grid",
		order: "Relevance",
	});
	/** @type {Paper[]} */
	const catalog = useMemo(() => [...ws.imports, ...papers], [ws.imports]);
	const selected = catalog.find((p) => p.id === ws.lastRead) ?? papers[0];
	useEffect(() => {
		/** @param {KeyboardEvent} event */
		function keys(event) {
			if (event.key === "Escape" && !dialog) setMobile(false);
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				if (!dialog) setDialog("Search");
			}
		}
		window.addEventListener("keydown", keys);
		return () => window.removeEventListener("keydown", keys);
	}, [dialog]);
	useEffect(() => {
		if (!toast) return;
		const timer = setTimeout(() => notify(""), 2800);
		return () => clearTimeout(timer);
	}, [toast]);
	/** @param {string} name */
	function nav(name, group = "") {
		setTab(name);
		if (name === "Library") setCollection(group);
		setMobile(false);
		setDialog("");
		window.scrollTo(0, 0);
	}
	/** @param {Paper} p */
	function openPaper(p) {
		update({ ...ws, lastRead: p.id });
		nav("Reader");
	}
	/** @param {string} id */
	function toggleCompare(id) {
		if (compare.includes(id)) setCompare(compare.filter((x) => x !== id));
		else if (compare.length < 3) setCompare([...compare, id]);
		else notify("Compare supports up to 3 papers");
	}
	/** @type {BrowseProps} */
	const common = {
		ws,
		catalog,
		openPaper,
		toggleSave: (id) => update(toggleSaved(ws, id)),
		compare,
		toggleCompare,
	};
	return (
		<div className="app">
			<Sidebar
				{...{ mobile, setMobile, tab, nav, ws, compare, collection, setDialog }}
			/>
			{mobile && (
				<button
					type="button"
					className="scrim"
					onClick={() => setMobile(false)}
					aria-label="Dismiss navigation"
				/>
			)}
			<main>
				<header>
					<button
						type="button"
						className="hamb"
						aria-label="Open navigation"
						aria-expanded={mobile}
						aria-controls="navigation"
						onClick={() => setMobile(true)}
					>
						<Menu />
					</button>
					<div className="crumb">
						<span>{tab}</span>
						{tab === "Reader" && (
							<>
								<ChevronRight size={14} />
								<span className="muted">{selected.title}</span>
							</>
						)}
					</div>
					<div className="header-actions">
						<button
							type="button"
							aria-label="Search workspace"
							className="command"
							onClick={() => setDialog("Search")}
						>
							<Command size={13} />
							<span>Search</span>
							<kbd>{navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} K</kbd>
						</button>
						<button
							type="button"
							className="header-btn"
							onClick={() => setDialog("Import paper")}
						>
							<Plus size={16} /> Import
						</button>
					</div>
				</header>
				{error && (
					<p className="warning" role="alert">
						{error}
					</p>
				)}
				{tab === "Discover" && (
					<Discover {...common} {...{ filters, setFilters, setDialog }} />
				)}
				{tab === "Library" && (
					<LibraryView
						{...common}
						{...{ collection, update, nav, setDialog }}
					/>
				)}
				{tab === "Reader" && (
					<Reader
						{...common}
						{...{ update, error, notify }}
						p={selected}
						back={() => nav("Library", collection)}
					/>
				)}
				{tab === "Compare" && (
					<Compare
						papers={compare
							.map((id) => catalog.find((p) => p.id === id))
							.filter((p) => p !== undefined)}
						{...{ openPaper, toggleCompare, nav }}
					/>
				)}
			</main>
			{dialog && (
				<WorkspaceDialog
					title={dialog}
					{...{ ws, update, nav, selected, openPaper, catalog }}
					close={() => setDialog("")}
					onImport={(p) => {
						update(importPaper(ws, p));
						nav("Reader");
					}}
				/>
			)}
			{toast && (
				<div role="status" className="toast">
					{toast}
				</div>
			)}
		</div>
	);
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");
createRoot(root).render(<App />);
