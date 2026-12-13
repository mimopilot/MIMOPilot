# MIMOPilot website

Source for the MIMOPilot website: the research project, the channel emulator, ChannelLab, a development log, and a brand kit. Built with Jekyll and served free by GitHub Pages.

No JavaScript, no cookies, no third-party requests. See `SECURITY.md`.

## Publish it (first time, about 15 minutes, all in the browser)

1. **Create the GitHub home.** Create a free GitHub organisation (for example `mimopilot`; check the name is free) or use your own account. Turn on two-factor authentication.
2. **Create the repository.**
   - For the address `https://<org>.github.io`, name the repository `<org>.github.io`.
   - For `https://<org>.github.io/mimopilot`, name it `mimopilot`.
   - Make it **public** (GitHub Pages is free for public repositories).
3. **Upload the files.** On the empty repository page choose "uploading an existing file", drag in everything from this folder (including the hidden `.github` and `.gitignore`), and commit.
4. **Edit `_config.yml`** in the browser (pencil icon). Change the three values marked `CHANGE`:
   - `url` and `baseurl` to match step 2;
   - `contact_email` to the project mailbox;
   - `github_repo` to `<org>/<repository>`.
5. **Switch on Pages.** Settings > Pages > Source: "Deploy from a branch", Branch `main`, folder `/ (root)`, Save. Tick **Enforce HTTPS**.
6. **Switch on Discussions** (used for comments on posts): Settings > General > Features > Discussions.
7. Wait one or two minutes, then open the address from step 2. Build status is under the repository's **Actions** tab.

Then work through the settings checklist in `SECURITY.md`.

## Before going public, check

- [ ] `contact_email`, `url`, `baseurl` and `github_repo` set in `_config.yml`.
- [ ] Team names and roles on `about.md` confirmed by everyone named, and the milestone months on `about.md` checked.
- [ ] The FAQ answers on `emulator.md` and `channellab.md` match how you actually share the tools.
- [ ] Project details (ID, hardware, status) on `index.html` and the research page are ones you are happy to make public.
- [ ] Funder acknowledgement matches the ARC Hub for ICT publicity requirements. Their communications guidelines may require the official logo strip (Government of Ireland, EU co-funding, Southern Regional Assembly, Research Ireland). Ask the Hub for the files, add them to `assets/img/funders/`, and place them in `_includes/footer.html`.
- [ ] Privacy notice and terms read by Trinity College Dublin's data protection and legal contacts. The privacy notice assumes the contact mailbox is a TCD address.
- [ ] TCD branding rules checked if the Trinity name or crest is used beyond plain text.

## Adding a development log post

See `docs/WRITING-POSTS.md`. Short version: copy `_drafts/post-template.md` to `_posts/YYYY-MM-DD-title.md`, edit, commit.

## What is where

```
_config.yml           site settings (edit first)
index.html            home page
mimopilot.md          research page        (/mimopilot/)
emulator.md           channel emulator     (/emulator/)
channellab.md         ChannelLab           (/channellab/)
log/index.html        development log list (/log/)
_posts/               log posts, one Markdown file each
_drafts/              post template (not published)
about.md, contact.md, brand.md, privacy.md, terms.md, 404.html
_layouts/             page, post and base templates
_includes/            head (security policy), header, footer, navigation
assets/css/site.css   all styling, brand colours at the top
assets/fonts/         Inter, self-hosted (SIL Open Font License)
assets/img/           logos, chapter icons, social preview card
assets/brand/         downloadable logo packs and brand guideline decks
docs/                 guides for the team (not published)
```

## Colours

All colours are CSS variables at the top of `assets/css/site.css`, taken from the MIMOPilot v2.1 and ChannelLab v1.0 brand boards. Cyan (`#00D4FF`) and lab teal (`#0FA3B1`) are never used for text on white because they fail contrast; the darker `#0077A8` and `#007C88` are used instead.

## Preview on your own computer (optional)

Not needed to publish. If you want to see changes before committing: install Ruby, then in this folder run

```
bundle install
bundle exec jekyll serve
```

and open http://localhost:4000.

## Custom domain later

Buy the domain, then follow "Custom domain" in `SECURITY.md` (verify the domain first). Set `url` in `_config.yml` to the new address and `baseurl` to `""`.
