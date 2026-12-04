import { get, writable, type Writable } from "svelte/store";
import * as joint from "@joint/core";
import { graph, paper } from "$lib/utils";
import { diagramConfig, DEFAULT_DIAGRAM_CONFIG, type DiagramConfig } from "$lib";

// ---------------------------------------------------------------------------
// Small persisted stores
// ---------------------------------------------------------------------------

export function persisted<T>(key: string, initial: T): Writable<T> {
	let value = initial;
	if (typeof localStorage !== "undefined") {
		try {
			const stored = localStorage.getItem(key);
			if (stored !== null) {
				value = JSON.parse(stored);
			}
		} catch {
			// ignore corrupted values
		}
	}

	const store = writable<T>(value);
	store.subscribe((v) => {
		if (typeof localStorage !== "undefined") {
			localStorage.setItem(key, JSON.stringify(v));
		}
	});
	return store;
}

/** Title of the diagram (persisted, exported with the project, used for filenames). */
export const diagramTitle = persisted<string>("diagramTitle", "Untitled diagram");

/** Currently selected cell views; kept in sync by Editor.svelte. Used for "export selection". */
export const selection = writable<joint.dia.CellView[]>([]);

/** Dialog visibility (components mounted in Editor.svelte). */
export const settingsOpen = writable(false);
export const helpOpen = writable(false);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function slugify(text: string): string {
	return (
		text
			.normalize("NFKD")
			.replace(/[̀-ͯ]/g, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "diagram"
	);
}

function baseFilename(suffix = ""): string {
	return slugify(get(diagramTitle)) + suffix;
}

function download(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type CellsInput = joint.dia.CellView[] | undefined;

const PADDING = 10;

// ---------------------------------------------------------------------------
// Font embedding (exported SVG/PNG must not depend on the page CSS)
// ---------------------------------------------------------------------------

/** Families the app loads from a web font (see app.html); value = stylesheet that declares them. */
const WEB_FONT_STYLESHEETS: Record<string, string> = {
	"cascadia code":
		"https://fonts.googleapis.com/css2?family=Cascadia+Code:ital,wght@0,200..700;1,200..700&display=swap",
};

const fontCssCache = new Map<string, Promise<string>>();

function toBase64(buffer: ArrayBuffer): string {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}

function primaryFamily(fontFamily: string): string {
	return fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, "");
}

/** `@font-face` rule with the font file inlined as a base64 data URL ("" if unavailable). */
async function loadEmbeddedFontCss(family: string): Promise<string> {
	const sheetUrl = WEB_FONT_STYLESHEETS[family.toLowerCase()];
	if (!sheetUrl) {
		return "";
	}

	const css = await (await fetch(sheetUrl)).text();
	// The sheet has one @font-face per unicode-range subset: embed only the latin one.
	const blocks = css.match(/(?:\/\*[^*]*\*\/\s*)?@font-face\s*{[^}]*}/g) ?? [];
	// The sheet also has italic faces (often listed first): take the upright latin one.
	const upright = blocks.filter((b) => /font-style:\s*normal/.test(b));
	const candidates = upright.length ? upright : blocks;
	const block = candidates.find((b) => /\/\*\s*latin\s*\*\//.test(b)) ?? candidates[candidates.length - 1];
	const url = block && /url\(([^)]+)\)/.exec(block)?.[1].replace(/^["']|["']$/g, "");
	if (!url) {
		return "";
	}

	const response = await fetch(url);
	const mime = response.headers.get("content-type")?.split(";")[0] || "font/woff2";
	const data = toBase64(await response.arrayBuffer());
	const weight = /font-weight:\s*([^;]+);/.exec(block)?.[1] ?? "300";
	return `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight}; src: url(data:${mime};base64,${data}) format('woff2'); }`;
}

async function fontStyleText(): Promise<string> {
	const fontFamily = get(diagramConfig).fontFamily || "monospace";
	const family = primaryFamily(fontFamily);

	let faces = "";
	try {
		if (!fontCssCache.has(family)) {
			fontCssCache.set(family, loadEmbeddedFontCss(family));
		}
		faces = await fontCssCache.get(family)!;
	} catch (err) {
		fontCssCache.delete(family);
		console.warn("Could not embed font, falling back to monospace", err);
	}

	// Mirrors app.css (`*:not(tspan)`): light weight on <text>, while <tspan>s keep
	// their own weight (bold class names and types).
	return `${faces}\ntext { font-family: '${family}', monospace; font-weight: 300; }\ntspan { font-family: '${family}', monospace; }`;
}

async function buildSVG(
	cellViews?: CellsInput,
): Promise<{ svg: SVGSVGElement; width: number; height: number } | undefined> {
	const original = paper.el.querySelector("svg");
	if (!original) {
		return;
	}

	const selected = cellViews && cellViews.length > 0 ? cellViews : undefined;
	let x: number, y: number, width: number, height: number;

	if (selected) {
		const rects = selected.map((view) => view.getBBox());
		const left = Math.min(...rects.map((r) => r.x));
		const top = Math.min(...rects.map((r) => r.y));
		const right = Math.max(...rects.map((r) => r.x + r.width));
		const bottom = Math.max(...rects.map((r) => r.y + r.height));
		x = left;
		y = top;
		width = right - left;
		height = bottom - top;
	} else {
		const bbox = paper.getContentBBox();
		if (!bbox || (bbox.width === 0 && bbox.height === 0)) {
			return;
		}
		({ x, y, width, height } = bbox);
	}

	x -= PADDING;
	y -= PADDING;
	width += 2 * PADDING;
	height += 2 * PADDING;

	const svg = original.cloneNode(true) as SVGSVGElement;
	svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	svg.setAttribute("width", `${width}`);
	svg.setAttribute("height", `${height}`);
	svg.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
	svg.removeAttribute("style");

	svg.querySelector(".joint-grid-layer")?.remove();
	svg.querySelector(".joint-tools-layer")?.remove();

	if (selected) {
		const keep = new Set(selected.map((view) => String(view.model.id)));
		svg.querySelectorAll("[model-id]").forEach((node) => {
			if (!keep.has(node.getAttribute("model-id") ?? "")) {
				node.remove();
			}
		});
	}

	const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
	style.textContent = await fontStyleText();
	svg.insertBefore(style, svg.firstChild);

	return { svg, width, height };
}

// ---------------------------------------------------------------------------
// Export (all functions accept an optional selection of cell views)
// ---------------------------------------------------------------------------

export async function exportSVG(cellViews?: CellsInput): Promise<void> {
	const built = await buildSVG(cellViews);
	if (!built) {
		return;
	}

	download(
		new Blob([new XMLSerializer().serializeToString(built.svg)], {
			type: "image/svg+xml;charset=utf-8",
		}),
		`${baseFilename(cellViews?.length ? "-selection" : "")}.svg`,
	);
}

export async function exportPNG(cellViews?: CellsInput): Promise<void> {
	const built = await buildSVG(cellViews);
	if (!built) {
		return;
	}

	const { svg, width, height } = built;

	const url = URL.createObjectURL(
		new Blob([new XMLSerializer().serializeToString(svg)], {
			type: "image/svg+xml;charset=utf-8",
		}),
	);

	try {
		const image = new Image();
		await new Promise<void>((resolve, reject) => {
			image.onload = () => resolve();
			image.onerror = () => reject(new Error("Could not render SVG"));
			image.src = url;
		});
		// Make sure the embedded font is decoded before drawing to the canvas.
		await image.decode().catch(() => {});
		await new Promise((resolve) => setTimeout(resolve, 50));

		const scale = 2;
		const canvas = document.createElement("canvas");
		canvas.width = Math.ceil(width * scale);
		canvas.height = Math.ceil(height * scale);
		const context = canvas.getContext("2d")!;
		context.fillStyle = "white";
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.drawImage(image, 0, 0, canvas.width, canvas.height);

		const blob = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, "image/png"),
		);
		if (blob) {
			download(blob, `${baseFilename(cellViews?.length ? "-selection" : "")}.png`);
		}
	} catch (err) {
		console.error(err);
		alert("Could not export PNG.");
	} finally {
		URL.revokeObjectURL(url);
	}
}

