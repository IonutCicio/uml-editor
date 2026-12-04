import * as joint from "@joint/core";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";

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
		labels: [
			{
				position: 0.5,
				attrs: {
					text: {
						text: "«instanceOf»",
						fontSize: get(diagramConfig).fontSize,
						fontFamily: get(diagramConfig).fontFamily,
						fontStyle: "italic",
					},
					rect: { fill: "white", stroke: "white", strokeWidth: GRID / 2 },
				},
			},
		],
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
	},
);
