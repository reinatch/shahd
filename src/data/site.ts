import content from '../content/site.json';

/**
 * Everything the pages show comes from src/content/site.json. Edit that file
 * to change text, projects or images; image keys refer to files in public/media.
 */

export interface Project {
	title: string;
	year: string;
	role: string;
	desc: string;
	images: string[];
	/** YouTube video id, if the project has a film to watch. */
	video?: string;
	link?: string;
	ratio?: string;
	duration?: string;
	kind?: string;
	span?: number;
}

export type PageId = 'home' | 'paintings' | 'film' | 'graphics' | 'animation' | 'about' | 'contact' | 'shop';

export const site = content;
export const pages = content.pages as { id: PageId; name: string; path: string; bg: string; fg: string; accent?: string; sub?: boolean }[];
export const base = import.meta.env.BASE_URL;

export const page = (id: PageId) => pages.find((entry) => entry.id === id)!;
export const href = (path: string) => `${base}${path}`;

const files = content.media as Record<string, string>;
/** URL of an image by its key, or null when the artwork has not been supplied yet. */
export const media = (key: string) => (files[key] ? `${base}media/${files[key]}` : null);

/** A project with its image keys resolved to URLs, ready to hand to the browser. */
export const forModal = (project: Project) => ({
	title: project.title,
	year: project.year,
	role: project.role,
	desc: project.desc,
	images: project.images.map(media).filter((url): url is string => url !== null),
	video: project.video ?? '',
	link: project.link ?? '',
});

const luminance = (rgb: number[]) => {
	const [r, g, b] = rgb.map((v) => (v / 255 <= .03928 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4));
	return .2126 * r + .7152 * g + .0722 * b;
};
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * The quietest version of a page's text colour that is still readable at small
 * sizes (4.5:1 against the background), used for captions and secondary text.
 */
export function mutedColour(fg: string, bg: string) {
	const text = rgbOf(fg), back = rgbOf(bg);
	for (let share = .72; share < 1; share += .04) {
		const mixed = text.map((v, i) => Math.round(v * share + back[i] * (1 - share)));
		const [hi, lo] = [luminance(mixed), luminance(back)].sort((a, b) => b - a);
		if ((hi + .05) / (lo + .05) >= 4.5) return `rgb(${mixed.join(' ')})`;
	}
	return fg;
}
