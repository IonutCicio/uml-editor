<script lang="ts">
	import { onDestroy } from "svelte";

	/** Edits the `name` attribute (Actor, UseCase, Link). */
	const { model }: { model: any } = $props();

	let name: string = $state("");

	$effect((): void => {
		name = model.get("name") ?? "";
	});

	function commit(): void {
		if ((model.get("name") ?? "") !== name) {
			model.set("name", name);
		}
	}

	onDestroy(commit);
</script>

<input
	id="name"
	class="w-96 p-2 border border-black"
	spellcheck="false"
	autocapitalize="off"
	bind:value={name}
	oninput={commit}
	autofocus
	placeholder="Name"
/>
