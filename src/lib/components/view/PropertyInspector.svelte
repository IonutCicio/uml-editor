<script lang="ts">
	import * as joint from "@joint/core";
	import { onDestroy } from "svelte";
	import { get } from "svelte/store";
	import { diagramConfig } from "$lib";
	import { begin, commit, transact } from "$lib/history";
	import { contrastRatio } from "$lib/colors";
	import { JointJSClass } from "../JointJS/JointJSClass";
	import ColorPicker from "./ColorPicker.svelte";

	const { cellViews }: { cellViews: joint.dia.CellView[] } = $props();

	const SOLID = "solid";
	const STROKE_STYLES = [
		{ name: "Solid", value: SOLID, dash: "none" },
		{ name: "Dashed", value: "8 4", dash: "8 4" },
		{ name: "Dotted", value: "2 4", dash: "2 4" },
	];
	// Exact text selectors only: never rects (nameRect, ...).
	const TEXT_SELECTOR = /^(name|label|text|(attribute|operation)-\d+)$/;

	// Bumped after every change so the derived "common values" are re-read from the models.
	let tick = $state(0);

	const models = $derived(cellViews.map((cellView) => cellView.model));
	const elements = $derived(models.filter((m) => m.isElement()));
	const links = $derived(models.filter((m) => m.isLink()));
	const classes = $derived(models.filter((m) => m instanceof JointJSClass));

	const showFill = $derived(elements.length > 0);
	const showNameFill = $derived(classes.length > 0);

	function strokeOf(model: joint.dia.Cell): string | undefined {
		return model.attr(model.isLink() ? "line/stroke" : "body/stroke") as string | undefined;
	}
	function widthOf(model: joint.dia.Cell): number | undefined {
		return model.attr(model.isLink() ? "line/strokeWidth" : "body/strokeWidth");
	}
	function dashOf(model: joint.dia.Cell): string {
		const dash = model.attr(model.isLink() ? "line/strokeDasharray" : "body/strokeDasharray");
		return !dash || dash === "0" || dash === "none" ? SOLID : String(dash);
	}
	function textColorOf(model: joint.dia.Cell): string {
		const stored = model.get("textColor");
		if (stored) {
			return stored;
		}
		if (model instanceof JointJSClass) {
			return get(diagramConfig).defaultStyle.textColor;
		}
		if (model.isLink()) {
			const label = (model as joint.dia.Link).labels()[0];
			return (label?.attrs?.text?.fill as string | undefined) ?? get(diagramConfig).defaultStyle.textColor;
		}
		return (
			model.attr("name/fill") ??
			model.attr("label/fill") ??
			get(diagramConfig).defaultStyle.textColor
		);
	}

	/** The value shared by every item, or "" when they differ / none apply. */
	function common<T>(items: joint.dia.Cell[], read: (m: joint.dia.Cell) => T | undefined): T | "" {
		let result: T | undefined;
		for (const item of items) {
			const value = read(item);
			if (value === undefined || value === null) {
				return "";
			}
			if (result !== undefined && result !== value) {
				return "";
			}
			result = value;
		}
		return result ?? "";
	}

	function track<T>(read: () => T): T {
		tick;
		return read();
	}

	const fill = $derived(track(() => common(elements, (m) => m.attr("body/fill") as string | undefined)));
	const nameFill = $derived(
		track(() => common(classes, (m) => m.attr("nameRect/fill") as string | undefined)),
	);
	const stroke = $derived(track(() => common(models, strokeOf)));
	const strokeWidth = $derived(track(() => common(models, widthOf)));
	const strokeStyle = $derived(track(() => common(models, dashOf)));
	const textColor = $derived(track(() => common(models, textColorOf)));

	// Contrast from the MODEL colours (never the rendered tspans, which carry error styles).
	const lowContrast = $derived.by((): number | undefined => {
		tick;
		if (!fill && !nameFill) {
			return undefined;
		}
		if (elements.length > 0 && (!textColor || (showFill && !fill) || (showNameFill && !nameFill))) {
			return undefined;
		}
		const defaults = get(diagramConfig).defaultStyle;
		let worst: number | undefined;
		for (const model of elements) {
			const text = textColorOf(model) || defaults.textColor;
			const backgrounds = [model.attr("body/fill")];
			if (model instanceof JointJSClass) {
				backgrounds.push(model.attr("nameRect/fill"));
			}
			for (const background of backgrounds) {
				const ratio = background ? contrastRatio(background, text) : undefined;
				if (ratio !== undefined && (worst === undefined || ratio < worst)) {
					worst = ratio;
				}
			}
		}
		return worst !== undefined && worst < 4.5 ? worst : undefined;
	});

	// Rapid colour changes (picker sliders / typing) are coalesced into one step.
	let styleOpen = false;
	let styleTimer: ReturnType<typeof setTimeout> | undefined;

	function closeStyle(): void {
		clearTimeout(styleTimer);
		if (styleOpen) {
			styleOpen = false;
			commit();
		}
	}

	onDestroy(closeStyle);

	function apply(change: (model: joint.dia.Cell) => void, coalesce = false): void {
		const run = (): void => {
			for (const model of models) {
				change(model);
			}
		};

		if (coalesce) {
			if (!styleOpen) {
				styleOpen = true;
				begin("style");
			}
			run();
			clearTimeout(styleTimer);
			styleTimer = setTimeout(closeStyle, 500);
		} else {
			closeStyle();
			// One history step for the whole multi-cell change.
			transact("style", run);
		}
		tick++;
	}

	function setStroke(color: string, coalesce = false): void {
		apply((model) => {
			if (model.isLink()) {
				model.attr("line/stroke", color);
			} else {
				model.attr("body/stroke", color);
				if (model.attr("nameRect")) {
					model.attr("nameRect/stroke", color);
				}
				if (model.attr("divider")) {
					model.attr("divider/stroke", color);
				}
			}
		}, coalesce);
	}

	function setStrokeWidth(width: number): void {
		apply((model) => {
			if (model.isLink()) {
				model.attr("line/strokeWidth", width);
			} else {
				model.attr("body/strokeWidth", width);
				if (model.attr("nameRect")) {
					model.attr("nameRect/strokeWidth", width);
				}
			}
		});
	}

	function setStrokeStyle(dash: string): void {
		apply((model) => {
			if (model.isLink()) {
				model.attr("line/strokeDasharray", dash);
				return;
			}
			model.attr("body/strokeDasharray", dash);
			for (const selector of ["nameRect", "divider"]) {
				if (model.attr(selector)) {
					model.attr(`${selector}/strokeDasharray`, dash);
				}
			}
		});
	}

	function setTextColor(color: string, coalesce = false): void {
		apply((model) => {
			model.set("textColor", color);
			if (model.isLink()) {
				const link = model as joint.dia.Link;
				link.labels().forEach((label, index) => {
					link.label(index, { attrs: { text: { fill: color } } });
				});
				return;
			}
			if (model instanceof JointJSClass) {
				return; // update() reads the textColor attribute
			}
			for (const selector of Object.keys(model.attr() ?? {})) {
				if (TEXT_SELECTOR.test(selector)) {
					model.attr(`${selector}/fill`, color);
				}
			}
		}, coalesce);
	}