export function exportJSON(cellViews?: CellsInput): void {
	const models = cellViews && cellViews.length > 0 ? cellViews.map((view) => view.model) : undefined;
	const graphJSON = models
		? { cells: models.map((cell) => cell.toJSON()) }
		: graph.toJSON();

	const payload = {
		title: get(diagramTitle),
		config: get(diagramConfig),
		graph: graphJSON,
	};

	download(
		new Blob([JSON.stringify(payload)], { type: "application/json" }),
		`${baseFilename(models ? "-selection" : "")}.json`,
	);
}

export const exportSelectionSVG = (): Promise<void> => exportSVG(get(selection));
export const exportSelectionPNG = (): Promise<void> => exportPNG(get(selection));
export const exportSelectionJSON = (): void => exportJSON(get(selection));

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

function pickJSONFile(onJSON: (json: any, file: File) => void): void {
	const input = document.createElement("input");
	input.type = "file";
	input.accept = ".json";

	input.addEventListener("change", async (event: Event) => {
		const file = (event.target as HTMLInputElement).files?.item(0);
		if (!file) {
			return;
		}

		try {
			onJSON(JSON.parse(await file.text()), file);
		} catch (err) {
			alert("Invalid JSON file.");
			console.error(err);
		}
	});

	input.click(); // Must happen inside user event
}

export function mergeConfig(partial: any): DiagramConfig {
	const defaults = DEFAULT_DIAGRAM_CONFIG;
	return {
		...defaults,
		...(partial ?? {}),
		defaultStyle: { ...defaults.defaultStyle, ...(partial?.defaultStyle ?? {}) },
	};
}

/** Applies grid size / config-dependent rendering to the live paper and elements. */
export function applyConfigToPaper(): void {
	paper.setGridSize(get(diagramConfig).gridSize);
	paper.setGrid({ name: "fixedDot" });
	graph.getElements().forEach((element) => {
		const update = (element as any).update;
		if (typeof update === "function") {
			update.call(element);
		}
	});
}

export function importJSON(): void {
	pickJSONFile((json, file) => {
		// New shape: { title, config?, graph }. Legacy shape: plain graph JSON.
		const isProject = json && typeof json === "object" && json.graph && !json.cells;
		const graphJSON = isProject ? json.graph : json;

		// Import replaces the whole diagram: graph "reset" clears the undo/redo history
		// (see history.ts) and saves the new diagram.
		graph.fromJSON(graphJSON);

		if (isProject) {
			if (typeof json.title === "string") {
				diagramTitle.set(json.title);
			}
			if (json.config) {
				diagramConfig.set(mergeConfig(json.config));
				applyConfigToPaper();
			}
		} else {
			diagramTitle.set(file.name.replace(/\.json$/i, ""));
		}
	});
}

export function exportConfig(): void {
	download(
		new Blob([JSON.stringify(get(diagramConfig), null, 2)], {
			type: "application/json",
		}),
		"uml-editor-config.json",
	);
}

export function importConfig(onDone?: (config: DiagramConfig) => void): void {
	pickJSONFile((json) => {
		const config = mergeConfig(json);
		diagramConfig.set(config);
		applyConfigToPaper();
		onDone?.(config);
	});
}
