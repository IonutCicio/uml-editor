<script lang="ts">
	import { canUndo, canRedo, undo, redo } from "$lib/history";
	import { Undo, Redo } from "@lucide/svelte";

	function isTyping(target: EventTarget | null): boolean {
		return (
			target instanceof HTMLElement &&
			(target.tagName === "INPUT" ||
				target.tagName === "TEXTAREA" ||
				target.isContentEditable)
		);
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (!(event.ctrlKey || event.metaKey) || isTyping(event.target)) {
			return;
		}

		const key = event.key.toLowerCase();

		if (key === "z" && !event.shiftKey) {
			event.preventDefault();
			undo();
		} else if ((key === "z" && event.shiftKey) || key === "y") {
			event.preventDefault();
			redo();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<button title="Undo" class="icon disabled:opacity-30! disabled:cursor-not-allowed" onclick={undo} disabled={!$canUndo}>
	<Undo size={16} />
</button>
<button title="Redo" class="icon disabled:opacity-30! disabled:cursor-not-allowed" onclick={redo} disabled={!$canRedo}>
	<Redo size={16} />
</button>
