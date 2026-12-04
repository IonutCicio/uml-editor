import { snapSize, measureText } from '$lib/utils';
import { diagramConfig } from '$lib';
import { get } from 'svelte/store';
import * as joint from '@joint/core';
import { isRecording } from '$lib/recording';

const STYLE = get(diagramConfig).defaultStyle;

/** Folder shape: small name tab on the top-left, big body below. */
export const JointJSPackage = joint.dia.Element.define(
	'custom.JointJSPackage',
	{
		name: 'Package',
		size: { width: 256, height: 192 },
		attrs: {
			tab: {
				stroke: STYLE.stroke,
				strokeWidth: STYLE.strokeWidth,
				fill: STYLE.nameFill,
				x: 0,
				y: 0,
			},
			body: {
				stroke: STYLE.stroke,
				strokeWidth: STYLE.strokeWidth,
				fill: STYLE.fill,
				x: 0,
				refWidth: '100%',
			},
			label: {
				textAnchor: 'middle',
				textVerticalAnchor: 'middle',
				fontSize: get(diagramConfig).fontSize,
				fontFamily: get(diagramConfig).fontFamily,
				fill: STYLE.textColor,
				style: 'font-weight: 700',
			},
		},
	},
	{
		markup: [
			{ tagName: 'rect', selector: 'body' },
			{ tagName: 'rect', selector: 'tab' },
			{ tagName: 'text', selector: 'label' },
		],

		initialize: function(this: any) {
			joint.dia.Element.prototype.initialize.apply(this, arguments as any);
			this.on('change:size change:name', this.update);
			this.update();
		},

		update: function(this: any) {
			const gs = get(diagramConfig).gridSize;
			const name: string = this.get('name') ?? '';
			const tabHeight = gs * 2;
			const tabWidth = snapSize(measureText(name).width + gs, gs * 2, Math.ceil);

			const width = Math.max(snapSize(this.size().width, gs * 2, Math.ceil), tabWidth, gs * 4);
			const height = Math.max(snapSize(this.size().height, gs * 2, Math.ceil), tabHeight + gs * 2);
			if (this.size().width !== width || this.size().height !== height) {
				this.resize(width, height);
			}

			this.attr({
				tab: { width: tabWidth, height: tabHeight },
				body: { y: tabHeight, height: height - tabHeight },
				label: { x: tabWidth / 2, y: tabHeight / 2, text: name },
			});
		},
	}
);

function isPackage(cell: joint.dia.Cell): boolean {
	return cell.get('type') === 'custom.JointJSPackage';
}

/**
 * C.Package.contains_children: grows (never shrinks) every ancestor package of `element`
 * so that its children fit with a `gridSize` padding (the title tab included at the top).
 * Returns the packages that changed.
 */
export function growParents(element: joint.dia.Element): joint.dia.Element[] {
	const gs = get(diagramConfig).gridSize;
	const grown: joint.dia.Element[] = [];
	let parent = element.getParentCell();

	while (parent && parent.isElement() && isPackage(parent)) {
		const pkg = parent as joint.dia.Element;
		const box = pkg.getBBox();
		let x1 = box.x;
		let y1 = box.y;
		let x2 = box.x + box.width;
		let y2 = box.y + box.height;

		for (const child of pkg.getEmbeddedCells()) {
			if (!child.isElement()) {
				continue;
			}
			const c = (child as joint.dia.Element).getBBox();
			x1 = Math.min(x1, Math.floor((c.x - gs) / gs) * gs);
			y1 = Math.min(y1, Math.floor((c.y - gs - gs * 2) / gs) * gs);
			x2 = Math.max(x2, Math.ceil((c.x + c.width + gs) / gs) * gs);
			y2 = Math.max(y2, Math.ceil((c.y + c.height + gs) / gs) * gs);
		}

		if (x1 !== box.x || y1 !== box.y || x2 !== box.x + box.width || y2 !== box.y + box.height) {
			// Raw set: embedded cells must not follow the package while it grows.
			pkg.set({ position: { x: x1, y: y1 }, size: { width: x2 - x1, height: y2 - y1 } });
			grown.push(pkg);
		}
		parent = pkg.getParentCell();
	}
	return grown;
}

/**
 * Embeds `element` in the innermost package containing its center (or unembeds it when
 * there is none). Idempotent.
 */
export function updateEmbedding(graph: joint.dia.Graph, element: joint.dia.Element): void {
	const center = element.getBBox().center();

	const candidates = graph.getElements().filter((candidate) =>
		isPackage(candidate)
		&& candidate.id !== element.id
		&& !candidate.isEmbeddedIn(element, { deep: true })
		&& candidate.getBBox().containsPoint(center)
	);

	let target: joint.dia.Element | undefined;
	let targetArea = Infinity;
	for (const candidate of candidates) {
		const { width, height } = candidate.size();
		if (width * height < targetArea) {
			target = candidate;
			targetArea = width * height;
		}
	}

	const current = element.getParentCell();
	if (current?.id === target?.id) {
		return;
	}

	current?.unembed(element);
	if (target) {
		target.embed(element);
		element.toFront({ deep: true });
	}
}

/**
 * Nesting behaviour: when an element is dropped, it is embedded in the innermost
 * package containing its center (or unembedded if there is none), and its package
 * grows to contain it.
 */
export function installPackageEmbedding(paper: joint.dia.Paper, graph: joint.dia.Graph): void {
	graph.on('add', (cell: joint.dia.Cell) => {
		if (isPackage(cell)) {
			(cell as joint.dia.Element).toBack();
		}
	});

	paper.on('element:pointerup', (view: joint.dia.ElementView) => {
		updateEmbedding(graph, view.model);
		growParents(view.model);
	});

	// Resizing a child while a command is open (resize drag) keeps it inside its package.
	graph.on('change:size', (cell: joint.dia.Cell) => {
		if (cell.isElement() && cell.getParentCell() && isRecording()) {
			growParents(cell as joint.dia.Element);
		}
	});
}
