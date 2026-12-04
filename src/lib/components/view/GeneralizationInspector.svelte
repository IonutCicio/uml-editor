<script lang="ts">
	import * as joint from "@joint/core";

	const { model }: { model: joint.dia.Link } = $props();

	const inputClass =
		"w-full rounded-md bg-white text-gray-900 p-1 border border-gray-300 focus:outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500 transition";

	let name = $state<string>(model.get("name") ?? "");
	let disjoint = $state<boolean>(!!model.get("disjoint"));
	let complete = $state<boolean>(!!model.get("complete"));
</script>

<div class="align-middle flex flex-col gap-1">
	<h3 class="text-xl text-center">Generalization</h3>

	<label for="name">Name</label>
	<input
		type="text"
		autofocus
		id="name"
		bind:value={name}
		class={inputClass}
		oninput={() => model.set("name", name)}
	/>

	<label class="flex items-center gap-2 mt-2">
		<input type="checkbox" bind:checked={disjoint} onchange={() => model.set("disjoint", disjoint)} />
		Disjoint
	</label>

	<label class="flex items-center gap-2">
		<input type="checkbox" bind:checked={complete} onchange={() => model.set("complete", complete)} />
		Complete
	</label>
</div>
