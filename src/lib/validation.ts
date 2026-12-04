import * as joint from "@joint/core";
import { Attribute, Multiplicity, Severity, UMLClass } from "$lib";

/** A diagram-wide problem, shown in the warnings panel. */
export interface Problem {
	/** Unique per problem (used for dedup / keyed lists). */
	key: string;
	message: string;
	severity: Severity;
	cellId?: string | number;
	/** 1-based line inside a class definition, when applicable. */
	line?: number;
}

const CLASS_TYPE = "custom.JointJSClass";
const ASSOCIATION_TYPE = "custom.JointJSAssociation";

/**
 * Line numbers (1-based) of the attributes and operations of a definition.
 * Mirrors the section layout used by `UMLClass.fromString`
 * (name section, attribute section, operation section).
 */
export function sectionLines(definition: string): { attributes: number[]; operations: number[] } {
	const sections: number[][] = [];
	let current: number[] | undefined;
	definition.split("\n").forEach((text, index) => {
		if (/^\s*$/.test(text)) {
			current = undefined;
			return;
		}
		if (!current) {
			current = [];
			sections.push(current);
		}
		current.push(index + 1);
	});
	return { attributes: sections[1] ?? [], operations: sections[2] ?? [] };
}

/** Reads a role name defensively: new `{name}` object, or nothing for the legacy string format. */
function roleName(link: joint.dia.Link, side: "source" | "target"): string {
	const role = link.get(`${side}Role`);
	return role && typeof role === "object" && typeof role.name === "string" ? role.name.trim() : "";
}

/** Reads role identifiers defensively (strings like "id2", "{id2}", or objects with toString). */
function roleIdentifiers(link: joint.dia.Link, side: "source" | "target"): string[] {
	const ids = link.get(`${side}Role`)?.identifiers;
	if (!Array.isArray(ids)) {
		return [];
	}
	return ids.map((i: any) => (typeof i === "string" ? i : (i?.toString?.() ?? ""))).filter(Boolean);
}

const IDENTIFIER = /id(\d+)?/;

/**
 * Identifier rule (C.Attribute.identifier_in_class / C.Role.identifier_in_class, simplified):
 * the identifiers of a class form one group. Either the plain `{id}` is used alone, or a
 * numbered family `{id1}`, `{id2}`, ... which must contain `{id1}` (so `{id2}` without `{id1}`
 * is reported); plain `{id}` must not be mixed with numbered ones.
 */
function identifierProblems(cell: joint.dia.Cell, used: { text: string; line?: number }[]): Problem[] {
	const numbered = used.flatMap(({ text, line }) => {
		const m = IDENTIFIER.exec(text);
		return m && m[1] !== undefined ? [{ n: parseInt(m[1]), line }] : [];
	});
	const plain = used.filter(({ text }) => {
		const m = IDENTIFIER.exec(text);
		return m && m[1] === undefined;
	});

	const problems: Problem[] = [];
	if (numbered.length > 0 && !numbered.some(({ n }) => n === 1)) {
		const first = numbered[0];
		problems.push({
			key: `${cell.id}:identifier-no-id1`,
			message: `Identifier {id${first.n}} used without {id1}`,
			severity: Severity.Warning,
			cellId: cell.id,
			line: first.line,
		});
	}
	if (numbered.length > 0 && plain.length > 0) {
		problems.push({
			key: `${cell.id}:identifier-mixed`,
			message: "Plain {id} is mixed with numbered identifiers ({id1}, {id2}, ...)",
			severity: Severity.Warning,
			cellId: cell.id,
			line: plain[0].line,
		});
	}
	return problems;
}

