import type { IUMLLink, UMLRole } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import * as joint from "@joint/core";
import { measureText } from "$lib/utils";

export type AssociationKind = "none" | "shared" | "composite";

export function defaultRole(): UMLRole {
	return { name: "", multiplicity: "0..*", identifiers: "" };
}

const LABEL_RECT = { fill: "white", stroke: "white" };

function diamond(size: number, fill: string) {
	return {
		type: "path",
		d: `M 0 0 L ${size / 2} ${-size / 3} L ${size} 0 L ${size / 2} ${size / 3} Z`,
		fill,
		stroke: "black",
		strokeWidth: 1,
	};
}

type Direction = "top" | "bottom" | "left" | "right";

/** Unit vector of the link tangent at its start/end, from the router directions. */
function tangent(direction: Direction | undefined, atTarget: boolean): { x: number; y: number } {
	const out = {
		left: { x: -1, y: 0 },
		right: { x: 1, y: 0 },
		top: { x: 0, y: -1 },
		bottom: { x: 0, y: 1 },
	};
	// The source leaves the element in `direction`; the target is entered from that side,
	// so the tangent there points the opposite way.
	const opposite: Record<Direction, Direction> = { left: "right", right: "left", top: "bottom", bottom: "top" };
	const d: Direction = direction ?? "right";
	return out[atTarget ? opposite[d] : d];
}

function roleText(role: UMLRole): string {
	const lines: string[] = [];
	if (role.name) {
		lines.push(role.name);
	}
	const ids = role.identifiers?.trim();
	const second = [role.multiplicity ?? "", ids ? `{${ids}}` : ""].filter(Boolean).join(" ");
	if (second) {
		lines.push(second);
	}
	return lines.join("\n");
}

export const JointJSAssociation = joint.dia.Link.define(
	"custom.JointJSAssociation",
	{
		...joint.dia.Link.prototype.defaults,
		sourceRole: defaultRole(),
		targetRole: defaultRole(),
		name: "",
		kind: "none",
		attrs: {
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
		labels: [
			{ attrs: { text: { "font-size": get(diagramConfig).fontSize }, rect: LABEL_RECT } },
			{
				position: 0.5,
				attrs: {
					text: { "font-size": get(diagramConfig).fontSize, "font-style": "italic" },
					rect: LABEL_RECT,
				},
			},
			{ attrs: { text: { "font-size": get(diagramConfig).fontSize }, rect: LABEL_RECT } },
		],
	},
	{
		markup: [
			{
				tagName: "path",
				selector: "wrapper",
				attributes: { fill: "none", cursor: "pointer", stroke: "transparent" },
			},
			{
				tagName: "path",
				selector: "line",
				attributes: { fill: "none", "pointer-events": "none" },
			},
		],

		initialize: function(this: IUMLLink) {
			joint.dia.Link.prototype.initialize.apply(this, arguments as any);

			// Migrate legacy JSON (sourceMultiplicity / targetMultiplicity).
			for (const end of ["source", "target"] as const) {
				const legacy = (this as joint.dia.Link).get(`${end}Multiplicity`);
				if (legacy !== undefined) {
					const role = { ...defaultRole(), ...((this as joint.dia.Link).get(`${end}Role`) ?? {}), multiplicity: legacy };
					this.set(`${end}Role` as any, role, { silent: true });
					this.unset(`${end}Multiplicity` as any, { silent: true });
				}
			}

			this.on(
				"change:sourceRole change:targetRole change:name change:kind change:router change:source change:target",
				this.update,
			);

			// A link attached to this association (association class) must not dangle.
			let owner: joint.dia.Graph | null = null;
			this.on("add", () => {
				owner = this.graph;
			});
			this.on("remove", () => {
				owner
					?.getLinks()
					.filter((l) => l.source().id === this.id || l.target().id === this.id)
					.forEach((l) => l.remove());
			});

			this.update();
		},

		update: function(this: IUMLLink) {
			const { gridSize, fontSize } = get(diagramConfig);
			const gap = gridSize / 2;
			const args = (this.router() as any)?.args ?? {};
			const startDirection: Direction | undefined = args.startDirections?.[0];
			const endDirection: Direction | undefined = args.endDirections?.[0];

			// Diamond at the source ("whole") end.
			const kind = (this.get("kind" as any) as AssociationKind) ?? "none";
			this.attr(
				"line/sourceMarker",
				kind === "shared"
					? diamond(gridSize, "white")
					: kind === "composite"
						? diamond(gridSize, "black")
						: null,
			);

			const placeRole = (index: number, role: UMLRole, direction: Direction | undefined, atTarget: boolean) => {
				const text = roleText(role ?? defaultRole());
				const { width, height } = measureText(text);
				const t = tangent(direction, atTarget);
				const horizontal = t.y === 0;
				// Screen-space side we want the label on: above a horizontal line, right of a vertical one.
				const wanted = horizontal ? { x: 0, y: -1 } : { x: 1, y: 0 };
				// Positive JointJS offset is the tangent rotated 90deg clockwise: (-ty, tx).
				const sign = -t.y * wanted.x + t.x * wanted.y >= 0 ? 1 : -1;
				const along = (horizontal ? width / 2 : height / 2) + gap + (kind !== "none" && !atTarget ? gridSize : 0);
				const offset = sign * ((horizontal ? height / 2 : width / 2) + gap / 2);

				this.label(index, {
					attrs: { text: { text, "font-size": fontSize }, rect: LABEL_RECT },
					position: {
						distance: atTarget ? -along : along,
						offset,
					},
				});
			};

			placeRole(0, (this as joint.dia.Link).get("sourceRole"), startDirection, false);
			placeRole(2, (this as joint.dia.Link).get("targetRole"), endDirection, true);

			const name = this.get("name") || "";
			this.label(1, {
				attrs: { text: { text: name, "font-size": fontSize, "font-style": "italic" }, rect: LABEL_RECT },
				position: 0.5,
			});
		},
	},
);
