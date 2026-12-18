---
title: Accessibility statement
permalink: /accessibility/
kicker: Legal
lede: "We want everyone to be able to use this site, including people who use a keyboard instead of a mouse, a screen reader, or high magnification."
summary: "How the MIMOPilot website meets accessibility standards, what we tested and the known limitations."
last_updated: 2026-12-18
---

<p class="mono">Last updated: {{ page.last_updated | date: '%-d %B %Y' }}</p>

## Our target

We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.

## What we have done

- **Keyboard:** every link, button and control can be reached and used with the keyboard, in a logical order, with a visible focus outline. A "Skip to content" link is the first thing on every page. The mobile menu and the questions on product pages open with Enter or Space.
- **Channel Quest diagrams:** points you can drag with a mouse can also be moved with the keyboard. Tab to the diagram, move the ring with the arrow keys, and press Enter to pick up or drop the nearest point. Hold Shift to move faster.
- **Text alternatives:** every image that carries meaning has a text description. Decorative images are marked so screen readers skip them. The emulator wiring diagram has a full text description.
- **Colour and contrast:** body text and labels meet the 4.5:1 contrast ratio. The bright brand colours (cyan #00D4FF and lab teal #0FA3B1) are never used for text on white; darker versions are used instead. Colour is never the only way information is shown.
- **Motion:** on the website, the only animation is a short pulse on the Channel Quest icon, which stops after three pulses. In Channel Quest, the opening wave settles after a few seconds, the travelling waves in the levels have a Pause button, and the timed levels only run when you press Start. If your device is set to reduce motion, nothing moves until you ask it to.
- **Structure:** pages use real headings, lists, tables and landmarks, and they work with text enlarged to 200% and on screens 320 pixels wide.

## How we tested

Every page, including Channel Quest's map, settings and level screens, was checked with the axe-core accessibility checker at desktop and phone widths, and by hand using only the keyboard. The latest check found no remaining issues.

## Known limitations

- The plots and maps in Channel Quest are drawn graphics. Screen reader users get the instructions and the questions as text, but not every detail of a plot.
- The downloadable brand guideline decks (PowerPoint) have not been fully checked for accessibility.

## Tell us about a problem

If anything on this site is hard to use, or you need information in a different format, email <a href="mailto:{{ site.contact_email }}?subject=Accessibility">{{ site.contact_email }}</a> with the page and what went wrong. We will reply and tell you how and when we will fix it.
