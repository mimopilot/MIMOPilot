---
title: "ChannelLab: learn the wireless channel by changing it"
permalink: /channellab/
theme: lab
kicker: Teaching app // A MIMOPilot project
lede: "ChannelLab is an interactive app that teaches the wireless channel from first principles. Move a slider, and the plots, the numbers and the explanation all change with it. It runs from path loss all the way to the 3GPP models and the channel emulator we built."
summary: "ChannelLab, an interactive teaching app for the wireless channel: eight chapters, three learning levels, lab assignments."
---

<figure class="wide figure-box">
  <img src="{{ '/assets/img/channellab-endorsed-light.svg' | relative_url }}" alt="ChannelLab, a MIMOPilot project, Newwave Lab, Trinity College Dublin" width="760" height="178">
</figure>

<div class="game-callout">
  <a class="game-callout-icon" href="{{ '/channel-quest/' | relative_url }}"><img src="{{ '/assets/img/channel-quest-icon.svg' | relative_url }}" alt="Play Channel Quest" width="72" height="72"></a>
  <div>
    <p class="label">New // Browser game</p>
    <h2>Play Channel Quest</h2>
    <p>A game built on ChannelLab. Get a message through distance, noise, walls and echoes, one level at a time, starting from the very first wave. It runs in your browser, with nothing to install.</p>
    <a class="btn btn-solid" href="{{ '/channel-quest/' | relative_url }}">Play Channel Quest</a>
  </div>
</div>

## How it started

ChannelLab was not planned. While we were building the [channel emulator]({{ '/emulator/' | relative_url }}), we kept showing it to visitors, students and potential users, and kept running into the same problem: the emulator only makes sense if you already know what delay spread, Doppler and fading are. Most people we spoke to did not, and there was no reason they should.

So we started writing short explanations, each with a plot that responded to a slider. Those grew into chapters, the chapters grew into an app, and the app now walks a newcomer from the basics to the point where the emulator's settings make sense. We spell out every abbreviation and explain every term in plain words, because the people we most want to reach are the ones without the vocabulary.

## What is inside

Eight chapters, each with live controls, linked views, "try this" experiments, a concept card and a self-check quiz, plus two working tools.

<div class="chapters">
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-01-path-loss.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">1</span>Path loss and shadowing</h3><p>Free space, two-ray, log-distance and 3GPP path-loss models, and why buildings add random loss.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-02-multipath.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">2</span>Multipath and delay spread</h3><p>The power delay profile, coherence bandwidth, and why OFDM copes with echoes that break simple receivers.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-03-doppler.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">3</span>Doppler and fading</h3><p>Standing waves, the Jakes spectrum, and how often and how long a moving receiver fades.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-04-fading.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">4</span>Fading and diversity</h3><p>Rayleigh, Rician and Nakagami fading, error rates, and how combining several antennas helps.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-05-delay-doppler.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">5</span>Delay-Doppler geometry</h3><p>Place scatterers with a click and watch where each one lands in delay and Doppler.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-06-mimo.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">6</span>MIMO and spatial channels</h3><p>Antenna correlation, eigenvalues, capacity and beam patterns.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-07-tr38901.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">7</span>3GPP TR 38.901</h3><p>An explorer for the CDL and TDL models, deployment scenarios and a stochastic link generator.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-08-emulator.svg' | relative_url }}" alt="" width="56" height="56"><div><h3><span class="num">8</span>The channel emulator</h3><p>A virtual bench on simulated radios, including a delay-Doppler channel sounder.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-09-tools.svg' | relative_url }}" alt="" width="56" height="56"><div><h3>Engineering tools</h3><p>A link-budget calculator and a 5G NR carrier planner.</p></div></div>
  <div class="chapter"><img src="{{ '/assets/img/chapters/chapter-10-assignments.svg' | relative_url }}" alt="" width="56" height="56"><div><h3>Lab assignments</h3><p>Graded tasks with numbers set by each student's ID, hints, worked solutions and a lab sheet to hand in.</p></div></div>
</div>

## One app, three levels

A switch at the top sets the level to **Beginner**, **Intermediate** or **Expert**. Every concept card and every quiz changes with it: intuition and analogies at the first level, the key equations at the second, and derivations, assumptions and references at the third. A lecturer can use the same app with a first-year class and a postgraduate group.

Two features came from watching people use it. **Snapshot and compare** keeps the current curves so you can change a setting and see the old result in grey beside the new one. **Export** saves every curve on the page as CSV and MAT files, so results go straight into a report.

## Editions

<div class="table-wrap" tabindex="0" role="region" aria-label="ChannelLab editions">
<table>
  <thead><tr><th>Edition</th><th>Status</th><th>Requirements</th></tr></thead>
  <tbody>
    <tr><td>ChannelLab V4 (MATLAB)</td><td>Current version</td><td>MATLAB R2021a or newer. No toolboxes needed.</td></tr>
    <tr><td>ChannelLab desktop (Python)</td><td>In development</td><td>No MATLAB licence. Includes the full emulator window.</td></tr>
  </tbody>
</table>
</div>

We are moving ChannelLab to Python so that anyone can run it without a MATLAB licence. Progress on the port is posted in the [development log]({{ '/log/' | relative_url }}).

## Using ChannelLab in your course

We share ChannelLab as an application; the source code stays with the project. If you teach wireless communications and would like to use it, email us with the course name, the level of the students and roughly how many will use it.

{% include demo-link.html label="Ask about ChannelLab for your course" subject="ChannelLab%20for%20teaching" %}

## The ChannelLab brand

ChannelLab has its own mark, designed as part of the MIMOPilot family. The C is the lab window where the channel is studied. Inside it, decaying bars show a multipath impulse response: the first, teal bar is the direct path, and the late echoes spill out through the opening. The full story is in [the brand kit]({{ '/brand/' | relative_url }}).

## Before you ask

<div class="faq">
<details><summary>Do my students need MATLAB?</summary><p>For ChannelLab V4, yes: MATLAB R2021a or newer, with no toolboxes. The Python desktop edition we are building will not need MATLAB at all.</p></details>
<details><summary>Do we need any radio hardware?</summary><p>No. Every chapter, including the channel emulator chapter, runs on simulated radios. The real emulator is a separate tool for labs with USRP hardware.</p></details>
<details><summary>Will students copy each other's answers?</summary><p>The lab assignments set their numbers from each student's ID, so every student gets a different version of the same task. Answers are checked within a tolerance and the lab sheet carries a verification code.</p></details>
<details><summary>Is it only for wireless specialists?</summary><p>No. The Beginner level assumes no background, and every abbreviation is written out. It was built for people meeting these ideas for the first time.</p></details>
<details><summary>How do we get it for a course?</summary><p>Email us with the course name, the level of the students and roughly how many will use it. We agree access course by course.</p></details>
</div>

## Credits

ChannelLab is developed at Newwave Lab, School of Engineering, Trinity College Dublin, as part of the MIMOPilot project, and is sponsored by the ARC Hub for ICT.
