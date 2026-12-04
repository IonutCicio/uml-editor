import { graph, paper } from "$lib/utils";

export function exportSVG() {
	const bbox = paper.getContentBBox();
	const svg = paper.el.querySelector("svg")?.cloneNode(true);
	if (!svg || !bbox || !(svg instanceof Element)) {
		return
	}

	svg.setAttribute('width', `${bbox.width}`);
	svg.setAttribute('height', `${bbox.height}`);
	svg.setAttribute('viewBox', `
        ${bbox.x} 
        ${bbox.y} 
        ${bbox.width} 
        ${bbox.height}
    `);


	svg.querySelector('.joint-grid-layer')?.remove();
	svg.querySelector('.joint-tools-layer')?.remove();

	const url = URL.createObjectURL(
		new Blob([new XMLSerializer().serializeToString(svg)], {
			type: "image/svg+xml;charset=utf-8",
		}),
	);

	const a = document.createElement("a");
	a.href = url;
	a.download = "diagram.svg";
	a.click();

	URL.revokeObjectURL(url);
}

export function exportJSON() {
	const url = URL.createObjectURL(
		new Blob([JSON.stringify(graph.toJSON())], {
			type: "application/json",
		}),
	);

	const a = document.createElement("a");
	a.href = url;
	// TODO: handle filename
	a.download = "diagram.json";
	a.click();
}

export function importJSON() {
	const input = document.createElement("input");
	input.type = "file";
	input.accept = ".json";

	input.addEventListener("change", async (event: Event) => {
		const file = (event.target as HTMLInputElement).files?.item(0);
		if (!file) {
			return;
		}

		try {
			const text = await file?.text();
			const json = JSON.parse(text);

			graph.fromJSON(json);
		} catch (err) {
			alert("Invalid JSON file.");
			console.error(err);
		}
	});

	input.click(); // Must happen inside user event
}



