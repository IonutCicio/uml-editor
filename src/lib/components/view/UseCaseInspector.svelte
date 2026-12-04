<script lang="ts">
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
</script>

<input
	id="name"
	class="w-full p-2 border border-black"
	spellcheck="false"
	autocapitalize="off"
	bind:value={name}
	oninput={commit}
	autofocus
	placeholder="Name"
/>
