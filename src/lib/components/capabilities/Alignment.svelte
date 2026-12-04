<script lang="ts">
	import * as joint from "@joint/core";
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import { diagramConfig } from "$lib";
	import { graph, paper } from "$lib/utils";
	import { transact } from "$lib/history";
	import { growParents, updateEmbedding } from "$lib/components/JointJS/JointJSPackage";

	const { selectedCellViews }: { selectedCellViews: joint.dia.CellView[] } = $props();

	interface Segment {
		x1: number;
		y1: number;
		x2: number;
		y2: number;
	}

	const TOLERANCE = 2;
	const MAX_RESOLVE_ITERATIONS = 24;

	// Everything below is in local (graph) coordinates; converted to screen when rendering.
	let guides: Segment[] = $state([]);
	let viewTick = $state(0);
	let modelTick = $state(0);

	const toScreen = (x: number, y: number): { x: number; y: number } => {
		viewTick;
		const point = paper.localToPaperPoint(x, y);
		return { x: point.x, y: point.y };
	};

	const reference = $derived.by((): { x: number; y: number }[] => {
		modelTick;
		if (selectedCellViews.length !== 1) {
			return [];
		}
		const model = selectedCellViews[0].model;
		if (!model.isElement()) {
			return [];
		}
		const box = (model as joint.dia.Element).getBBox();
		const step = get(diagramConfig).gridSize * 4;
		const points = new Map<string, { x: number; y: number }>();
		const add = (x: number, y: number): void => {
			points.set(`${Math.round(x * 10)}:${Math.round(y * 10)}`, { x, y });
		};

		add(box.x + box.width / 2, box.y);
		add(box.x + box.width / 2, box.y + box.height);
		add(box.x, box.y + box.height / 2);
		add(box.x + box.width, box.y + box.height / 2);

		for (let dx = step; dx < box.width; dx += step) {
			add(box.x + dx, box.y);
			add(box.x + dx, box.y + box.height);
		}
		for (let dy = step; dy < box.height; dy += step) {
			add(box.x, box.y + dy);
			add(box.x + box.width, box.y + dy);
		}
		return [...points.values()];
	});

	function related(a: joint.dia.Element, b: joint.dia.Element): boolean {
		return a.isEmbeddedIn(b) || b.isEmbeddedIn(a);
	}

	function computeGuides(dragged: joint.dia.Element): Segment[] {
		const box = dragged.getBBox();
		const selectedIds = new Set(selectedCellViews.map((cellView) => cellView.model.id));
		const segments: Segment[] = [];

		const xs = (b: joint.g.Rect): number[] => [b.x, b.x + b.width / 2, b.x + b.width];
		const ys = (b: joint.g.Rect): number[] => [b.y, b.y + b.height / 2, b.y + b.height];

		for (const other of graph.getElements()) {
			if (other === dragged || selectedIds.has(other.id) || related(dragged, other)) {
				continue;
			}
			const target = other.getBBox();

			for (const x of xs(box)) {
				for (const tx of xs(target)) {
					if (Math.abs(x - tx) <= TOLERANCE) {
						segments.push({
							x1: tx,
							x2: tx,
							y1: Math.min(box.y, target.y),
							y2: Math.max(box.y + box.height, target.y + target.height),
						});
					}
				}
			}
			for (const y of ys(box)) {
				for (const ty of ys(target)) {
					if (Math.abs(y - ty) <= TOLERANCE) {
						segments.push({
							y1: ty,
							y2: ty,
							x1: Math.min(box.x, target.x),
							x2: Math.max(box.x + box.width, target.x + target.width),
						});
					}
				}
			}
		}
		return segments;
	}

	function overlaps(a: joint.g.Rect, b: joint.g.Rect): boolean {
		return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
	}

	/**
	 * C.Element.no_overlap_same_parent: moves `model` out of any overlapping sibling (same
	 * parent, or both top-level) along the axis of smallest penetration. Ancestors and
	 * descendants are ignored; inside a package, positions that keep the element within the
	 * package are preferred (the package grows afterwards if it has to).
	 */
	function resolveOverlap(model: joint.dia.Element): void {
		const gap = get(diagramConfig).gridSize;
		const parentId = model.parent();
		const others = graph
			.getElements()
			.filter((other) => other !== model && other.parent() === parentId && !related(model, other));
		const container = parentId ? graph.getCell(parentId) : undefined;
		const inside = container?.isElement() ? (container as joint.dia.Element).getBBox() : undefined;

		for (let i = 0; i < MAX_RESOLVE_ITERATIONS; i++) {
			const box = model.getBBox();
			const hit = others.find((other) => overlaps(box, other.getBBox()));
			if (!hit) {
				break;
			}
			const target = hit.getBBox();

			const penalty = (x: number, y: number): number =>
				inside &&
				(x < inside.x || y < inside.y || x + box.width > inside.x + inside.width || y + box.height > inside.y + inside.height)
					? 10000
					: 0;
			const candidates = [
				{ x: Math.ceil((target.x + target.width + gap) / gap) * gap, y: box.y, cost: target.x + target.width - box.x },
				{ x: Math.floor((target.x - gap - box.width) / gap) * gap, y: box.y, cost: box.x + box.width - target.x },
				{ x: box.x, y: Math.ceil((target.y + target.height + gap) / gap) * gap, cost: target.y + target.height - box.y },
				{ x: box.x, y: Math.floor((target.y - gap - box.height) / gap) * gap, cost: box.y + box.height - target.y },
			]
				.map((c) => ({ ...c, cost: c.cost + penalty(c.x, c.y) }))
				.sort((a, b) => a.cost - b.cost);

			model.position(candidates[0].x, candidates[0].y);
		}
	}

	function onMove(cellView: joint.dia.ElementView): void {
		guides = computeGuides(cellView.model);
	}

	function onUp(cellView: joint.dia.ElementView): void {
		guides = [];
		const model = cellView.model;

		// Nested in the drag command opened by Selection (same undo step); if there is
		// none, it is a command of its own (and a no-op when nothing moves).
		transact("align", () => {
			// Settle the parent first (idempotent), so siblings are the right ones.
			updateEmbedding(graph, model);
			resolveOverlap(model);
			// Packages that had to grow may now collide with their own siblings.
			for (const pkg of growParents(model)) {
				resolveOverlap(pkg);
				growParents(pkg);
			}
		});
	}

	onMount(() => {
		const onView = (): void => {
			viewTick++;
		};
		const onModel = (): void => {
			modelTick++;
		};
		paper.on("element:pointermove", onMove);
		paper.on("element:pointerup", onUp);
		paper.on("scale translate", onView);
		graph.on("change:position change:size change:angle add remove reset", onModel);
		return () => {
			paper.off("element:pointermove", onMove);
			paper.off("element:pointerup", onUp);
			paper.off("scale translate", onView);
			graph.off("change:position change:size change:angle add remove reset", onModel);
		};
	});
</script>

<svg class="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
	{#each guides as guide}
		{@const a = toScreen(guide.x1, guide.y1)}
		{@const b = toScreen(guide.x2, guide.y2)}
		<line
			x1={a.x}
			y1={a.y}
			x2={b.x}
			y2={b.y}
			stroke="#e11d8f"
			stroke-width="1"
			stroke-dasharray="4 3"
		/>
	{/each}
	{#each reference as point}
		{@const p = toScreen(point.x, point.y)}
		<circle cx={p.x} cy={p.y} r="2.5" fill="#00A2FF" stroke="white" stroke-width="1" />
	{/each}
</svg>
