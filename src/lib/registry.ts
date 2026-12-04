/**
 * Extension points of the editor (data-driven; plain mutable arrays / records).
 *
 * HOW A NEW FEATURE REGISTERS ITSELF: add lines to the "Built-in registrations"
 * section at the bottom of this file (one block per feature):
 *
 *   elementFactories[EditorMode.Actor] = () => new JointJSActor();
 *   linkFactories[EditorMode.Link] = { create: (p) => new JointJSLink(p), canConnect: (s, t) => ... };
 *   // --- Feature B: associations ---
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

inspectors.push({ match: (m) => m instanceof JointJSActor, component: ActorInspector });
 *   toolGroups.push([{ text: "Actor", mode: EditorMode.Actor, hint: "Actor (a)" }]);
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
import { Download, Folder, Image } from "@lucide/svelte";
import { EditorMode } from "$lib/utils";
import { exportJSON, exportSVG, importJSON } from "$lib/io";
import { JointJSClass } from "./components/JointJS/JointJSClass";
import { JointJSNote } from "./components/JointJS/JointJSNote";
import { JointJSAssociation } from "./components/JointJS/JointJSAssociation";
import { JointJSDashedLine } from "./components/JointJS/JointJSDashedLine";
import { JointJSGeneralization } from "./components/JointJS/JointJSGeneralization";
import ClassInspector from "./components/view/ClassInspector.svelte";
import AssociationInspector from "./components/view/AssociationInspector.svelte";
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
	text: string;
	mode: EditorMode;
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

elementFactories[EditorMode.Class] = () => new JointJSClass();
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

inspectors.push(
	{ match: (model) => model instanceof JointJSClass, component: ClassInspector },
	{ match: (model) => model instanceof JointJSAssociation, component: AssociationInspector },
	{ match: (model) => model instanceof JointJSGeneralization, component: GeneralizationInspector },
);

toolGroups.push(
	[
		{ text: "Class", mode: EditorMode.Class, hint: "Class (3)" },
		{ text: "Assoc", mode: EditorMode.Association, hint: "Association (4)" },
		{ text: "Gener", mode: EditorMode.Generalization, hint: "Generalization (5)" },
		{ text: "AsCl", mode: EditorMode.AssociationClass, hint: "Association class (6)" },
		{ text: "Aggr", mode: EditorMode.Aggregation, hint: "Aggregation (7)" },
		{ text: "Comp", mode: EditorMode.Composition, hint: "Composition (8)" },
	],
	[{ text: "Note", mode: EditorMode.Note, hint: "Note (0)" }],
);

menuItems.push(
	{ icon: Folder, label: "Import project JSON", shortcut: "Ctrl + I", function: importJSON },
	{ icon: Download, label: "Save project JSON", shortcut: "Ctrl + S", function: exportJSON },
	{ icon: Image, label: "Export SVG", shortcut: "Ctrl + E", function: exportSVG },
);
