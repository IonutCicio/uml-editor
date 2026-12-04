import { snapSize, measureText } from '$lib/utils';
import { diagramConfig } from '$lib';
import { get } from 'svelte/store';
import * as joint from '@joint/core';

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
 * Nesting behaviour: when an element is dropped, it is embedded in the innermost
 * package containing its center (or unembedded if there is none).
 */
export function installPackageEmbedding(paper: joint.dia.Paper, graph: joint.dia.Graph): void {
	graph.on('add', (cell: joint.dia.Cell) => {
		if (isPackage(cell)) {
			(cell as joint.dia.Element).toBack();
		}
	});

	paper.on('element:pointerup', (view: joint.dia.ElementView) => {
		const element = view.model;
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
	});
}
