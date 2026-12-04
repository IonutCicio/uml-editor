/**
 * Extension points of the editor (data-driven; plain mutable arrays / records).
 *
 * HOW A NEW FEATURE REGISTERS ITSELF: add lines to the "Built-in registrations"
 * section at the bottom of this file (one block per feature):
 *
 *   elementFactories[EditorMode.Actor] = () => new JointJSActor();
 *   linkFactories[EditorMode.Link] = { create: (p) => new JointJSLink(p), canConnect: (s, t) => ... };
 *   inspectors.push({ match: (m) => m instanceof JointJSActor, component: ActorInspector });
 *   toolGroups.push([{ text: "Actor", mode: EditorMode.Actor, hint: "Double click on the paper to create an actor." }]);
 *   menuItems.push({ icon: Foo, label: "Do foo", shortcut: "Ctrl + F", function: doFoo });
 *   panels.push(MyPanel);   // mounted in an absolute overlay over the editor area
 *
 * Import-cycle rule: registrations live HERE, never in utils.ts / index.ts. This
 * module may import anything (JointJS classes, components, io); only Editor.svelte,
 * Toolbar.svelte and Linking.svelte import it, and everything stored in the
 * registries is only called lazily (after module init), so there is no TDZ risk.
 */
import type { Component } from "svelte";
import * as joint from "@joint/core";
import { Download, Folder, Image, FileImage, Settings, CircleQuestionMark } from "@lucide/svelte";
import { EditorMode } from "$lib/utils";
import { exportJSON, exportSVG, exportPNG, importJSON, settingsOpen, helpOpen } from "$lib/io";
import { JointJSClass } from "./components/JointJS/JointJSClass";
import { JointJSNote } from "./components/JointJS/JointJSNote";
import { JointJSAssociation } from "./components/JointJS/JointJSAssociation";
import { JointJSDashedLine } from "./components/JointJS/JointJSDashedLine";
import { JointJSGeneralization } from "./components/JointJS/JointJSGeneralization";
import ClassInspector from "./components/view/ClassInspector.svelte";
import Alignment from "./components/capabilities/Alignment.svelte";
import AssociationInspector from "./components/view/AssociationInspector.svelte";
import WarningsPanel from "./components/view/WarningsPanel.svelte";
import GeneralizationInspector from "./components/view/GeneralizationInspector.svelte";

/** Creates a blank element; used on double click on the paper, per editor mode. */
export const elementFactories: Partial<Record<EditorMode, () => joint.dia.Element>> = {};

export interface LinkFactory {
	create(props: joint.dia.Link.Attributes): joint.dia.Link;
	/** `target` is null while the user is still choosing the source. Sources/targets may also be links. */
	canConnect(source: joint.dia.Cell, target: joint.dia.Cell | null): boolean;
	/** New links reuse the target anchor of an existing incoming link of the same type (joint arrowhead). */
	mergeTargets?: boolean;
}

/** A mode that has an entry here is a "linking mode" (handled by Linking.svelte). */
export const linkFactories: Partial<Record<EditorMode, LinkFactory>> = {};

export interface Inspector {
	match(model: joint.dia.Cell): boolean;
	component: Component<{ model: any }>;
}

/** Context-menu dialog content; the first matching inspector is rendered with prop `model`. */
export const inspectors: Inspector[] = [];

export interface ToolEntry {
	/** Full name shown on the button. */
	text: string;
	mode: EditorMode;
	/** Usage instructions shown in the hint bar (name/shortcut are added by the toolbar). */
	hint?: string;
}

/** Toolbar button groups (groups are separated visually). */
export const toolGroups: ToolEntry[][] = [];

export interface MenuItem {
	icon: any;
	label: string;
	shortcut?: string;
	function: () => void;
}

/** Entries of the application menu (hamburger popover). */
export const menuItems: MenuItem[] = [];

/**
 * Panels mounted inside the editor area, in an absolute overlay container
 * (pointer-events: none; a panel must set `pointer-events-auto` on its own UI).
 */
