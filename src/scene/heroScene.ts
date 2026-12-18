import type { HeroObject, HeroStrand } from '../data/heroScene';

/**
 * Home scene renderer. Framework-free WebGL so the painting is shown unlit and
 * colour-accurate: one full-screen pass for the still layers (with breathing,
 * blinking and eyes that follow the pointer), then each hair strand's cut-out
 * as a ribbon that bends toward the pointer. The navigation objects sit between
 * the back and front strands, or on top. The canvas is transparent where
 * nothing is painted: the page's background colour is the painting's.
 */

/** A cut-out image and where it sits in the painting (x, y, width, height as fractions). */
interface Cut { src: string; box: number[] }

export interface HeroSceneSettings {
	/** FK: how strongly each strand leans toward the pointer's side (1 = default). */
	follow: number;
	/** IK: how strongly the part of a strand near the pointer reaches for it. */
	reach: number;
	/** Strength of the slow drift when nothing is touching the scene. */
	idle: number;
	/** 'paint' bends the painted pixels; 'generated' draws the strands in code. */
	hair: 'paint' | 'generated';
	/** Per object: true = hair passes in front of it. */
	tucked: boolean[];
	/** Draw the outline of each cut strand over the painting (dev only). */
	outline: boolean;
	/** Per strand: false = it holds its painted pose. */
	moving: boolean[];
}

export interface HeroSceneOptions {
	stage: HTMLElement;
	canvas: HTMLCanvasElement;
	/** One positioned link per object, in the same order. */
	hotspots: HTMLElement[];
	base: string;
	/** Painting size in pixels, and the still layers as one image. */
	image: { src: string; width: number; height: number };
	eyes: { balls: Cut; front: Cut; openings: number[][] };
	/** The body and what covers it, stacked in one image; box is where one half sits. */
	body: Cut;
	objects: HeroObject[];
	strands: HeroStrand[];
	settings: HeroSceneSettings;
}

const SEG = 44;
const MAX_OBJECTS = 4;
/** Texture slots: 0 is the painting, 1-4 the objects, 5 is shared by the strands and the body, 6-7 the eyes. */
const STRAND_UNIT = 5, BALLS_UNIT = 6, EYE_FRONT_UNIT = 7;

const BASE_VERT = `attribute vec2 a;varying vec2 uv;void main(){uv=(a+1.)*.5;gl_Position=vec4(a,0.,1.);}`;

