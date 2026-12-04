import { snapSize, measureText } from '$lib/utils';
import { diagramConfig } from '$lib';
import { get } from 'svelte/store';
import * as joint from '@joint/core';

const STYLE = get(diagramConfig).defaultStyle;

const LINE = {
	stroke: STYLE.stroke,
	strokeWidth: STYLE.strokeWidth,
	fill: 'none',
};

export const JointJSActor = joint.dia.Element.define(
	'custom.JointJSActor',
	{
		name: 'Actor',
		size: { width: 64, height: 112 },
		attrs: {
			head: { ...LINE, fill: STYLE.fill },
			torso: { ...LINE },
			arms: { ...LINE },
			legs: { ...LINE },
			label: {
				textAnchor: 'middle',
				textVerticalAnchor: 'middle',
				fontSize: get(diagramConfig).fontSize,
				fontFamily: get(diagramConfig).fontFamily,
				fill: STYLE.textColor,
			},
		},
	},
	{
		markup: [
			{ tagName: 'circle', selector: 'head' },
			{ tagName: 'path', selector: 'torso' },
			{ tagName: 'path', selector: 'arms' },
			{ tagName: 'path', selector: 'legs' },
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
			const width = snapSize(
				Math.max(64, measureText(name).width + gs),
				gs * 2,
				Math.ceil
			);
			const height = 112;

			if (this.size().width !== width || this.size().height !== height) {
				this.resize(width, height);
			}

			const cx = width / 2;
			this.attr({
				head: { cx, cy: 14, r: 12 },
				torso: { d: `M ${cx} 26 V 58` },
				arms: { d: `M ${cx - 20} 38 H ${cx + 20}` },
				legs: { d: `M ${cx - 18} 82 L ${cx} 58 L ${cx + 18} 82` },
				label: { text: name, x: cx, y: 98 },
			});
		},
	}
);
