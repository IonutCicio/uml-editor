<script lang="ts">
	import { diagramConfig, DEFAULT_DIAGRAM_CONFIG, type DiagramConfig } from "$lib";
	import {
		settingsOpen,
		applyConfigToPaper,
		exportConfig,
		importConfig,
		mergeConfig,
	} from "$lib/io";

	let dialog: HTMLDialogElement;
	let draft: DiagramConfig = $state(structuredClone(DEFAULT_DIAGRAM_CONFIG));

	const fontPresets = [
		"Cascadia Code",
		"monospace",
		"sans-serif",
		"serif",
		"Arial",
		"Courier New",
	];

	const styleFields: { key: keyof DiagramConfig["defaultStyle"]; label: string }[] = [
		{ key: "fill", label: "Body fill" },
		{ key: "nameFill", label: "Name fill" },
		{ key: "stroke", label: "Stroke" },
		{ key: "textColor", label: "Text color" },
	];

	$effect((): void => {
		if (!dialog) {
			return;
		}

		if ($settingsOpen && !dialog.open) {
			draft = mergeConfig(structuredClone($state.snapshot($diagramConfig)));
			dialog.showModal();
		} else if (!$settingsOpen && dialog.open) {
			dialog.close();
		}
	});

	/** Any CSS color -> #rrggbb (for <input type="color">). */
	function toHex(color: string): string {
		const context = document.createElement("canvas").getContext("2d");
		if (!context) {
			return "#000000";
		}
		context.fillStyle = "#000000";
		context.fillStyle = color;
		const result = context.fillStyle;
		return /^#[0-9a-f]{6}$/i.test(result) ? result : "#000000";
	}

	/** Live apply: called on every input; invalid numbers fall back to a sane minimum. */
	function apply(): void {
		const config = structuredClone($state.snapshot(draft));
		config.gridSize = Math.max(1, Number(config.gridSize) || 1);
		config.fontSize = Math.max(1, Number(config.fontSize) || 1);
		config.defaultStyle.strokeWidth = Math.max(0, Number(config.defaultStyle.strokeWidth) || 0);
		diagramConfig.set(config);
		applyConfigToPaper();
	}

	function reset(): void {
		draft = structuredClone(DEFAULT_DIAGRAM_CONFIG);
		apply();
	}
</script>

<dialog
	bind:this={dialog}
	onclose={() => ($settingsOpen = false)}
	onclick={(event) => {
		if (event.target === dialog) {
			$settingsOpen = false;
		}
	}}
	class="m-auto p-4 rounded-md border border-gray-300 w-max max-w-[95vw]"
>
	<h2 class="font-bold! mb-3">Settings</h2>

	<div class="grid grid-cols-[max-content_minmax(14rem,1fr)] items-center gap-x-4 gap-y-2" oninput={apply}>
		<label for="settings-font-family">Font family</label>
		<input
			id="settings-font-family"
			type="text"
			list="settings-font-presets"
			class="w-full"
			bind:value={draft.fontFamily}
		/>
		<datalist id="settings-font-presets">
			{#each fontPresets as font}
				<option value={font}></option>
			{/each}
		</datalist>

		<label for="settings-font-size">Font size</label>
		<input id="settings-font-size" type="number" min="6" max="48" bind:value={draft.fontSize} class="px-2 rounded-md border border-gray-300 w-full" />

		<label for="settings-grid-size">Grid size</label>
		<input id="settings-grid-size" type="number" min="1" max="100" bind:value={draft.gridSize} class="px-2 rounded-md border border-gray-300 w-full" />

		<h3 class="col-span-2 mt-2 font-bold!">Default style</h3>
		{#each styleFields as field}
			<label for="settings-{field.key}">{field.label}</label>
			<div class="flex gap-2">
				<input
					id="settings-{field.key}"
					type="text"
					class="flex-1 min-w-0"
					bind:value={draft.defaultStyle[field.key]}
				/>
				<input
					type="color"
					aria-label="{field.label} picker"
					value={toHex(draft.defaultStyle[field.key] as string)}
					oninput={(event) =>
						(draft.defaultStyle[field.key] = event.currentTarget.value as never)}
				/>
			</div>
		{/each}

		<label for="settings-stroke-width">Stroke width</label>
		<input id="settings-stroke-width" type="number" min="0" max="20" bind:value={draft.defaultStyle.strokeWidth} class="px-2 rounded-md border border-gray-300 w-full" />
	</div>

	<div class="flex flex-wrap gap-2 mt-4 justify-end">
		<button class="px-3 py-1 border border-gray-300" onclick={() => importConfig((config) => (draft = structuredClone(config)))}>Import</button>
		<button class="px-3 py-1 border border-gray-300" onclick={exportConfig}>Export</button>
		<button class="px-3 py-1 border border-gray-300" onclick={reset}>Reset to defaults</button>
		<button class="px-3 py-1 border border-gray-300" onclick={() => ($settingsOpen = false)}>Close</button>
	</div>
</dialog>
