# Fullscreen portrait scene plan

## Experience

The homepage is a full-viewport illustrated scene, not a conventional 3D
character. It follows Shahd's composition sketch: a small portrait sits in the
lower-right while long, straight, ribbon-like hair sweeps left and upward
across almost the entire canvas. Her name, introduction, accessible portrait
description and project links remain normal Astro-rendered HTML above the
decorative canvas.

The hair must not read as a rounded or afro-like silhouette. It is built from
spline chains whose roots remain anchored at the head. Authored FK controls
define the broad arcs; optional IK targets can later pull the ends or selected
midpoints during interaction. The current prototype uses static Catmull–Rom
chains as the first rig sketch.

The five navigation destinations are also five visual objects held in the hair:

1. Paintings
2. Animations
3. Design
4. About
5. Contact

`src/data/navigation.ts` is the single source of truth for their labels, URLs,
placeholder appearance and scene positions. The collapsed HTML menu consumes
that list, and the React scene receives the same list as serialized props.
Canvas objects remain decorative; the accessible, keyboard-operable menu is
always the authoritative navigation.

## Scene coordinate system

- Orthographic camera looking along `-Z`.
- Head centre near `(2.15, -1.15, 0)` on desktop.
- Hair spans from the lower-right root to the left and upper canvas edges.
- The entire composition scales down and recentres slightly on mobile.
- All artwork layers share one source canvas and registration origin.
- Z is used only for deterministic painter-like layer ordering.

## Layer stack

Back to front:

1. Background wash, rendered in CSS where possible.
2. Rear hair spline chains.
3. Neck plane.
4. Small lower-right face plane.
5. Open eye planes.
6. Closed eyelid planes.
7. Rear animated hair strands.
8. Project objects.
9. Front animated hair locks.
10. Front hair strands.

Transparent planes use unlit materials so the supplied painting stays
colour-accurate. No environment lighting or conventional character shading is
needed.

## Animation systems

### Blink rig

- Open and closed eye textures remain separate.
- Random interval around 2.8–7.5 seconds.
- Close, hold briefly and open with a soft easing curve.
- Small probability of a second blink.
- Pause while the document is hidden.

### Breathing

- Apply a tiny vertical scale and position change to the portrait group.
- Duration around 5.8 seconds.
- Neck and face move together; hair tips lag slightly.

### Hair

- Each animated lock has a fixed root and 5–9 simulated joints.
- Verlet or spring-chain integration updates typed geometry buffers directly.
- Gravity is weak, damping is high and lateral forces are capped.
- Pointer input influences tips, never roots.
- Movement should feel suspended and heavy, not tentacle-like.

### Project objects

- The first five permanent objects represent the five primary destinations.
- Positions use named art-directed presets around the hair silhouette.
- Objects float on independent slow phases.
- Each object corresponds exactly to an ordinary HTML menu link.
- Shahd will replace each placeholder geometry with a transparent logo image.
- Logo textures load after the portrait becomes ready.

## Navigation logo artwork contract

Shahd should supply:

```text
nav-paintings.webp
nav-animations.webp
nav-design.webp
nav-about.webp
nav-contact.webp
```

- Transparent WebP, sRGB.
- Tight but consistent square canvases.
- Recommended source size: 512 × 512 px.
- Keep important painted detail inside the central 80%.
- Do not bake glow, background colour or drop shadows into the images.
- Each must remain recognizable around 48 px in the collapsed menu.
- Optional monochrome SVG or small WebP menu variants may be supplied later.

The 3D scene uses each file on a transparent plane. The HTML menu initially
uses text for clarity and accessibility; small logo thumbnails can be added
beside the text once their legibility is confirmed.

## Responsive tiers

### Desktop

- Full joint count.
- Device pixel ratio capped around 1.5–1.75.
- Gentle pointer parallax and hair response.

### Mobile

- Five joints per animated lock.
- Pixel ratio capped around 1.25.
- Reduced pointer/touch strength and fewer floating objects.
- Portrait reframed vertically behind the text.

### Reduced motion

- Do not hydrate the WebGL island.
- Show `portrait-fallback.webp`.
- Preserve every HTML link and all essential content.

## Loading and failure sequence

1. Astro HTML and fallback image render immediately.
2. `client:visible` requests the React island near the viewport.
3. Capability checks confirm WebGL and motion preference.
4. Essential face and hair textures load and the first frame renders.
5. Only then does the canvas fade over the fallback.
6. Project textures load afterward.
7. Any error leaves the fallback visible.

## Implementation phases

1. Replace placeholder geometry with face, neck and static hair planes.
2. Replace the five placeholder menu geometries with Shahd’s navigation logos.
3. Add open/closed eye textures and the blink scheduler.
4. Add breathing to the registered portrait group.
5. Add one painted hair lock and tune its spring chain.
6. Add pointer/touch response and visibility pausing.
7. Add mobile and reduced-motion tiers.
8. Profile memory, texture disposal, DPR and loading behaviour.
9. Add remaining approved artwork without changing the scene contract.
