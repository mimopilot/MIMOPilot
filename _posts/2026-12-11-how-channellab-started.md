---
title: How ChannelLab started
date: 2026-12-11 10:00:00 +0000
category: ChannelLab
summary: "We built a teaching app by accident, because our channel emulator needed an explanation."
---

ChannelLab exists because of a conversation we kept having.

While building the channel emulator, we showed it to a lot of people: visiting academics, students, engineers from companies. The emulator has settings like delay spread, Doppler, CDL profile and K-factor. To someone who works on radio channels these are everyday words. To almost everyone else they are noise, and the demonstration stalled every time on the same question: what does that slider actually do?

<!--more-->

## From explanations to an app

The first fix was small: a few pages, each explaining one effect, each with a plot that changed when you moved a control. Path loss first, then multipath, then Doppler. In our demonstrations it held attention better than slides had, because people could try things. "What if the user drives faster?" became a slider rather than a sentence.

Those pages grew into chapters, and the chapters grew into an app. ChannelLab now has eight chapters that run from path loss and shadowing all the way to 3GPP TR 38.901 and a virtual version of the emulator itself, plus a link-budget calculator, a 5G NR carrier planner and graded lab assignments.

## Decisions that shaped it

**Spell everything out.** The people we most want to reach are the ones without the vocabulary, so every abbreviation is written out and every term has a plain explanation.

**One app for every level.** A Beginner, Intermediate and Expert switch changes every concept card and quiz: analogies at the first level, equations at the second, derivations and references at the third.

**Let people compare.** Snapshot keeps the current curves; change a setting and the old result stays on the plot in grey. This came straight from watching people use it: they always wanted to see before and after.

## What is next

ChannelLab V4 runs in MATLAB. That is fine in a university lab, but it shuts out anyone without a licence. We are porting it to a standalone Python desktop app, including the full emulator window, and we will post here as that comes together.

If you teach wireless communications and would like to try ChannelLab with your students, [get in touch]({{ '/contact/' | relative_url }}).
