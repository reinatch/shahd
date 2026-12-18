/**
 * Home scene data: the painting, the navigation objects held in the hair, and
 * the hair strands. The painting is cut into one image per layer; the still
 * layers are drawn as one piece and each strand bends toward the pointer.
 *
 * Positions come from heroArt.json, which scripts/export-hero-art.py writes
 * from the artist's PSD. Do not edit that file by hand: re-run the script.
 */
import art from './heroArt.json';

type Layer = keyof typeof art.layers;
type Box = [number, number, number, number];
const S = art.size;
/** A cut-out and where it sits, as fractions of the painting. */
const cut = (layer: string) => {
	const [x, y, w, h] = art.layers[layer as Layer];
	return { src: `hero/${layer}.webp`, box: [x / S, y / S, w / S, h / S] as Box };
};
const centred = (layer: Layer) => { const { src, box: [x, y, w, h] } = cut(layer); return { src, x: x + w / 2, y: y + h / 2, w }; };

/** The whole painting as one picture, shown when the scene cannot run. */
export const HERO_IMAGE = { src: 'hero/composed/fallback.jpg', width: S, height: S };
/** The painting's flat background colour: the page paints it, not an image. */
export const HERO_BACKGROUND = art.background;
/** The still layers as one piece: no moving strands, objects or eyeballs. */
export const HERO_BASE = 'hero/composed/base.webp';

/** Eyeballs, what covers them, and each eye opening as [centre x, centre y, half width, half height]. */
export const heroEyes = {
	balls: cut('eyes/eye-balls'),
	front: cut('composed/eye-front'),
	openings: art.eyes.map((eye) => eye.map((v) => v / S)),
};

/** Her body and, in the same image underneath it, what is painted over the body. */
export const heroBody = cut('composed/body-layers');

export interface HeroObject {
	id: string;
	label: string;
	/** Site path, without the base prefix. */
	path: string;
	src: string;
	/** Centre and width on wide screens, in painting coordinates (0..1). */
	x: number;
	y: number;
	w: number;
	rot: number;
	/** Centre on narrow screens, as a fraction of the visible width / painting height. */
	mx: number;
	my: number;
	/** true = the hair passes in front of this object. */
	tucked: boolean;
}

export const heroObjects: HeroObject[] = [
	{ id: 'paintings', label: 'Paintings', path: 'paintings/', ...centred('objects/gold-frame'), rot: 0, mx: .25, my: .33, tucked: true },
	{ id: 'graphics', label: 'Graphics & Digital Art', path: 'graphics/', ...centred('objects/paper-boat'), rot: 0, mx: .60, my: .19, tucked: true },
	{ id: 'animation', label: 'Animation', path: 'animation/', ...centred('objects/key'), rot: 0, mx: .80, my: .40, tucked: true },
	{ id: 'film', label: 'Film & Art Direction', path: 'film/', ...centred('objects/magic-orb'), rot: 0, mx: .28, my: .60, tucked: true },
];

export interface HeroStrand {
	/** Name shown in the tuning panel. */
	label: string;
	/** Centre line from root to tip: [x, y, half-width] in painting pixels. */
	pts: [number, number, number][];
	/** The strand's cut-out. */
	src: string;
	/** Where the cut-out sits in the painting (x, y, width, height as fractions). */
	box: Box;
	/** true = painted above the objects, so it passes in front of the tucked ones. */
	front: boolean;
}

/** In the order they are painted, back to front. */
export const heroStrands: HeroStrand[] = art.strands.map((strand) => ({
	label: strand.layer.replace('hair/hair-', 'Strand '),
	pts: strand.pts as [number, number, number][],
	front: strand.front,
	...cut(strand.layer),
}));
