import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import * as joint from "@joint/core";
import { measureText } from "$lib/utils";

const USE_CASE_TYPE = "custom.JointJSUseCase";
const BOUNDARY = { name: "boundary", args: { selector: "body", stroke: true } };

/** Approximate position of one end of a link (anchor offset, element center, or free point). */
export function endPoint(link: joint.dia.Link, side: "source" | "target"): { x: number; y: number } | undefined {
	const end: any = link.get(side);
	if (!end) {
		return undefined;
	}
	if (end.id === undefined) {
		return typeof end.x === "number" ? { x: end.x, y: end.y } : undefined;
	}
	const cell = link.graph?.getCell(end.id);
	if (!cell) {
		return undefined;
	}
	if (cell.isLink()) {
		return (cell as joint.dia.Link).getBBox?.().center() ?? undefined;
	}
	const box = (cell as joint.dia.Element).getBBox();
	if (end.anchor?.args && (!end.anchor.name || end.anchor.name === "topLeft")) {
		return { x: box.x + (end.anchor.args.dx ?? 0), y: box.y + (end.anchor.args.dy ?? 0) };
	}
	return box.center();
}

/** Axis of the stretch of line around the label position (estimated from ends and router). */
export function labelAxis(link: joint.dia.Link): "h" | "v" {
	const a = endPoint(link, "source");
	const b = endPoint(link, "target");
	if (!a || !b) {
		return "h";
	}
	const dx = Math.abs(b.x - a.x);
	const dy = Math.abs(b.y - a.y);
	const args = (link.router() as any)?.args ?? {};
	const horizontal = (d: string | undefined) => d === "left" || d === "right";
	const vertical = (d: string | undefined) => d === "top" || d === "bottom";
	const s = args.startDirections?.[0];
	const e = args.endDirections?.[0];
	if (horizontal(s) && horizontal(e)) {
		return dy < 1 ? "h" : "v";
	}
	if (vertical(s) && vertical(e)) {
		return dx < 1 ? "v" : "h";
	}
	return dx >= dy ? "h" : "v";
}

/** Absolute label offset that keeps a label of `size` clear of the line (above / right of it). */
export function clearOffset(axis: "h" | "v", size: { width: number; height: number }, gap: number, side = -1) {
	return axis === "h"
		? { x: 0, y: side * (size.height / 2 + gap) }
		: { x: -side * (size.width / 2 + gap), y: 0 };
}

/** Label of a link name, above (horizontal) or beside (vertical) the line; none when empty. */
export function nameLabel(
	link: joint.dia.Link,
	name: string,
	extra: Record<string, any> = {},
): joint.dia.Link.Label[] {
	if (!name) {
		return [];
	}
	const { fontSize, fontFamily } = get(diagramConfig);
	const fill = link.get("textColor");
	return [
		{
			position: {
				distance: 0.5,
				offset: clearOffset(labelAxis(link), measureText(name), 3),
			},
			attrs: {
				text: { text: name, fontSize, fontFamily, ...(fill ? { fill } : {}), ...extra },
				rect: { fill: "white", stroke: "white" },
			},
		},
	];
}

/** Sets labels only when they changed (avoids useless history noise). */
export function setLabelsIfChanged(link: joint.dia.Link, labels: joint.dia.Link.Label[]): void {
	if (JSON.stringify(link.labels()) !== JSON.stringify(labels)) {
		link.labels(labels);
	}
}

/**
 * Hooks shared by every link: `refresh` is called when the geometry that labels depend on
 * changes (ends moved/resized); ends attached to use cases end on the ellipse.
 */
export function installLinkHooks(link: joint.dia.Link, refresh: () => void): void {
	const useBoundary = (): void => {
		for (const side of ["source", "target"] as const) {
			const end: any = link.get(side);
			if (!end?.id || end.connectionPoint) {
				continue;
			}
			if (link.graph?.getCell(end.id)?.get("type") === USE_CASE_TYPE) {
				link.prop(`${side}/connectionPoint`, BOUNDARY);
			}
		}
	};
	let watched: joint.dia.Graph | undefined;
	const onGeometry = (cell: joint.dia.Cell): void => {
		if (cell.id === link.source().id || cell.id === link.target().id) {
			refresh();
		}
	};
	link.on("add", () => {
		watched = link.graph;
		watched?.on("change:position change:size", onGeometry);
		useBoundary();
		refresh();
	});
	link.on("remove", () => {
		watched?.off("change:position change:size", onGeometry);
		watched = undefined;
	});
	link.on("change:source change:target", useBoundary);
}

/** Plain solid line with an optional name label (used for Object links and use-case associations). */
export const JointJSLink = joint.dia.Link.define(
	"custom.JointJSLink",
	{
		...joint.dia.Link.prototype.defaults,
		name: "",
		attrs: {
			line: {
				connection: true,
				stroke: get(diagramConfig).defaultStyle.stroke,
				strokeWidth: get(diagramConfig).defaultStyle.strokeWidth,
				fill: "none",
			},
			wrapper: {
				connection: true,
				strokeWidth: 20,
			},
		},
	},
	{
		markup: [
			{
				tagName: "path",
				selector: "wrapper",
				attributes: {
					fill: "none",
					cursor: "pointer",
					stroke: "transparent",
				},
			},
			{
				tagName: "path",
				selector: "line",
				attributes: {
					fill: "none",
					"pointer-events": "none",
				},
			},
		],

		initialize: function(this: any) {
			joint.dia.Link.prototype.initialize.apply(this, arguments as any);
			this.on("change:name change:router change:source change:target", this.update);
			installLinkHooks(this, () => this.update());
			this.update();
		},

		update: function(this: any) {
			setLabelsIfChanged(this, nameLabel(this, this.get("name") ?? ""));
		},
	}
);
