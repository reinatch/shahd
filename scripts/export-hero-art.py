# /// script
# requires-python = ">=3.10"
# dependencies = ["psd-tools", "pillow", "numpy", "scipy", "scikit-image"]
# ///
"""Cuts the hero painting's PSD into the files the home scene loads.

    uv run scripts/export-hero-art.py "../Characters layer.psd"

Writes public/hero/<group>/<layer>.webp (one tight cut-out per layer, grouped
by element), public/hero/composed/ (what the scene draws as one piece) and
src/data/heroArt.json (where every cut-out sits, and the traced hair strands).
Re-run it whenever the artist sends a new PSD with the same layer names.
"""
import json
import re
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from psd_tools import PSDImage
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.graph import MCP_Geometric

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/hero'
DATA = ROOT / 'src/data/heroArt.json'
PAD = 2  # transparent border, so a cut-out's edge never smears when the scene samples past it
OBJECTS = {'magic orb', 'key', 'paper boat', 'gold frame'}
SEG = 44  # must match SEG in src/scene/heroScene.ts


def layer_path(name: str) -> str:
	"""'hair 8' -> 'hair/hair-08', 'gras top' -> 'scenery/grass-top'."""
	n = name.strip().lower()
	hair = re.fullmatch(r'hair\s*(\d+)', n)
	if hair:
		return f'hair/hair-{int(hair.group(1)):02d}'
	slug = re.sub(r'[^a-z0-9]+', '-', n).strip('-').replace('gras-', 'grass-')
	if n in OBJECTS:
		return f'objects/{slug}'
	if n.startswith('hair'):
		return f'hair/{slug}'
	if n.startswith('eye'):
		return f'eyes/{slug}'
	if n.startswith('face'):
		return 'face/face'
	if n.startswith('body'):
		return 'body/body'
	return f'scenery/{slug}'


def catmull(p0, p1, p2, p3, t):
	return .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


def ribbon_mask(pts, size):
	"""The area the scene's ribbon covers at rest (same resampling as heroScene.ts)."""
	c = np.array(pts, float)
	rest = []
	for i in range(SEG + 1):
		f = i / SEG * (len(c) - 1)
		k = min(int(f), len(c) - 2)
		rest.append(catmull(c[max(k - 1, 0)], c[k], c[k + 1], c[min(k + 2, len(c) - 1)], f - k))
	rest = np.array(rest)
	img = Image.new('L', (size, size), 0)
	draw = ImageDraw.Draw(img)
	edges = []
	for i in range(SEG + 1):
		t = rest[min(i + 1, SEG), :2] - rest[max(i - 1, 0), :2]
		t /= np.hypot(*t) or 1
		n = np.array([-t[1], t[0]]) * rest[i, 2]
		edges.append((rest[i, :2] - n, rest[i, :2] + n))
	for (a0, a1), (b0, b1) in zip(edges, edges[1:]):
		draw.polygon([tuple(a0), tuple(a1), tuple(b1), tuple(b0)], fill=255)
	return np.asarray(img) > 0


