<script lang="ts">
	import * as joint from "@joint/core";
	import { EditorMode, paper, graph } from "$lib/utils";
	import {
		exportJSON,
		exportSVG,
		exportPNG,
		importJSON,
		selection,
		settingsOpen,
		helpOpen,
	} from "$lib/io";
	import { diagramConfig } from "$lib";
	import { elementFactories, inspectors, panels } from "$lib/registry";
	import Toolbar from "./Toolbar.svelte";
	import Selection from "./capabilities/Selection.svelte";
	import Panning from "./capabilities/Panning.svelte";
	import { onDestroy, onMount, tick } from "svelte";
	import { begin, commit, onApplied, transact } from "$lib/history";
	import Linking from "./capabilities/Linking.svelte";
	import PropertyInspector from "./view/PropertyInspector.svelte";
	import CopyPaste from "./capabilities/CopyPaste.svelte";
	import SettingsDialog from "./view/SettingsDialog.svelte";
	import HelpDialog from "./view/HelpDialog.svelte";

	let paperElement: HTMLElement;
	let inspectedCellViewDialogElement: HTMLDialogElement;
	let isPaperReady: boolean = $state(false);

	let mouseButton: number = $state(0);
	let localMousePoint: joint.g.Point = $state(new joint.g.Point(0, 0));

	let editorMode: EditorMode = $state(EditorMode.Selection);

	let selectedCellViews: joint.dia.CellView[] = $state([]);
	let inspectedCellView: joint.dia.CellView | undefined = $state(undefined);

	onMount((): void => {
		paper.setElement(paperElement);
		paper.setDimensions(
			paperElement.clientWidth,
			paperElement.clientHeight,
		);
		paper.render();

		const storedDiagramJSON: string | null =
			localStorage.getItem("diagram");
		if (storedDiagramJSON) {
			graph.fromJSON(JSON.parse(storedDiagramJSON));
		}

		isPaperReady = true;
	});

	// After undo / redo / cancel cells may have been removed or re-created (same id,
	// new model): re-map the selection and the inspected cell by id.
	const stopApplied = onApplied((): void => {
		const live = (view: joint.dia.CellView): joint.dia.CellView | undefined => {
			const cell = graph.getCell(view.model.id);
			return cell ? (paper.findViewByModel(cell) ?? undefined) : undefined;
		};
		selectedCellViews = selectedCellViews
			.map(live)
			.filter((view): view is joint.dia.CellView => !!view);
		if (inspectedCellView) {
			inspectedCellView = live(inspectedCellView);
		}
	});
	onDestroy(stopApplied);

	// Opening an inspector opens one history command ("edit"), closed with the dialog.
	let inspectorCommandOpen = false;
	$effect((): void => {
		if (inspectedCellView && !inspectorCommandOpen) {
			inspectorCommandOpen = true;
			begin("edit");
		} else if (!inspectedCellView && inspectorCommandOpen) {
			inspectorCommandOpen = false;
			commit();
		}
	});

	// Expose the configured font to CSS (see app.css).
	$effect((): void => {
		document.documentElement.style.setProperty(
			"--diagram-font",
			`'${$diagramConfig.fontFamily}'`,
		);
	});

	$effect((): void => {
		if (!inspectedCellViewDialogElement) {
			return;
		}

		if (inspectedCellView && !inspectedCellViewDialogElement.open) {
			inspectedCellViewDialogElement.showModal();
			// Autofocus the first field of whatever inspector gets rendered.
			tick().then((): void => {
				inspectedCellViewDialogElement
					?.querySelector<HTMLElement>("input, textarea, select")
					?.focus();
			});
		} else if (!inspectedCellView && inspectedCellViewDialogElement.open) {
			inspectedCellViewDialogElement.close();
		}
	});

	$effect((): void => {
		$selection = selectedCellViews;
	});

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === "Escape") {
			document
				.querySelectorAll<HTMLElement>(":popover-open")
				.forEach((element) => element.hidePopover());
			$settingsOpen = false;
			$helpOpen = false;
			inspectedCellView = undefined;
		}

		if (event.ctrlKey || event.metaKey) {
			if (event.key === "s") {
				event.preventDefault();
				exportJSON();
			}

			if (event.key.toLowerCase() === "e") {
				event.preventDefault();
				if (event.shiftKey) {
					exportPNG();
				} else {
					exportSVG();
				}
			}

			if (event.key === "i") {
				event.preventDefault();
				importJSON();
			}
		}

		// Mode shortcuts are plain keys; never hijack ctrl/meta combinations.
		if (event.ctrlKey || event.metaKey) {
			return;
		}

		if (
			event.target instanceof HTMLElement &&
			(event.target.tagName === "INPUT" ||
				event.target.tagName === "TEXTAREA" ||
				event.target.isContentEditable)
		) {
			return;
		}

		editorMode = EditorMode.fromShortcut(event.key) ?? editorMode;
	}

	paper.on(
		"cell:contextmenu",
		function (cellView: joint.dia.CellView, event: joint.dia.Event): void {
			event.preventDefault();
			inspectedCellView = cellView;
			editorMode = EditorMode.Selection;
		},
	);

	paper.on(
		"blank:pointerdblclick",
		function (event: joint.dia.Event, x: number, y: number) {
			event.preventDefault();
			const obj = elementFactories[editorMode]?.();

			if (!obj) {
				return;
			}

			transact("create", () => {
				obj.position(x, y);
				obj.addTo(graph);
			});
			selectedCellViews = [paper.findViewByModel(obj)];
		},
	);
