<script lang="ts">
	import { EditorMode, paper } from "$lib/utils";
	import * as joint from "@joint/core";

	let {
		editorMode = $bindable(),
		mouseButton = $bindable(),
	}: {
		editorMode: EditorMode;
		mouseButton: number;
	} = $props();

	let panOriginX: number = 0;
	let panOriginY: number = 0;
	let initialTranslate: joint.Vectorizer.Translation = paper.translate();

	paper.on("blank:pointerdown", (event: joint.dia.Event): void => {
		panOriginX = event.clientX || 0;
		panOriginY = event.clientY || 0;
		initialTranslate = paper.translate();
	});

	paper.on("blank:pointermove", (event: joint.dia.Event): void => {
		if (editorMode !== EditorMode.Panning && mouseButton !== 1) {
			return;
		}

		const dx: number = (event.clientX || 0) - panOriginX;
		const dy: number = (event.clientY || 0) - panOriginY;
		paper.translate(initialTranslate.tx + dx, initialTranslate.ty + dy);
	});
</script>
