# Channel Quest (the browser game)

Channel Quest lives in `channel-quest/` and is served at `/channel-quest/`. It is a separate static app: plain JavaScript modules, no build step, no libraries, no network requests. The home page links to it from the ChannelLab card.

The main site runs no JavaScript. The game is the one exception, and it has its own Content Security Policy in `channel-quest/index.html` that allows only its own scripts (`script-src 'self'`) and blocks every outside request (`connect-src 'none'`). Progress is saved in the visitor's browser (localStorage) and never leaves it.

## Files

```
channel-quest/index.html     page shell and security policy
channel-quest/css/game.css   all styling (brand colours, Inter from /assets/fonts)
channel-quest/js/main.js     screens, progress, sound, level runner
channel-quest/js/levels.js   worlds and levels 1-50 (edit these to add or change levels)
channel-quest/js/levels-5-9.js  levels 51-100
channel-quest/js/core.js     channel physics: path loss, noise, BER, shadowing, ray tracer
channel-quest/js/ui.js       DOM, canvas and plotting helpers
channel-quest/js/t-*.js      level templates: wave, bits, cons (constellations), map, plot, multi (multipath), quiz,
                             fade (fading statistics), motion (Doppler), isi (echoes and OFDM), forge (estimation,
                             equalizers, MIMO), frontier (blockage, RIS, delay-Doppler, OTFS, AFDM, ISAC, final round)
```

## Adding a level

All 100 levels in Worlds 0 to 9 are playable. The world map ends with a "coming soon" note for new levels and new worlds. To add a level, give it an entry with a template `t`, parameters `p`, a `story`, a `task` and up to three `goals`. Each goal is a text and a test on the numbers the template reports. Stars are counted from the first goal, so a level gives two stars only when goals one and two both pass at the same time: write the goals so each one includes the one before it.

Check every new level in a browser before publishing: open Settings, choose "Open all levels", and play it to three stars.