const BASE_FRAG = `precision highp float;
varying vec2 uv;
uniform sampler2D uHero,uO0,uO1,uO2,uO3,uBalls,uFront,uBody;
uniform vec2 uScale,uOffset,uMouse,uLook;
uniform vec4 uBallBox,uFrontBox,uBodyBox,uEyeL,uEyeR; // boxes: x, y, w, h; eyes: centre x, y, half w, half h
uniform float uTime,uBlink,uAspect,uObjOnly;
uniform vec4 uObj[4];   // x, y, width, rotation
uniform vec3 uObjB[4];  // image aspect, tucked flag, float phase
uniform float uOn[4];

// Only her body breathes: shoulders rise, arms stay on the ground. uBody holds two halves,
// the body layer on top and what is painted over it (hair base, grass) underneath; the
// still painting in col has no body, so it is slid in between the two.
vec4 body(vec4 col,vec2 p){
  vec2 f=(p-uBodyBox.xy)/uBodyBox.zw;
  if(f.x<0.||f.x>1.||f.y<0.||f.y>1.)return col;
  float lift=(sin(uTime*1.08)*.5+.5)*.0018*smoothstep(.65,.1,f.y);
  vec4 b=texture2D(uBody,vec2(f.x,clamp(f.y+lift/uBodyBox.w,.004,.996)*.5));
  vec4 over=texture2D(uBody,vec2(f.x,.5+clamp(f.y,.004,.996)*.5));
  return col*(1.-b.a)+over*b.a+b*(1.-over.a);
}
// Everything here is masked to the two eye openings: the gaps in what is painted over the eyeballs.
vec4 eyes(vec4 col,vec2 p){
  vec2 f=(p-uFrontBox.xy)/uFrontBox.zw;
  if(f.x<0.||f.x>1.||f.y<0.||f.y>1.)return col;
  float hole=1.-texture2D(uFront,f).a;
  vec2 b=(p-uLook-uBallBox.xy)/uBallBox.zw;
  vec4 ball=(b.x<0.||b.x>1.||b.y<0.||b.y>1.)?vec4(0.):texture2D(uBalls,b);
  col.rgb=col.rgb*(1.-ball.a*hole)+ball.rgb*hole;
  // the lid: skin coming down over the opening, with a lash line on its edge
  vec4 E=p.x<(uEyeL.x+uEyeR.x)*.5?uEyeL:uEyeR;
  float ey=(p.y-E.y)/E.w, edge=mix(-1.5,1.4,uBlink);
  float lid=hole*(1.-smoothstep(edge-.3,edge,ey))*step(.02,uBlink);
  vec3 skin=texture2D(uHero,E.xy+vec2(0.,E.w*4.)).rgb;
  col.rgb=mix(col.rgb,skin*.97,lid);
  float lash=hole*smoothstep(.4,0.,abs(ey-edge))*smoothstep(.05,.5,uBlink);
  col.rgb=mix(col.rgb,vec3(.09,.04,.06),lash*.9);
  return col;
}
vec4 obj(sampler2D t,vec4 o,vec3 b,vec2 p){
  vec2 c=o.xy+vec2(0.,sin(uTime*.9+b.z)*.008)+(uMouse-vec2(.5))*.012*(1.-b.y);
  vec2 l=p-c; l.x*=uAspect;
  float s=sin(o.w),k=cos(o.w); l=vec2(k*l.x+s*l.y,-s*l.x+k*l.y);
  float W=o.z*uAspect, H=W/b.x;
  vec2 t2=l/vec2(W,H)+.5;
  if(t2.x<0.||t2.x>1.||t2.y<0.||t2.y>1.)return vec4(0.);
  return texture2D(t,t2);
}
vec4 over(vec4 acc,vec4 o,float on){float a=o.a*on;return acc*(1.-a)+vec4(o.rgb*a,a);}
void main(){
  vec2 p=vec2(uv.x,1.-uv.y)*uScale+uOffset;
  if(uObjOnly>.5){
    vec4 acc=vec4(0.);
    acc=over(acc,obj(uO0,uObj[0],uObjB[0],p),uOn[0]);
    acc=over(acc,obj(uO1,uObj[1],uObjB[1],p),uOn[1]);
    acc=over(acc,obj(uO2,uObj[2],uObjB[2],p),uOn[2]);
    acc=over(acc,obj(uO3,uObj[3],uObjB[3],p),uOn[3]);
    gl_FragColor=acc; return;
  }
  gl_FragColor=body(eyes(texture2D(uHero,p),p),p);
}`;

const RIBBON_VERT = `attribute vec2 aPos;attribute vec2 aUV;attribute vec2 aST;
uniform vec2 uScale,uOffset,uSize;varying vec2 vUV;varying vec2 vST;
void main(){vUV=aUV;vST=aST;vec2 q=(aPos/uSize-uOffset)/uScale;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);}`;

