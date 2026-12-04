<script lang="ts">
	import { colorPalette } from "../../palette";
	import { normalizeColor, parseColor } from "../../colors";
	import { hexToHSL } from "$lib/utils";

	let {
		color = $bindable(),
		onchange,
	}: { color: string; onchange?: (color: string) => void } = $props();

	let details: HTMLDetailsElement | undefined = $state();

	const current = $derived(normalizeColor(color));
	const hexValue = $derived(
		current.startsWith("#") && current.length === 7 ? current : "#000000",
	);

	function pick(newColor: string): void {
		color = newColor;
		onchange?.(newColor);
		if (details) {
			details.open = false;
		}
	}

	function pickCustom(hex: string): void {
		try {
			const { h, s, l } = hexToHSL(hex);
			pick(`hsl(${h}, ${s}%, ${l}%)`);
		} catch {
			pick(hex);
		}
	}
</script>

<details bind:this={details}>
	<summary class="cursor-pointer">
		<span
			style="background-color: {color || 'transparent'};"
			class="inline-block w-10 h-5 border border-black align-middle"
			aria-hidden="true"
		></span>
		<span class="text-xs">{parseColor(color) ? "" : "(mixed)"}</span>
		<span class="sr-only">Color Picker</span>
	</summary>
	<div role="group" aria-label="Color palette" class="flex flex-col gap-1 mt-3">
		{#each colorPalette as group}
			<div class="flex gap-1">
				{#each [...group.light, ...group.dark] as buttonColor}
					{@const selected = normalizeColor(buttonColor) === current}
					<button
						type="button"
						style:background-color={buttonColor}
						title={buttonColor}
						aria-label={`${group.family} ${buttonColor}`}
						aria-pressed={selected}
						onclick={(): void => pick(buttonColor)}
						class="h-8 w-8 rounded-none! border {selected
							? 'border-2 border-sky-500 ring-2 ring-sky-500'
							: 'border-black'}"
					></button>
				{/each}
			</div>
		{/each}
		<label class="flex items-center gap-2 text-sm">
			Custom
			<input
				type="color"
				value={hexValue}
				onchange={(event): void => pickCustom(event.currentTarget.value)}
			/>
		</label>
	</div>
</details>
