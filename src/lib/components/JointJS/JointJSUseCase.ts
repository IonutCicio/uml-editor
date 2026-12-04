import { snapSize, measureText } from '$lib/utils';
import { diagramConfig } from '$lib';
import { get } from 'svelte/store';
import * as joint from '@joint/core';

const STYLE = get(diagramConfig).defaultStyle;

export const JointJSUseCase = joint.dia.Element.define(
	'custom.JointJSUseCase',
	{
		name: 'Use case',
		size: { width: 128, height: 64 },
		attrs: {
			body: {
				refCx: '50%',
				refCy: '50%',
				refRx: '50%',
				refRy: '50%',
				stroke: STYLE.stroke,
				strokeWidth: STYLE.strokeWidth,
				fill: STYLE.fill,
			},
			label: {
				refX: '50%',
				refY: '50%',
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
			{ tagName: 'ellipse', selector: 'body' },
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
			const lines = name.split('\n');
			const textWidth = Math.max(...lines.map((line) => measureText(line).width));
			const textHeight = measureText(name).height;

			// text must fit in the ellipse inscribed rectangle (~70%)
			const width = snapSize(
				Math.max(this.size().width, textWidth / 0.7 + gs),
				gs * 2,
				Math.ceil
			);
			const height = snapSize(
				Math.max(this.size().height, textHeight / 0.7 + gs),
				gs * 2,
				Math.ceil
			);

			if (this.size().width !== width || this.size().height !== height) {
				this.resize(width, height);
			}

			this.attr('label/text', name);
		},
	}
);
