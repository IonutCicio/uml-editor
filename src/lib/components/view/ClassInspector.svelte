<script lang="ts">
	import { onDestroy, onMount } from "svelte";
	import * as joint from "@joint/core";
	import { Attribute, Operation, Severity, UMLClass } from "$lib";
	import { paper } from "$lib/utils";
	import { sectionLines } from "$lib/validation";

	const { model }: { model: any } = $props();

	let definition: string = $state("");
	let textarea: HTMLTextAreaElement | undefined = $state();
	let gutter: HTMLDivElement | undefined = $state();
	let caretLine: number = $state(1);
	let formatNote: string = $state("");

	// Diagnostics of the text being edited (the model is written live).
	const diagnostics = $derived(UMLClass.fromString(definition).diagnostics());
	const lineCount = $derived(definition.split("\n").length);

	$effect((): void => {
		definition = model.get("definition");
	});

	onMount((): void => {
		textarea?.focus();
	});

	// --- Highlight of the attribute / operation under the caret in the diagram

	const HIGHLIGHT_ID = "class-inspector-line";
	let highlightedView: joint.dia.CellView | undefined;

	function clearHighlight(): void {
		if (highlightedView) {
			joint.highlighters.mask.remove(highlightedView, HIGHLIGHT_ID);
			highlightedView = undefined;
		}
	}

	function updateCaret(): void {
		if (!textarea) {
			return;
		}
		caretLine = textarea.value.slice(0, textarea.selectionStart).split("\n").length;

		clearHighlight();
		const lines = sectionLines(textarea.value);
		const attribute = lines.attributes.indexOf(caretLine);
		const operation = lines.operations.indexOf(caretLine);
		const selector = attribute >= 0 ? `attribute-${attribute}` : operation >= 0 ? `operation-${operation}` : undefined;
		const view = paper.findViewByModel(model);
		if (!selector || !view) {
			return;
		}

		try {
			joint.highlighters.mask.add(view, selector, HIGHLIGHT_ID, {
				padding: 2,
				attrs: { stroke: "#2563eb", "stroke-width": 2 },
			});
			highlightedView = view;
		} catch {
			// the line is not rendered yet (e.g. just typed): nothing to highlight
		}
	}

	onDestroy(clearHighlight);

	// Live preview: write the model on every input (coalesced into the open history command).
	function writeModel(): void {
		if (model.get("definition") !== definition) {
			model.set("definition", definition);
			model.update();
		}
	}

	function syncScroll(): void {
		if (gutter && textarea) {
			gutter.scrollTop = textarea.scrollTop;
		}
	}

	// --- Format

	function format(): void {
		const umlClass = UMLClass.fromString(definition);
		const section = (items: (Attribute | Operation | string)[]) => items.map((item) => item.toString());

		const head = [...umlClass.stereotypes.map((s) => `<<${s}>>`), umlClass.name.value].filter(Boolean);
		const sections = [head, section(umlClass.attributes), section(umlClass.operations)];
		while (sections.length > 1 && sections[sections.length - 1].length === 0) {
			sections.pop();
		}
		const formatted = sections.map((lines) => lines.join("\n")).join("\n\n");

		// Never drop text the parser ignores (extra sections / lines): refuse to format instead.
		const count = (text: string) => text.split("\n").filter((l) => /\S/.test(l)).length;
		if (count(formatted) !== count(definition)) {
			formatNote = "Cannot format: some text is ignored by the parser (see warnings).";
			return;
		}

		formatNote = "";
		definition = formatted;
		writeModel();
		queueMicrotask(updateCaret);
	}
</script>

<div class="pointer-events-auto flex w-full flex-col gap-2">
	<div class="flex h-96 border border-black">
		<div
			bind:this={gutter}
			class="overflow-hidden bg-gray-100 py-4 pr-2 pl-2 text-right font-mono text-sm leading-5 text-gray-400 select-none"
			aria-hidden="true"
		>
			{#each { length: lineCount }, i}
				<div class:text-black={i + 1 === caretLine}>{i + 1}</div>
			{/each}
		</div>
		<textarea
			id="definition"
			bind:this={textarea}
			class="h-full flex-1 resize-none p-4 font-mono text-sm leading-5 outline-none"
			spellcheck="false"
			autocapitalize="off"
			wrap="off"
			bind:value={definition}
			onscroll={syncScroll}
			onkeyup={updateCaret}
			onclick={updateCaret}
			onfocus={updateCaret}
			oninput={() => {
				writeModel();
				updateCaret();
			}}
			placeholder="<<abstract>>
Class

attr1: Type [1..*] {'{'}id} {'{'}id2}
attr2: Type {'{'}id}

op1(p1: Type, p2: Type [0..*]): Type [0..*]
op2(): Type
"
		></textarea>
	</div>

	<div class="flex items-center gap-2">
		<button class="border border-black px-2 py-0.5 text-sm hover:bg-gray-100" type="button" onclick={format}>
			Format
		</button>
		{#if formatNote}
			<span class="text-sm text-orange-600">{formatNote}</span>
		{/if}
	</div>

	{#if diagnostics.length > 0}
		<ul class="max-h-32 overflow-y-auto text-sm">
			{#each diagnostics as d}
				<li
					class={d.severity === Severity.Error
						? "text-red-600"
						: d.severity === Severity.Warning
							? "text-orange-500"
							: "text-gray-500"}
				>
					<span class="font-mono">{d.line ?? "-"}{d.column !== undefined ? `:${d.column}` : ""}</span>
					{d.message}
				</li>
			{/each}
		</ul>
	{/if}
</div>
