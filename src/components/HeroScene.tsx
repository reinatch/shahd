import { useEffect, useRef, useState } from 'react';
import { HERO_BACKGROUND, HERO_BASE, HERO_IMAGE, heroBody, heroEyes, heroObjects, heroStrands } from '../data/heroScene';
import { mountHeroScene, type HeroSceneSettings } from '../scene/heroScene';

/**
 * The home scene: the painting on a canvas, with one real link per object laid
 * over it so navigation works by keyboard and without WebGL.
 * Press Q to show the tuning panel while the hair system is being defined.
 */
export default function HeroScene({ base }: { base: string }) {
	const stage = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const scene = useRef<ReturnType<typeof mountHeroScene>>(null);
	const [panel, setPanel] = useState(false);
	const [settings, setSettings] = useState<HeroSceneSettings>({
		follow: .1,
		reach: .1,
		idle: .1,
		hair: 'paint',
		tucked: heroObjects.map((object) => object.tucked),
		outline: false,
		moving: heroStrands.map(() => true),
	});

	useEffect(() => {
		if (!stage.current || !canvas.current) return;
		// If the scene cannot start, the still painting behind the canvas stays and the links keep working.
		try {
			scene.current = mountHeroScene({
				stage: stage.current,
				canvas: canvas.current,
				hotspots: [...stage.current.querySelectorAll<HTMLElement>('.hero-hot')],
				base,
				image: { ...HERO_IMAGE, src: HERO_BASE },
				eyes: heroEyes,
				body: heroBody,
				objects: heroObjects,
				strands: heroStrands,
				settings,
			});
		} catch (error) {
			console.warn('Hero scene:', error);
		}
		return () => scene.current?.dispose();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [base]);

	useEffect(() => { scene.current?.update(settings); }, [settings]);

	useEffect(() => {
		if (!import.meta.env.DEV) return; // the tuning panel is not for visitors
		const toggle = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			const editing = target?.matches('input, textarea, select, [contenteditable="true"]');
			if (!editing && !event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'q') {
				event.preventDefault();
				setPanel((visible) => !visible);
			}
		};
		window.addEventListener('keydown', toggle);
		return () => window.removeEventListener('keydown', toggle);
	}, []);

	const set = (patch: Partial<HeroSceneSettings>) => setSettings((current) => ({ ...current, ...patch }));

	return (
		<div className="hero-scene" ref={stage} style={{ backgroundColor: HERO_BACKGROUND, backgroundImage: `url(${base}${HERO_IMAGE.src})` }}>
			<canvas ref={canvas} aria-hidden="true" />
			{heroObjects.map((object) => (
				<a
					key={object.id}
					className="hero-hot"
					href={`${base}${object.path}`}
					style={{ left: `${object.x * 100}%`, top: `${object.y * 100}%`, width: `${object.w * 100}%` }}
				>
					<span>{object.label}</span>
				</a>
			))}
			{panel && (
				<details className="rig-controls" open>
					<summary>Hair</summary>
					<div className="rig-controls__panel">
						<fieldset>
							<legend>Strands</legend>
							{(['paint', 'generated'] as const).map((hair) => (
								<label key={hair} className="rig-controls__check">
									<input type="radio" name="hair" checked={settings.hair === hair} onChange={() => set({ hair })} />
									{hair === 'paint' ? 'Painted pixels, bent' : 'Generated in WebGL'}
								</label>
							))}
							<label className="rig-controls__check">
								<input type="checkbox" checked={settings.outline} onChange={(event) => set({ outline: event.target.checked })} />
								Show where the strands are cut
							</label>
							<label>
								<span>Leans toward pointer (FK)<output>{settings.follow.toFixed(2)}</output></span>
								<input type="range" min={0} max={2.5} step={.01} value={settings.follow} onChange={(event) => set({ follow: Number(event.target.value) })} />
							</label>
							<label>
								<span>Reaches for pointer (IK)<output>{settings.reach.toFixed(2)}</output></span>
								<input type="range" min={0} max={1.5} step={.01} value={settings.reach} onChange={(event) => set({ reach: Number(event.target.value) })} />
							</label>
							<label>
								<span>Idle drift<output>{settings.idle.toFixed(2)}</output></span>
								<input type="range" min={0} max={2.5} step={.01} value={settings.idle} onChange={(event) => set({ idle: Number(event.target.value) })} />
							</label>
						</fieldset>
						<fieldset>
							<legend>Moving strands</legend>
							{heroStrands.map((strand, index) => (
								<label key={strand.src} className="rig-controls__check">
									<input
										type="checkbox"
										checked={settings.moving[index]}
										onChange={(event) => set({ moving: settings.moving.map((value, i) => (i === index ? event.target.checked : value)) })}
									/>
									{strand.label}
								</label>
							))}
						</fieldset>
						<fieldset>
							<legend>Hair passes in front of</legend>
							{heroObjects.map((object, index) => (
								<label key={object.id} className="rig-controls__check">
									<input
										type="checkbox"
										checked={settings.tucked[index]}
										onChange={(event) => set({ tucked: settings.tucked.map((value, i) => (i === index ? event.target.checked : value)) })}
									/>
									{object.label}
								</label>
							))}
						</fieldset>
					</div>
				</details>
			)}
		</div>
	);
}
