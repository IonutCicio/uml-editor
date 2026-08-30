<script lang="ts">
	import { onDestroy } from "svelte";

	const { model }: { model: any } = $props();

	let definition: string = $state("");

	$effect((): void => {
		definition = model.get("definition");
	});

	onDestroy((): void => {
		if (model.get("definition") === definition) {
			return;
		}

		model.set("definition", definition);
		model.update();
	});
</script>

<textarea
	id="definition"
	class="w-2xl h-96 p-4 border border-black"
	spellcheck="false"
	autocapitalize="off"
	bind:value={definition}
	autofocus
	placeholder="Class

attr1: Type [1..*] {'{'}id} {'{'}id2}
attr2: Type {'{'}id}

op1(p1: Type, p2: Type [0..*]): Type [0..*]
op2(): Type
"
>
</textarea>
