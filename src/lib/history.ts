/**
 * Command-based undo/redo history (see docs/agile2 "History a comandi").
 *
 * A Command groups every Change (cell id, before JSON, after JSON) produced
 * between begin() and commit(). Undo/redo re-apply the stored JSON WITHOUT
 * changing cell ids. `before` absent = the cell was created, `after` absent =
 * the cell was deleted.
 *
 * Changes made while no command is open are collected in an implicit command
 * that is committed at the end of the current task (microtask).
 *
 * Persistence: the diagram is saved to localStorage on commit / undo / redo /
 * cancel / saveNow(). The history itself is NOT persisted (a reload starts with
 * empty stacks). graph "reset" (e.g. import, initial load) clears the stacks.
 *
 * Cells carrying the attribute `ephemeral: true` (rubber band, link preview)
 * are ignored by the history and never saved.
 */
import * as joint from "@joint/core";
import { writable, type Readable } from "svelte/store";
import { graph } from "$lib/utils";
import { recordingState, isRecording } from "$lib/recording";

export { isRecording };

type CellJSON = Record<string, any>;

interface Change {
	id: string;
	before?: CellJSON;
	after?: CellJSON;
}

interface Command {
	label: string;
	changes: Change[];
}

export interface AppliedEvent {
	kind: "undo" | "redo" | "cancel";
	touched: string[];
}

export const HISTORY_LIMIT = 100;

const undoStack: Command[] = [];
const redoStack: Command[] = [];

const canUndoStore = writable(false);
const canRedoStore = writable(false);
export const canUndo: Readable<boolean> = { subscribe: canUndoStore.subscribe };
export const canRedo: Readable<boolean> = { subscribe: canRedoStore.subscribe };

const listeners = new Set<(event: AppliedEvent) => void>();

/** Last committed JSON of every (non ephemeral) cell. */
const cache = new Map<string, CellJSON>();

interface OpenCommand {
	label: string;
	/** First-seen `before` per touched id (undefined = did not exist). Insertion ordered. */
	touched: Map<string, CellJSON | undefined>;
}

let open: OpenCommand | undefined;
let applying = false;
let microtaskScheduled = false;

function ephemeral(cell: joint.dia.Cell): boolean {
	return !!cell.get("ephemeral");
}

function snapshot(cell: joint.dia.Cell): CellJSON {
	return structuredClone(cell.toJSON());
}

function deepEqual(a: any, b: any): boolean {
	if (a === b) {
		return true;
	}
	if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
		return false;
	}
	if (Array.isArray(a) !== Array.isArray(b)) {
		return false;
	}
	const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
	const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
	if (keysA.length !== keysB.length) {
		return false;
	}
	return keysA.every((k) => deepEqual(a[k], b[k]));
}

function updateFlags(): void {
	canUndoStore.set(undoStack.length > 0);
	canRedoStore.set(redoStack.length > 0);
}

function rebuildCache(): void {
	cache.clear();
	for (const cell of graph.getCells()) {
		if (!ephemeral(cell)) {
			cache.set(String(cell.id), snapshot(cell));
		}
	}
}

