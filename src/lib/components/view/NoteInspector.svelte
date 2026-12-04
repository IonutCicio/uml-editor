<script lang="ts">
	import { onDestroy } from "svelte";

	const { model }: { model: any } = $props();

	let text: string = $state("");

	$effect((): void => {
		text = model.get("text");
	});

	function commit(): void {
		if (model.get("text") !== text) {
			model.set("text", text);
		}
	}

	onDestroy(commit);
</script>

<textarea
	id="note-text"
	class="w-2xl h-64 p-4 border border-black"
	spellcheck="false"
	bind:value={text}
	oninput={commit}
	autofocus
	placeholder="Note text"
></textarea>
