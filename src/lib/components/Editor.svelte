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
	import { elementFactories, inspectors, linkFactories, panels } from "$lib/registry";
	import Toolbar from "./Toolbar.svelte";
	import Selection from "./capabilities/Selection.svelte";
	import Panning from "./capabilities/Panning.svelte";
	import { onDestroy, onMount, tick } from "svelte";
	import { begin, cancel, commit, onApplied, transact } from "$lib/history";
	import Linking from "./capabilities/Linking.svelte";
	import PropertyInspector from "./view/PropertyInspector.svelte";
	import CopyPaste from "./capabilities/CopyPaste.svelte";
	import SettingsDialog from "./view/SettingsDialog.svelte";
	import HelpDialog from "./view/HelpDialog.svelte";

	let paperElement: HTMLElement;
	let inspectorElement: HTMLElement | undefined = $state();
	const STYLE_COLUMN_WIDTH = 240;
	let isPaperReady: boolean = $state(false);

	let mouseButton: number = $state(0);
	let localMousePoint: joint.g.Point = $state(new joint.g.Point(0, 0));

	let editorMode: EditorMode = $state(EditorMode.Selection);

	let selectedCellViews: joint.dia.CellView[] = $state([]);
	let inspectedCellView: joint.dia.CellView | undefined = $state(undefined);

	let stopObserver: (() => void) | undefined;
	onDestroy((): void => stopObserver?.());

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

		// Observe the container, not the paper element: JointJS writes a fixed pixel
		// size on the paper element, so it would never shrink when a column opens.
		const container: HTMLElement = paperElement.parentElement!;
		const observer = new ResizeObserver((): void => {
			paper.setDimensions(container.clientWidth, container.clientHeight);
		});
		observer.observe(container);

		isPaperReady = true;
		stopObserver = (): void => observer.disconnect();
	});

	// The style column is always present (a fixed flex column): toggling it with the
	// selection would make the canvas jump or hide the elements under it. Its content
	// is the style inspector when something is selected and not in a linking mode.
	const showStyleInspector = $derived(
		selectedCellViews.length > 0 && !linkFactories[editorMode],
	);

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

	// Opening an inspector opens one history command ("edit"): closed with commit() (save)
	// or cancel() (revert). If the inspected cell vanishes the command is just committed.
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

	function openInspector(view: joint.dia.CellView): void {
		if (inspectedCellView && inspectedCellView !== view && inspectorCommandOpen) {
			// switching cell: save the current session, start a new one
			commit();
			begin("edit");
		}
		inspectedCellView = view;
		tick().then((): void => {
			inspectorElement
				?.querySelector<HTMLElement>("input, textarea, select")
				?.focus();
		});
	}

	function saveInspector(): void {
		inspectedCellView = undefined;
	}

	function cancelInspector(): void {
		if (!inspectedCellView) {
			return;
		}
		inspectorCommandOpen = false;
		cancel();
		inspectedCellView = undefined;
	}

	// Expose the configured font to CSS (see app.css).
	$effect((): void => {
		document.documentElement.style.setProperty(
			"--diagram-font",
			`'${$diagramConfig.fontFamily}'`,
		);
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
			cancelInspector();
		}

		if (
			event.key === "Enter" &&
			(event.ctrlKey || event.metaKey) &&
			inspectedCellView
		) {
			event.preventDefault();
			saveInspector();
			return;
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
			openInspector(cellView);
			editorMode = EditorMode.Selection;
		},
	);

	paper.on(
		"cell:pointerdblclick",
		function (cellView: joint.dia.CellView, event: joint.dia.Event): void {
			event.preventDefault();
			if (linkFactories[editorMode]) {
				return;
			}
			openInspector(cellView);
			editorMode = EditorMode.Selection;
		},
	);

	// Clicking another cell or the blank paper saves the open inspector.
	paper.on("cell:pointerdown", (cellView: joint.dia.CellView): void => {
		if (inspectedCellView && inspectedCellView.model.id !== cellView.model.id) {
			saveInspector();
		}
	});
	paper.on("blank:pointerdown", (): void => {
		if (inspectedCellView) {
			saveInspector();
		}
	});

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

	<div class="relative flex w-full flex-1 min-h-0">
		<div
			class="h-full shrink-0 overflow-y-auto bg-white border-r border-gray-300"
			style="width: {STYLE_COLUMN_WIDTH}px;"
		>
			{#if showStyleInspector}
				<PropertyInspector cellViews={selectedCellViews} />
			{:else}
				<p class="p-3 text-sm text-gray-500">
					Select an element to change its style.
				</p>
			{/if}
		</div>

		<div class="relative h-full min-w-0 flex-1 overflow-hidden">
			<div
				id="paper"
				class="w-full h-full"
				bind:this={paperElement}
			></div>

			<!-- Overlay for registered panels (see registry.ts); panels opt in to pointer events. -->
			<div class="absolute inset-0 z-10 pointer-events-none">
				{#each panels as Panel}
					<Panel {selectedCellViews} />
				{/each}
			</div>
		</div>

		{#if inspectedCellView}
			{@const model = inspectedCellView.model}
			{@const Inspector = inspectors.find((i) => i.match(model))?.component}
			<aside
				bind:this={inspectorElement}
				class="flex h-full w-[28rem] shrink-0 flex-col border-l border-gray-300 bg-white"
				oncontextmenu={(event): void => event.preventDefault()}
			>
				<div class="flex-1 overflow-y-auto p-3">
					{#key model.id}
						{#if Inspector}
							<Inspector {model} />
						{/if}
					{/key}
				</div>
				<div class="flex justify-end gap-2 border-t border-gray-300 p-2">
					<button type="button" class="border border-black px-3 py-1 text-sm hover:bg-gray-100" onclick={cancelInspector}>
						Cancel (Esc)
					</button>
					<button type="button" class="border border-black bg-sky-200 px-3 py-1 text-sm hover:bg-sky-300" onclick={saveInspector}>
						Save (Ctrl+Enter)
					</button>
				</div>
			</aside>
		{/if}
	</div>
</div>
