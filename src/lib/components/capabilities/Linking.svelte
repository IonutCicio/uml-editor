<script lang="ts">
	import * as joint from "@joint/core";
	import {
		EditorMode,
		graph,
		paper,
		snapSizeToClosest,
	} from "$lib/utils";
	import { transact } from "$lib/history";
	import { diagramConfig } from "$lib";
	import { get } from "svelte/store";
	import { linkFactories } from "$lib/registry";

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
		/** Undefined when the end is attached to a link (its midpoint). */
		direction?: Direction;
		dx: string | number;
		dy: string | number;
		isLink: boolean;
		/** Absolute position of the anchor. */
		x: number;
		y: number;
		/** Distance between the cursor and the anchor / closest point. */
		cursorDistance: number;
	}

	interface Point {
		x: number;
		y: number;
	}

	const OPPOSITE: Record<Direction, Direction> = {
		top: "bottom",
		bottom: "top",
		left: "right",
		right: "left",
	};

	let previewLink: joint.shapes.standard.Link | undefined = undefined;
	let temporaryPreviewCoordinates: Coordinates | undefined = undefined;
	let previewSource: Coordinates | undefined = undefined;
	let vertices: Point[] = [];
	let lastCursor: Point = { x: 0, y: 0 };

	function resetPreview(): void {
		if (previewLink) {
			previewLink.remove();
			previewLink = undefined;
		}

		temporaryPreviewCoordinates = undefined;
		previewSource = undefined;
		vertices = [];
	}

	$effect(() => {
		if (!isInLinkingMode) {
			resetPreview();
		}
	});

	function anchorOf(c: Coordinates) {
		return c.isLink
			? { name: "connectionRatio", args: { ratio: 0.5 } }
			: { name: "topLeft", args: { dx: c.dx, dy: c.dy } };
	}

	// Closest cell (element or link) the current factory can connect: any valid
	// source while choosing the source, otherwise any valid target for the source.
	function getClosestCell(point: joint.g.Point): joint.dia.Cell | null {
		const factory = linkFactories[editorMode];
		if (!factory) {
			return null;
		}
		const source = previewSource
			? graph.getCell(previewSource.id)
			: undefined;
		const canConnect = (cell: joint.dia.Cell): boolean =>
			cell !== previewLink &&
			(source
				? factory.canConnect(source, cell)
				: factory.canConnect(cell, null));

		let closest: joint.dia.Cell | null = null;
		let minDistance = Infinity;

		graph.getCells().filter(canConnect).forEach((cell) => {
			let distance = Infinity;
			if (cell.isLink()) {
				const view = paper.findViewByModel(cell) as joint.dia.LinkView | null;
				const nearest = view?.getClosestPoint(point);
				if (nearest) {
					distance = point.distance(nearest);
				}
			} else {
				distance = point.distance(
					(cell as joint.dia.Element).getBBox().pointNearestToPoint(point),
				);
			}

			if (distance < minDistance) {
				minDistance = distance;
				closest = cell;
			}
		});

		return closest;
	}

	function coordinatesFor(cell: joint.dia.Cell, cursor: joint.g.Point): Coordinates | undefined {
		if (cell.isLink()) {
			const view = paper.findViewByModel(cell) as joint.dia.LinkView | null;
			const middle = view?.getPointAtRatio(0.5);
			if (!view || !middle) {
				return undefined;
			}
			return {
				id: cell.id,
				dx: 0,
				dy: 0,
				isLink: true,
				x: middle.x,
				y: middle.y,
				cursorDistance: cursor.distance(view.getClosestPoint(cursor)),
			};
		}

		const { gridSize } = get(diagramConfig);
		const { x: x1, y: y1, width, height } = (cell as joint.dia.Element).getBBox();

		const points: [number, number][] = [];
		for (let x = x1; x <= x1 + width; x += gridSize) {
			points.push([x, y1]);
			points.push([x, y1 + height]);
		}
		for (let y = y1 + gridSize; y < y1 + height; y += gridSize) {
			points.push([x1, y]);
			points.push([x1 + width, y]);
		}

		const dist = (px: number, py: number): number =>
			Math.hypot(px - cursor.x, py - cursor.y);

		const [closestX, closestY] = points.reduce((best, p) =>
			dist(best[0], best[1]) < dist(p[0], p[1]) ? best : p,
		);

		let dx: number | string = closestX - x1;
		let dy: number | string = closestY - y1;
		let direction: Direction = "top";

		if (closestX === x1) {
			direction = "left";
			dx = "0%";
		} else if (closestX === x1 + width) {
			direction = "right";
			dx = "100%";
		} else if (closestY === y1) {
			direction = "top";
			dy = "0%";
		} else if (closestY === y1 + height) {
			direction = "bottom";
			dy = "100%";
		}

		return {
			id: cell.id,
			direction,
			dx,
			dy,
			isLink: false,
			x: closestX,
			y: closestY,
			cursorDistance: dist(closestX, closestY),
		};
	}

	// In the target phase, a cursor far from the closest perimeter point means
	// "add a vertex here" instead of "finish the link".
	function isFar(c: Coordinates | undefined): boolean {
		if (!previewSource || !c) {
			return false;
		}
		// A click inside the candidate target always finishes the link, however far
		// it is from the border; only clicks on empty paper add vertices.
		const cell = graph.getCell(c.id);
		if (cell?.isElement() && cell.getBBox().containsPoint(lastCursor)) {
			return false;
		}
		return c.cursorDistance > 2 * get(diagramConfig).gridSize;
	}

	function snappedCursor(): Point {
		return {
			x: snapSizeToClosest(lastCursor.x),
			y: snapSizeToClosest(lastCursor.y),
		};
	}

	function routerFor(source: Coordinates, target: Coordinates | undefined) {
		if (source.isLink || target?.isLink) {
			return undefined; // straight line to the midpoint of a link
		}
		return {
			name: "manhattan",
			args: {
				startDirections: [source.direction],
				endDirections: target
					? [target.direction]
					: undefined,
			},
		};
	}

	function handleMouseMove(event: MouseEvent): void {
		if (!isInLinkingMode) {
			return;
		}

		if (previewLink) {
			previewLink.remove();
			previewLink = undefined;
		}

		const localPoint = paper.clientToLocalPoint({
			x: event.clientX || 0,
			y: event.clientY || 0,
		});
		lastCursor = { x: localPoint.x, y: localPoint.y };
		const cursor = new joint.g.Point(localPoint.x, localPoint.y);

		const closestCell = getClosestCell(cursor);
		if (!closestCell) {
			temporaryPreviewCoordinates = undefined;
			return;
		}

		temporaryPreviewCoordinates = coordinatesFor(closestCell, cursor);
		const temp = temporaryPreviewCoordinates;
		if (!temp) {
			return;
		}

		const source = previewSource ?? temp;
		const far = isFar(temp);

		let target: joint.dia.Link.EndJSON;
		if (!previewSource || far) {
			target = snappedCursor();
		} else {
			target = { id: temp.id, anchor: anchorOf(temp) };
		}

		const router = previewSource
			? far
				? routerFor(source, undefined)
				: routerFor(source, temp)
			: routerFor(
					source,
					{ ...temp, direction: OPPOSITE[temp.direction ?? "top"] },
				);

		// `ephemeral`: the preview is never recorded in the history nor saved.
		previewLink = new joint.shapes.standard.Link({ ephemeral: true } as any);
		previewLink.addTo(graph);
		previewLink.set({
			source: { id: source.id, anchor: anchorOf(source) },
			target,
			vertices: [...vertices],
			...(router ? { router } : {}),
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
	}

	/**
	 * Right after placement, if both anchors are (almost) aligned on an axis,
	 * slide the target anchor so the link is perfectly straight.
	 */
	function straightenTarget(
		source: Coordinates,
		target: Coordinates,
	): Coordinates {
		if (
			source.isLink ||
			target.isLink ||
			vertices.length > 0 ||
			!source.direction ||
			!target.direction
		) {
			return target;
		}
		const tolerance = 2 * get(diagramConfig).gridSize;
		const element = graph.getCell(target.id) as joint.dia.Element;
		const box = element.getBBox();

		const horizontal = (d: Direction) => d === "left" || d === "right";
		if (
			horizontal(source.direction) &&
			horizontal(target.direction) &&
			Math.abs(source.y - target.y) <= tolerance &&
			source.y >= box.y &&
			source.y <= box.y + box.height
		) {
			return { ...target, dy: source.y - box.y, y: source.y };
		}
		if (
			!horizontal(source.direction) &&
			!horizontal(target.direction) &&
			Math.abs(source.x - target.x) <= tolerance &&
			source.x >= box.x &&
			source.x <= box.x + box.width
		) {
			return { ...target, dx: source.x - box.x, x: source.x };
		}
		return target;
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

		if (isFar(temporaryPreviewCoordinates)) {
			vertices = [...vertices, snappedCursor()];
			return;
		}

		const target = straightenTarget(previewSource, temporaryPreviewCoordinates);
		const router = routerFor(previewSource, target);

		const linkProperties: joint.dia.Link.Attributes = {
			source: { id: previewSource.id, anchor: anchorOf(previewSource) },
			target: { id: target.id, anchor: anchorOf(target) },
			...(vertices.length ? { vertices: [...vertices] } : {}),
			...(router ? { router } : {}),
		};

		const factory = linkFactories[editorMode];
		const link = factory?.create(linkProperties);

		if (!link) {
			return;
		}

		// "Joint point": reuse the target anchor of an existing incoming link of
		// the same type so that the arrowheads merge into one.
		if (factory?.mergeTargets && !target.isLink) {
			const existing = graph
				.getConnectedLinks(graph.getCell(target.id), { inbound: true })
				.find(
					(l) => l.get("type") === link.get("type") && l.target().anchor,
				);
			if (existing) {
				link.target({ id: target.id, anchor: existing.target().anchor });
				const existingRouter = existing.router() as any;
				const endDirections = existingRouter?.args?.endDirections;
				if (endDirections && router) {
					link.router({
						...router,
						args: { ...router.args, endDirections },
					});
				}
			}
		}

		// The whole creation (link + straightening + merged anchors) is one undo step.
		transact("link", () => {
			resetPreview();
			link.addTo(graph);
		});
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