def trace(alpha: np.ndarray, head: np.ndarray):
	"""Centre line of one strand, root (nearest the head) to tip: [[x, y, half-width], ...]."""
	size = alpha.shape[0]
	q = 4  # trace on a quarter-size mask: fast, and it joins loose hairs into one shape
	small = (alpha > 30).reshape(size // q, q, size // q, q).max((1, 3))
	small = ndimage.binary_closing(ndimage.binary_dilation(small, iterations=2), iterations=3)
	labels, count = ndimage.label(small)
	small = labels == (1 + np.argmax(ndimage.sum(small, labels, range(1, count + 1))))
	small = ndimage.binary_fill_holes(small)
	depth = ndimage.distance_transform_edt(small)

	def farthest(start):
		cost, _ = MCP_Geometric(np.where(small, 1., -1.)).find_costs([start])
		cost[~np.isfinite(cost)] = -1
		return tuple(np.unravel_index(np.argmax(cost), cost.shape))

	a = farthest(tuple(np.argwhere(small)[0]))
	b = farthest(a)
	# Cheapest path between the two ends, where the middle of the strand is cheap.
	mcp = MCP_Geometric(np.where(small, 1 / (depth + .5) ** 2, -1.))
	mcp.find_costs([a], [b])
	path = np.array(mcp.traceback(b), float)[:, ::-1] * q + q / 2  # (x, y) in painting pixels
	if np.hypot(*(path[0] - head)) > np.hypot(*(path[-1] - head)):
		path = path[::-1]
	path = ndimage.gaussian_filter1d(path, 10, axis=0, mode='nearest')

	# Even samples along the line, then how wide the strand is at each.
	seg = np.hypot(*np.diff(path, axis=0).T)
	run = np.concatenate([[0], np.cumsum(seg)])
	length = run[-1]
	dense = np.stack([np.interp(np.arange(0, length, 4), run, path[:, k]) for k in (0, 1)], 1)
	ys, xs = np.nonzero(alpha[::2, ::2] > 24)
	pix = np.stack([xs, ys], 1) * 2.
	dist, near = cKDTree(dense).query(pix)
	width = np.zeros(len(dense))
	np.maximum.at(width, near, dist)

	# Hair that runs past either end of the line: move the end out to cover it.
	def overhang(end, toward):
		t = dense[end] - dense[toward]
		t /= np.hypot(*t)
		mine = pix[near == end]
		return t, (max(((mine - dense[end]) @ t).max(), 0) if len(mine) else 0)

	n = int(np.clip(round(length / 150) + 2, 6, 14))
	at = np.linspace(0, len(dense) - 1, n)
	gap = at[1] - at[0]
	pts = []
	for i, f in enumerate(at):
		lo, hi = int(max(f - gap, 0)), int(min(f + gap, len(dense) - 1)) + 1
		x, y = dense[int(round(f))]
		# The scene fades the outer 15% of a ribbon, so the paint has to sit inside 85% of it.
		pts.append([x, y, min(width[lo:hi].max() / .85 + 4, 320)])
	for end, toward in ((0, 3), (len(dense) - 1, len(dense) - 4)):
		t, extra = overhang(end, toward)
		p = pts[0 if end == 0 else -1]
		p[0] += t[0] * (extra + 8)
		p[1] += t[1] * (extra + 8)
	return [[round(v, 1) for v in p] for p in pts]


def main(psd_path: str):
	psd = PSDImage.open(psd_path)
	size = psd.width
	assert psd.width == psd.height, 'the scene expects a square painting'
	names = [layer.name.strip() for layer in psd]
	assert len(set(names)) == len(names), f'duplicate layer names: {names}'

	full: dict[str, Image.Image] = {}  # each layer on the whole canvas, bottom layer first
	for layer in psd:
		assert not layer.is_group(), f'"{layer.name}": groups are not handled, flatten the group'
		assert layer.blend_mode.name == 'NORMAL' and layer.opacity == 255, f'"{layer.name}": only normal, 100% layers are handled'
		canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
		canvas.paste(layer.topil().convert('RGBA'), layer.offset)
		full[layer.name.strip()] = canvas
	for needed in ('eyes white', 'eye balls', 'face', 'eyes and eyebrows', 'hair base', *OBJECTS):
		assert needed in full, f'layer "{needed}" is missing from the PSD'

	# The background is one flat colour: the page paints it, no image needed.
	bottom = names[0]
	assert 'background' in bottom.lower(), f'bottom layer should be the background, got "{bottom}"'
	bg = np.asarray(full[bottom].convert('RGB'), float)
	assert bg.std((0, 1)).max() < 6, 'the background is no longer a flat colour; export it as an image instead'
	bg_colour = tuple(int(round(v)) for v in bg.mean((0, 1)))

	if OUT.exists():
		shutil.rmtree(OUT)
	layers: dict[str, list[int]] = {}

	def save(image: Image.Image, path: str, pad=PAD):
		x0, y0, x1, y1 = image.getchannel('A').getbbox()
		box = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
		target = OUT / f'{path}.webp'
		target.parent.mkdir(parents=True, exist_ok=True)
		image.crop((box[0], box[1], box[0] + box[2], box[1] + box[3])).save(target, 'WEBP', quality=90, method=6)
		layers[path] = box

	for name in names[1:]:
		save(full[name], layer_path(name))

	# Eyes. The whites are only painted where they show in the painted pose, so fill
	# each eye opening with their colour: the eyeballs can then move without a gap.
	eye_index = names.index('eye balls')
	over_eyes = Image.new('RGBA', (size, size), (0, 0, 0, 0))
	for name in names[eye_index + 1:]:
		if layer_path(name).split('/')[0] in ('face', 'eyes', 'body') or name == 'hair base':
			over_eyes.alpha_composite(full[name])
	balls = np.asarray(full['eye balls'].getchannel('A')) > 128
	holes, _ = ndimage.label(np.asarray(over_eyes.getchannel('A')) < 128)
	# The two openings are the gaps that show the most eyeball; lash gaps show a few pixels.
	shown = np.bincount(holes[balls], minlength=3)
	shown[0] = 0
	eye_ids = [int(i) for i in np.argsort(shown)[-2:]]
	assert shown[eye_ids].min() > 100, 'expected two eye openings in front of the eyeballs'
	opening = ndimage.binary_dilation(np.isin(holes, eye_ids), iterations=3)
	whites = np.asarray(full['eyes white'])
	white = tuple(int(v) for v in whites[whites[..., 3] > 200][:, :3].mean(0))
	fill = Image.new('RGBA', (size, size), (0, 0, 0, 0))
	fill.paste(Image.new('RGBA', (size, size), (*white, 255)), mask=Image.fromarray((opening * 255).astype('uint8')))
	eyes = []
	for i in sorted(eye_ids, key=lambda i: np.nonzero(holes == i)[1].mean()):
		ys, xs = np.nonzero(holes == i)
		eyes.append([round(float(v), 1) for v in ((xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, (np.ptp(xs) + 1) / 2, (np.ptp(ys) + 1) / 2)])
	# What sits in front of the eyeballs, solid everywhere but the two openings.
	front = np.asarray(over_eyes).copy()
	front[..., 3] = np.where(opening, front[..., 3], 255)
	x0, y0, x1, y1 = Image.fromarray(opening).getbbox()
	m = 10
	eye_box = [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m]
	(OUT / 'composed').mkdir(parents=True)
	Image.fromarray(front).crop((eye_box[0], eye_box[1], eye_box[0] + eye_box[2], eye_box[1] + eye_box[3])).save(OUT / 'composed/eye-front.webp', 'WEBP', lossless=True)
	layers['composed/eye-front'] = eye_box

	# The still part of the painting (no moving strands, objects or eyeballs), and
	# the whole painting as one picture for when the scene cannot run.
	strand_names = [n for n in names if layer_path(n).startswith('hair/hair-') and n != 'hair base']
	base = Image.new('RGBA', (size, size), (0, 0, 0, 0))
	whole = full[bottom].copy()
	# The body breathes on its own, behind what is painted over it (hair base, grass).
	body = next(n for n in names if layer_path(n) == 'body/body')
	over_body = Image.new('RGBA', (size, size), (0, 0, 0, 0))
	for name in names[1:]:
		if name == 'eyes white':
			base.alpha_composite(fill)
			whole.alpha_composite(fill)
		if name not in OBJECTS:
			whole.alpha_composite(full[name])
		still = name not in OBJECTS and name not in strand_names
		if still and name not in ('eye balls', body):
			base.alpha_composite(full[name])
		if still and names.index(name) > names.index(body):
			over_body.alpha_composite(full[name])
	base.save(OUT / 'composed/base.webp', 'WEBP', quality=90, method=6)
	# One image, two halves: the body on top, what covers it underneath, both cut to the same box.
	x0, y0, x1, y1 = full[body].getchannel('A').getbbox()
	m = 8  # room for the body to rise
	body_box = [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m]
	crop = (body_box[0], body_box[1], body_box[0] + body_box[2], body_box[1] + body_box[3])
	halves = Image.new('RGBA', (body_box[2], body_box[3] * 2), (0, 0, 0, 0))
	halves.paste(full[body].crop(crop), (0, 0))
	halves.paste(over_body.crop(crop), (0, body_box[3]))
	halves.save(OUT / 'composed/body-layers.webp', 'WEBP', quality=92, method=6)
	layers['composed/body-layers'] = body_box
	whole.convert('RGB').save(OUT / 'composed/fallback.jpg', quality=84, optimize=True, progressive=True)

	# Hair strands, in the order they are painted. Those above the objects pass in front of them.
	head_box = full['face'].getchannel('A').getbbox()
	head = np.array([(head_box[0] + head_box[2]) / 2, head_box[1]])
	top_object = max(names.index(n) for n in OBJECTS)
	strands = []
	for name in strand_names:
		alpha = np.asarray(full[name].getchannel('A'))
		pts = trace(alpha, head)
		covered = alpha[ribbon_mask(pts, size)].sum() / alpha.sum()
		print(f'{layer_path(name)}: {len(pts)} points, ribbon covers {covered:.1%} of the paint')
		assert covered > .97, f'"{name}": the traced ribbon misses too much of the strand'
		strands.append({'layer': layer_path(name), 'front': names.index(name) > top_object, 'pts': pts})

	text = json.dumps({
		'size': size,
		'background': '#%02x%02x%02x' % bg_colour,
		'eyes': eyes,
		'layers': layers,
		'strands': strands,
	}, indent='\t')
	# one line per list of numbers
	DATA.write_text(re.sub(r'\[\s+([-\d.,\s]+?)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m.group(1)) + ']', text) + '\n')
	print(f'background {"#%02x%02x%02x" % bg_colour}, eyes {eyes}')
	print(f'wrote {len(layers)} cut-outs to {OUT.relative_to(ROOT)} and {DATA.relative_to(ROOT)}')


if __name__ == '__main__':
	main(sys.argv[1] if len(sys.argv) > 1 else str(ROOT.parent / 'Characters layer.psd'))
