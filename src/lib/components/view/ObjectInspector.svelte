<script lang="ts">
	import { onDestroy } from "svelte";

	const { model }: { model: any } = $props();

	let definition: string = $state("");

	$effect((): void => {
		definition = model.get("definition");
	});

	function commit(): void {
		if (model.get("definition") !== definition) {
			model.set("definition", definition);
		}
	}

	onDestroy(commit);
</script>

<textarea
	id="definition"
	class="w-2xl h-64 p-4 border border-black"
	spellcheck="false"
	autocapitalize="off"
	bind:value={definition}
	oninput={commit}
	autofocus
	placeholder="obj: Class

attr1 = value
attr2 = value
"
></textarea>
