<script lang="ts">
	import * as joint from "@joint/core";
	import {
		EditorMode,
		graph,
		paper,
		pauseGraphToJSON,
		snapSizeToClosest,
	} from "$lib/utils";
	import { diagramConfig } from "$lib";
	import { get } from "svelte/store";
	import { linkFactories } from "$lib/registry";

	// TODO: vertices, unless really close to an element point

	let {
		editorMode = $bindable(),
	}: {
		editorMode: EditorMode;
	} = $props();

	// A mode is a linking mode iff it has an entry in `linkFactories` (see registry.ts).
	let isInLinkingMode: boolean = $derived(editorMode in linkFactories);

	type Direction = "top" | "bottom" | "left" | "right";

	interface Coordinates {
		id: string | number;
		direction: Direction;
		dx: string | number;
		dy: string | number;
	}

	let previewLink: joint.shapes.standard.Link | undefined = undefined;
	let temporaryPreviewCoordinates: Coordinates | undefined = undefined;
	let previewSource: Coordinates | undefined = undefined;

	function resetPreview(): void {
		if (previewLink) {
			$pauseGraphToJSON = true;
			previewLink.remove();
			previewLink = undefined;
			$pauseGraphToJSON = false;
		}

		temporaryPreviewCoordinates = undefined;
		previewSource = undefined;
	}

	$effect(() => {
		if (!isInLinkingMode) {
			resetPreview();
		}
	});

	// Closest element the current link factory can connect: any valid source while
	// choosing the source, otherwise any valid target for the chosen source.
	function getClosestElement(x: number, y: number): joint.dia.Element | null {
		const factory = linkFactories[editorMode];
		if (!factory) {
			return null;
		}
		const source = previewSource
			? graph.getCell(previewSource.id)
			: undefined;
		const canConnect = (el: joint.dia.Element): boolean =>
			source instanceof joint.dia.Element
				? factory.canConnect(source, el)
				: factory.canConnect(el, null);

		const point = new joint.g.Point(x, y);

		let closestElement: joint.dia.Element | null = null;
		let minDistance = Infinity;

		graph
			.getElements()
			.filter(canConnect)
			.forEach((el) => {
				const distance = point.distance(
					el.getBBox().pointNearestToPoint(point),
				);

				if (distance < minDistance) {
					minDistance = distance;
					closestElement = el;
				}
			});

		return closestElement;
	}

	function closestPoint() {}

	function handleMouseMove(event: MouseEvent): void {
		$pauseGraphToJSON = true;

		if (!isInLinkingMode) {
			return;
		}

		if (previewLink) {
			previewLink.remove();
			previewLink = undefined;
		}

		let mouseLocalPoint = paper.clientToLocalPoint({
			x: event.clientX || 0,
			y: event.clientY || 0,
		});

		let localPoint = paper.clientToLocalPoint({
			x: event.clientX || 0,
			y: event.clientY || 0,
		});

		const closestObj = getClosestElement(localPoint.x, localPoint.y);
		if (!closestObj) {
			return;
		}

		const objectCell = graph.getCell(closestObj);

		let x1 = objectCell.getBBox().x;
		let y1 = objectCell.getBBox().y;
		let width1 = objectCell.getBBox().width;
		let height1 = objectCell.getBBox().height;

		let points = [];
		for (let x = x1; x <= x1 + width1; x += get(diagramConfig).gridSize) {
			points.push([x, y1]);
			points.push([x, y1 + height1]);
		}

		for (
			let y = y1 + get(diagramConfig).gridSize;
			y < y1 + height1;
			y += get(diagramConfig).gridSize
		) {
			points.push([x1, y]);
			points.push([x1 + width1, y]);
		}

		function distance(
			x1: number,
			y1: number,
			x2: number,
			y2: number,
		): number {
			return Math.sqrt(Math.pow(x1 - x2, 2) + Math.pow(y1 - y2, 2));
		}

		let [closestX, closestY] = points.reduce(([minX, minY], [x, y]) =>
			distance(minX, minY, mouseLocalPoint.x, mouseLocalPoint.y) <
			distance(x, y, mouseLocalPoint.x, mouseLocalPoint.y)
				? [minX, minY]
				: [x, y],
		);

		let dx: number | string = closestX - x1;
		let dy: number | string = closestY - y1;
		let direction: Direction = "top";

		if (closestX === x1) {
			direction = "left";
			dx = "0%";
		} else if (closestX === x1 + width1) {
			direction = "right";
			dx = "100%";
		} else if (closestY === y1) {
			direction = "top";
			dy = "0%";
		} else if (closestY === y1 + height1) {
			direction = "bottom";
			dy = "100%";
		}

		temporaryPreviewCoordinates = { id: closestObj.id, direction, dx, dy };

		if (!previewLink) {
			previewLink = new joint.shapes.standard.Link();
			previewLink.addTo(graph);
		}

		previewLink.set({
			source: {
				id: previewSource
					? previewSource.id
					: temporaryPreviewCoordinates.id,
				anchor: {
					name: "topLeft",
					args: previewSource
						? { dx: previewSource.dx, dy: previewSource.dy }
						: {
								dx: temporaryPreviewCoordinates.dx,
								dy: temporaryPreviewCoordinates.dy,
							},
				},
			},
			target: previewSource
				? {
						id: temporaryPreviewCoordinates.id,
						anchor: {
							name: "topLeft",
							args: {
								dx: temporaryPreviewCoordinates.dx,
								dy: temporaryPreviewCoordinates.dy,
							},
						},
					}
				: {
						x: snapSizeToClosest(mouseLocalPoint.x),
						y: snapSizeToClosest(mouseLocalPoint.y),
					},
			router: {
				name: "manhattan",
				args: {
					startDirections: [
						previewSource
							? previewSource.direction
							: temporaryPreviewCoordinates.direction,
					],
					endDirections: previewSource
						? [temporaryPreviewCoordinates.direction]
						: [
								{
									top: "bottom",
									bottom: "top",
									left: "right",
									right: "left",
								}[temporaryPreviewCoordinates.direction],
							],
				},
			},
			attrs: {
				root: { pointerEvents: "none" },
				line: {
					connection: true,
					stroke: "black",
					strokeWidth: 1,
					fill: "none",
					sourceMarker: null,
					targetMarker: null,
				},
				wrapper: {
					connection: true,
					strokeWidth: 20,
				},
			},
		});

		$pauseGraphToJSON = false;
	}

	function handlePointerDown(event: joint.dia.Event): void {
		event.preventDefault();
		event.stopPropagation();
		event.stopImmediatePropagation();

		if (!isInLinkingMode) {
			return;
		}

		if (!previewSource) {
			previewSource = temporaryPreviewCoordinates;
			return;
		}

		if (!temporaryPreviewCoordinates) {
			return;
		}

		const linkProperties = {
			source: {
				id: previewSource.id,
				anchor: {
					name: "topLeft",
					args: { dx: previewSource.dx, dy: previewSource.dy },
				},
			},
			target: {
				id: temporaryPreviewCoordinates.id,
				anchor: {
					name: "topLeft",
					args: {
						dx: temporaryPreviewCoordinates.dx,
						dy: temporaryPreviewCoordinates.dy,
					},
				},
			},
			router: {
				name: "manhattan",
				args: {
					startDirections: [previewSource.direction],
					endDirections: [temporaryPreviewCoordinates.direction],
				},
			},
		};

		const link = linkFactories[editorMode]?.create(linkProperties);

		if (!link) {
			return;
		}

		// resetPreview() needs to be called here.
		// The previewLink is removed before triggering a save to localStorage.
		resetPreview();
		link.addTo(graph);
	}

	paper.on("blank:pointerdown", handlePointerDown);
	paper.on("cell:pointerdown", (_, event: joint.dia.Event): void =>
		handlePointerDown(event),
	);
</script>

<svelte:window
	onkeydown={function (event: KeyboardEvent): void {
		if (event.key == "Escape") {
			resetPreview();
			editorMode = EditorMode.Selection;
		}
	}}
	onmousemove={handleMouseMove}
/>
