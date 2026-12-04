import { type IUMLClass, } from '$lib/types/uml';
import { graph, snapSize, measureText } from '$lib/utils';
import { Attribute, diagramConfig, Operation, Parameter, Severity, UMLClass, type Diagnostic } from '$lib';
import { sectionLines } from '$lib/validation';
import { get } from 'svelte/store';
import * as joint from '@joint/core';

const ERROR_ATTRS = {
	fill: 'red',
	textDecoration: "underline wavy red 1.5px",
};

const NEUTRAL_ATTRS = {
	textDecoration: "none",
};

const WARNING_ATTRS = {
	fill: 'orange',
	textDecoration: "underline wavy orange 1.5px",
};

const DEFAULT_STYLE = get(diagramConfig).defaultStyle;

/** Style of a token given the diagnostics that concern it (errors win over warnings). */
function severityAttrs(diagnostics: Diagnostic[] | undefined): Record<string, any> {
	// Neutral style is explicit: JointJS merges attrs, so a previous error style would otherwise stick.
	if (diagnostics?.some((d) => d.severity === Severity.Error)) {
		return ERROR_ATTRS;
	}
	return diagnostics?.some((d) => d.severity === Severity.Warning) ? WARNING_ATTRS : NEUTRAL_ATTRS;
}

/** `<title>` child (native hover tooltip) with every message of `diagnostics`; none if empty. */
function titleMarkup(diagnostics: Diagnostic[]): joint.dia.MarkupJSON {
	const messages = diagnostics
		.filter((d) => d.severity !== Severity.Hint)
		.map((d) => d.message);
	return messages.length ? [{ tagName: "title", textContent: messages.join("\n") }] : [];
}

/** Tokens "[", value, "]" of a multiplicity (an invalid value is shown as "[?]"). */
function multiplicityAttrs(
	prefix: string,
	multiplicity: string,
	diagnostics: Diagnostic[],
	lineAttrs: Record<string, any>,
): Record<string, any> {
	if (!multiplicity && diagnostics.length === 0) {
		return {};
	}
	const style = severityAttrs(diagnostics);
	return {
		[`${prefix}-lbracket`]: { text: " [", ...lineAttrs, ...style },
		[prefix]: { text: multiplicity ? multiplicity.slice(1, -1) : "?", ...lineAttrs, ...style },
		[`${prefix}-rbracket`]: { text: "]", ...lineAttrs, ...style },
	};
}

/**
 * Smallest size the element can have so that the anchors of the links attached to it stay
 * inside it. Only numeric offsets of top-left based anchors are considered; percentages
 * scale with the element and always fit.
 */
function anchorMinSize(element: joint.dia.Element): { width: number; height: number } {
	const min = { width: 0, height: 0 };
	const links = (element.graph ?? graph)?.getConnectedLinks(element) ?? [];
	for (const link of links) {
		for (const side of ["source", "target"] as const) {
			const end: any = link.get(side);
			if (end?.id !== element.id || !end.anchor) {
				continue;
			}
			if (end.anchor.name && end.anchor.name !== "topLeft") {
				continue;
			}
			const { dx, dy } = end.anchor.args ?? {};
			if (typeof dx === "number") {
				min.width = Math.max(min.width, dx);
			}
			if (typeof dy === "number") {
				min.height = Math.max(min.height, dy);
			}
		}
	}
	return min;
}

