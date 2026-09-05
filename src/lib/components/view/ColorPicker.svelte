<script lang="ts">
	import { colorPalette } from "../../palette";

	let {
		color = $bindable(),
		onchange,
	}: { color: string; onchange?: (color: string) => void } = $props();
</script>

<details>
	<summary>
		<span style="background-color: {color};" class="w-10 h-5 px-2 py-1">
			Color Picker
		</span>
	</summary>
	<div role="group" class="flex flex-col gap-1 mt-3">
		{#each colorPalette as group}
			<div class="flex gap-1">
				{#each [...group.light, ...group.dark] as buttonColor}
					<button
						type="button"
						style:background-color={buttonColor}
						title={buttonColor}
						onclick={(): void => {
							color = buttonColor;
							if (onchange) {
								onchange(color);
							}
						}}
						class="h-8 w-8 rounded-none! border border-black"
					></button>
				{/each}
			</div>
		{/each}
	</div>
</details>
