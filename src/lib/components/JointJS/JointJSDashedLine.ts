import type { IUMLLink } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import * as joint from "@joint/core";
import { lengthToGridEven, measureText } from "$lib/utils";

export const JointJSDashedLine = joint.dia.Link.define(
    "custom.JointJSDashedLine",
    {
        ...joint.dia.Link.prototype.defaults,
        attrs: {
            line: {
                connection: true,
                stroke: "black",
                "stroke-dasharray": "5 3",
                strokeWidth: 1,
                sourceMarker: null,
                targetMarker: null,
                fill: "none"
            },
            wrapper: {
                connection: true,
                strokeWidth: 20
            }
        },
        labels: [
            {
                position: 0.5,
                attrs: {
                    text: {
                        "font-size": get(diagramConfig).fontSize,
                        "font-style": "italic"
                    },
                    rect: {
                        fill: "white",
                        stroke: "white",
                    }
                }
            },
        ]
    },
    {
        markup: [
            {
                tagName: "path",
                selector: "wrapper",
                attributes: {
                    "fill": "none",
                    "cursor": "pointer",
                    "stroke": "transparent"
                }
            },
            {
                tagName: "path",
                selector: "line",
                attributes: {
                    "fill": "none",
                    "pointer-events": "none"
                }
            },
        ],

        initialize: function(this: IUMLLink) {
            joint.dia.Link.prototype.initialize.apply(this, arguments as any);
            this.on("change:name", this.update);
            this.update();
        },

        update: function(this: IUMLLink) {
            const name = this.get("name") || "";
            const nameLabelLength = name ? lengthToGridEven(measureText(name).width) : 0;

            this.label(0, {
                attrs: {
                    text: { text: name },
                    rect: {
                        x: - nameLabelLength / 2,
                        width: nameLabelLength
                    }
                }
            });

        }
    }
);
