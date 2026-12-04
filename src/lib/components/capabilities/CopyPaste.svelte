<script lang="ts">
	import { cellNamespace, graph, paper, pauseGraphToJSON } from "$lib/utils";
	import * as joint from "@joint/core";

	let {
		selectedCellViews = $bindable([]),
		localMousePoint = $bindable(),
	}: {
		selectedCellViews: joint.dia.CellView[];
		localMousePoint: joint.g.Point;
	} = $props();

	const MARKER = "uml-editor";

	/** Internal buffer (fallback when the system clipboard is unavailable). */
	let copiedCells: any[] = [];

	function isTyping(target: EventTarget | null): boolean {
		return (
			target instanceof HTMLElement &&
			(target.tagName === "INPUT" ||
				target.tagName === "TEXTAREA" ||
				target.isContentEditable)
		);
	}

	function copySelected(): void {
		if (selectedCellViews.length === 0) {
			return;
		}

		copiedCells = selectedCellViews.map((cellView) =>
			cellView.model.toJSON(),
		);

		navigator.clipboard
			?.writeText(JSON.stringify({ [MARKER]: 1, cells: copiedCells }))
			.catch(() => {});
	}

	async function readClipboardCells(): Promise<any[]> {
		try {
			const text = await navigator.clipboard.readText();
			const data = JSON.parse(text);
			if (data?.[MARKER] && Array.isArray(data.cells)) {
				return data.cells;
			}
		} catch {
			// no permission / not our data: fall back to the internal buffer
		}
		return copiedCells;
	}

	async function pasteCells(): Promise<void> {
		const cellsJSON = await readClipboardCells();
		if (cellsJSON.length === 0) {
			return;
		}

		// Materialize the cells in a scratch graph, then clone them (fresh ids, remapped links).
		const scratch = new joint.dia.Graph({}, { cellNamespace });
		scratch.fromJSON({ cells: structuredClone(cellsJSON) });
		const originalModels = scratch.getCells();

		const elements = originalModels.filter((model) => model.isElement());
		if (elements.length === 0) {
			return;
		}

		const bbox = scratch.getCellsBBox(elements);
		if (!bbox) {
			return;
		}

		const dx = localMousePoint.x - bbox.x;
		const dy = localMousePoint.y - bbox.y;

		const clonedCells = Object.values(scratch.cloneCells(originalModels));

		clonedCells.forEach((cell) => {
			if (cell.isElement()) {
				cell.translate(dx, dy);
			}
		});

		graph.startBatch("paste");
		graph.addCells(clonedCells);
		$pauseGraphToJSON = false;
		graph.stopBatch("paste");
		selectedCellViews = clonedCells.map((cell) =>
			paper.findViewByModel(cell),
		);
	}
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent): void => {
		if (!(event.ctrlKey || event.metaKey) || isTyping(event.target)) {
			return;
		}

		if (event.key === "c") {
			copySelected();
		}

		if (event.key === "v") {
			pasteCells();
		}
	}}
/>
