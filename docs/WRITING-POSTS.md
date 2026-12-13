# Writing a development log post

Posts are Markdown files in `_posts/`. GitHub rebuilds the site about a minute after you commit one.

## The quick way (in the browser, no software needed)

1. On GitHub, open the repository, go to the `_posts` folder and click **Add file > Create new file**.
2. Name it `YYYY-MM-DD-short-title.md`, for example `2027-01-20-python-edition-first-build.md`.
3. Copy the contents of `_drafts/post-template.md`, paste, and replace the text.
4. Click **Commit changes**. Wait a minute, then reload the site.

A post dated in the future will not appear until that date (Jekyll skips future posts), which is a simple way to schedule one: commit it now, and it shows on the next rebuild after its date. Rebuilds happen on every commit, so a scheduled post appears with the next commit after its date.

## Images

Put images in `assets/img/posts/` and name them after the post (`2027-01-20-ber-curve.png`). Keep them under about 300 KB: export plots as PNG at the size they will be shown (900 px wide is plenty), or as SVG. Always write `alt` text that says what the figure shows.

Do not upload anything that should not be public: unpublished results under review, customer names, internal reports, or anything with personal data in it. Remember that the whole repository is public, including its history: deleting a file later does not remove it from the history.

## Categories

Use one of: `Project`, `Research`, `Emulator`, `ChannelLab`, `Brand`, `Event`. Keeping to this list keeps the log tidy.

## House style

These keep the site sounding like us rather than like a press release.

- Lead with what happened. "The Python edition of ChannelLab now runs chapter 1 to 4" beats "We are excited to share an update".
- Use numbers with units, version numbers and hardware names.
- Spell out every abbreviation the first time: "orthogonal frequency-division multiplexing (OFDM)".
- Say what did not work as well as what did.
- No emoji, no exclamation marks, no em dashes; use a colon or a full stop instead.
- Avoid: exciting, cutting-edge, revolutionary, seamless, leverage, unlock, game-changer, next-generation (unless it is literally the next 3GPP generation).
- Short paragraphs. One idea each.

## Before you publish, check

- [ ] File name starts with the date, ends with `.md`.
- [ ] `summary` is one sentence.
- [ ] Nothing confidential (results under review, partner or customer names, unreleased code).
- [ ] Every image has alt text and is under about 300 KB.
- [ ] Links work (open the post after it builds and click them).

## Pages other than posts

The main pages are Markdown files in the root of the repository: `mimopilot.md` (Research), `emulator.md`, `channellab.md`, `about.md`, `contact.md`, `brand.md`, `privacy.md`, `terms.md`. Edit them the same way. The home page is `index.html`; its sections are plain HTML.

When a paper is published, add it under "Publications" in `mimopilot.md`, and write a short post about it.
