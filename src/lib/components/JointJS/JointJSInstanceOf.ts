import * as joint from "@joint/core";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import { installLinkHooks, nameLabel, setLabelsIfChanged } from "./JointJSLink";

const STYLE = get(diagramConfig).defaultStyle;
const GRID = get(diagramConfig).gridSize;

/** Dashed line with an open arrowhead and the label «instanceOf». */
export const JointJSInstanceOf = joint.dia.Link.define(
	"custom.JointJSInstanceOf",
	{
		...joint.dia.Link.prototype.defaults,
		attrs: {
			line: {
				connection: true,
				stroke: STYLE.stroke,
				strokeWidth: STYLE.strokeWidth,
				strokeDasharray: "6 4",
				fill: "none",
				targetMarker: {
					type: "path",
					d: `M ${GRID * 0.75} -${GRID / 3} 0 0 ${GRID * 0.75} ${GRID / 3}`,
					fill: "none",
					stroke: STYLE.stroke,
					strokeWidth: STYLE.strokeWidth,
				},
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
			this.on("change:router change:source change:target", this.update);
			installLinkHooks(this, () => this.update());
			this.update();
		},

		update: function(this: any) {
			// Above the line (perpendicular offset), never drawn over it.
			setLabelsIfChanged(this, nameLabel(this, "«instanceOf»", { fontStyle: "italic" }));
		},
	},
);
