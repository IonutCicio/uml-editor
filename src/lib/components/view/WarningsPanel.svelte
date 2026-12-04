<script lang="ts">
	import { graph, paper } from "$lib/utils";
	import { Severity } from "$lib";
	import { validateGraph, type Problem } from "$lib/validation";
	import * as joint from "@joint/core";
	import { CircleAlert, TriangleAlert } from "@lucide/svelte";
	import { onDestroy, onMount } from "svelte";

	let { selectedCellViews = [] }: { selectedCellViews?: joint.dia.CellView[] } = $props();

	let problems: Problem[] = $state([]);
	let expanded: boolean = $state(false);

	const errors = $derived(problems.filter((p) => p.severity === Severity.Error).length);
	const warnings = $derived(problems.filter((p) => p.severity === Severity.Warning).length);

	let timer: ReturnType<typeof setTimeout> | undefined;

	function recompute(): void {
		const seen = new Set<string>();
		problems = validateGraph(graph).filter((p) => !seen.has(p.key) && !!seen.add(p.key));
	}

	function schedule(): void {
		clearTimeout(timer);
		timer = setTimeout(recompute, 200);
	}

	onMount((): void => {
		recompute();
		graph.on("add remove change reset", schedule);
	});

	onDestroy((): void => {
		clearTimeout(timer);
		graph.off("add remove change reset", schedule);
	});

	const HIGHLIGHT_ID = "warnings-panel-highlight";

	function reveal(problem: Problem): void {
		if (problem.cellId === undefined) {
			return;
		}
		const cell = graph.getCell(problem.cellId);
		if (!cell) {
			return;
		}

		// Center the paper on the cell (translate is in unscaled paper pixels).
		const bbox = cell.isLink()
			? (cell as joint.dia.Link).getBBox()
			: (cell as joint.dia.Element).getBBox();
		const { sx, sy } = paper.scale();
		const { clientWidth, clientHeight } = paper.el;
		paper.translate(
			clientWidth / 2 - (bbox.x + bbox.width / 2) * sx,
			clientHeight / 2 - (bbox.y + bbox.height / 2) * sy,
		);

		const view = paper.findViewByModel(cell);
		if (!view) {
			return;
		}
		joint.highlighters.mask.add(view, "root", HIGHLIGHT_ID, {
			padding: 6,
			layer: "back",
			attrs: { stroke: "#f59e0b", "stroke-width": 3 },
		});
		setTimeout(() => joint.highlighters.mask.remove(view, HIGHLIGHT_ID), 1500);
	}
</script>

{#if problems.length > 0}
	<div class="pointer-events-auto absolute right-2 bottom-2 flex flex-col items-end gap-1 text-sm">
		{#if expanded}
			<ul class="max-h-64 w-96 overflow-y-auto border border-black bg-white shadow">
				{#each problems as problem (problem.key)}
					<li>
						<button
							class="flex w-full items-start gap-2 px-2 py-1 text-left hover:bg-gray-100"
							onclick={() => reveal(problem)}
						>
							{#if problem.severity === Severity.Error}
								<CircleAlert size={16} class="mt-0.5 shrink-0 text-red-600" />
							{:else}
								<TriangleAlert size={16} class="mt-0.5 shrink-0 text-orange-500" />
							{/if}
							<span>{problem.message}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		<button
			class="flex items-center gap-3 border border-black bg-white px-2 py-1 shadow"
			title="Show problems"
			onclick={() => (expanded = !expanded)}
		>
			<span class="flex items-center gap-1 text-red-600"><CircleAlert size={16} />{errors}</span>
			<span class="flex items-center gap-1 text-orange-500"><TriangleAlert size={16} />{warnings}</span>
		</button>
	</div>
{/if}