</script>

<svelte:window
	onresize={() =>
		paper.setDimensions(window.innerWidth, paperElement.clientHeight)}
	onkeydown={handleKeydown}
	onpointermove={(event: MouseEvent) => {
		localMousePoint = paper.clientToLocalPoint(
			event.clientX,
			event.clientY,
		);
	}}
/>

<SettingsDialog />
<HelpDialog />

{#if isPaperReady}
	<Selection bind:selectedCellViews bind:editorMode bind:mouseButton />
	<Panning bind:editorMode bind:mouseButton />
	<Linking bind:editorMode />
	<CopyPaste bind:selectedCellViews bind:localMousePoint />
{/if}

<div class="relative flex flex-col w-full h-screen overflow-hidden">
	{#if isPaperReady}
		<Toolbar bind:editorMode />
	{/if}

	<div class="relative w-full flex-1 min-h-0">
		{#if selectedCellViews.length > 0}
			<div
				class="absolute top-0 left-0 z-10 w-min h-full bg-white border-r border-gray-300"
			>
				<PropertyInspector cellViews={selectedCellViews} />
			</div>
		{/if}

		<div class="relative w-full h-full">
			<div
				id="paper"
				class="w-full h-full"
				bind:this={paperElement}
			></div>
		</div>

		<!-- Overlay for registered panels (see registry.ts); panels opt in to pointer events. -->
		<div class="absolute inset-0 z-10 pointer-events-none">
			{#each panels as Panel}
				<Panel {selectedCellViews} />
			{/each}
		</div>
	</div>
</div>

<dialog
	bind:this={inspectedCellViewDialogElement}
	onclose={(): void => {
		inspectedCellView = undefined;
	}}
	onclick={(event): void => {
		if (event.target === inspectedCellViewDialogElement) {
			inspectedCellView = undefined;
		}
	}}
	oncontextmenu={(event): void => event.preventDefault()}
	class="m-auto p-2"
>
	{#if inspectedCellView}
		{@const model = inspectedCellView.model}
		{@const Inspector = inspectors.find((i) => i.match(model))?.component}
		{#if Inspector}
			<Inspector {model} />
		{/if}
	{/if}
</dialog>
