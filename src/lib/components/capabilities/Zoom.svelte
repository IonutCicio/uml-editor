<script lang="ts">
	import { paper } from "$lib/utils";
	import * as joint from "@joint/core";
	import { Scan, ZoomIn, ZoomOut } from "@lucide/svelte";
	import { onMount, tick } from "svelte";

	let zoom: number = $state(100);
	let zoomX: number = 0;
	let zoomY: number = 0;

	const MIN_ZOOM: number = 10;
	const MAX_ZOOM: number = 200;

	onMount((): void => {
		zoom = Number(localStorage.getItem("zoom")) || zoom;

		const paperTranslate: string | null =
			localStorage.getItem("paperTranslate");
		if (paperTranslate) {
			const { tx, ty } = JSON.parse(paperTranslate);
			paper.translate(tx, ty);
		}

		const paperScale: string | null = localStorage.getItem("paperScale");
		if (paperScale) {
			const { sx, sy } = JSON.parse(paperScale);
			paper.scale(sx, sy);
		}
	});

	async function resetView(): Promise<void> {
		zoom = 100;
		// The zoom effect re-centres around the last pointer position: let it run
		// first, then put the origin back.
		await tick();
		paper.scale(1);
		paper.translate(0, 0);
	}

	/** Wheel / two-finger scroll pans; Ctrl + wheel and trackpad pinch (wheel with ctrlKey) zoom around the pointer. */
	function onWheel(event: WheelEvent): void {
		event.preventDefault();
		if (event.ctrlKey || event.metaKey) {
			const factor: number = Math.exp(-event.deltaY * 0.01);
			const next: number = Math.min(Math.max(Math.round(zoom * factor), MIN_ZOOM), MAX_ZOOM);
			// Always move at least one step so slow pinches are not swallowed by rounding.
			const target: number =
				next === Math.round(zoom) && factor !== 1
					? Math.min(Math.max(zoom + (factor > 1 ? 1 : -1), MIN_ZOOM), MAX_ZOOM)
					: next;
			zoomX = event.clientX;
			zoomY = event.clientY;
			zoom = target;
			return;
		}

		const unit: number = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? paper.el.clientHeight : 1;
		const { tx, ty } = paper.translate();
		paper.translate(tx - event.deltaX * unit, ty - event.deltaY * unit);
	}

	onMount((): (() => void) => {
		const element: HTMLElement = paper.el;
		element.addEventListener("wheel", onWheel, { passive: false });
		return (): void => element.removeEventListener("wheel", onWheel);
	});

	paper.on("translate", (tx: number, ty: number): void => {
		localStorage.setItem("paperTranslate", JSON.stringify({ tx, ty }));
	});

	paper.on("scale", (sx: number, sy: number): void => {
		localStorage.setItem("paperScale", JSON.stringify({ sx, sy }));
	});

	$effect((): void => {
		localStorage.setItem("zoom", zoom.toString());

		const x: number = zoomX;
		const y: number = zoomY;

		const initialLocalPoint = paper.clientToLocalPoint({ x, y });
		const scale: number = zoom / 100;
		paper.scale(scale);
		const scaledLocalPoint = paper.clientToLocalPoint({ x, y });

		const dx: number = (scaledLocalPoint.x - initialLocalPoint.x) * scale;
		const dy: number = (scaledLocalPoint.y - initialLocalPoint.y) * scale;

		let translate: joint.Vectorizer.Translation = paper.translate();
		paper.translate(translate.tx + dx, translate.ty + dy);
	});
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent): void => {
		if (
			event.target instanceof HTMLElement &&
			(event.target.tagName == "INPUT" ||
				event.target.tagName == "TEXTAREA" ||
				event.target.isContentEditable)
		) {
			return;
		}

		if (!(event.ctrlKey || event.metaKey)) {
			return;
		}

		if (event.key === "+" || event.key === "=") {
			event.preventDefault();
			zoom = Math.min(Math.max(zoom + 10, MIN_ZOOM), MAX_ZOOM);
			return;
		}

		if (event.key === "-") {
			event.preventDefault();
			zoom = Math.min(Math.max(zoom - 10, MIN_ZOOM), MAX_ZOOM);
			return;
		}

		if (event.key === "0") {
			event.preventDefault();
			resetView();
			return;
		}
	}}
/>

<button
	class="grid place-items-center rounded-md w-7 h-7 hover:bg-gray-200"
	onclick={(): void => {
		zoom = Math.max(MIN_ZOOM, zoom - 10);
	}}
>
	<ZoomOut size={16} />
</button>
<input
	type="number"
	min={MIN_ZOOM}
	max={MAX_ZOOM}
	bind:value={zoom}
	class="w-14"
/>
<button
	class="grid place-items-center rounded-md w-7 h-7 hover:bg-gray-200"
	onclick={(): void => {
		zoom = Math.min(zoom + 10, MAX_ZOOM);
	}}
>
	<ZoomIn size={16} />
</button>
<button title="Reset view" class="icon" onclick={resetView}>
	<Scan size={16} />
</button>
