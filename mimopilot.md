---
title: The research behind MIMOPilot
permalink: /mimopilot/
kicker: Research // Project C1-11
lede: "Design of a low-complexity, low-overhead joint channel estimation and equalisation technique for multiuser massive MIMO systems in time-varying scenarios. That is the full title. This page explains what it means and why it matters."
summary: "What MIMOPilot is researching: joint channel estimation and equalisation for multiuser massive MIMO when users move fast."
---

## The problem

A massive <abbr title="multiple-input multiple-output">MIMO</abbr> base station uses dozens or hundreds of antennas to serve many users on the same frequencies at the same time. It can only separate those users if it knows each user's radio channel well. Two things make that difficult.

**Pilots take capacity.** The base station learns each channel from known reference signals called pilots. Every pilot occupies time and frequency that could carry data, and the number of pilots needed grows with the number of users.

**The channel does not stand still.** When users move, in a car or on a train for example, the channel changes from one moment to the next. The faster they move, the sooner an estimate goes out of date, and the more often the base station would have to send pilots to keep up.

On top of that, the processing itself is expensive. Estimating and equalising the channel for many antennas and many users involves large matrix operations, and the cost grows quickly as the system scales.

## Our approach

Conventional receivers treat channel estimation and equalisation as two separate stages: first estimate the channel from the pilots, then use that estimate to recover the data. MIMOPilot develops a joint technique, where estimation and equalisation work together, with two goals that give the project its name:

- **Low overhead:** fewer pilots for the same accuracy, so more of each frame carries data.
- **Low complexity:** processing that stays practical as the number of antennas and users grows.

The target is the hard case: multiuser massive MIMO in time-varying channels, where users move fast enough for the channel to change within a single frame.

## How we test it

We do not want results that only hold in simulation, so every idea goes through three stages.

<div class="table-wrap" tabindex="0" role="region" aria-label="Test stages">
<table>
  <thead><tr><th>Stage</th><th>What it is</th><th>What it tells us</th></tr></thead>
  <tbody>
    <tr><td>Link simulator</td><td>A 5G <abbr title="New Radio">NR</abbr> downlink simulator in MATLAB, with several candidate waveforms (such as <abbr title="orthogonal frequency-division multiplexing">OFDM</abbr>, <abbr title="orthogonal time frequency space">OTFS</abbr> and <abbr title="affine frequency-division multiplexing">AFDM</abbr>) and multiuser precoding</td><td>Whether the method works in principle, and how it compares with standard receivers</td></tr>
    <tr><td>Channel emulator</td><td>Real radio signals passed through a 3GPP TR 38.901 channel in real time</td><td>Whether it survives a realistic, repeatable channel with real hardware effects</td></tr>
    <tr><td>Radio testbed</td><td>USRP X310 and N310 software-defined radios in our lab at Trinity College Dublin</td><td>Whether it runs on hardware, at hardware timing, with real impairments</td></tr>
  </tbody>
</table>
</div>

The channel emulator started as a tool for the second stage. It is now a product in its own right; see [the channel emulator]({{ '/emulator/' | relative_url }}).

## Why it matters

Fast-moving users are a standard requirement for 5G and for the systems that follow it: vehicles, trains and connected transport all need reliable links at speed. If a receiver can cope with those conditions using fewer pilots and less processing, more of each frame is left for data and the hardware that runs it can be simpler. Showing that it can is the aim of the project. We are also looking at how this work fits <abbr title="Open Radio Access Network">O-RAN</abbr>, where receiver algorithms can be deployed as software on open hardware.

## Publications

Papers from the project will be listed here as they are published. New results will also appear in the [development log]({{ '/log/' | relative_url }}) first.
