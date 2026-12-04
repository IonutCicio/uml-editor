import type { IUMLLink } from "$lib/types/uml";
import { diagramConfig } from "$lib";
import { get } from "svelte/store";
import * as joint from "@joint/core";
import { installLinkHooks, nameLabel, setLabelsIfChanged } from "./JointJSLink";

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
        labels: []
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
            this.on("change:name change:router change:source change:target", this.update);
            installLinkHooks(this, () => this.update());
            this.update();
        },

        update: function(this: IUMLLink) {
            setLabelsIfChanged(this, nameLabel(this, this.get("name") || "", { fontStyle: "italic" }));
        }
    }
);
