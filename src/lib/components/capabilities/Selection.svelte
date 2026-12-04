<script lang="ts">
	import { EditorMode, graph, paper } from "$lib/utils";
	import { begin, commit, transact } from "$lib/history";
	import { linkFactories } from "$lib/registry";
	import * as joint from "@joint/core";
	import { ClassResizeTool } from "../JointJS/ClassResizeTool";
	import { diagramConfig } from "$lib";

	let {
		selectedCellViews = $bindable([]),
		editorMode = $bindable(),
		mouseButton = $bindable(),
	}: {
		selectedCellViews: joint.dia.CellView[];
		editorMode: EditorMode;
		mouseButton: number;
	} = $props();

	const selectionRectangle: joint.shapes.standard.Rectangle =
		new joint.shapes.standard.Rectangle({ ephemeral: true });

	selectionRectangle.attr({
		body: {
			fill: "rgba(0, 162, 255, 0.1)",
			stroke: "#00A2FF",
		},
	});

	let previousSelectedCellViews: joint.dia.CellView[] = [];

	const BOUDNARY = {
		focusOpacity: 1,
		padding: $diagramConfig.gridSize,
		useModelGeometry: true,
		attributes: {
			stroke: "black",
			"stroke-width": 0.5,
			"stroke-dasharray": "3", // 5.5
			fill: "none",
		},
	};

	$effect((): void => {
		if (
			previousSelectedCellViews.length == 1 &&
			selectedCellViews.length == 1 &&
			previousSelectedCellViews[0] == selectedCellViews[0]
		) {
			return;
		}

		for (const cellView of previousSelectedCellViews) {
			cellView.removeTools();
		}

		previousSelectedCellViews = selectedCellViews;

		for (const cellView of selectedCellViews) {
			if (selectedCellViews.length > 1) {
				cellView.addTools(
					new joint.dia.ToolsView({
						tools: [
							cellView.model instanceof joint.dia.Element
								? new joint.elementTools.Boundary(BOUDNARY)
								: new joint.linkTools.Boundary(BOUDNARY),
						],
					}),
				);

				continue;
			}

			if (cellView.model instanceof joint.dia.Link) {
				cellView.addTools(
					new joint.dia.ToolsView({
						tools: [
							new joint.linkTools.Vertices({
								redundancyRemoval: true,
								vertexAdding: true,
								snapRadius: 10,
								scale: 1,
							}),
							new joint.linkTools.Remove(),
							new joint.linkTools.Boundary(BOUDNARY),
							// new joint.linkTools.Segments(),
							new joint.linkTools.SourceArrowhead(),
							new joint.linkTools.TargetArrowhead(),
						],
					}),
				);
			}

			if (cellView.model instanceof joint.dia.Element) {
				cellView.addTools(
					new joint.dia.ToolsView({
						tools: [
							new joint.elementTools.Boundary(BOUDNARY),
							new joint.elementTools.Remove(),
							new ClassResizeTool({ selector: "body" }),
						],
					}),
				);
			}
		}
	});

	paper.on("blank:pointerclick", (event: joint.dia.Event): void => {
		if (event.button === 0 && !manualSelectionMode) {
			selectedCellViews = [];
		}
	});

	// Rubber-band state: the fixed corner where the drag started.
	let rubberStart: { x: number; y: number } = { x: 0, y: 0 };
	let rubberAdditive: boolean = false;

	paper.on(
		"blank:pointerdown",
		(event: joint.dia.Event, x: number, y: number): void => {
			mouseButton = event.button || 0;

			if (editorMode !== EditorMode.Selection || mouseButton !== 0) {
				if (mouseButton === 0) {
					selectedCellViews = [];
				}
				return;
			}

			rubberAdditive =
				!!(manualSelectionMode || event.shiftKey || event.ctrlKey || event.metaKey);
			rubberStart = { x, y };

			selectionRectangle.addTo(graph);
			selectionRectangle.position(x, y);
			selectionRectangle.size(0, 0);
			selectionRectangle.attr({
				body: {
					width: 0,
					height: 0,
				},
			});
			selectionRectangle.toFront();
		},
	);

	paper.on(
		"blank:pointermove",
		(_event: joint.dia.Event, x: number, y: number): void => {
			if (
				editorMode !== EditorMode.Selection ||
				mouseButton !== 0 ||
				!graph.getCell(selectionRectangle.id)
			) {
				return;
			}

			// Normalize so that dragging up and/or left works too.
			const left = Math.min(x, rubberStart.x);
			const top = Math.min(y, rubberStart.y);
			const width = Math.abs(x - rubberStart.x);
			const height = Math.abs(y - rubberStart.y);

			selectionRectangle.position(left, top);
			selectionRectangle.size(width, height);
			selectionRectangle.attr({ body: { width, height } });
		},
	);

	paper.on("blank:pointerup", (): void => {
		if (
			editorMode !== EditorMode.Selection ||
			!graph.getCell(selectionRectangle.id)
		) {
			return;
		}

		const found = paper
			.findCellViewsInArea(selectionRectangle.getBBox(), {
				strict: false,
			})
			.filter((cellView) => cellView.model != selectionRectangle);

		selectedCellViews = rubberAdditive
			? [
					...selectedCellViews,
					...found.filter((cellView) => !selectedCellViews.includes(cellView)),
				]
			: found;

		selectionRectangle.remove();
	});

	let selectionStartPosition: { x: number; y: number } = { x: 0, y: 0 };
	let manualSelectionMode: boolean = false;

	// A drag (single or multi move) is one history command: left button pointerdown -> pointerup.
	let dragOpen: boolean = false;

	function endDrag(): void {
		if (dragOpen) {
			dragOpen = false;
			commit();
		}
	}

	paper.on(
		"cell:pointerdown",
		(cellView: joint.dia.CellView, event: joint.dia.Event): void => {
			// Generalization and the other linking modes use clicks to link, not to select.
			if (editorMode in linkFactories) {
				return;
			}

			// Right / middle button never start a drag (they do not fire pointerup).
			if (event.button === 0 && !dragOpen) {
				dragOpen = true;
				begin("move");
			}

			selectionStartPosition = cellView.model.position();

			if (manualSelectionMode) {
				if (selectedCellViews.includes(cellView)) {
					selectedCellViews = selectedCellViews.filter(
						(selectedCellView) => selectedCellView !== cellView,
					);
				} else {
					selectedCellViews = [cellView, ...selectedCellViews];
				}
				return;
			}

			if (selectedCellViews.includes(cellView)) {
				return;
			}
			selectedCellViews = [cellView];
		},
	);

	paper.on("cell:pointermove", function (cellView: joint.dia.CellView) {
		const cellPosition = cellView.model.position();
		const dx = cellPosition.x - selectionStartPosition.x;
		const dy = cellPosition.y - selectionStartPosition.y;
		selectionStartPosition = cellPosition;

		for (const selectedCellView of selectedCellViews) {
			if (
				selectedCellView === cellView ||
				!(selectedCellView.model instanceof joint.dia.Element)
			) {
				continue;
			}

			const oldCellPosition = selectedCellView.model.position();
			selectedCellView.model.position(
				oldCellPosition.x + dx,
				oldCellPosition.y + dy,
			);
		}
	});

	paper.on("cell:pointerup", function () {
		// Deferred to a microtask so that handlers running on the same pointerup
		// (alignment / overlap resolution) land in the same command.
		queueMicrotask(endDrag);
	});

	// Safety nets: a command must never stay open (e.g. pointerup lost outside the paper).
	paper.on("cell:contextmenu", () => setTimeout(endDrag, 0));
</script>

<svelte:window
	onkeydown={function (event: KeyboardEvent) {
		manualSelectionMode = event.shiftKey || event.ctrlKey;

		// temporary fix, there might be a better alternative
		const target = event.target as HTMLElement;
		if (
			target instanceof HTMLInputElement ||
			target instanceof HTMLTextAreaElement ||
			target.isContentEditable
		) {
			return;
		}

		if (event.key == "Escape") {
			selectedCellViews = [];
		}

		if (event.key == "Backspace" || event.key == "Delete") {
			const toRemove = selectedCellViews.map((cellView) => cellView.model);
			transact("delete", () => {
				for (const model of toRemove) {
					model.remove();
				}
			});
			selectedCellViews = [];

			return;
		}
	}}
	onpointerup={() => setTimeout(endDrag, 0)}
	onblur={endDrag}
	onkeyup={function (_event: KeyboardEvent): void {
		manualSelectionMode = false;
	}}
/>
