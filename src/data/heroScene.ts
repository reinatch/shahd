/**
 * Home scene data: the painting, the navigation objects held in the hair, and
 * the hair strands. Each strand is a cut-out image the size of the painting,
 * drawn over the untouched painting and bent toward the pointer.
 *
 * All coordinates are in the painting's own space. Objects use 0..1 (y down);
 * strands use image pixels so they can be traced directly over the artwork.
 * This is placeholder art (the prototype's hero image); the tracing tells the
 * scene where each cut-out bends.
 */

export const HERO_IMAGE = { src: 'hero/hero.jpg', width: 1672, height: 941 };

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
	{ id: 'paintings', label: 'Paintings', path: 'paintings/', src: 'hero/frame.png', x: .33, y: .36, w: .115, rot: 1.29, mx: .25, my: .33, tucked: true },
	{ id: 'graphics', label: 'Graphics & Digital Art', path: 'graphics/', src: 'hero/boat.png', x: .47, y: .19, w: .12, rot: 0, mx: .60, my: .19, tucked: false },
	{ id: 'animation', label: 'Animation', path: 'animation/', src: 'hero/key.png', x: .715, y: .23, w: .10, rot: 0, mx: .80, my: .40, tucked: true },
	{ id: 'film', label: 'Film & Art Direction', path: 'film/', src: 'hero/orb.png', x: .25, y: .70, w: .105, rot: 0, mx: .28, my: .60, tucked: false },
];

export interface HeroStrand {
	/** Centre line from root to tip: [x, y, half-width] in image pixels. */
	pts: [number, number, number][];
	/** The strand's cut-out, a transparent image registered to the painting. */
	src: string;
}

export const heroStrands: HeroStrand[] = [
	// 1 — long low strand, head to the left edge
	{ pts: [[1274, 702, 70], [1054, 692, 100], [884, 647, 105], [704, 592, 115], [554, 522, 120], [404, 522, 75], [254, 542, 50], [104, 542, 42], [0, 537, 36], [-60, 525, 34]], src: 'hero/strands/strand-1.png' },
	// 2 — middle strand, head to the top-left
	{ pts: [[1324, 572, 70], [1204, 462, 110], [1084, 352, 130], [904, 222, 85], [754, 190, 58], [634, 167, 50], [529, 107, 45], [464, 2, 58], [444, -60, 55]], src: 'hero/strands/strand-2.png' },
	// 3 — strand rising to the top centre
	{ pts: [[1469, 552, 35], [1434, 457, 45], [1304, 392, 50], [1204, 367, 52], [1099, 317, 57], [1059, 237, 60], [1099, 157, 52], [1084, 92, 62], [1024, 42, 95], [994, -3, 120], [960, -60, 125]], src: 'hero/strands/strand-3.png' },
	// 4 — right strand, up and off the right edge
	{ pts: [[1539, 692, 45], [1544, 582, 50], [1514, 492, 45], [1464, 402, 42], [1432, 320, 52], [1440, 240, 70], [1500, 160, 90], [1580, 125, 100], [1660, 100, 105], [1730, 78, 105]], src: 'hero/strands/strand-4.png' },
];