function refreshCache(ids: Iterable<string>): void {
	for (const id of [...ids]) {
		const cell = graph.getCell(id);
		if (cell && !ephemeral(cell)) {
			cache.set(id, snapshot(cell));
		} else {
			cache.delete(id);
		}
	}
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/** Writes the diagram to localStorage ("diagram"); ephemeral cells are skipped. */
export function saveNow(): void {
	if (typeof localStorage === "undefined") {
		return;
	}
	const json = graph.toJSON();
	json.cells = json.cells.filter((cell: CellJSON) => !cell.ephemeral);
	localStorage.setItem("diagram", JSON.stringify(json));
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

function touch(cell: unknown): void {
	if (applying || !(cell instanceof joint.dia.Cell) || ephemeral(cell)) {
		return;
	}
	if (!open) {
		open = { label: "change", touched: new Map() };
	}
	const id = String(cell.id);
	if (!open.touched.has(id)) {
		open.touched.set(id, cache.get(id));
	}
	if (recordingState.depth === 0 && !microtaskScheduled) {
		microtaskScheduled = true;
		queueMicrotask(() => {
			microtaskScheduled = false;
			if (recordingState.depth === 0) {
				finalize();
			}
		});
	}
}

/** Builds the changes of a command (skipping no-ops). `after` is read from the live graph. */
function collect(command: OpenCommand): Change[] {
	const changes: Change[] = [];
	for (const [id, before] of command.touched) {
		const cell = graph.getCell(id);
		const after = cell ? snapshot(cell) : undefined;
		if (!deepEqual(before, after)) {
			changes.push({ id, before, after });
		}
	}
	return changes;
}

function finalize(): void {
	const command = open;
	open = undefined;
	recordingState.depth = 0;
	if (!command) {
		return;
	}
	const changes = collect(command);
	refreshCache(command.touched.keys());
	if (changes.length === 0) {
		return;
	}
	undoStack.push({ label: command.label, changes });
	while (undoStack.length > HISTORY_LIMIT) {
		undoStack.shift();
	}
	redoStack.length = 0;
	updateFlags();
	saveNow();
}

/** Opens a command; nested calls only increment a depth counter. */
export function begin(label: string): void {
	recordingState.depth++;
	if (!open) {
		open = { label, touched: new Map() };
	} else if (recordingState.depth === 1) {
		// An implicit command was already collecting: adopt it.
		open.label = label;
	}
}

/** Closes the command (when the depth reaches 0) and records it if something really changed. */
export function commit(): void {
	if (recordingState.depth > 0) {
		recordingState.depth--;
	}
	if (recordingState.depth === 0) {
		finalize();
	}
}

/** True while a command is open. */

export function transact<T>(label: string, fn: () => T): T {
	begin(label);
	try {
		return fn();
	} finally {
		commit();
	}
}

// ---------------------------------------------------------------------------
// Applying (undo / redo / cancel)
// ---------------------------------------------------------------------------

/**
 * Moves the graph to the given target states (undefined target = the cell must
 * not exist). Order: remove links, remove elements, add elements, add links, modify.
 */
function applyStates(items: { id: string; target?: CellJSON }[]): void {
	applying = true;
	try {
		const toRemove: string[] = [];
		const toAdd: CellJSON[] = [];
		const toModify: { id: string; json: CellJSON }[] = [];

		for (const { id, target } of items) {
			const cell = graph.getCell(id);
			if (!target) {
				if (cell) {
					toRemove.push(id);
				}
			} else if (!cell) {
				toAdd.push(target);
			} else if (cell.get("type") !== target.type) {
				toRemove.push(id);
				toAdd.push(target);
			} else {
				toModify.push({ id, json: target });
			}
		}

		const removable = toRemove
			.map((id) => graph.getCell(id))
			.filter((cell): cell is joint.dia.Cell => !!cell);
		for (const cell of removable.filter((c) => c.isLink())) {
			cell.remove();
		}
		for (const cell of removable.filter((c) => !c.isLink())) {
			if (graph.getCell(cell.id)) {
				cell.remove();
			}
		}

		const isLinkJSON = (json: CellJSON): boolean => !!json.source || !!json.target;
		for (const json of toAdd.filter((j) => !isLinkJSON(j))) {
			graph.addCell(structuredClone(json) as any);
		}
		for (const json of toAdd.filter(isLinkJSON)) {
			graph.addCell(structuredClone(json) as any);
		}

		for (const { id, json } of toModify) {
			const cell = graph.getCell(id);
			if (!cell) {
				continue;
			}
			const { id: _id, type: _type, ...attrs } = structuredClone(json);
			for (const key of Object.keys(cell.attributes)) {
				if (key !== "id" && key !== "type" && !(key in attrs)) {
					cell.unset(key);
				}
			}
			cell.set(attrs);
		}
	} finally {
		// Render-time reactions may still change cells later in this task: absorb them.
		queueMicrotask(() => {
			applying = false;
			rebuildCache();
		});
	}
}

function notify(kind: AppliedEvent["kind"], touched: string[]): void {
	refreshCache(touched);
	saveNow();
	for (const listener of [...listeners]) {
		listener({ kind, touched });
	}
}

/** Commits whatever is still open (stale command) before undo/redo. */
function flushOpen(): void {
	if (open || recordingState.depth > 0) {
		finalize();
	}
}

export function undo(): void {
	flushOpen();
	const command = undoStack.pop();
	if (!command) {
		return;
	}
	applyStates([...command.changes].reverse().map((c) => ({ id: c.id, target: c.before })));
	redoStack.push(command);
	updateFlags();
	notify("undo", command.changes.map((c) => c.id));
}

export function redo(): void {
	flushOpen();
	const command = redoStack.pop();
	if (!command) {
		return;
	}
	applyStates(command.changes.map((c) => ({ id: c.id, target: c.after })));
	undoStack.push(command);
	updateFlags();
	notify("redo", command.changes.map((c) => c.id));
}

/** Closes the open command WITHOUT recording it and reverts its changes on the graph. */
export function cancel(): void {
	const command = open;
	open = undefined;
	recordingState.depth = 0;
	if (!command) {
		return;
	}
	const ids = [...command.touched.keys()];
	applyStates([...command.touched].reverse().map(([id, before]) => ({ id, target: before })));
	notify("cancel", ids);
}

/** Subscribes to "after undo/redo/cancel" notifications; returns the unsubscribe function. */
export function onApplied(cb: (event: AppliedEvent) => void): () => void {
	listeners.add(cb);
	return () => {
		listeners.delete(cb);
	};
}

// ---------------------------------------------------------------------------
// Graph listeners
// ---------------------------------------------------------------------------

graph.on("add remove change", (cell: unknown) => touch(cell));

graph.on("reset", () => {
	open = undefined;
	recordingState.depth = 0;
	undoStack.length = 0;
	redoStack.length = 0;
	updateFlags();
	rebuildCache();
	saveNow();
});

// JointJS built-in interactions (tools, link dragging...) announce themselves with batches.
graph.on("batch:start", () => begin("batch"));
graph.on("batch:stop", () => commit());
