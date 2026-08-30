<script lang="ts">
	import { graph, pauseGraphToJSON } from "$lib/utils";
	import { Undo, Redo } from "@lucide/svelte";
	import { onMount } from "svelte";

	const HISTORY_SIZE: number = 20;

	let history: any[] = new Array(HISTORY_SIZE);
	let history_length: number = $state(0);
	let history_index: number = $state(-1);

	onMount((): void => {
		history_index++;
		history_length++;
		history[history_index] = graph.cloneCells(graph.getCells());
	});

	graph.on("add remove change batch:stop", (): void => {
		if ($pauseGraphToJSON) {
			return;
		}

		const clonedGraphCells = graph.cloneCells(graph.getCells());

		if (history_index < history_length - 1) {
			history_index++;
			history_length = history_index + 1;
			history[history_index] = clonedGraphCells;
			return;
		}

		if (history_length >= HISTORY_SIZE) {
			history.shift();
			history.push(clonedGraphCells);
			return;
		}

		history_index++;
		history_length++;
		history[history_index] = clonedGraphCells;
	});

	function undo(): void {
		if (history_index > 0) {
			history_index--;
			graph.resetCells(Object.values(history[history_index]));
			localStorage.setItem("diagram", JSON.stringify(graph.toJSON()));
		}
	}

	function redo(): void {
		if (history_index < history_length - 1) {
			history_index++;
			graph.resetCells(Object.values(history[history_index]));
			localStorage.setItem("diagram", JSON.stringify(graph.toJSON()));
		}
	}
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent): void => {
		if (!(event.ctrlKey || event.metaKey)) {
			return;
		}

		if (event.key === "z") {
			event.preventDefault();
			undo();
			return;
		}

		if (event.key === "Z") {
			event.preventDefault();
			redo();
			return;
		}
	}}
/>

<button title="Undo" class="icon" onclick={undo} disabled={history_index <= 0}>
	<Undo size={16} />
</button>
<button
	title="Redo"
	class="icon"
	onclick={redo}
	disabled={history_index === history_length - 1}
>
	<Redo size={16} />
</button>
