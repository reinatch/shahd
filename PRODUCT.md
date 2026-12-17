# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Confirmed: a mixed audience with no single lead. The site has to serve, about equally:

- studios and recruiters hiring for film, animation and art-direction work
- clients commissioning design, illustration or animation
- collectors and buyers of paintings

No one of these groups overrides the others when a decision has to be made.

## Product Purpose

The personal portfolio site of Shahd Issa, who presents herself as "Artist · Animator · Art Director". It shows her work across paintings, film and art direction, graphics and digital art, and animation, alongside an about page, a contact page and a shop.

Confirmed success measure: a visitor gets in touch with Shahd about a job, a commission or a collaboration. Watching the showreel and browsing the work serve that outcome.

## Positioning

Open decision. No claim about what sets Shahd apart from other artists has been confirmed, so none is recorded here.

From the repository, not yet confirmed as a positioning statement: the homepage is built around an illustrated self-portrait that follows Shahd's own composition sketch, with her hair carrying the site's navigation.

## Operating Context

- The site is built and maintained by Rei on Shahd's behalf. It is another person's portfolio: personal details, project credits and imagery need Shahd's approval before publication.
- Artwork for the portrait is supplied by Shahd as transparent WebP layers, following `../docs/artwork-handoff.md`.
- The showreel is hosted on YouTube and linked from the homepage.

## Capabilities and Constraints

- Confirmed: this Astro site (`astro-portfolio/`) is the product. The ProcessWire/PHP code in the parent folder is legacy and is not the target for new work.
- Confirmed: the shop is intended to make real sales. Open decisions: what is sold, and how checkout and payment work.
- From the repository: the site is static (Astro with one React and Three.js island for the portrait scene), configured for GitHub Pages under the base path `/shahd/`. The configuration alone does not prove a deployment exists.
- From the repository: routes are home, paintings, film, graphics, animation, about, contact, shop, and project pages driven by a Markdown content collection.
- From the repository: the HTML menu is the authoritative navigation; objects in the portrait canvas are decorative duplicates of it.
- Open decision: `src/data/navigation.ts` names five destinations (paintings, animations, design, about, contact) while `src/content/site.json` names eight pages with different section names. Which naming is current has not been confirmed.

## Brand Commitments

- Name: Shahd Issa.
- Tagline in the repository: "Artist · Animator · Art Director".
- The homepage portrait composition follows Shahd's own sketch (`../spikes/puppet/assets/sketch.jpg`, `3D-SCENE-PLAN.md`).

## Evidence on Hand

- Artwork images referenced in `src/content/site.json` (paintings, graphics, film and animation stills).
- Screenshots of the current prototype in `../docs/prototype-screenshots/`.
- An earlier single-file portfolio, `../Shahd_Issa_Portfolio_V2_Updated.html`.
- Placeholders, not to be treated as real: the biography, the example project in `src/content/projects/example-project.md`, and its credits.
- Absent, do not fabricate: testimonials, client lists, press, prices, sales figures.

## Product Principles

1. The work leads. Every page exists to show Shahd's work or to help someone reach her.
2. Contact is the outcome. A visitor from any of the three audiences should always be able to get in touch without hunting for it.
3. Nothing goes public without Shahd's approval: her words, her credits, her images.
4. No audience is sacrificed for another. A change that helps recruiters must not make the site worse for buyers or commissioning clients, and the reverse.

## Accessibility & Inclusion

No formal standard has been confirmed. Commitments already written into the repository docs:

- navigation, content and links work without JavaScript
- the portrait falls back to a static image when WebGL is unavailable
- confirmed exception: the home scene's gentle hair motion, the scroll hint's bob and fade, the menu's fade and the page transition play for everyone, including visitors whose system asks for reduced motion
- the menu is keyboard operable and is the source of truth for navigation