</script>

<div class="flex flex-col gap-2 p-4">
	<p class="text-sm font-medium! mb-1">
		Style{cellViews.length > 1 ? ` (${cellViews.length} selected)` : ""}
	</p>

	{#if showFill}
		<span class="text-sm">Fill</span>
		<ColorPicker
			color={fill}
			onchange={(color: string): void => apply((m) => m.isElement() && m.attr("body/fill", color), true)}
		/>
	{/if}

	{#if showNameFill}
		<span class="text-sm">Name fill</span>
		<ColorPicker
			color={nameFill}
			onchange={(color: string): void =>
				apply((m) => m instanceof JointJSClass && m.attr("nameRect/fill", color), true)}
		/>
	{/if}

	<span class="text-sm">Stroke</span>
	<ColorPicker color={stroke} onchange={(color: string): void => setStroke(color, true)} />

	<span class="text-sm">Text color</span>
	<ColorPicker color={textColor} onchange={(color: string): void => setTextColor(color, true)} />

	{#if lowContrast !== undefined}
		<p class="text-xs text-amber-700" role="alert">
			Low contrast ({lowContrast.toFixed(1)}:1)
		</p>
	{/if}

	<p class="text-sm font-medium! mb-1">Stroke width</p>
	<div class="flex justify-between gap-1" role="group" aria-label="Stroke width">
		{#each [1, 2, 3, 4, 5, 6, 7] as width}
			<button
				type="button"
				class="w-6 h-6 cursor-pointer rounded-none! {strokeWidth === width
					? 'bg-sky-200 ring-2 ring-sky-500'
					: 'bg-white'}"
				style={`border: ${width}px solid black;`}
				aria-label={`strokeWidth-${width}`}
				aria-pressed={strokeWidth === width}
				onclick={(): void => setStrokeWidth(width)}
			></button>
		{/each}
	</div>

	<p class="text-sm font-medium! mb-1">Stroke style</p>
	<div class="flex gap-1" role="group" aria-label="Stroke style">
		{#each STROKE_STYLES as style}
			<button
				type="button"
				class="h-6 w-10 cursor-pointer rounded-none! flex items-center justify-center {strokeStyle ===
				style.value
					? 'bg-sky-200 ring-2 ring-sky-500'
					: 'bg-white'}"
				title={style.name}
				aria-label={style.name}
				aria-pressed={strokeStyle === style.value}
				onclick={(): void => setStrokeStyle(style.value === SOLID ? "" : style.value)}
			>
				<svg width="32" height="4" aria-hidden="true">
					<line
						x1="0"
						y1="2"
						x2="32"
						y2="2"
						stroke="black"
						stroke-width="2"
						stroke-dasharray={style.dash}
					/>
				</svg>
			</button>
		{/each}
	</div>
</div>
