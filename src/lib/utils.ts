import * as joint from "@joint/core";
import { get } from 'svelte/store';
import { diagramConfig } from ".";
import { JointJSActor } from "./components/JointJS/JointJSActor";
import { JointJSAssociation } from "./components/JointJS/JointJSAssociation";
import { JointJSClass } from "./components/JointJS/JointJSClass";
import { JointJSGeneralization } from "./components/JointJS/JointJSGeneralization";
import { JointJSInstanceOf } from "./components/JointJS/JointJSInstanceOf";
import { JointJSLink } from "./components/JointJS/JointJSLink";
import { JointJSNote } from "./components/JointJS/JointJSNote";
import { writable } from 'svelte/store';
import { JointJSObject } from "./components/JointJS/JointJSObject";
import { JointJSUseCase } from "./components/JointJS/JointJSUseCase";
import { JointJSPackage } from "./components/JointJS/JointJSPackage";
import { JointJSDashedLine } from "./components/JointJS/JointJSDashedLine";

export const cellNamespace = {
	...joint.shapes,
	custom: {
		JointJSActor,
		JointJSAssociation,
		JointJSClass,
		JointJSGeneralization,
		JointJSInstanceOf,
		JointJSLink,
		JointJSNote,
		JointJSObject,
		JointJSUseCase,
		JointJSPackage,
		JointJSDashedLine,
	},
};

export const graph: joint.dia.Graph = new joint.dia.Graph(
	{},
	{ cellNamespace },
);

export let pauseGraphToJSON = writable(false);

graph.on("add remove change batch:stop", function() {
	if (get(pauseGraphToJSON)) {
		return;
	}

	localStorage.setItem("diagram", JSON.stringify(graph.toJSON()));
});


export const paper: joint.dia.Paper = new joint.dia.Paper({
	model: graph,
	background: { color: "white" },
	cellViewNamespace: cellNamespace,
	gridSize: get(diagramConfig).gridSize,
	drawGrid: {
		name: "fixedDot",
	},
	defaultRouter: {
		name: "manhattan",
		args: {
			// padding: 20,
		}
	},
	interactive: {
		labelMove: true,
		linkMove: true,
	},
	snapLinks: true,
	defaultConnectionPoint: { name: 'anchor' },
	markAvailable: true,
	snapLabels: true,
	linkPinning: false,
	// connectionStrategy: function(end, cellView, magnet, coords) {
	// 	// Find the closest point in your list relative to pointer coordinates
	// 	const closest = allowedPoints.reduce((nearest, pt) => {
	// 		const currentDist = Math.hypot(pt.x - coords.x, pt.y - coords.y);
	// 		const nearestDist = Math.hypot(nearest.x - coords.x, nearest.y - coords.y);
	// 		return currentDist < nearestDist ? pt : nearest;
	// 	});
	//
	// 	// Override end anchor to snap to the closest point
	// 	end.anchor = { name: 'topLeft', args: { dx: closest.x, dy: closest.y } };
	// 	return end;
	// }
});

export enum EditorMode {
	// Paper
	Panning,
	Selection,

	// UML Class Diagram
	Class,
	Association,
	Generalization,
	AssociationClass,
	Aggregation,
	Composition,

	// UML Class Diagram (extensional level)
	Object,
	Link,
	InstanceOf, // dashed line with arrow and "<<instance>>" stereotype

	// UML Use Case Diagram
	Actor,
	UseCase,

	// Extra
	Package,
	Note
}

export namespace EditorMode {
	// Keyboard shortcut per mode ("" = none). Must be unique; ctrl/meta combos are never mapped.
	const SHORTCUT_MAP: Record<EditorMode, string> = {
		[EditorMode.Panning]: "1",
		[EditorMode.Selection]: "2",
		[EditorMode.Class]: "3",
		[EditorMode.Association]: "4",
		[EditorMode.Generalization]: "5",
		[EditorMode.AssociationClass]: "6",
		[EditorMode.Aggregation]: "7",
		[EditorMode.Composition]: "8",
		[EditorMode.Object]: "o",
		[EditorMode.Link]: "l",
		[EditorMode.InstanceOf]: "f",
		[EditorMode.Actor]: "a",
		[EditorMode.UseCase]: "u",
		[EditorMode.Package]: "p",
		[EditorMode.Note]: "0",
	};