/** Runs every check over the graph. Pure: does not modify it. */
export function validateGraph(graph: joint.dia.Graph): Problem[] {
	const problems: Problem[] = [];
	const classes = graph.getElements().filter((e) => e.get("type") === CLASS_TYPE);
	const names = new Map<string, joint.dia.Cell[]>();

	for (const cell of classes) {
		const definition: string = cell.get("definition") ?? "";
		const umlClass = UMLClass.fromString(definition);
		const label = umlClass.name.value || "(unnamed class)";
		const lines = sectionLines(definition);

		// Per-class diagnostics (parsing, naming, multiplicities...).
		umlClass.diagnostics().forEach((d, i) => {
			problems.push({
				key: `${cell.id}:diag:${i}:${d.line ?? 0}:${d.message}`,
				message: `${label}${d.line ? `:${d.line}` : ""}: ${d.message}`,
				severity: d.severity,
				cellId: cell.id,
				line: d.line,
			});
		});

		if (umlClass.name.value) {
			names.set(umlClass.name.value, [...(names.get(umlClass.name.value) ?? []), cell]);
		}

		// Duplicate attribute names.
		const seen = new Set<string>();
		umlClass.attributes.forEach((attribute, index) => {
			if (!(attribute instanceof Attribute) || !attribute.name.value) {
				return;
			}
			const line = lines.attributes[index];
			if (seen.has(attribute.name.value)) {
				problems.push({
					key: `${cell.id}:dup-attr:${attribute.name.value}:${line}`,
					message: `${label}: duplicate attribute "${attribute.name.value}"`,
					severity: Severity.Error,
					cellId: cell.id,
					line,
				});
			}
			seen.add(attribute.name.value);
		});

		// Identifier consistency (attributes and association roles of this class).
		const used: { text: string; line?: number }[] = [];
		umlClass.attributes.forEach((attribute, index) => {
			if (attribute instanceof Attribute) {
				attribute.identifiers.forEach(({ value }) =>
					used.push({ text: value.toString(), line: lines.attributes[index] }),
				);
			}
		});
		for (const link of graph.getConnectedLinks(cell)) {
			if (link.get("type") !== ASSOCIATION_TYPE) {
				continue;
			}
			if (link.source().id === cell.id) {
				roleIdentifiers(link, "source").forEach((text) => used.push({ text }));
			}
			if (link.target().id === cell.id) {
				roleIdentifiers(link, "target").forEach((text) => used.push({ text }));
			}
		}
		problems.push(...identifierProblems(cell, used).map((p) => ({ ...p, message: `${label}: ${p.message}` })));
	}

	// Duplicate class names.
	for (const [name, cells] of names) {
		if (cells.length > 1) {
			cells.forEach((cell) =>
				problems.push({
					key: `${cell.id}:dup-class:${name}`,
					message: `Duplicate class name "${name}"`,
					severity: Severity.Error,
					cellId: cell.id,
					line: 1,
				}),
			);
		}
	}

	// C.Association.same_class_association_mandatory_and_different_role_names
	for (const link of graph.getLinks()) {
		if (link.get("type") !== ASSOCIATION_TYPE) {
			continue;
		}
		const sourceId = link.source().id;
		const targetId = link.target().id;
		if (sourceId === undefined || sourceId !== targetId) {
			continue;
		}
		const source = roleName(link, "source");
		const target = roleName(link, "target");
		if (!source || !target) {
			problems.push({
				key: `${link.id}:same-class-roles-missing`,
				message: "Association from a class to itself: both role names are required",
				severity: Severity.Error,
				cellId: link.id,
			});
		} else if (source === target) {
			problems.push({
				key: `${link.id}:same-class-roles-equal`,
				message: `Association from a class to itself: role names must differ (both "${source}")`,
				severity: Severity.Error,
				cellId: link.id,
			});
		}
	}

	// C.Role.valid_multiplicity (saved but flagged): every role multiplicity must parse.
	for (const link of graph.getLinks()) {
		if (link.get("type") !== ASSOCIATION_TYPE) {
			continue;
		}
		const assoc = String(link.get("name") ?? "").trim() || "(unnamed association)";
		for (const side of ["source", "target"] as const) {
			const text = link.get(`${side}Role`)?.multiplicity;
			if (typeof text !== "string" || !text.trim()) {
				continue;
			}
			const endId = side === "source" ? link.source().id : link.target().id;
			const endCell = endId === undefined ? undefined : graph.getCell(endId);
			const className = endCell ? UMLClass.fromString(endCell.get("definition") ?? "").name.value : "";
			const role = roleName(link, side);
			const where = [role ? `role "${role}"` : `${side} role`, className ? `of class ${className}` : ""]
				.filter(Boolean)
				.join(" ");
			Multiplicity.fromString(text).diagnostics.forEach((d, i) =>
				problems.push({
					key: `${link.id}:${side}:multiplicity:${i}`,
					message: `${assoc}: invalid multiplicity "${text.trim()}" (${where}): ${d.message}`,
					severity: d.severity,
					cellId: link.id,
				}),
			);
		}
	}

	return problems;
}
