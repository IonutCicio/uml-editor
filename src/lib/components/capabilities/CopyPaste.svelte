<script lang="ts">
	import { graph, paper, pauseGraphToJSON } from "$lib/utils";
	import * as joint from "@joint/core";

	let {
		selectedCellViews = $bindable([]),
		localMousePoint = $bindable(),
	}: {
		selectedCellViews: joint.dia.CellView[];
		localMousePoint: joint.g.Point;
	} = $props();

	let copiedViews: joint.dia.CellView[] = [];

	function pasteCopiedCellViews(): void {
		if (copiedViews.length === 0) {
			return;
		}

		const originalModels = copiedViews.map((cellView) => cellView.model);
		const elements = originalModels.filter((model) => model.isElement());

		if (elements.length === 0) {
			return;
		}

		const bbox = graph.getCellsBBox(elements);
		if (!bbox) {
			return;
		}

		const dx = localMousePoint.x - bbox.x;
		const dy = localMousePoint.y - bbox.y;

		const clonedMap = graph.cloneCells(originalModels);
		const clonedCells = Object.values(clonedMap);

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
		if (!(event.ctrlKey || event.metaKey)) {
			return;
		}

		if (event.key === "c") {
			copiedViews = selectedCellViews;
		}

		if (event.key === "v") {
			pasteCopiedCellViews();
		}
	}}
/>