const RIBBON_FRAG = `precision highp float;
varying vec2 vUV;varying vec2 vST;
uniform sampler2D uStrand;uniform float uKind,uSeed;uniform vec4 uCrop;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
void main(){
  float s=vST.x,v=vST.y;
  float ramp=smoothstep(0.,.28,s);          // generated hair starts away from the root
  if(uKind<1.5){                             // 1: the cut strand's own pixels on the bent ribbon
    // the image is premultiplied; fade the ribbon's sides
    gl_FragColor=texture2D(uStrand,(vUV-uCrop.xy)/uCrop.zw)*(1.-smoothstep(.85,1.,abs(v)));
  }else if(uKind>2.5){                       // 3: outline of the cut, for tuning
    float line=max(smoothstep(.90,.96,abs(v)),smoothstep(.06,0.,abs(v))*.6);
    line=max(line,smoothstep(.012,0.,s)+smoothstep(.988,1.,s));
    vec3 c=mix(vec3(.2,1.,.5),vec3(1.,.85,.2),step(.5,fract(uSeed*.73)));
    gl_FragColor=vec4(c*line,line);
  }else{                                     // 2: hair drawn by code
    float vv=v*.5+.5;
    float lanes=vv*26.+uSeed*10.+sin(s*5.+uSeed)*.6;
    float tone=n1(vv*3.2+uSeed*7.+s*.7);
    vec3 c=mix(vec3(.97,.83,.70),vec3(.90,.55,.52),smoothstep(.35,.7,tone));
    c=mix(c,vec3(.52,.67,.61),smoothstep(.55,.8,n1(vv*2.1+uSeed*3.+s*.5+4.)));
    c*=.80+.25*n1(lanes*2.3);
    float gap=smoothstep(.18,.34,n1(lanes*4.1+3.));
    float edge=1.-smoothstep(.55,1.,abs(v)+(n1(lanes*3.)-.5)*.4);
    float tip=1.-smoothstep(.8,1.,s+(n1(lanes*1.7)-.5)*.25);
    float a=edge*gap*tip*ramp;
    gl_FragColor=vec4(c*a,a);
  }
}`;

interface Strand {
	rest: number[][];
	hw: number[];
	ang: number[];
	len: number[];
	data: Float32Array;
	buf: WebGLBuffer;
	/** The strand's cut-out image, once loaded. */
	tex: WebGLTexture | null;
	box: number[];
	front: boolean;
	bend: number;
	vel: number;
	/** Per-joint angle offsets from the IK reach, eased over time. */
	ik: Float32Array;
	seed: number;
}

function catmull(p0: number[], p1: number[], p2: number[], p3: number[], t: number) {
	return p1.map((_, k) => .5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t
		+ (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
		+ (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
}

/** Triangle-strip ribbon: [x, y, u, v, s, side] per vertex. */
function ribbonVerts(pts: number[][], hw: number[], grow: number) {
	const out = new Float32Array((SEG + 1) * 12);
	for (let i = 0; i <= SEG; i++) {
		const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, SEG)];
		let tx = b[0] - a[0], ty = b[1] - a[1];
		const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
		for (let side = 0; side < 2; side++) {
			const sg = side ? 1 : -1, w = hw[i] * grow, o = (i * 2 + side) * 6;
			out[o] = pts[i][0] - ty * w * sg;
			out[o + 1] = pts[i][1] + tx * w * sg;
			out[o + 4] = i / SEG;
			out[o + 5] = sg;
		}
	}
	return out;
}

function loadImage(src: string) {
	return new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error(`Could not load ${src}`));
		img.src = src;
	});
}