export const JointJSClass = joint.dia.Element.define(
	'custom.JointJSClass',
	{
		definition: '',
		attrs: {
			body: {
				refWidth: '100%',
				refHeight: '100%',
				strokeWidth: DEFAULT_STYLE.strokeWidth,
				stroke: DEFAULT_STYLE.stroke,
				fill: DEFAULT_STYLE.fill,
			},
			nameRect: {
				refWidth: '100%',
				fill: DEFAULT_STYLE.nameFill,
				stroke: DEFAULT_STYLE.stroke,
				strokeWidth: DEFAULT_STYLE.strokeWidth,

			},
			name: {
				refX: '50%',
				textAnchor: 'middle',
				textVerticalAnchor: 'middle',
				style: 'font-weight: 600 !important',
				fontSize: get(diagramConfig).fontSize,
			},
			divider: {
				x1: 0,
				x2: 'calc(w)',
				strokeWidth: 1,
			}
		},
	},
	{
		markup: [],

		initialize: function(this: IUMLClass) {
			joint.dia.Element.prototype.initialize.apply(this, arguments as any);
			this.on("change:size change:attrs change:name change:attributes change:operations change:definition change:textColor", this.update);
			this.update();
		},

		update: function(this: IUMLClass) {
			const { gridSize, fontSize, defaultStyle } = get(diagramConfig);
			const definition: string = this.get('definition') ?? '';
			const umlClass = UMLClass.fromString(definition);
			const lines = sectionLines(definition);

			// Diagnostics grouped by definition line (used for the per-line tooltip).
			const byLine = new Map<number | undefined, Diagnostic[]>();
			umlClass.diagnostics().forEach((d) => byLine.set(d.line, [...(byLine.get(d.line) ?? []), d]));
			const lineDiagnostics = (line: number | undefined) => (line === undefined ? [] : byLine.get(line) ?? []);

			const textColor: string = this.get('textColor') ?? defaultStyle.textColor;
			const TEXT_ATTRS = {
				fontSize,
				textVerticalAnchor: "middle",
				fill: textColor,
			};

			const attrs: Record<string, any> = {};
			const markup: joint.dia.MarkupJSON = [
				{ tagName: "rect", selector: "body" },
				{ tagName: "rect", selector: "nameRect" },
			];

			// --- Name block: stereotypes (small, centered) above the class name.
			const stereotypeHeight = umlClass.stereotypes.length * gridSize;
			const isAbstract = umlClass.stereotypes.some((s) => s.toLowerCase() === 'abstract');
			let currentY = snapSize(
				stereotypeHeight + measureText(umlClass.name.value).height + gridSize,
				gridSize * 2,
				Math.ceil
			);
			let minWidth = measureText(umlClass.name.value || 'Class').width + gridSize;

			umlClass.stereotypes.forEach((stereotype, index) => {
				const text = `«${stereotype}»`;
				minWidth = Math.max(minWidth, measureText(text).width * 0.85 + gridSize);
				attrs[`stereotype-${index}`] = {
					text,
					refX: '50%',
					textAnchor: 'middle',
					textVerticalAnchor: 'middle',
					fontSize: fontSize * 0.85,
					fontWeight: 400,
					fill: textColor,
					y: gridSize / 2 + index * gridSize,
				};
				markup.push({ tagName: "text", selector: `stereotype-${index}` });
			});

			attrs["name"] = {
				text: umlClass.name.value,
				y: stereotypeHeight + (currentY - stereotypeHeight) / 2,
				fontStyle: isAbstract ? 'italic' : 'normal',
				fill: textColor,
				...severityAttrs(umlClass.name.diagnostics),
			};
			markup.push({
				tagName: "text",
				selector: "name",
				children: titleMarkup(umlClass.name.diagnostics),
			});
			markup.push({ tagName: "line", selector: "divider" });

			attrs["nameRect"] = {
				height: currentY,
				stroke: this.attr('body/stroke'),
				strokeWidth: this.attr('body/strokeWidth'),
			}

			if (umlClass.attributes.length === 0 && umlClass.operations.length === 0) {
				currentY += gridSize * 2;
			}

			// --- Attributes
			umlClass.attributes.forEach((attribute, index) => {
				minWidth = Math.max(minWidth, measureText(attribute.toString()).width + gridSize);

				const lineAttrs = { y: currentY + gridSize, ...TEXT_ATTRS };
				const newAttrs: Record<string, any> = {};
				const lineProblems = lineDiagnostics(lines.attributes[index]);

				if (attribute instanceof Attribute) {
					newAttrs[`attribute-name-${index}`] = {
						text: attribute.name.value,
						...lineAttrs,
						...severityAttrs(attribute.name.diagnostics),
					};

					// ":" is flagged together with a missing / malformed type
					newAttrs[`attribute-colon-${index}`] = {
						text: ": ",
						...lineAttrs,
						...severityAttrs(attribute.type.diagnostics),
					};

					newAttrs[`attribute-type-${index}`] = {
						text: attribute.type.value,
						fontWeight: 400,
						...lineAttrs,
						...severityAttrs(attribute.type.diagnostics),
					};

					Object.assign(newAttrs, multiplicityAttrs(
						`attribute-multiplicity-${index}`,
						attribute.multiplicity.value.toString(),
						attribute.multiplicity.diagnostics,
						lineAttrs,
					));

					attribute.identifiers.forEach((identifier, i) => {
						newAttrs[`attribute-id-${index}-${i}`] = {
							text: ` ${identifier.value}`,
							fontStyle: "italic",
							...lineAttrs,
							...severityAttrs(identifier.diagnostics),
						};
					});
				} else {
					newAttrs[`attribute-text-${index}`] = {
						text: attribute,
						...lineAttrs,
						...ERROR_ATTRS
					};
				}

				Object.assign(attrs, newAttrs);

				attrs[`attribute-${index}`] = {
					x: gridSize / 2,
					...lineAttrs
				};

				markup.push({
					tagName: "text",
					selector: `attribute-${index}`,
					children: [
						...titleMarkup(lineProblems),
						...Object.keys(newAttrs).map((selector) => ({ tagName: "tspan", selector })),
					]
				});

				currentY += gridSize * 2;
			});

			attrs["divider"] = {
				stroke: this.attr('body/stroke'),
				y1: currentY,
				y2: currentY,
				visibility: umlClass.attributes.length > 0 && umlClass.operations.length > 0 ? "visible" : "hidden",
			};

			// --- Operations
			umlClass.operations.forEach((operation, index) => {
				minWidth = Math.max(minWidth, measureText(operation.toString()).width + gridSize);

				const lineAttrs = { y: currentY + gridSize, ...TEXT_ATTRS };
				const newAttrs: Record<string, any> = {};
				const lineProblems = lineDiagnostics(lines.operations[index]);

				if (operation instanceof Operation) {
					const parenStyle = operation.parameters.some((p) => typeof p === "string") ? ERROR_ATTRS : {};

					newAttrs[`operation-name-${index}`] = {
						text: operation.name.value,
						...lineAttrs,
						...severityAttrs(operation.name.diagnostics),
					};

					newAttrs[`operation-lpar-${index}`] = { text: "(", ...lineAttrs, ...parenStyle };

					operation.parameters.forEach((parameter, parameter_index) => {
						if (parameter_index > 0) {
							newAttrs[`operation-${index}-parameter-separator-${parameter_index}`] = {
								text: ", ",
								...lineAttrs
							}
						}

						if (parameter instanceof Parameter) {
							newAttrs[`operation-${index}-parameter-name-${parameter_index}`] = {
								text: parameter.name.value,
								...lineAttrs,
								...severityAttrs(parameter.name.diagnostics),
							}

							newAttrs[`operation-${index}-parameter-colon-${parameter_index}`] = {
								text: ": ",
								...lineAttrs,
								...severityAttrs(parameter.type.diagnostics),
							}

							newAttrs[`operation-${index}-parameter-type-${parameter_index}`] = {
								text: parameter.type.value,
								fontWeight: 400,
								...lineAttrs,
								...severityAttrs(parameter.type.diagnostics),
							}

							Object.assign(newAttrs, multiplicityAttrs(
								`operation-${index}-parameter-multiplicity-${parameter_index}`,
								parameter.multiplicity.value.toString(),
								parameter.multiplicity.diagnostics,
								lineAttrs,
							));
						} else {
							newAttrs[`operation-${index}-parameter-text-${parameter_index}`] = {
								text: parameter,
								...lineAttrs,
								...ERROR_ATTRS
							};
						}
					});

					newAttrs[`operation-rpar-${index}`] = { text: ")", ...lineAttrs, ...parenStyle };

					if (operation.type) {
						newAttrs[`operation-type-separator-${index}`] = {
							text: ": ",
							...lineAttrs,
							...severityAttrs(operation.type.diagnostics),
						};

						newAttrs[`operation-type-${index}`] = {
							text: operation.type.value,
							fontWeight: 400,
							...lineAttrs,
							...severityAttrs(operation.type.diagnostics),
						};
					}

					if (operation.multiplicity) {
						Object.assign(newAttrs, multiplicityAttrs(
							`operation-multiplicity-${index}`,
							operation.multiplicity.value.toString(),
							operation.multiplicity.diagnostics,
							lineAttrs,
						));
					}

					operation.identifiers?.forEach((identifier, i) => {
						newAttrs[`operation-id-${index}-${i}`] = {
							text: ` ${identifier.value}`,
							fontStyle: "italic",
							...lineAttrs,
							...severityAttrs(identifier.diagnostics),
						};
					});
				} else {
					newAttrs[`operation-text-${index}`] = {
						text: operation,
						...lineAttrs,
						...ERROR_ATTRS
					};
				}

				Object.assign(attrs, newAttrs);

				attrs[`operation-${index}`] = {
					x: gridSize / 2,
					...lineAttrs
				};

				markup.push({
					tagName: "text",
					selector: `operation-${index}`,
					children: [
						...titleMarkup(lineProblems),
						...Object.keys(newAttrs).map((selector) => ({ tagName: "tspan", selector })),
					]
				});

				currentY += gridSize * 2;
			});

			// The class never shrinks below its content nor below the anchors attached to it.
			const anchors = anchorMinSize(this);
			const current = this.size();
			this.resize(
				snapSize(Math.max(current.width, minWidth, anchors.width), gridSize * 2, Math.ceil),
				snapSize(Math.max(current.height, currentY, anchors.height), gridSize * 2, Math.ceil)
			);
			// Drop per-line attrs of lines that no longer exist, then merge the new ones.
			const generated = /^(stereotype-|attribute-|operation-)/;
			const previous: Record<string, any> = { ...(this.get('attrs') ?? {}) };
			const stale = Object.keys(previous).filter((key) => generated.test(key) && !(key in attrs));
			if (stale.length) {
				stale.forEach((key) => delete previous[key]);
				this.set('attrs', previous, { silent: true });
			}
			this.attr(attrs);
			this.set('markup', markup)
		}
	}
);
