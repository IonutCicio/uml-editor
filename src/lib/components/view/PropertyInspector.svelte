<script lang="ts">
	import * as joint from "@joint/core";
	import { JointJSClass } from "../JointJS/JointJSClass";
	import { JointJSAssociation } from "../JointJS/JointJSAssociation";
	import { JointJSGeneralization } from "../JointJS/JointJSGeneralization";
	import ColorPicker from "./ColorPicker.svelte";

	const { cellViews }: { cellViews: joint.dia.CellView[] } = $props();

	let fillColor: string = $state("");
	let nameFillColor: string = $state("");
	let strokeColor: string = $state("");

	$effect((): void => {
		fillColor = findMajorityValue(cellViews, ["body/fill"]) || "";
		nameFillColor = findMajorityValue(cellViews, ["nameRect/fill"]) || "";
		strokeColor =
			findMajorityValue(cellViews, ["body/stroke", "line/stroke"]) || "";
	});

	let showFill: boolean = $derived(
		cellViews.length > 0 &&
			cellViews.some(
				(cellView) => cellView.model instanceof JointJSClass,
			),
	);

	let showStroke: boolean = $derived(
		cellViews.length > 0 &&
			cellViews.some(
				(cellView) =>
					cellView.model instanceof JointJSClass ||
					cellView.model instanceof JointJSAssociation ||
					cellView.model instanceof JointJSGeneralization,
			),
	);

	function findMajorityValue(
		cellViews: joint.dia.CellView[],
		attributes: string[],
	): string | undefined {
		let valuesOccurences: Record<string, number> = {};
		let majorityValue: string | undefined = undefined;
		let majorityValueOccurences: number = 0;

		for (const cellView of cellViews) {
			for (const attribute of attributes) {
				const value = cellView.model.attr(attribute);
				if (!value) {
					continue;
				}

				const occurences = (valuesOccurences[value] =
					(valuesOccurences[value] || 0) + 1);

				if (occurences > majorityValueOccurences) {
					majorityValue = value;
					majorityValueOccurences = occurences;
				}
			}
		}

		return majorityValue;
	}
</script>

<div class="flex flex-col gap-2 p-4">
	<p class="text-sm font-medium! mb-1">Properties</p>

	{#if showFill}
		<label for="fillColor">Fill</label>
		<ColorPicker
			bind:color={fillColor}
			onchange={(): void => {
				for (const cellView of cellViews) {
					cellView.model.attr("body/fill", fillColor);
				}
			}}
		/>

		<label for="nameFillColor">Name fill</label>
		<ColorPicker
			bind:color={nameFillColor}
			onchange={(): void => {
				for (const cellView of cellViews) {
					cellView.model.attr("nameRect/fill", nameFillColor);
				}
			}}
		/>
	{/if}

	{#if showStroke}
		<label for="strokeColor">Stroke</label>
		<ColorPicker
			bind:color={strokeColor}
			onchange={(): void => {
				for (const cellView of cellViews) {
					cellView.model.attr("body/stroke", strokeColor);
					cellView.model.attr("line/stroke", strokeColor);
				}
			}}
		/>

		<p class="text-sm font-medium! mb-1">Stroke width</p>
		<div class="flex justify-between gap-1">
			{#each [1, 2, 3, 4, 5, 6, 7] as strokeWidth}
				<button
					class={`w-6 h-6 bg-white cursor-pointer rounded-none!`}
					style={`border: ${strokeWidth}px solid black;`}
					aria-label={`strokeWidth-${strokeWidth}`}
					onclick={(): void => {
						for (const cellView of cellViews) {
							if (cellView.model instanceof JointJSClass) {
								cellView.model.attr(
									"body/strokeWidth",
									strokeWidth,
								);
							} else {
								cellView.model.attr(
									"line/strokeWidth",
									strokeWidth,
								);
							}
						}
					}}
				>
				</button>
			{/each}
		</div>
	{/if}
</div>

<!-- //const strokeStyles = [ -->
<!-- //    { name: "Solid Thick", value: "0" }, -->
<!-- //    { name: "Dashed", value: "8 8" }, -->
<!-- //    { name: "Long Dashed", value: "15 5" }, -->
<!-- //    { name: "Dense Dashed", value: "20 2" }, -->
<!-- //    { name: "Dotted", value: "2 5" }, -->
<!-- //    { name: "Sparse Dotted", value: "2 10" }, -->
<!-- //]; -->
