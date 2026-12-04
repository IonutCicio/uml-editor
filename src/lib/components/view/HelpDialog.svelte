<script lang="ts">
	import { onMount } from "svelte";
	import { EditorMode } from "$lib/utils";
	import { helpOpen } from "$lib/io";
	import { menuItems, toolGroups } from "$lib/registry";

	let dialog: HTMLDialogElement;

	const HELP_SEEN_KEY = "helpSeen";

	onMount((): void => {
		if (!localStorage.getItem(HELP_SEEN_KEY)) {
			localStorage.setItem(HELP_SEEN_KEY, "1");
			$helpOpen = true;
		}
	});

	$effect((): void => {
		if (!dialog) {
			return;
		}

		if ($helpOpen && !dialog.open) {
			dialog.showModal();
		} else if (!$helpOpen && dialog.open) {
			dialog.close();
		}
	});

	const modeShortcuts = $derived([
		{ label: EditorMode.label(EditorMode.Panning), key: EditorMode.toShortcut(EditorMode.Panning) },
		{ label: EditorMode.label(EditorMode.Selection), key: EditorMode.toShortcut(EditorMode.Selection) },
		...toolGroups
			.flat()
			.map((tool) => ({ label: EditorMode.label(tool.mode), key: EditorMode.toShortcut(tool.mode) })),
	].filter((entry) => entry.key));

	const generalShortcuts = [
		{ label: "Copy / paste (at mouse position)", key: "Ctrl + C / Ctrl + V" },
		{ label: "Undo / redo", key: "Ctrl + Z / Ctrl + Shift + Z" },
		{ label: "Delete selection", key: "Delete / Backspace" },
		{ label: "Deselect, close menus and dialogs", key: "Esc" },
		{ label: "Zoom", key: "Ctrl + + / Ctrl + -" },
	];

	const mouse = [
		["Double click on the paper", "create an element (depends on the current mode)"],
		["Double click on an element", "open its inspector (right click also works)"],
		["In the inspector", "Esc cancel, Ctrl + Enter save"],
		["Click / drag", "select / move; drag on the paper for a selection rectangle"],
		["Shift or Ctrl + click", "add to / remove from the selection"],
		["Middle mouse drag", "pan the paper"],
		["Wheel", "pan; Ctrl + wheel / pinch: zoom"],
	];
</script>

<dialog
	bind:this={dialog}
	onclose={() => ($helpOpen = false)}
	onclick={(event) => {
		if (event.target === dialog) {
			$helpOpen = false;
		}
	}}
	class="m-auto p-4 rounded-md border border-gray-300 w-[40rem] max-w-[95vw]"
>
	<h2 class="font-bold! mb-2">Help</h2>

	<h3 class="font-bold! mt-3">Mouse</h3>
	<ul class="list-disc pl-5">
		{#each mouse as [action, effect]}
			<li><b class="font-bold!">{action}</b>: {effect}</li>
		{/each}
	</ul>

	<h3 class="font-bold! mt-3">Modes</h3>
	<div class="grid grid-cols-2 gap-x-6">
		{#each modeShortcuts as entry}
			<div class="flex justify-between"><span>{entry.label}</span><code>{entry.key}</code></div>
		{/each}
	</div>

	<h3 class="font-bold! mt-3">Shortcuts</h3>
	<div class="grid grid-cols-2 gap-x-6">
		{#each [...menuItems.filter((item) => item.shortcut).map((item) => ({ label: item.label, key: item.shortcut })), ...generalShortcuts] as entry}
			<div class="flex justify-between gap-2"><span>{entry.label}</span><code>{entry.key}</code></div>
		{/each}
	</div>

	<h3 class="font-bold! mt-3">Class definition syntax</h3>
	<pre class="bg-gray-100 p-2 rounded-md">Person

name: String
age: Integer [0..1]

greet(other: Person): String</pre>
	<p class="text-gray-500">
		Name, blank line, attributes (one per line), blank line, operations.
	</p>

	<div class="flex justify-end mt-4">
		<button class="px-3 py-1 border border-gray-300" onclick={() => ($helpOpen = false)}>Close</button>
	</div>
</dialog>
