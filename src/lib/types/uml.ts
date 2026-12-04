import * as joint from "@joint/core";

// Note: this is only for autocomplete, jointjs handles them internally

export interface IUMLClass extends joint.dia.Element {
    update(): void;

    get(key: "definition"): string;
}

export interface IUMLLink extends joint.dia.Link {
    update(): void;

    get(key: "sourceMultiplicity"): string;
    get(key: "name"): string;
    get(key: "targetMultiplicity"): string;
}

/** One end of an association (for role-aware inspectors). */
export interface UMLRole {
    name: string;
    multiplicity: string;
    identifiers: string;
}
