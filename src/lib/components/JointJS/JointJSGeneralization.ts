import * as joint from "@joint/core";
import type { IUMLLink } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import { measureText } from "$lib/utils";
import { installLinkHooks, nameLabel, setLabelsIfChanged } from "./JointJSLink";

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
			this.on("change:name change:disjoint change:complete change:router change:source change:target", this.update);
			installLinkHooks(this, () => this.update());
			this.update();
		},

		update: function(this: IUMLLink) {
			const { gridSize, fontSize } = get(diagramConfig);
			const labels = nameLabel(this, this.get("name") || "", { fontStyle: "italic" });

			const parts: string[] = [];
			if (this.get("disjoint" as any)) parts.push("disjoint");
			if (this.get("complete" as any)) parts.push("complete");
			const text = parts.length ? `{${parts.join(", ")}}` : "";
			if (text) {
				const { width } = measureText(text);
				// Near the arrow (target end), above the line.
				labels.push({
					attrs: { text: { text, "font-size": fontSize }, rect: RECT },
					position: { distance: -(width / 2 + gridSize * 2), offset: -gridSize },
				});
			}
			setLabelsIfChanged(this, labels);
		},
	},
);