/** Starts the scene. Returns a handle to update settings or tear it down; null if WebGL is unavailable. */
export function mountHeroScene(options: HeroSceneOptions) {
	const { stage, canvas, hotspots, image, eyes, body, base } = options;
	const objects = options.objects.slice(0, MAX_OBJECTS);
	let settings = options.settings;
	const W = image.width, H = image.height, ASPECT = W / H;
	const glContext = canvas.getContext('webgl', { alpha: true, antialias: false });
	if (!glContext) return null;
	const gl: WebGLRenderingContext = glContext;
	let disposed = false, raf = 0;

	function compile(type: number, src: string) {
		const s = gl.createShader(type)!;
		gl.shaderSource(s, src); gl.compileShader(s);
		if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader error');
		return s;
	}
	function program(vs: string, fs: string) {
		const p = gl.createProgram()!;
		gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
		gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
		gl.linkProgram(p);
		if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link error');
		return p;
	}
	const baseProg = program(BASE_VERT, BASE_FRAG), ribbonProg = program(RIBBON_VERT, RIBBON_FRAG);
	const U = (n: string) => gl.getUniformLocation(baseProg, n);
	const RU = (n: string) => gl.getUniformLocation(ribbonProg, n);
	const quad = gl.createBuffer()!;
	gl.bindBuffer(gl.ARRAY_BUFFER, quad);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
	const baseLoc = gl.getAttribLocation(baseProg, 'a');
	const rLoc = { pos: gl.getAttribLocation(ribbonProg, 'aPos'), uv: gl.getAttribLocation(ribbonProg, 'aUV'), st: gl.getAttribLocation(ribbonProg, 'aST') };
	function useAttribs(list: number[]) {
		for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
		list.forEach((i) => gl.enableVertexAttribArray(i));
	}
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

	function texture(unit: number, img: HTMLImageElement, premultiply = false) {
		const t = gl.createTexture();
		gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		return t;
	}

	// Strands: resample the traced curve and remember each segment's angle and
	// length, so bending changes angles only and the paint never stretches.
	const strands: Strand[] = options.strands.map((src, n) => {
		const c = src.pts, rest: number[][] = [], hw: number[] = [];
		for (let i = 0; i <= SEG; i++) {
			const f = i / SEG * (c.length - 1), k = Math.min(Math.floor(f), c.length - 2);
			const p = catmull(c[Math.max(k - 1, 0)], c[k], c[k + 1], c[Math.min(k + 2, c.length - 1)], f - k);
			rest.push([p[0], p[1]]); hw.push(p[2]);
		}
		const ang: number[] = [], len: number[] = [];
		for (let i = 0; i < SEG; i++) {
			const dx = rest[i + 1][0] - rest[i][0], dy = rest[i + 1][1] - rest[i][1];
			ang.push(Math.atan2(dy, dx)); len.push(Math.hypot(dx, dy));
		}
		// The rest-pose positions double as texture coordinates into the painting.
		const withUV = (v: Float32Array) => { for (let i = 0; i < v.length; i += 6) { v[i + 2] = v[i] / W; v[i + 3] = v[i + 1] / H; } return v; };
		return {
			rest, hw, ang, len, tex: null, box: src.box, front: src.front,
			data: withUV(ribbonVerts(rest, hw, 1)),
			buf: gl.createBuffer()!,
			bend: 0, vel: 0, ik: new Float32Array(SEG), seed: n * 1.37 + .4,
		};
	});

	function chain(st: Strand, th: number[], upTo = SEG) {
		const pts = [st.rest[0]];
		for (let i = 0; i < upTo; i++) pts.push([pts[i][0] + st.len[i] * Math.cos(th[i]), pts[i][1] + st.len[i] * Math.sin(th[i])]);
		return pts;
	}

	function bendStrand(st: Strand, mousePx: number[], t: number, dt: number, follow: number, idle: number, reach: number) {
		const m = Math.round(SEG * .6), mid = st.rest[m], a = st.ang[m];
		const mx = mousePx[0] - mid[0], my = mousePx[1] - mid[1], dist = Math.hypot(mx, my);
		// Which side of the strand the pointer is on (-1..1), fading with distance.
		const lateral = (Math.cos(a) * my - Math.sin(a) * mx) / (dist + 1);
		const target = Math.max(-.7, Math.min(.7, lateral * Math.exp(-((dist / 650) ** 2)) * .95 * follow));
		// Soft, slightly under-damped spring: heavy hair, not elastic.
		st.vel += ((target - st.bend) * 6 - st.vel * 4) * dt;
		st.bend += st.vel * dt;
		// FK: the painted pose, plus the lean and the idle drift, as one angle per joint.
		const fk: number[] = [];
		for (let i = 0; i < SEG; i++) {
			const s = (i + 1) / SEG;
			fk.push(st.ang[i] + st.bend * Math.pow(s, 1.5) + idle * .10 * Math.sin(t * .5 - s * 3 + st.seed * 4) * s);
		}

		// IK: the point of the strand nearest the pointer reaches for it. Joints are
		// turned from that point back toward the root (cyclic coordinate descent),
		// each by a small capped amount, so the strand curls instead of snapping.
		const want = new Float32Array(SEG);
		if (reach > 0) {
			const posed = chain(st, fk);
			let e = 0, best = Infinity;
			for (let i = Math.round(SEG * .4); i <= SEG; i++) {
				const d = Math.hypot(mousePx[0] - posed[i][0], mousePx[1] - posed[i][1]);
				if (d < best) { best = d; e = i; }
			}
			const pull = reach * Math.exp(-((best / 380) ** 2));
			if (pull > .01) {
				const step = Math.min(1, 150 / (best + 1)); // never reach further than ~150 px
				const goal = [posed[e][0] + (mousePx[0] - posed[e][0]) * step, posed[e][1] + (mousePx[1] - posed[e][1]) * step];
				const th = fk.slice(), first = Math.round(SEG * .12);
				for (let pass = 0; pass < 3; pass++) {
					for (let j = e - 1; j >= first; j--) {
						const pts = chain(st, th, e);
						const ax = pts[e][0] - pts[j][0], ay = pts[e][1] - pts[j][1];
						const bx = goal[0] - pts[j][0], by = goal[1] - pts[j][1];
						const turn = Math.max(-.035, Math.min(.035, Math.atan2(ax * by - ay * bx, ax * bx + ay * by)));
						for (let i = j; i < SEG; i++) th[i] += turn;
					}
				}
				for (let i = 0; i < SEG; i++) {
					const limit = .75 * (i + 1) / SEG; // stiff at the root, free at the tip
					want[i] = Math.max(-limit, Math.min(limit, th[i] - fk[i])) * pull;
				}
			}
		}
		const ease = 1 - Math.exp(-dt * 3.2);
		for (let i = 0; i < SEG; i++) { st.ik[i] += (want[i] - st.ik[i]) * ease; fk[i] += st.ik[i]; }
		const pts = chain(st, fk);
		const v = ribbonVerts(pts, st.hw, 1);
		for (let i = 0; i < v.length; i += 6) { st.data[i] = v[i]; st.data[i + 1] = v[i + 1]; }
		gl.bindBuffer(gl.ARRAY_BUFFER, st.buf);
		gl.bufferData(gl.ARRAY_BUFFER, st.data, gl.DYNAMIC_DRAW);
	}

	// Framing: "cover" fit that always keeps her face on screen.
	let view = { sx: 1, sy: 1, ox: 0, oy: 0, w: 1, h: 1, narrow: false };
	function resize() {
		const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
		if (!w || !h) return;
		canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
		gl.viewport(0, 0, canvas.width, canvas.height);
		// 6% past "cover": the strands are cut straight at the painting's left, right and top
		// edges, and that cut would swing into view when they bend. It stays just off screen.
		const cover = Math.max(w / W, h / H) * 1.06, sx = w / (W * cover), sy = h / (H * cover), edge = .028;
		// She lies on the bottom edge, so that edge always stays; a wide screen crops the top of the hair.
		view = { sx, sy, ox: Math.min(Math.max(.82 - .62 * sx, edge), 1 - sx - edge), oy: 1 - sy, w, h, narrow: sx < .8 };
	}
	const placed = (o: HeroObject) => view.narrow
		? { x: view.ox + view.sx * o.mx, y: o.my, w: Math.min(view.sx * .26, o.w) } // never larger than on a wide screen
		: { x: o.x, y: Math.max(o.y, view.oy + view.sy * .16), w: o.w }; // a very wide screen crops the top: keep the links in view

	// Pointer: the hair follows a slow, heavy copy of it.
	const restPoint = { x: .45, y: .40 };
	let target = { ...restPoint }, mouse = { ...restPoint }, look = { ...restPoint }, lastInput = -1e9;
	function onPoint(e: PointerEvent) {
		const r = stage.getBoundingClientRect();
		if (e.clientY < r.top || e.clientY > r.bottom) return;
		target = { x: (e.clientX - r.left) / view.w * view.sx + view.ox, y: (e.clientY - r.top) / view.h * view.sy + view.oy };
		lastInput = performance.now();
	}

	// Blink at irregular intervals, with an occasional double blink.
	let nextBlink = 1800, doubled = false;
	function blinkValue(now: number) {
		if (now < nextBlink) return 0;
		const t = now - nextBlink;
		if (t < 130) return t / 130;
		if (t < 190) return 1;
		if (t < 370) return 1 - (t - 190) / 180;
		if (!doubled && Math.random() < .18) { doubled = true; nextBlink = now + 120; }
		else { doubled = false; nextBlink = now + 2800 + Math.random() * 4700; }
		return 0;
	}

	function drawBase(on: number[], objectsOnly: boolean) {
		gl.useProgram(baseProg);
		useAttribs([baseLoc]);
		gl.bindBuffer(gl.ARRAY_BUFFER, quad);
		gl.vertexAttribPointer(baseLoc, 2, gl.FLOAT, false, 0, 0);
		gl.uniform1fv(U('uOn'), on);
		gl.uniform1f(U('uObjOnly'), objectsOnly ? 1 : 0);
		// WebGL only promises 8 texture slots, so the body borrows the strands' slot for this pass.
		gl.activeTexture(gl.TEXTURE0 + STRAND_UNIT);
		gl.bindTexture(gl.TEXTURE_2D, bodyTex);
		gl.drawArrays(gl.TRIANGLES, 0, 6);
	}
	/** front: only the strands painted above the objects, or only those below; omit for all. */
	function drawRibbons(kind: number, front?: boolean) {
		gl.useProgram(ribbonProg);
		useAttribs([rLoc.pos, rLoc.uv, rLoc.st]);
		gl.uniform2f(RU('uScale'), view.sx, view.sy);
		gl.uniform2f(RU('uOffset'), view.ox, view.oy);
		gl.uniform2f(RU('uSize'), W, H);
		gl.uniform1i(RU('uStrand'), STRAND_UNIT);
		gl.uniform1f(RU('uKind'), kind);
		gl.activeTexture(gl.TEXTURE0 + STRAND_UNIT);
		for (const st of strands) {
			if (front !== undefined && st.front !== front) continue;
			gl.uniform4fv(RU('uCrop'), st.box);
			gl.bindTexture(gl.TEXTURE_2D, st.tex);
			gl.bindBuffer(gl.ARRAY_BUFFER, st.buf);
			gl.vertexAttribPointer(rLoc.pos, 2, gl.FLOAT, false, 24, 0);
			gl.vertexAttribPointer(rLoc.uv, 2, gl.FLOAT, false, 24, 8);
			gl.vertexAttribPointer(rLoc.st, 2, gl.FLOAT, false, 24, 16);
			gl.uniform1f(RU('uSeed'), st.seed);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2);
		}
	}

	let prev = performance.now();
	function frame(now: number) {
		if (disposed) return;
		raf = requestAnimationFrame(frame);
		const dt = Math.min((now - prev) / 1000, .05); prev = now;
		if (stage.getBoundingClientRect().bottom <= 0) return; // scrolled out of view
		// Deliberate: the scene moves for everyone, including when the system asks for reduced motion.
		const t = now / 1000;
		// After three seconds without input the hair wanders on its own.
		if (now - lastInput > 3000) target = { x: restPoint.x + Math.sin(t * .23) * .22, y: restPoint.y + Math.sin(t * .31 + 1) * .16 };
		const k = 1 - Math.exp(-dt * 1.8);
		mouse.x += (target.x - mouse.x) * k; mouse.y += (target.y - mouse.y) * k;
		// Her eyes are quicker than her hair. Offsets are in painting pixels from the painted
		// pose, which already looks left: little room that way, more to the right and up.
		const quick = 1 - Math.exp(-dt * 7);
		look.x += (target.x - look.x) * quick; look.y += (target.y - look.y) * quick;
		const [eyeL, eyeR] = eyes.openings;
		const lookX = Math.max(-2, Math.min(16, (look.x - .45) * 30)), lookY = Math.max(-3.5, Math.min(4, (look.y - eyeL[1]) * 22));

		gl.useProgram(baseProg);
		gl.uniform2f(U('uScale'), view.sx, view.sy);
		gl.uniform2f(U('uOffset'), view.ox, view.oy);
		gl.uniform2f(U('uMouse'), mouse.x, mouse.y);
		gl.uniform1f(U('uTime'), t);
		gl.uniform1f(U('uBlink'), blinkValue(now));
		gl.uniform1f(U('uAspect'), ASPECT);
		gl.uniform2f(U('uLook'), lookX / W, lookY / H);
		gl.uniform4fv(U('uBallBox'), eyes.balls.box);
		gl.uniform4fv(U('uFrontBox'), eyes.front.box);
		gl.uniform4fv(U('uBodyBox'), body.box);
		gl.uniform4fv(U('uEyeL'), eyeL);
		gl.uniform4fv(U('uEyeR'), eyeR);
		// On a narrow screen the objects leave their painted places, so no strand is meant to cover them.
		const tucked = objects.map((o, i) => !view.narrow && (settings.tucked[i] ?? o.tucked) ? 1 : 0);
		objects.forEach((o, i) => {
			const p = placed(o);
			gl.uniform4f(U(`uObj[${i}]`), p.x, p.y, p.w, o.rot);
			gl.uniform3f(U(`uObjB[${i}]`), objectAspects[i] ?? 1, tucked[i], i * 1.7);
			const el = hotspots[i];
			if (el) {
				el.style.left = `${(p.x - view.ox) / view.sx * view.w}px`;
				el.style.top = `${(p.y - view.oy) / view.sy * view.h}px`;
				el.style.width = el.style.height = `${p.w / view.sx * view.w}px`;
			}
		});
		const pad = (list: number[]) => [...list, 0, 0, 0, 0].slice(0, 4);
		const mousePx = [mouse.x * W, mouse.y * H];
		strands.forEach((st, i) => {
			const on = settings.moving[i] ?? true ? 1 : 0; // a strand switched off settles back into its painted pose
			bendStrand(st, mousePx, t, dt, settings.follow * on, settings.idle * on, settings.reach * on);
		});

		const hair = settings.hair === 'paint' ? 1 : 2;
		gl.disable(gl.BLEND);
		drawBase([0, 0, 0, 0], false);                 // the still layers; also clears the canvas
		gl.enable(gl.BLEND);
		drawRibbons(hair, false);                      // strands painted behind the objects
		drawBase(pad(tucked), true);                   // objects tucked into the hair
		drawRibbons(hair, true);                       // strands painted in front of them
		drawBase(pad(tucked.map((b) => 1 - b)), true); // objects on top
		if (settings.outline) drawRibbons(3);
	}

	let objectAspects: number[] = [], bodyTex: WebGLTexture | null = null;
	const url = (path: string) => `${base}${path}`;
	Promise.all([
		loadImage(url(image.src)),
		Promise.all(objects.map((o) => loadImage(url(o.src)))),
		Promise.all(options.strands.map((st) => loadImage(url(st.src)))),
		Promise.all([eyes.balls, eyes.front, body].map((cut) => loadImage(url(cut.src)))),
	]).then(([hero, imgs, cuts, [balls, front, bodyImg]]) => {
		if (disposed) return;
		texture(0, hero, true);
		texture(BALLS_UNIT, balls, true);
		texture(EYE_FRONT_UNIT, front, true);
		bodyTex = texture(STRAND_UNIT, bodyImg, true);
		imgs.forEach((img, i) => texture(i + 1, img));
		objectAspects = imgs.map((img) => img.naturalWidth / img.naturalHeight);
		cuts.forEach((img, i) => { strands[i].tex = texture(STRAND_UNIT, img, true); });
		gl.useProgram(baseProg);
		['uHero', 'uO0', 'uO1', 'uO2', 'uO3'].forEach((n, i) => gl.uniform1i(U(n), i));
		gl.uniform1i(U('uBalls'), BALLS_UNIT);
		gl.uniform1i(U('uFront'), EYE_FRONT_UNIT);
		gl.uniform1i(U('uBody'), STRAND_UNIT);
		resize();
		addEventListener('resize', resize);
		addEventListener('pointermove', onPoint);
		addEventListener('pointerdown', onPoint);
		canvas.dataset.ready = 'true';
		raf = requestAnimationFrame(frame);
	}).catch((error) => console.warn('Hero scene:', error));

	return {
		update(next: HeroSceneSettings) { settings = next; },
		dispose() {
			disposed = true;
			cancelAnimationFrame(raf);
			removeEventListener('resize', resize);
			removeEventListener('pointermove', onPoint);
			removeEventListener('pointerdown', onPoint);
		},
	};
}
