import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import * as joint from "@joint/core";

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
			this.on("change:name", this.update);
			this.update();
		},

		update: function(this: any) {
			const name: string = this.get("name") ?? "";

			if (!name) {
				if (this.labels().length > 0) {
					this.labels([]);
				}
				return;
			}

			this.labels([
				{
					position: 0.5,
					attrs: {
						text: {
							text: name,
							fontSize: get(diagramConfig).fontSize,
							fontFamily: get(diagramConfig).fontFamily,
						},
						rect: { fill: "white", stroke: "white", strokeWidth: get(diagramConfig).gridSize / 2 },
					},
				},
			]);
		},
	}
);
