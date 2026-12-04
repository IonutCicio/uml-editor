// Place files you want to import through the `$lib` alias in this folder.
import { writable } from 'svelte/store';

// ---------------------------------------------------------------------------
// Diagram configuration (persisted to localStorage under "diagramConfig")
// ---------------------------------------------------------------------------

export interface DiagramStyle {
	fill: string;
	nameFill: string;
	stroke: string;
	strokeWidth: number;
	textColor: string;
}

export interface DiagramConfig {
	gridSize: number;
	fontSize: number;
	fontFamily: string;
	defaultStyle: DiagramStyle;
}

export const DEFAULT_DIAGRAM_CONFIG: DiagramConfig = {
	gridSize: 16,
	fontSize: 13,
	fontFamily: "Cascadia Code",
	defaultStyle: {
		fill: "hsl(0, 0%, 100%)",
		nameFill: "hsl(0, 0%, 95%)",
		stroke: "hsl(0, 0%, 0%)",
		strokeWidth: 2,
		textColor: "black",
	},
};

const DIAGRAM_CONFIG_KEY = "diagramConfig";

function loadDiagramConfig(): DiagramConfig {
	const defaults = DEFAULT_DIAGRAM_CONFIG;
	if (typeof localStorage === "undefined") {
		return structuredClone(defaults);
	}

	try {
		const stored = JSON.parse(localStorage.getItem(DIAGRAM_CONFIG_KEY) ?? "{}");
		return {
			...defaults,
			...stored,
			defaultStyle: { ...defaults.defaultStyle, ...(stored?.defaultStyle ?? {}) },
		};
	} catch {
		return structuredClone(defaults);
	}
}

/** Global, persisted editor configuration. Read with `get(diagramConfig)` or `$diagramConfig`. */
export const diagramConfig = writable<DiagramConfig>(loadDiagramConfig());

diagramConfig.subscribe((config) => {
	if (typeof localStorage !== "undefined") {
		localStorage.setItem(DIAGRAM_CONFIG_KEY, JSON.stringify(config));
	}
});

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

export enum Severity {
	Error,
	Warning,
	Hint,
}

/** A problem found while parsing; `line`/`column` are 1-based and optional. */
export interface Diagnostic {
	message: string;
	severity: Severity;
	line?: number;
	column?: number;
}

/** A usable value, decorated with the problems found while producing it. */
export type WeakResult<T> = {
	value: T;
	diagnostics: Diagnostic[];
};

export type RawString = string;

type Check = [RegExp, string, Severity];

const REQ: Check = [/\S/, "A value is required", Severity.Error];

const STR_ALPHANUMERIC: Check = [/^[a-z\d]*$/i, "Only letters and digits are allowed", Severity.Error];
const STR_WORD: Check = [/^\w*$/, "Only letters, digits and underscores are allowed", Severity.Error];

const FMT_SNAKE: Check = [/^[a-z_]*$/, "Expected snake_case (lowercase letters and underscores)", Severity.Warning];
const FMT_PASCAL: Check = [/^(?:[A-Z][a-z\d]*)*$/, "Expected PascalCase", Severity.Warning];
const FMT_PASCAL_LAX: Check = [/^(?:[A-Z][^A-Z]*)*$/, "Expected a capitalized type name", Severity.Warning];

function checkValue(value: string, checks: Check[]): WeakResult<string> {
	return {
		value,
		diagnostics: checks
			.filter(([regexp]) => !regexp.test(value))
			.map(([, message, severity]) => ({ message, severity })),
	};
}

function error(message: string): Diagnostic {
	return { message, severity: Severity.Error };
}

/** Returns copies of `diagnostics` annotated with `line` (when given). */
function atLine(diagnostics: Diagnostic[], line?: number): Diagnostic[] {
	return line === undefined ? diagnostics : diagnostics.map((d) => ({ ...d, line }));
}

function atLineResult<T>(result: WeakResult<T>, line?: number): WeakResult<T> {
	return { value: result.value, diagnostics: atLine(result.diagnostics, line) };
}

function parseMultiplicity(text: string | undefined, line?: number): WeakResult<Multiplicity> {
	return text
		? atLineResult(Multiplicity.fromString(text), line)
		: { value: Multiplicity.DEFAULT, diagnostics: [] };
}

function parseIdentifiers(text: string | undefined, line?: number): WeakResult<Identifier>[] {
	return Array.from(
		(text ?? "").matchAll(/\{([^\}]*)\}/g),
		(match) => atLineResult(Identifier.fromString(match[1]), line),
	);
}

// ---------------------------------------------------------------------------
// UML class definition
// ---------------------------------------------------------------------------

/**
 * Parsed class definition. Sections are separated by blank lines:
 *  1. optional `<<stereotype>>` lines, then the class name;
 *  2. attributes (one per line);
 *  3. operations (one per line).
 */
export class UMLClass {
	private constructor(
		public readonly name: WeakResult<string>,
		public readonly stereotypes: string[],
		public readonly attributes: (Attribute | RawString)[],
		public readonly operations: (Operation | RawString)[],
		/** Diagnostics not owned by name/attributes/operations (raw lines, ignored text). */
		private readonly extra: Diagnostic[] = [],
	) { }

