<script lang="ts">
	import { Multiplicity, UMLClass, Severity, type Diagnostic } from "$lib";
	import type { UMLRole } from "$lib/types/uml";
	import * as joint from "@joint/core";

	const { model }: { model: joint.dia.Link } = $props();

	const inputClass =
		"w-full rounded-md bg-white text-gray-900 p-1 border border-gray-300 focus:outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500 transition";

	const DEFAULT_ROLE: UMLRole = { name: "", multiplicity: "0..*", identifiers: "" };

	function endName(cell: joint.dia.Cell | null | undefined, fallback: string): string {
		if (!cell) {
			return fallback;
		}
		const definition = cell.get("definition");
		if (typeof definition === "string") {
			return UMLClass.fromString(definition).name.value || fallback;
		}
		return (cell.get("name") as string) || fallback;
	}

	const sourceName = endName(model.getSourceCell(), "Source");
	const targetName = endName(model.getTargetCell(), "Target");

	// Local copies, written back to the model on every input.
	let name = $state<string>(model.get("name") ?? "");
	let kind = $state<string>(model.get("kind") ?? "none");
	let sourceRole = $state<UMLRole>({ ...DEFAULT_ROLE, ...(model.get("sourceRole") ?? {}) });
	let targetRole = $state<UMLRole>({ ...DEFAULT_ROLE, ...(model.get("targetRole") ?? {}) });

	function diagnosticsOf(role: UMLRole): Diagnostic[] {
		return Multiplicity.fromString(role.multiplicity ?? "").diagnostics;
	}

	let sourceDiagnostics = $derived(diagnosticsOf(sourceRole));
	let targetDiagnostics = $derived(diagnosticsOf(targetRole));
</script>

{#snippet roleEditor(label: string, id: string, role: UMLRole, diagnostics: Diagnostic[], key: string)}
	<fieldset class="flex flex-col gap-1 mt-3 border border-gray-300 rounded-md p-2">
		<legend class="px-1">"{label}" role</legend>

		<label for="{id}Name">Role name</label>
		<input
			type="text"
			id="{id}Name"
			bind:value={role.name}
			class={inputClass}
			oninput={() => model.set(key, { ...role })}
		/>

		<label for="{id}Multiplicity">Multiplicity</label>
		<input
			type="text"
			id="{id}Multiplicity"
			bind:value={role.multiplicity}
			class={inputClass}
			placeholder="0..*"
			oninput={() => model.set(key, { ...role })}
		/>
		{#each diagnostics as d}
			<span class={d.severity === Severity.Error ? "text-red-600 text-sm" : "text-yellow-600 text-sm"}>
				{d.message}
			</span>
		{/each}

		<label for="{id}Identifiers">Identifiers</label>
		<input
			type="text"
			id="{id}Identifiers"
			bind:value={role.identifiers}
			class={inputClass}
			placeholder="id, id2"
			oninput={() => model.set(key, { ...role })}
		/>
	</fieldset>
{/snippet}

<div class="align-middle flex flex-col">
	<h3 class="text-xl text-center">Association</h3>

	<label for="name">Name</label>
	<input
		type="text"
		autofocus
		id="name"
		bind:value={name}
		class={inputClass}
		oninput={() => model.set("name", name)}
	/>

	<label for="kind" class="mt-3">Kind</label>
	<select
		id="kind"
		bind:value={kind}
		class={inputClass}
		onchange={() => model.set("kind", kind)}
	>
		<option value="none">Association</option>
		<option value="shared">Aggregation (shared)</option>
		<option value="composite">Composition (composite)</option>
	</select>

	{@render roleEditor(sourceName, "source", sourceRole, sourceDiagnostics, "sourceRole")}
	{@render roleEditor(targetName, "target", targetRole, targetDiagnostics, "targetRole")}
</div>
