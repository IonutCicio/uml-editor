import { snapSize } from '$lib/utils';
import { diagramConfig } from '$lib';
import { get } from 'svelte/store';
import * as joint from '@joint/core';

const STYLE = get(diagramConfig).defaultStyle;
const FOLD = 16;

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** Note with a dog-eared corner; `text` is rendered escaped, newlines preserved. */
export const JointJSNote = joint.dia.Element.define(
	'custom.JointJSNote',
	{
		text: '',
		size: { width: 128, height: 64 },
		attrs: {
			body: {
				strokeWidth: STYLE.strokeWidth,
				stroke: STYLE.stroke,
				fill: STYLE.fill,
			},
			fold: {
				strokeWidth: STYLE.strokeWidth,
				stroke: STYLE.stroke,
				fill: STYLE.nameFill,
			},
			foreignObject: {
				x: 0,
				y: 0,
				width: 'calc(w)',
				height: 'calc(h)',
			},
		},
	},
	{
		markup: joint.util.svg`
			<path @selector="body"/>
			<path @selector="fold"/>
			<foreignObject @selector="foreignObject" pointer-events="none">
				<div xmlns="http://www.w3.org/1999/xhtml" @selector="content"></div>
			</foreignObject>
		`,

		initialize: function(this: any) {
			joint.dia.Element.prototype.initialize.apply(this, arguments as any);
			this.on('change:size change:text', this.update);
			this.update();
		},

		update: function(this: any) {
			const gs = get(diagramConfig).gridSize;
			const { fontSize, fontFamily } = get(diagramConfig);

			const width = Math.max(snapSize(this.size().width, gs * 2, Math.ceil), gs * 4);
			const height = Math.max(snapSize(this.size().height, gs * 2, Math.ceil), gs * 2);
			if (this.size().width !== width || this.size().height !== height) {
				this.resize(width, height);
			}

			const text = escapeHtml(String(this.get('text') ?? ''));
			const style = [
				'padding: 4px 8px',
				`padding-right: ${FOLD}px`,
				'box-sizing: border-box',
				'width: 100%',
				'height: 100%',
				'overflow: hidden',
				'white-space: pre-wrap',
				'overflow-wrap: anywhere',
				`font-size: ${fontSize}px`,
				`font-family: '${fontFamily}', monospace`,
				`color: ${STYLE.textColor}`,
			].join('; ');

			this.attr({
				body: { d: `M 0 0 H ${width - FOLD} L ${width} ${FOLD} V ${height} H 0 Z` },
				fold: { d: `M ${width - FOLD} 0 V ${FOLD} H ${width}` },
				content: { html: `<div style="${style}">${text}</div>` },
			});
		},
	}
);
