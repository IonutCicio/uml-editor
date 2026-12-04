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

	/** Short human label of a cell: class name, else the cell kind. */
	function cellLabel(cellId: string | number | undefined): string | undefined {
		if (cellId === undefined) {
			return undefined;
		}
		const cell = graph.getCell(cellId);
		if (!cell) {
			return undefined;
		}
		const definition = cell.get("definition");
		const first = typeof definition === "string" ? definition.split("\n")[0].trim() : "";
		if (first) {
			return first;
		}
		return String(cell.get("type") ?? "element").replace(/^.*JointJS/, "").toLowerCase();
	}

	/** "Person — line 4: message". Messages that already start with the label ("Person:4: msg") are reformatted, not duplicated. */
	function describe(problem: Problem): string {
		const label = cellLabel(problem.cellId);
		let message = problem.message;
		let line = problem.line;
		if (label && message.startsWith(`${label}:`)) {
			message = message.slice(label.length + 1);
			const m = /^(\d+):/.exec(message);
			if (m) {
				line ??= parseInt(m[1]);
				message = message.slice(m[0].length);
			}
			message = message.trim();
		}
		const context = [label, line !== undefined ? `line ${line}` : undefined].filter(Boolean).join(" — ");
		return context ? `${context}: ${message}` : message;
	}

	const items = $derived.by(() => {
		const texts = problems.map(describe);
		const counts = new Map<string, number>();
		texts.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
		const seen = new Map<string, number>();
		return problems.map((problem, i) => {
			let text = texts[i];
			if ((counts.get(text) ?? 0) > 1) {
				const n = (seen.get(text) ?? 0) + 1;
				seen.set(text, n);
				text += ` (#${n})`;
			}
			return { problem, text };
		});
	});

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
				{#each items as { problem, text } (problem.key)}
					<li>
						<button
							class="flex! w-full items-start justify-start gap-2 px-2 py-1 text-left hover:bg-gray-100"
							onclick={() => reveal(problem)}
						>
							{#if problem.severity === Severity.Error}
								<CircleAlert size={16} class="mt-0.5 shrink-0 text-red-600" />
							{:else}
								<TriangleAlert size={16} class="mt-0.5 shrink-0 text-orange-500" />
							{/if}
							<span class="flex-1 text-left">{text}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		<button
			class="flex! items-center gap-3 border border-black bg-white px-2 py-1 shadow"
			title="Show problems"
			onclick={() => (expanded = !expanded)}
		>
			{#if errors > 0}
				<span class="flex items-center gap-1 text-red-600"><CircleAlert size={16} />{errors}</span>
			{/if}
			{#if warnings > 0}
				<span class="flex items-center gap-1 text-orange-500"><TriangleAlert size={16} />{warnings}</span>
			{/if}
		</button>
	</div>
{/if}