	const LABEL_MAP: Record<EditorMode, string> = {
		[EditorMode.Panning]: "Panning",
		[EditorMode.Selection]: "Selection",
		[EditorMode.Class]: "Class",
		[EditorMode.Association]: "Association",
		[EditorMode.Generalization]: "Generalization",
		[EditorMode.AssociationClass]: "Association class",
		[EditorMode.Aggregation]: "Aggregation",
		[EditorMode.Composition]: "Composition",
		[EditorMode.Object]: "Object",
		[EditorMode.Link]: "Link",
		[EditorMode.InstanceOf]: "Instance of",
		[EditorMode.Actor]: "Actor",
		[EditorMode.UseCase]: "Use case",
		[EditorMode.Package]: "Package",
		[EditorMode.Note]: "Note",
	};

	const REVERSE_SHORTCUT_MAP: Record<string, EditorMode> = Object.fromEntries(
		Object.entries(SHORTCUT_MAP)
			.filter(([, shortcut]) => shortcut !== "")
			.map(([mode, shortcut]) => [shortcut, Number(mode)])
	);

	export function toShortcut(mode: EditorMode): string {
		return SHORTCUT_MAP[mode];
	}

	export function fromShortcut(shortcut: string): EditorMode | undefined {
		return shortcut === "" ? undefined : REVERSE_SHORTCUT_MAP[shortcut];
	}

	/** Short human-readable name of a mode. */
	export function label(mode: EditorMode): string {
		return LABEL_MAP[mode];
	}
}

export function darkenHSL(hslString: string, amount = 20): string {
	// hsl(h, s%, l%)
	const match = hslString.match(/hsl\((\d+),\s*([\d.]+)%,\s*([\d.]+)%\)/);

	if (!match) {
		return hslString;
	}

	let h = parseFloat(match[1]);
	const s = parseFloat(match[2]);
	let l = parseFloat(match[3]);

	l = Math.max(0, l - amount);

	if (h == 0) {
		return 'hsl(0, 0%, 30%)';
	}

	return `hsl(${h}, ${s}%, ${l}%)`;
}

export function hexToHSL(hex: string): { h: number; s: number; l: number } {
	const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);

	if (!result) {
		throw new Error("Could not parse Hex Color");
	}

	const r = parseInt(result[1], 16) / 255;
	const g = parseInt(result[2], 16) / 255;
	const b = parseInt(result[3], 16) / 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);

	let h = 0;
	let s = 0;
	let l = (max + min) / 2;

	if (max !== min) {
		const d = max - min;

		s = l > 0.5
			? d / (2 - max - min)
			: d / (max + min);

		switch (max) {
			case r:
				h = (g - b) / d + (g < b ? 6 : 0);
				break;
			case g:
				h = (b - r) / d + 2;
				break;
			case b:
				h = (r - g) / d + 4;
				break;
		}

		h /= 6;
	}

	return {
		h: Math.round(h * 360),
		s: Math.round(s * 100),
		l: Math.round(l * 100)
	};
}

export function HSLToHex(hsl: string): string {
	const result = /hsl\((\d+),\s*([\d.]+)%,\s*([\d.]+)%\)/i.exec(hsl);

	if (!result) {
		throw new Error("Could not parse Hex Color");
	}

	let h = parseFloat(result[1]);
	const s = parseFloat(result[2]);
	let l = parseFloat(result[3]);

	const hDecimal = l / 100;
	const a = (s * Math.min(hDecimal, 1 - hDecimal)) / 100;
	const f = (n: number) => {
		const k = (n + h / 30) % 12;
		const color = hDecimal - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);

		// Convert to Hex and prefix with "0" if required
		return Math.round(255 * color)
			.toString(16)
			.padStart(2, "0");
	};
	return `#${f(0)}${f(8)}${f(4)}`;
}

export function getBorderColor(color: string): string {
	// check: white HSL (0% saturation, 100% lightness)
	if (/hsl\(\d+,\s*0%?,\s*100%?\)/.test(color)) {
		return "hsl(0, 100%, 0%)";
	}

	return darkenHSL(color, 20);
}




export function snapSize(size: number, gridSize: number, roundingFunction: (n: number) => number): number {
	return roundingFunction(size / gridSize) * gridSize;
}

export function snapSizeToClosest(size: number): number {
	const floorSnap = snapSize(size, get(diagramConfig).gridSize, Math.floor);
	const ceilSnap = snapSize(size, get(diagramConfig).gridSize, Math.ceil);

	if (size - floorSnap < ceilSnap - size) {
		return floorSnap;
	}

	return ceilSnap;
}

export function lengthToGridEven(size: number): number {
	return snapSize(size, get(diagramConfig).gridSize, Math.ceil);
}


const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d')!;
diagramConfig.subscribe(({ fontSize, fontFamily }) => {
	ctx.font = `${fontSize}px "${fontFamily}"`;
});

