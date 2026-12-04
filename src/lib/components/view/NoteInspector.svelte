<script lang="ts">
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
</script>

<textarea
	id="note-text"
	class="w-full h-64 p-4 border border-black"
	spellcheck="false"
	bind:value={text}
	oninput={commit}
	autofocus
	placeholder="Note text"
></textarea>
