<script lang="ts">
	import { EditorMode } from "$lib/utils";
	import Zoom from "./capabilities/Zoom.svelte";
	import History from "./capabilities/History.svelte";
	import { exportJSON, exportSVG, importJSON } from "$lib/utils";
	import {
		Menu,
		Hand,
		SquareDashedMousePointer,
		Folder,
		Download,
		Image,
		// Github,
	} from "@lucide/svelte";

	let {
		editorMode = $bindable(EditorMode.Selection),
	}: {
		editorMode: EditorMode;
	} = $props();

	const editingToolsCollection = [
		{
			icon: Hand,
			tooltip: "Panning",
			mode: EditorMode.Panning,
		},
		{
			icon: SquareDashedMousePointer,
			tooltip: "Selection",
			mode: EditorMode.Selection,
		},
	];

	const umlToolsCollections = [
		[
			{ text: "Class", mode: EditorMode.Class },
			{ text: "Assoc", mode: EditorMode.Association },
			{ text: "Gener", mode: EditorMode.Generalization },
		],
		[{ text: "Note", mode: EditorMode.Note }],
	];

	const menuItems = [
		{
			icon: Folder,
			label: "Import project JSON",
			shortcut: "Ctrl + I",
			function: importJSON,
		},
		{
			icon: Download,
			label: "Save project JSON",
			shortcut: "Ctrl + S",
			function: exportJSON,
		},
		{
			icon: Image,
			label: "Export SVG",
			shortcut: "Ctrl + E",
			function: exportSVG,
		},
	];
</script>

<div
	class="w-full flex items-center gap-2 bg-white p-2 border-b border-gray-300"
>
	<button
		popovertarget="application-menu"
		title="Menu"
		class="icon [:root:has(#application-menu:popover-open)_&]:bg-gray-200"
	>
		<Menu size={16} />
	</button>
	<hr class="h-5 w-0 border-l" />
	{#each editingToolsCollection as tool}
		<button
			title={tool.tooltip}
			class:selected={editorMode == tool.mode}
			class="icon"
			onclick={() => (editorMode = tool.mode)}
		>
			<tool.icon size={16} />
		</button>
	{/each}
	{#each umlToolsCollections as toolsCollection, index}
		{#if index == 0}
			<hr class="h-5 w-0 border-l" />
		{:else}
			-
		{/if}
		{#each toolsCollection as tool}
			<button
				class:selected={editorMode == tool.mode}
				class="word relative"
				onclick={() => (editorMode = tool.mode)}
			>
				{tool.text}
			</button>
		{/each}
	{/each}
	<hr class="h-5 w-0 border-l" />
	<Zoom />
	<hr class="h-5 w-0 border-l" />
	<History />
	<hr class="h-5 w-0 border-l" />
	<!-- <a -->
	<!-- 	href="https://github.com/IonutCicio/uml-editor" -->
	<!-- 	class="w-10 grid place-items-center" -->
	<!-- > -->
	<!-- 	<Github size={16} /> -->
	<!-- </a> -->
</div>

<div
	id="application-menu"
	popover
	class="absolute left-4 top-19 bg-white rounded-md border border-gray-300 z-10 p-2"
>
	<!-- onclick={item.func} -->
	{#each menuItems as item}
		<div>
			<button
				onclick={(event: MouseEvent): void => {
					item.function();
					const currentTarget = event.currentTarget as HTMLElement;
					currentTarget.closest("[popover]")?.hidePopover();
				}}
				class="w-full flex! items-center gap-3 px-3 py-2"
			>
				<item.icon size={16} />
				{item.label}
				{#if item.shortcut}
					<code class="self-end ml-auto pl-4">
						{item.shortcut}
					</code>
				{/if}
			</button>
		</div>
	{/each}
</div>
