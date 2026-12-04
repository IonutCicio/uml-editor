<script lang="ts">
	import { EditorMode } from "$lib/utils";
	import Zoom from "./capabilities/Zoom.svelte";
	import History from "./capabilities/History.svelte";
	import { toolGroups, menuItems } from "$lib/registry";
	import {
		diagramTitle,
		selection,
		helpOpen,
		persisted,
		exportSelectionSVG,
		exportSelectionPNG,
		exportSelectionJSON,
	} from "$lib/io";
	import favicon from "$lib/assets/favicon.svg";
	import {
		Menu,
		Hand,
		SquareDashedMousePointer,
		CircleQuestionMark,
		Image,
		FileImage,
		Download,
		EyeOff,
		Lightbulb,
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

	const selectionMenuItems = [
		{ icon: Image, label: "Export selection (SVG)", function: exportSelectionSVG },
		{ icon: FileImage, label: "Export selection (PNG)", function: exportSelectionPNG },
		{ icon: Download, label: "Export selection (JSON)", function: exportSelectionJSON },
	];

	const showHints = persisted<boolean>("showHints", true);

	// Usage text per mode; backticks mark <code> segments. Unknown modes fall back to label + shortcut.
	const MODE_HINTS: Partial<Record<EditorMode, string>> = {
		[EditorMode.Panning]: "Drag the paper to pan. Middle mouse pans in any mode, `Ctrl` + `+`/`-` zooms.",
		[EditorMode.Selection]: "Click to select (`Shift`/`Ctrl` for multiple), drag to move, right click to inspect, double click on the paper to create a class.",
		[EditorMode.Class]: "Double click on the paper to create a class. Right click a class to edit it.",
		[EditorMode.Association]: "Click a class to start, click another class to finish. `Esc` cancels.",
		[EditorMode.Generalization]: "Click the child class to start, click the parent class to finish. `Esc` cancels.",
		[EditorMode.Note]: "Double click on the paper to create a note.",
	};

	const hint = $derived.by((): string => {
		const known = MODE_HINTS[editorMode];
		if (known) {
			return known;
		}
		const tool = toolGroups.flat().find((t) => t.mode === editorMode);
		const shortcut = EditorMode.toShortcut(editorMode);
		return (
			(tool?.hint ?? EditorMode.label(editorMode)) +
			(shortcut ? ` (\`${shortcut}\`)` : "") +
			" mode."
		);
	});

	$effect((): void => {
		document.title = `${$diagramTitle} - UML editor`;
	});
</script>

<div
	class="w-full flex items-center gap-2 bg-white p-2 border-b border-gray-300"
>
	<img src={favicon} alt="UML editor" class="w-7 h-7" />
	<input
		type="text"
		aria-label="Diagram title"
		title="Diagram title"
		class="w-44 h-8"
		bind:value={$diagramTitle}
	/>
	<hr class="h-5 w-0 border-l" />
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
	{#each toolGroups as toolsCollection, index}
		{#if index == 0}
			<hr class="h-5 w-0 border-l" />
		{:else}
			-
		{/if}
		{#each toolsCollection as tool}
			<button
				title={tool.hint ?? EditorMode.label(tool.mode)}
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
	<button
		title="Help"
		class="icon"
		onclick={() => ($helpOpen = true)}
	>
		<CircleQuestionMark size={16} />
	</button>
	<button
		title={$showHints ? "Hide hints" : "Show hints"}
		class="icon"
		class:selected={$showHints}
		onclick={() => ($showHints = !$showHints)}
	>
		<Lightbulb size={16} />
	</button>
	<a
		href="https://github.com/IonutCicio/uml-editor"
		target="_blank"
		rel="noopener noreferrer"
		title="GitHub"
		class="w-10 h-10 grid place-items-center"
	>
		<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.4-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
		</svg>
	</a>
</div>

{#if $showHints}
	<div class="w-full flex items-center gap-2 px-3 py-1 text-gray-500 bg-gray-50 border-b border-gray-300 text-xs">
		<span class="flex-1">
			{#each hint.split("`") as part, index}
				{#if index % 2 === 1}<code>{part}</code>{:else}{part}{/if}
			{/each}
		</span>
		<button class="w-6 h-6" title="Hide hints" onclick={() => ($showHints = false)}>
			<EyeOff size={12} />
		</button>
	</div>
{/if}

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
					currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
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
	{#if $selection.length > 0}
		<hr class="my-1" />
		{#each selectionMenuItems as item}
			<div>
				<button
					onclick={(event: MouseEvent): void => {
						item.function();
						event.currentTarget &&
							(event.currentTarget as HTMLElement).closest<HTMLElement>("[popover]")?.hidePopover();
					}}
					class="w-full flex! items-center gap-3 px-3 py-2"
				>
					<item.icon size={16} />
					{item.label}
				</button>
			</div>
		{/each}
	{/if}
</div>
