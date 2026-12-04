import * as joint from "@joint/core";
import type { IUMLLink } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from 'svelte/store';

const RECT = {
	fill: "white",
	stroke: "white",
	strokeWidth: get(diagramConfig).gridSize / 2,
};

export const JointJSGeneralization = joint.dia.Link.define(
	"custom.JointJSGeneralization",
	{
		...joint.dia.Link.prototype.defaults,
		attrs: {
			line: {
				connection: true,
				stroke: "black",
				strokeWidth: 1,
				// fill: "none",
				targetMarker: {
					type: "path",
					d: `M ${get(diagramConfig).gridSize} -${get(diagramConfig).gridSize / 2} 0 0 ${get(diagramConfig).gridSize} ${get(diagramConfig).gridSize / 2} Z`,
					fill: "white",
					stroke: "black",
					strokeWidth: 1,
				},
			},
			wrapper: {
				connection: true,
				strokeWidth: 20,
			},
		},
		labels: [
			/* {
				position: 0.5,
				attrs: {
					text: {
						"font-size": get(diagramConfig).fontSize,
						"font-style": "italic",
					},
					rect: RECT,
				},
			},*/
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

		initialize: function(this: IUMLLink) {
			joint.dia.Link.prototype.initialize.apply(this, arguments as any);
			// this.on("change:name", this.update);
			this.update();
		},

		update: function(this: IUMLLink) {
			// this.label(0, { attrs: { text: { text: this.get("name") || "" } } });
		},
	},
);

// name: "Generalization",