	public static fromString(string: RawString): UMLClass {
		// Group consecutive non-blank lines into sections, remembering 1-based line numbers.
		const sections: { text: string; line: number }[][] = [];
		let current: { text: string; line: number }[] | undefined;
		string.split("\n").forEach((text, index) => {
			if (/^\s*$/.test(text)) {
				current = undefined;
				return;
			}
			if (!current) {
				current = [];
				sections.push(current);
			}
			current.push({ text: text.trim(), line: index + 1 });
		});

		const extra: Diagnostic[] = [];
		const [head = [], attributeLines = [], operationLines = [], ...rest] = sections;

		const stereotypes: string[] = [];
		let nameLine: { text: string; line: number } | undefined;
		for (const entry of head) {
			const stereotype = /^<<(.*)>>$/.exec(entry.text);
			if (!nameLine && stereotype) {
				stereotypes.push(stereotype[1].trim());
			} else if (!nameLine) {
				nameLine = entry;
			} else {
				extra.push({ message: `Unexpected text "${entry.text}" ignored`, severity: Severity.Warning, line: entry.line });
			}
		}

		for (const section of rest) {
			extra.push({ message: "Extra section ignored (expected name, attributes, operations)", severity: Severity.Warning, line: section[0].line });
		}

		const attributes = attributeLines.map(({ text, line }) => {
			const attribute = Attribute.fromString(text, line);
			if (typeof attribute === "string") {
				extra.push({ message: `Cannot parse attribute "${text}"`, severity: Severity.Error, line });
			}
			return attribute;
		});

		const operations = operationLines.map(({ text, line }) => {
			const operation = Operation.fromString(text, line);
			if (typeof operation === "string") {
				extra.push({ message: `Cannot parse operation "${text}"`, severity: Severity.Error, line });
			}
			return operation;
		});

		return new UMLClass(
			atLineResult(
				checkValue(nameLine?.text ?? "", [REQ, STR_ALPHANUMERIC, FMT_PASCAL]),
				nameLine?.line ?? 1,
			),
			stereotypes,
			attributes,
			operations,
			extra,
		);
	}

	/** Every diagnostic of the definition, ordered by line. */
	public diagnostics(): Diagnostic[] {
		return [
			...this.name.diagnostics,
			...[...this.attributes, ...this.operations].flatMap((m) => typeof m === "string" ? [] : m.diagnostics()),
			...this.extra,
		].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
	}
}

export class Attribute {
	private constructor(
		public readonly name: WeakResult<string>,
		public readonly type: WeakResult<string>,
		public readonly multiplicity: WeakResult<Multiplicity>,
		public readonly identifiers: WeakResult<Identifier>[],
	) { }

	// The ":type" part is optional so that incomplete lines are still usable (and flagged).
	private static readonly REGEXP = new RegExp(
		[
			String.raw`^`,
			String.raw`([^:\[\{]*)`,
			String.raw`(?::([^\[\{]*))?`,
			String.raw`(?:\[([^\]]*)\]?)?`,
			String.raw`((?:[^\{]*\{[^\}]*\}?)*)`,
			String.raw`.*$`
		].join('')
	);

	public static fromString(string: RawString, line?: number): Attribute | RawString {
		const match = Attribute.REGEXP.exec(string);

		if (!match) {
			return string
		}

		return new Attribute(
			atLineResult(checkValue(match[1].trim(), [REQ, STR_WORD, FMT_SNAKE]), line),
			atLineResult(checkValue((match[2] ?? "").trim(), [REQ, FMT_PASCAL_LAX]), line),
			parseMultiplicity(match[3], line),
			parseIdentifiers(match[4], line),
		);
	}

	public diagnostics(): Diagnostic[] {
		return [
			...this.name.diagnostics,
			...this.type.diagnostics,
			...this.multiplicity.diagnostics,
			...this.identifiers.flatMap((i) => i.diagnostics),
		];
	}

	public toString(): string {
		return [
			[this.name.value, this.type.value].filter(Boolean).join(": "),
			this.multiplicity.value.toString(),
			...this.identifiers.map(({ value }) => value)
		].filter(Boolean).join(" ");
	}
}

export class Operation {
	private constructor(
		public readonly name: WeakResult<string>,
		public readonly parameters: (Parameter | RawString)[],
		public readonly type?: WeakResult<string>,
		public readonly multiplicity?: WeakResult<Multiplicity>,
		public readonly identifiers?: WeakResult<Identifier>[],
		private readonly extra: Diagnostic[] = [],
	) {
	}

	private static readonly REGEXP = new RegExp(
		[
			String.raw`^`,

			String.raw`([^\(]*)`,
			String.raw`(?:\(([^\)]*)\))`,
			String.raw`[^\:]*`,

			String.raw`(?:`,
			String.raw`:([^\[\{]*)`,
			String.raw`(?:\[([^\]]*)\]?)?`,
			String.raw`((?:[^\{]*\{[^\}]*\}?)*)`,
			String.raw`)?`,

			String.raw`.*$`
		].join('')
	);

