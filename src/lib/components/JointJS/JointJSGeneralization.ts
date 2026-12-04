import * as joint from "@joint/core";
import type { IUMLLink } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import { measureText } from "$lib/utils";

const RECT = { fill: "white", stroke: "white" };

export const JointJSGeneralization = joint.dia.Link.define(
	"custom.JointJSGeneralization",
	{
		...joint.dia.Link.prototype.defaults,
		name: "",
		disjoint: false,
		complete: false,
		attrs: {
			line: {
				connection: true,
				stroke: "black",
				strokeWidth: 1,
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
			{
				position: 0.5,
				attrs: {
					text: { "font-size": get(diagramConfig).fontSize, "font-style": "italic" },
					rect: RECT,
				},
			},
			{
				attrs: {
					text: { "font-size": get(diagramConfig).fontSize },
					rect: RECT,
				},
			},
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
			this.on("change:name change:disjoint change:complete", this.update);
			this.update();
		},

		update: function(this: IUMLLink) {
			const { gridSize, fontSize } = get(diagramConfig);
			const name: string = this.get("name") || "";
			this.label(0, { attrs: { text: { text: name, "font-size": fontSize }, rect: RECT }, position: 0.5 });

			const parts: string[] = [];
			if (this.get("disjoint" as any)) parts.push("disjoint");
			if (this.get("complete" as any)) parts.push("complete");
			const text = parts.length ? `{${parts.join(", ")}}` : "";
			const { width } = measureText(text);

			// Near the arrow (target end), above the line.
			this.label(1, {
				attrs: { text: { text, "font-size": fontSize }, rect: RECT },
				position: { distance: -(width / 2 + gridSize * 2), offset: -gridSize },
			});
		},
	},
);
