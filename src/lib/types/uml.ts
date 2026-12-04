import * as joint from "@joint/core";

// Note: this is only for autocomplete, jointjs handles them internally

// (a type alias: an interface overriding `get` is incompatible with Element's generic `get`)
export type IUMLClass = joint.dia.Element & {
    update(): void;
};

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
