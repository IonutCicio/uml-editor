import { snapSize, measureText } from '$lib/utils';
import { diagramConfig } from '$lib';
import { get } from 'svelte/store';
import * as joint from '@joint/core';

const STYLE = get(diagramConfig).defaultStyle;

/**
 * Object (instance) of a class. `definition`: first line `obj: Class`,
 * each following line is a slot `attr = value`.
 */
export const JointJSObject = joint.dia.Element.define(
	'custom.JointJSObject',
	{
		definition: 'obj: Class',
		size: { width: 128, height: 64 },
		attrs: {
			body: {
				refWidth: '100%',
				refHeight: '100%',
				strokeWidth: STYLE.strokeWidth,
				stroke: STYLE.stroke,
				fill: STYLE.fill,
			},
			nameRect: {
				refWidth: '100%',
				fill: STYLE.nameFill,
				stroke: STYLE.stroke,
				strokeWidth: STYLE.strokeWidth,
			},
			name: {
				refX: '50%',
				textAnchor: 'middle',
				textVerticalAnchor: 'middle',
				fontSize: get(diagramConfig).fontSize,
				fontFamily: get(diagramConfig).fontFamily,
				fill: STYLE.textColor,
				style: 'text-decoration: underline; font-weight: 600',
			},
		},
	},
	{
		markup: [],

		initialize: function(this: any) {
			joint.dia.Element.prototype.initialize.apply(this, arguments as any);
			this.on('change:size change:definition', this.update);
			this.update();
		},

		update: function(this: any) {
			const gs = get(diagramConfig).gridSize;
			const lines: string[] = String(this.get('definition') ?? '').split('\n');
			const title = (lines[0] ?? '').trim();
			const slots = lines.slice(1).map((l) => l.trim()).filter((l) => l.length > 0);

			const markup: joint.dia.MarkupJSON = [
				{ tagName: 'rect', selector: 'body' },
				{ tagName: 'rect', selector: 'nameRect' },
				{ tagName: 'text', selector: 'name' },
			];
			const attrs: Record<string, any> = {};

			const headerHeight = snapSize(
				measureText(title || 'obj').height + gs,
				gs * 2,
				Math.ceil
			);

			let minWidth = measureText(title || 'obj: Class').width + gs;
			let currentY = headerHeight;

			attrs['name'] = { text: title, y: headerHeight / 2 };
			attrs['nameRect'] = { height: headerHeight };

			if (slots.length === 0) {
				currentY += gs * 2;
			}

			slots.forEach((slot, index) => {
				minWidth = Math.max(minWidth, measureText(slot).width + gs);
				markup.push({ tagName: 'text', selector: `slot-${index}` });
				attrs[`slot-${index}`] = {
					text: slot,
					x: gs / 2,
					y: currentY + gs,
					fontSize: get(diagramConfig).fontSize,
					fontFamily: get(diagramConfig).fontFamily,
					textVerticalAnchor: 'middle',
					fill: STYLE.textColor,
				};
				currentY += gs * 2;
			});

			const width = snapSize(Math.max(minWidth, this.size().width), gs * 2, Math.ceil);
			const height = snapSize(Math.max(currentY, this.size().height), gs * 2, Math.ceil);
			if (this.size().width !== width || this.size().height !== height) {
				this.resize(width, height);
			}

			this.set('markup', markup);
			this.attr(attrs);
		},
	}
);