export interface TextDimensions {
	width: number;
	height: number;
}

export function measureText(text: string): TextDimensions {
	return {
		width: ctx.measureText(text).width,
		height: text.split("\n").length * get(diagramConfig).fontSize * 1.2,
	}
}


// const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
// const textElement = document.createElementNS('http://www.w3.org/2000/svg', 'text');
// svg.appendChild(textElement);
//
// svg.setAttribute("style", "position: absolute; bottom: 0; left: 0; z-index: -100;")
// textElement.setAttribute("font-family", "Cascadia Code");
// textElement.setAttribute("font-size", `${get(diagramConfig).fontSize}px`);
// textElement.style.whiteSpace = "pre";
// document.body.appendChild(svg);
//
// export function computeTextLength(text: string) {
//     textElement.textContent = text;
//     return textElement.getBBox().width;
// }

// export function lengthToGridEven(length: number): number {
//     return Math.ceil(length / (get(diagramConfig).gridSize * 2)) * get(diagramConfig).gridSize * 2
// }

// Math.floor(size / get(diagramConfig).gridSize) * get(diagramConfig).gridSize
// Math.ceil(size / get(diagramConfig).gridSize) * get(diagramConfig).gridSize

// return Math.ceil(length / get(diagramConfig).gridSize) * get(diagramConfig).gridSize

// startDirections: ['top', 'bottom', 'left', 'right'],
// endDirections: ['top', 'bottom', 'left', 'right']
// maximumLoops: 500
// args: {},
// defaultAnchor: {
//     name: 'perimeterGrid',
//     args: { gridSize: 10 }
// }
// defaultAnchor: function(endView, endMagnet, refPoint, anchorOptions) {
//     const bbox = endView.getNodeBBox(endMagnet);
//     const gridSize = 10; // Your perimeter grid size
//
//     // Find closest point on rectangle boundary aligned to gridSize
//     // const closestOnPerimeter = bbox.pointNearestToPoint(refPoint);
//     const closestOnPerimeter = { x: 10, y: 10 }
//
//     return new joint.g.Point(
//         Math.round(closestOnPerimeter.x / gridSize) * gridSize,
//         Math.round(closestOnPerimeter.y / gridSize) * gridSize
//     );
// }
// export function getPerimeterPorts(width: number, height: number, id: joint.dia.Cell.ID) {
//     let ports = []
//
//     let portSerialId = 0
//     for (let x = 0; x <= width; x += get(diagramConfig).gridSize) {
//         portSerialId++;
//         ports.push({ id: `${id}-port-t-${portSerialId} `, args: { x, y: 0 }, type: 't' })
//         ports.push({ id: `${id}-port-b-${portSerialId} `, args: { x, y: height }, type: 'b' })
//     }
//
//     portSerialId = 0;
//     for (let y = get(diagramConfig).gridSize; y < height; y += get(diagramConfig).gridSize) {
//         portSerialId++;
//         ports.push({ id: `${id}-port-l-${portSerialId} `, args: { x: 0, y }, type: 'l' })
//         ports.push({ id: `${id}-port-r-${portSerialId} `, args: { x: width, y }, type: 'r' })
//     }
//
//     return ports.map((port) => {
//         return {
//             attrs: {
//                 body: {
//                     magnet: true,
//                     r: get(diagramConfig).gridSize / 2,
//                     fill: 'transparent',
//                     strokeWidth: 2,
//                 }
//             },
//             markup: [
//                 {
//                     tagName: 'circle',
//                     selector: 'body'
//                 },
//             ],
//             ...port
//         }
//     });
// }


// function svgToPNG(svgString, width, height) {
//     return new Promise((resolve) => {
//         const img = new Image();
//         const blob = new Blob([svgString], { type: "image/svg+xml" });
//         const url = URL.createObjectURL(blob);
//
//         img.onload = function() {
//             const canvas = document.createElement("canvas");
//             canvas.width = width;
//             canvas.height = height;
//
//             const ctx = canvas.getContext("2d");
//             ctx.drawImage(img, 0, 0);
//
//             URL.revokeObjectURL(url);
//             resolve(canvas);
//         };
//
//         img.src = url;
//     });
// }
//
// const canvas = await svgToPNG(svgString, 1000, 800);
// const pngDataUrl = canvas.toDataURL("image/png");
//
// async function copyCanvasToClipboard(canvas) {
//     return new Promise((resolve) => {
//         canvas.toBlob(async (blob) => {
//             await navigator.clipboard.write([
//                 new ClipboardItem({
//                     "image/png": blob
//                 })
//             ]);
//             resolve();
//         });
//     });
// }