	public static fromString(string: RawString, line?: number): Operation | RawString {
		const match = Operation.REGEXP.exec(string);

		if (!match) {
			return string;
		}

		const extra: Diagnostic[] = [];
		const parameters = match[2] && /\S/.test(match[2])
			? match[2].trim().split(",").map((p) => {
				const parameter = Parameter.fromString(p.trim(), line);
				if (typeof parameter === "string") {
					extra.push({ message: `Cannot parse parameter "${p.trim()}"`, severity: Severity.Error, line });
				}
				return parameter;
			})
			: [];

		return new Operation(
			atLineResult(checkValue(match[1].trim(), [REQ, STR_WORD, FMT_SNAKE]), line),
			parameters,
			match[3]
				? atLineResult(checkValue(match[3].trim(), [REQ, FMT_PASCAL_LAX]), line)
				: undefined,
			parseMultiplicity(match[4], line),
			match[5] ? parseIdentifiers(match[5], line) : undefined,
			extra,
		);
	}

	public diagnostics(): Diagnostic[] {
		return [
			...this.name.diagnostics,
			...this.parameters.flatMap((p) => typeof p === "string" ? [] : p.diagnostics()),
			...(this.type?.diagnostics ?? []),
			...(this.multiplicity?.diagnostics ?? []),
			...(this.identifiers ?? []).flatMap((i) => i.diagnostics),
			...this.extra,
		];
	}

	public toString(): string {
		return [
			[
				`${this.name.value}(${this.parameters.join(", ")})`,
				[
					this.type?.value,
					this.multiplicity
						? this.multiplicity.value.toString()
						: undefined,
					...(this.identifiers ? this.identifiers.map(({ value }) => value) : [])
				].filter(Boolean).join(" ")
			].filter(Boolean).join(": "),
		].filter(Boolean).join("")
	}
}

export class Parameter {
	private constructor(
		public readonly name: WeakResult<string>,
		public readonly type: WeakResult<string>,
		public readonly multiplicity: WeakResult<Multiplicity>,
	) { }

	public static fromString(string: RawString, line?: number): Parameter | RawString {
		const match = /^([^:]*):([^\[]*)(?:\[([^\]]*)\]?)?$/.exec(string)

		if (!match) {
			return string;
		}

		return new Parameter(
			atLineResult(checkValue(match[1].trim(), [REQ, STR_ALPHANUMERIC, FMT_SNAKE]), line),
			atLineResult(checkValue(match[2].trim(), [REQ, FMT_PASCAL_LAX]), line),
			parseMultiplicity(match[3], line),
		);
	}

	public diagnostics(): Diagnostic[] {
		return [...this.name.diagnostics, ...this.type.diagnostics, ...this.multiplicity.diagnostics];
	}

	public toString(): string {
		return [
			[this.name.value, this.type.value].filter(Boolean).join(": "),
			this.multiplicity.value.toString(),
		].filter(Boolean).join(" ");
	}
}

export class Multiplicity {
	private constructor(
		public readonly lower: number,
		public readonly upper: number | "*",
	) { }

	public static readonly DEFAULT: Multiplicity = new Multiplicity(1, 1);

	/** Accepts `n`, `n..m`, `n..*` and `*`. Invalid input yields DEFAULT plus an Error. */
	public static fromString(string: string): WeakResult<Multiplicity> {
		const text = string.trim();

		if (text === "*") {
			return { value: new Multiplicity(0, "*"), diagnostics: [] };
		}

		const match = /^(\d+)(?:\s*\.\.\s*(\d+|\*))?$/.exec(text);
		if (!match) {
			return {
				value: Multiplicity.DEFAULT,
				diagnostics: [error(`Invalid multiplicity "${text}" (expected n, n..m, n..* or *)`)],
			};
		}

		const lower = parseInt(match[1]);
		const upper = match[2] === undefined ? lower : match[2] === "*" ? "*" : parseInt(match[2]);

		return {
			value: new Multiplicity(lower, upper),
			diagnostics: upper !== "*" && lower > upper
				? [error(`Lower bound ${lower} is greater than upper bound ${upper}`)]
				: [],
		};
	}

	public toString(): string {
		return this.lower == 1 && this.upper == 1 ? "" : `[${this.lower}..${this.upper}]`
	}
}

export class Identifier {
	private constructor(
		public readonly number?: number
	) {
	}

	/** Accepts `id` and `id<n>` with n >= 1; anything else yields an Error (value is a plain `{id}`). */
	public static fromString(string: string): WeakResult<Identifier> {
		const text = string.trim();
		const match = /^id(\d+)?$/.exec(text)

		if (!match) {
			return { value: new Identifier(undefined), diagnostics: [error(`Invalid identifier "${text}" (expected id or id<n>)`)] };
		}

		const number = match[1] !== undefined ? parseInt(match[1]) : undefined;

		return {
			value: new Identifier(number),
			diagnostics: number !== undefined && number < 1 ? [error("Identifier number must be > 0")] : []
		};
	}

	public toString(): string {
		return `{id${this.number !== undefined ? this.number : ""}}`;
	}
}