export const panels: Component<{ selectedCellViews: joint.dia.CellView[] }>[] = [];

// ---------------------------------------------------------------------------
// Built-in registrations
// ---------------------------------------------------------------------------

const isClass = (el: joint.dia.Cell | null): boolean => el instanceof JointJSClass;

import { graph as diagramGraph } from "$lib/utils";

/** New classes are named Class1, Class2, ... (first number not used by an existing class). */
elementFactories[EditorMode.Class] = () => {
	const used = new Set(
		diagramGraph
			.getElements()
			.filter(isClass)
			.map((c) => String(c.get("definition") ?? "").split("\n")[0].trim()),
	);
	let n = 1;
	while (used.has(`Class${n}`)) {
		n++;
	}
	return new JointJSClass({ definition: `Class${n}` });
};
elementFactories[EditorMode.Panning] = elementFactories[EditorMode.Class];
elementFactories[EditorMode.Selection] = elementFactories[EditorMode.Class];
elementFactories[EditorMode.Note] = () => new JointJSNote();

linkFactories[EditorMode.Association] = {
	create: (props) => new JointJSAssociation(props),
	canConnect: (source, target) => isClass(source) && (target === null || isClass(target)),
};
linkFactories[EditorMode.Generalization] = {
	create: (props) => new JointJSGeneralization(props),
	mergeTargets: true,
	canConnect: (source, target) => isClass(source) && (target === null || isClass(target)),
};

// --- Feature B: associations ---
linkFactories[EditorMode.Aggregation] = {
	create: (props) => new JointJSAssociation({ ...props, kind: "shared" }),
	canConnect: (source, target) => isClass(source) && (target === null || isClass(target)),
};
linkFactories[EditorMode.Composition] = {
	create: (props) => new JointJSAssociation({ ...props, kind: "composite" }),
	canConnect: (source, target) => isClass(source) && (target === null || isClass(target)),
};
// Association class: dashed line from an association (midpoint) to a class.
linkFactories[EditorMode.AssociationClass] = {
	create: (props) => new JointJSDashedLine(props),
	canConnect: (source, target) =>
		source instanceof JointJSAssociation && (target === null || isClass(target)),
};
// --- end Feature B ---

inspectors.push(
	{ match: (model) => model instanceof JointJSClass, component: ClassInspector },
	{ match: (model) => model instanceof JointJSAssociation, component: AssociationInspector },
	{ match: (model) => model instanceof JointJSGeneralization, component: GeneralizationInspector },
);

toolGroups.push(
	[
		{ text: "Class", mode: EditorMode.Class, hint: "Double click on the paper to create a class. Double click a class to edit it." },
		{ text: "Association", mode: EditorMode.Association, hint: "Click a class to start, then another class to finish. Esc cancels." },
		{ text: "Generalization", mode: EditorMode.Generalization, hint: "Click the child class, then the parent class. Esc cancels." },
		{ text: "Association class", mode: EditorMode.AssociationClass, hint: "Click an association, then the class that describes it. Esc cancels." },
		{ text: "Aggregation", mode: EditorMode.Aggregation, hint: "Click the whole class, then the part class. Esc cancels." },
		{ text: "Composition", mode: EditorMode.Composition, hint: "Click the whole class, then the part class. Esc cancels." },
	],
	[{ text: "Note", mode: EditorMode.Note, hint: "Double click on the paper to create a note." }],
);

menuItems.push(
	{ icon: Folder, label: "Import project JSON", shortcut: "Ctrl + I", function: () => importJSON() },
	{ icon: Download, label: "Save project JSON", shortcut: "Ctrl + S", function: () => exportJSON() },
	{ icon: Image, label: "Export SVG", shortcut: "Ctrl + E", function: () => exportSVG() },
);

// --- Feature D: app ---
menuItems.push(
	{ icon: FileImage, label: "Export PNG", shortcut: "Ctrl + Shift + E", function: () => exportPNG() },
	{ icon: Settings, label: "Settings", function: () => settingsOpen.set(true) },
	{ icon: CircleQuestionMark, label: "Help", function: () => helpOpen.set(true) },
);

