<script lang="ts">
	import { UMLClass } from "$lib";
	import * as joint from "@joint/core";

	// TODO: too much stuff to fix here, I gave a blueprint, but it is not enough
	// TODO: for example, fix spacing if the role is longer than just 0..*

	const { model }: { model: joint.dia.Link } = $props();
	let name = $state<string>("");
	$effect(() => {
		name = model.get("name") || "";
	});
	let sourceRole = $derived<string>(
		model.get("sourceMoltiplicity") || "0..*",
	);
	let targetRole = $derived<string>(
		model.get("targetMultiplicity") || "0..*",
	);

	const sourceName = UMLClass.fromString(
		(model.getSourceElement()?.get("definition") ?? ""),
	).name.value;
	const targetName = UMLClass.fromString(
		(model.getTargetElement()?.get("definition") ?? ""),
	).name.value;
</script>

<div class="align-middle flex flex-col">
	<h3 class="text-xl text-center">Association</h3>

	<label for="name">Name</label>

	<input
		type="text"
		autofocus
		id="name"
		bind:value={name}
		class="w-full rounded-md bg-white text-gray-900 p-1 border border-gray-300 focus:outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500 transition"
		oninput={() => model.set("name", name)}
	/>

	<label for="sourceRole">"{sourceName}" role</label>
	<input
		type="text"
		id="sourceRole"
		bind:value={sourceRole}
		class="w-full rounded-md bg-white text-gray-900 p-1 border border-gray-300 focus:outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500 transition"
		oninput={() => model.set("sourceMultiplicity", sourceRole)}
	/>

	<label for="targetRole">"{targetName}" role</label>
	<input
		type="text"
		id="targetRole"
		bind:value={targetRole}
		class="w-full rounded-md bg-white text-gray-900 p-1 border border-gray-300 focus:outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500 transition"
		oninput={() => model.set("targetMultiplicity", targetRole)}
	/>
</div>
