// Color helpers (parsing, contrast) used by the style panel and the color picker.

export type RGB = [number, number, number];

const NAMED_COLORS: Record<string, RGB> = {
	white: [255, 255, 255],
	black: [0, 0, 0],
	red: [255, 0, 0],
	green: [0, 128, 0],
	blue: [0, 0, 255],
	gray: [128, 128, 128],
	grey: [128, 128, 128],
	yellow: [255, 255, 0],
	orange: [255, 165, 0],
	purple: [128, 0, 128],
	transparent: [255, 255, 255],
	none: [255, 255, 255],
};

/** Parses hex (#rgb, #rrggbb), hsl(), rgb() and a few named colors. Returns undefined if unknown. */
export function parseColor(input: unknown): RGB | undefined {
	if (typeof input !== "string") {
		return undefined;
	}
	const value = input.trim().toLowerCase();

	if (value in NAMED_COLORS) {
		return NAMED_COLORS[value];
	}

	let match = /^#([a-f\d]{3})$/.exec(value);
	if (match) {
		return [...match[1]].map((c) => parseInt(c + c, 16)) as RGB;
	}

	match = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})(?:[a-f\d]{2})?$/.exec(value);
	if (match) {
		return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
	}

	match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(value);
	if (match) {
		return [Number(match[1]), Number(match[2]), Number(match[3])];
	}

	match = /^hsla?\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%/.exec(value);
	if (match) {
		const h = Number(match[1]);
		const s = Number(match[2]) / 100;
		const l = Number(match[3]) / 100;
		const a = s * Math.min(l, 1 - l);
		const f = (n: number): number => {
			const k = (n + h / 30) % 12;
			return Math.round(255 * (l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)));
		};
		return [f(0), f(8), f(4)];
	}

	return undefined;
}

function luminance([r, g, b]: RGB): number {
	const channel = (c: number): number => {
		const v = c / 255;
		return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio (1..21) between two colors, or undefined if either can't be parsed. */
export function contrastRatio(a: string, b: string): number | undefined {
	const ca = parseColor(a);
	const cb = parseColor(b);
	if (!ca || !cb) {
		return undefined;
	}
	const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

/** Normalizes a color to a comparable lowercase hex string (falls back to the lowercased input). */
export function normalizeColor(input: unknown): string {
	const rgb = parseColor(input);
	if (!rgb) {
		return typeof input === "string" ? input.trim().toLowerCase() : "";
	}
	return "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
}