// --- Feature E: selection ---
panels.push(Alignment);
// --- End Feature E ---
// --- Feature C: element types ---
import { paper, graph } from "$lib/utils";
import { JointJSActor } from "./components/JointJS/JointJSActor";
import { JointJSUseCase } from "./components/JointJS/JointJSUseCase";
import { JointJSObject } from "./components/JointJS/JointJSObject";
import { JointJSLink } from "./components/JointJS/JointJSLink";
import { JointJSInstanceOf } from "./components/JointJS/JointJSInstanceOf";
import { JointJSPackage, installPackageEmbedding } from "./components/JointJS/JointJSPackage";
import ObjectInspector from "./components/view/ObjectInspector.svelte";
import NoteInspector from "./components/view/NoteInspector.svelte";
import UseCaseInspector from "./components/view/UseCaseInspector.svelte";
import PackageInspector from "./components/view/PackageInspector.svelte";

const typeOf = (el: joint.dia.Cell | null): string | undefined => el?.get("type");
const isObject = (el: joint.dia.Cell | null): boolean => typeOf(el) === "custom.JointJSObject";
const isActor = (el: joint.dia.Cell | null): boolean => typeOf(el) === "custom.JointJSActor";
const isUseCase = (el: joint.dia.Cell | null): boolean => typeOf(el) === "custom.JointJSUseCase";

elementFactories[EditorMode.Object] = () => new JointJSObject();
elementFactories[EditorMode.Actor] = () => new JointJSActor();
elementFactories[EditorMode.UseCase] = () => new JointJSUseCase();
elementFactories[EditorMode.Package] = () => new JointJSPackage();

linkFactories[EditorMode.Link] = {
	create: (props) => new JointJSLink(props),
	canConnect: (source, target) =>
		(isObject(source) && (target === null || isObject(target)))
		|| (isActor(source) && (target === null || isUseCase(target)))
		|| (isUseCase(source) && (target === null || isActor(target))),
};
linkFactories[EditorMode.InstanceOf] = {
	create: (props) => new JointJSInstanceOf(props),
	canConnect: (source, target) =>
		isObject(source) && (target === null || typeOf(target) === "custom.JointJSClass"),
};

inspectors.push(
	{ match: (model) => model instanceof JointJSObject, component: ObjectInspector },
	{ match: (model) => model instanceof JointJSNote, component: NoteInspector },
	{ match: (model) => model instanceof JointJSPackage, component: PackageInspector },
	{
		match: (model) => model instanceof JointJSActor || model instanceof JointJSUseCase || model instanceof JointJSLink,
		component: UseCaseInspector,
	},
);

toolGroups.push(
	[
		{ text: "Object", mode: EditorMode.Object, hint: "Double click on the paper to create an object." },
		{ text: "Link", mode: EditorMode.Link, hint: "Click an object (or actor/use case), then another. Esc cancels." },
		{ text: "Instance of", mode: EditorMode.InstanceOf, hint: "Click an object, then its class. Esc cancels." },
	],
	[
		{ text: "Actor", mode: EditorMode.Actor, hint: "Double click on the paper to create an actor." },
		{ text: "Use case", mode: EditorMode.UseCase, hint: "Double click on the paper to create a use case." },
	],
	[{ text: "Package", mode: EditorMode.Package, hint: "Double click on the paper to create a package; drag a class into it to nest it." }],
);

installPackageEmbedding(paper, graph);
// --- Feature A: validation ---
panels.push(WarningsPanel);

// Startup check: every creation mode offered by the toolbar must have a factory.
for (const group of toolGroups) {
	for (const { mode, text } of group) {
		if (mode === EditorMode.Panning || mode === EditorMode.Selection) {
			continue;
		}
		console.assert(
			!!(elementFactories[mode] || linkFactories[mode]),
			`registry: toolbar mode "${text}" (${EditorMode[mode]}) has no element/link factory`,
		);
	}
}
