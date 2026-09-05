<script lang="ts">
	import * as joint from "@joint/core";
	import {
		EditorMode,
		paper,
		graph,
		exportJSON,
		exportSVG,
		importJSON,
	} from "$lib/utils";
	import { JointJSClass } from "./JointJS/JointJSClass";
	import Toolbar from "./Toolbar.svelte";
	import { JointJSNote } from "./JointJS/JointJSNote";
	import { JointJSAssociation } from "./JointJS/JointJSAssociation";
	import Selection from "./capabilities/Selection.svelte";
	import Panning from "./capabilities/Panning.svelte";
	import ClassInspector from "./view/ClassInspector.svelte";
	import AssociationInspector from "./view/AssociationInspector.svelte";
	import { onMount } from "svelte";
	import Linking from "./capabilities/Linking.svelte";
	import PropertyInspector from "./view/PropertyInspector.svelte";
	import CopyPaste from "./capabilities/CopyPaste.svelte";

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

	$effect((): void => {
		if (!inspectedCellViewDialogElement) {
			return;
		}

		if (inspectedCellView && !inspectedCellViewDialogElement.open) {
			inspectedCellViewDialogElement.showModal();
		} else if (!inspectedCellView && inspectedCellViewDialogElement.open) {
			inspectedCellViewDialogElement.close();
		}
	});

	function handleKeydown(event: KeyboardEvent): void {
		if (event.ctrlKey || event.metaKey) {
			if (event.key === "s") {
				event.preventDefault();
				exportJSON();
			}

			if (event.key === "e") {
				event.preventDefault();
				exportSVG();
			}

			if (event.key === "i") {
				event.preventDefault();
				importJSON();
			}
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
			let obj = undefined;

			if (
				editorMode === EditorMode.Class ||
				editorMode === EditorMode.Panning ||
				editorMode === EditorMode.Selection
			) {
				obj = new JointJSClass();
			} else if (editorMode == EditorMode.Note) {
				obj = new JointJSNote();
			}

			if (!obj) {
				return;
			}

			obj.position(x, y);
			obj.addTo(graph);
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

	<div class="relative w-full h-full">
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
	{#if inspectedCellView?.model instanceof JointJSClass}
		<ClassInspector model={inspectedCellView.model} />
	{:else if inspectedCellView?.model instanceof JointJSAssociation}
		<AssociationInspector component={inspectedCellView.model} />
	{/if}
</dialog>
