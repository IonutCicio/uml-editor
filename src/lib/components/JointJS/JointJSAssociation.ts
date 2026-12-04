import type { IUMLLink, UMLRole } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import * as joint from "@joint/core";
import { measureText } from "$lib/utils";
import { Multiplicity } from "$lib";
import { clearOffset, endPoint, installLinkHooks, nameLabel, setLabelsIfChanged } from "./JointJSLink";

export type AssociationKind = "none" | "shared" | "composite";

export function defaultRole(): UMLRole {
	return { name: "", multiplicity: "0..*", identifiers: "" };
}

const LABEL_RECT = { fill: "white", stroke: "white" };

const LINE_STROKE = "black";

/** Diamond 2 x grid long and 1 x grid wide, tip on the class border. */
function diamond(grid: number, fill: string) {
	return {
		type: "path",
		d: `M 0 0 L ${grid} ${-grid / 2} L ${grid * 2} 0 L ${grid} ${grid / 2} Z`,
		fill,
		stroke: LINE_STROKE,
		strokeWidth: 1,
	};
}

const ERROR_TEXT = { fill: "red", textDecoration: "underline wavy red 1.5px" };

/** Message of an invalid role multiplicity, or undefined when valid / empty. */
export function multiplicityError(role: UMLRole | undefined): string | undefined {
	const text = role?.multiplicity?.trim();
	if (!text) {
		return undefined;
	}
	const { diagnostics } = Multiplicity.fromString(text);
	return diagnostics.length ? diagnostics[0].message : undefined;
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
				stroke: LINE_STROKE,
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
		labels: [],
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
			installLinkHooks(this, () => this.update());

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
			const gap = gridSize * 0.75;
			const args = (this.router() as any)?.args ?? {};
			const link = this as joint.dia.Link;

			// Diamond at the source ("whole") end.
			const kind = (this.get("kind" as any) as AssociationKind) ?? "none";
			this.attr(
				"line/sourceMarker",
				kind === "shared"
					? diamond(gridSize, "white")
					: kind === "composite"
						? diamond(gridSize, LINE_STROKE)
						: null,
			);

			const start = endPoint(link, "source");
			const end = endPoint(link, "target");
			const selfLink = link.source().id !== undefined && link.source().id === link.target().id;

			/** Exit direction of the link from the class on this side (router first, geometry as fallback). */
			const directionOf = (atTarget: boolean): Direction => {
				const given: Direction | undefined = atTarget ? args.endDirections?.[0] : args.startDirections?.[0];
				if (given) {
					return given;
				}
				const from = atTarget ? end : start;
				const to = atTarget ? start : end;
				if (!from || !to) {
					return "right";
				}
				const dx = to.x - from.x;
				const dy = to.y - from.y;
				return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "bottom" : "top";
			};

			const roleLabel = (role: UMLRole | undefined, atTarget: boolean): joint.dia.Link.Label[] => {
				const text = roleText(role ?? defaultRole());
				if (!text) {
					return [];
				}
				const size = measureText(text);
				const t = tangent(directionOf(atTarget), atTarget);
				const horizontal = t.y === 0;
				// Distance from the class border (and from the diamond) to the label's near edge.
				const along =
					(horizontal ? size.width / 2 : size.height / 2) + gap + (kind !== "none" && !atTarget ? gridSize * 2 : 0);

				// Side of the line: above / right by default. The two ends of a self-association
				// go on opposite sides (outer side of each leg) so they never stack.
				let side = -1;
				if (selfLink && start && end) {
					const mine = atTarget ? end : start;
					const other = atTarget ? start : end;
					const first = horizontal ? mine.y < other.y : mine.x < other.x;
					const tie = horizontal ? mine.y === other.y : mine.x === other.x;
					side = tie ? (atTarget ? 1 : -1) : horizontal ? (first ? -1 : 1) : first ? 1 : -1;
				}
				const error = multiplicityError(role);
				const fill = link.get("textColor") as string | undefined;
				return [
					{
						position: {
							distance: atTarget ? -along : along,
							offset: clearOffset(horizontal ? "h" : "v", size, 3, side),
						},
						attrs: {
							text: { text, fontSize, ...(fill ? { fill } : {}), ...(error ? ERROR_TEXT : {}) },
							rect: LABEL_RECT,
						},
					},
				];
			};

			setLabelsIfChanged(link, [
				...roleLabel(link.get("sourceRole"), false),
				...roleLabel(link.get("targetRole"), true),
				...nameLabel(link, this.get("name") || "", { fontStyle: "italic" }),
			]);
		},
	},
);
