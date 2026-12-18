---
title: A 3GPP channel on your bench
permalink: /emulator/
kicker: Product // Channel emulator
lede: "The MIMOPilot channel emulator passes real radio signals through a 3GPP TR 38.901 channel in real time. You get the delays, fading and Doppler of a moving user in a city street, on a lab bench, and the same channel again tomorrow."
summary: "A real-time 3GPP TR 38.901 channel emulator on USRP software-defined radios, for repeatable receiver testing on the bench."
---

## What it does

Testing a receiver in the field is slow and never repeatable: the street is different every time you drive down it. A channel emulator replaces the street with a model. A real transmitted signal goes into the emulator, is shaped by a standardised channel (path loss, multipath delays, fading and Doppler shift), and comes out to a real receiver.

Our emulator implements the channel models in **3GPP TR 38.901** (version 19.5.0), the model that 5G systems are designed and evaluated against. Because the channel comes from a model with a fixed random seed, the same test can be run again with exactly the same channel, which is what makes a fair comparison between two receivers possible.

## How it is wired

The emulator runs on USRP software-defined radios connected in a ring. The signal leaves one radio, passes through the emulated channel, and is received by another radio, just as it would be over the air.

<figure class="wide figure-box">
<svg class="diagram" viewBox="0 0 960 230" role="img" aria-labelledby="ring-t ring-d" xmlns="http://www.w3.org/2000/svg">
<title id="ring-t">Relay ring wiring of the channel emulator</title>
<desc id="ring-d">The device under test transmits through a cable and at least 10 dB of attenuation into the emulator radio. The emulator applies the TR 38.901 channel in software and transmits the result through another attenuated cable back to the receiving radio.</desc>
<g font-family="Inter, Arial, sans-serif" font-size="15" fill="#00004D">
<rect x="10" y="60" width="170" height="110" fill="#FFFFFF" stroke="#00004D" stroke-width="2"/>
<text x="95" y="102" text-anchor="middle" font-weight="700">Radio A</text>
<text x="95" y="126" text-anchor="middle" fill="#3A3A3A" font-size="13">transmitter under test</text>
<text x="95" y="148" text-anchor="middle" fill="#5E5E6B" font-size="12" font-family="monospace">TX/RX1</text>
<rect x="390" y="40" width="190" height="150" fill="#00004D"/>
<text x="485" y="88" text-anchor="middle" fill="#FFFFFF" font-weight="700">Channel emulator</text>
<text x="485" y="114" text-anchor="middle" fill="#C9CEE6" font-size="13">3GPP TR 38.901</text>
<text x="485" y="134" text-anchor="middle" fill="#C9CEE6" font-size="13">delays, fading, Doppler</text>
<rect x="455" y="152" width="60" height="8" fill="#00D4FF"/>
<rect x="780" y="60" width="170" height="110" fill="#FFFFFF" stroke="#00004D" stroke-width="2"/>
<text x="865" y="102" text-anchor="middle" font-weight="700">Radio B</text>
<text x="865" y="126" text-anchor="middle" fill="#3A3A3A" font-size="13">receiver under test</text>
<text x="865" y="148" text-anchor="middle" fill="#5E5E6B" font-size="12" font-family="monospace">RX2</text>
<path d="M180 115 H386" stroke="#00004D" stroke-width="2.5"/>
<path d="M378 108 L390 115 L378 122 Z" fill="#00004D"/>
<path d="M580 115 H776" stroke="#00004D" stroke-width="2.5"/>
<path d="M768 108 L780 115 L768 122 Z" fill="#00004D"/>
<rect x="255" y="100" width="54" height="30" fill="#FFFFFF" stroke="#FF6B35" stroke-width="2"/>
<text x="282" y="120" text-anchor="middle" font-size="12" font-family="monospace">ATT</text>
<rect x="652" y="100" width="54" height="30" fill="#FFFFFF" stroke="#FF6B35" stroke-width="2"/>
<text x="679" y="120" text-anchor="middle" font-size="12" font-family="monospace">ATT</text>
<text x="282" y="160" text-anchor="middle" font-size="12" fill="#5E5E6B" font-family="monospace">&#8805; 10 dB</text>
<text x="679" y="160" text-anchor="middle" font-size="12" fill="#5E5E6B" font-family="monospace">&#8805; 10 dB</text>
<text x="485" y="215" text-anchor="middle" font-size="12" fill="#5E5E6B" font-family="monospace">cabled, so the only channel the receiver sees is the emulated one</text>
</g>
</svg>
<figcaption>Fig. 1. The relay ring. Every hop is cabled through at least 10 dB of attenuation to protect the radio front ends.</figcaption>
</figure>

## How a test runs

<ol class="steps">
<li><span class="step-n">01</span><h3>Choose the channel</h3><p>Pick a TR 38.901 scenario or a CDL or TDL profile, set the user speed, and fix the random seed so the run can be repeated.</p></li>
<li><span class="step-n">02</span><h3>Calibrate</h3><p>Measure and remove the radios' own gain, delay and frequency offset, so the receiver sees the model and not our hardware.</p></li>
<li><span class="step-n">03</span><h3>Run in real time</h3><p>The signal goes round the relay ring and through the emulated channel to the receiver under test.</p></li>
<li><span class="step-n">04</span><h3>Compare and export</h3><p>Results go into a table where one run can be set against another, then exported for your own analysis.</p></li>
</ol>

## What it models

- **Link-level models:** the clustered delay line (<abbr title="clustered delay line">CDL</abbr>) and tapped delay line (<abbr title="tapped delay line">TDL</abbr>) profiles defined in TR 38.901.
- **Scenario-based channels:** large-scale parameters (delay spread, angle spreads, shadow fading) drawn for the standard deployment scenarios, such as urban macro and urban micro cells.
- **Stochastic link generation:** channels built cluster by cluster, following the procedure in clause 7.5 of TR 38.901.
- **Mobility:** user speed sets the Doppler shift of every path, so a receiver can be tested at walking pace and at motorway speed with the same scenario.

## Who it is for

- **Receiver and modem developers** who need to compare algorithms on the same channel, run after run.
- **O-RAN and radio unit testing**, where software receivers have to be checked against standard channels before they reach a live network.
- **University labs** that want realistic 5G channels for teaching and research without a commercial emulator budget.

## How it compares

There are three usual ways to test a receiver against a realistic channel. Each has its place; this is where ours sits.

<div class="table-wrap" tabindex="0" role="region" aria-label="How the emulator compares">
<table class="compare">
<thead><tr><th scope="col">Compared on</th><th>Field trial</th><th>Software simulation only</th><th>Commercial channel emulator</th><th>MIMOPilot emulator</th></tr></thead>
<tbody>
<tr><td>Same channel every run</td><td>No</td><td>Yes</td><td>Yes</td><td>Yes, fixed seed</td></tr>
<tr><td>Real radio hardware in the loop</td><td>Yes</td><td>No</td><td>Yes</td><td>Yes, USRP radios</td></tr>
<tr><td>3GPP TR 38.901 models</td><td>Not applicable</td><td>Depends on the tool</td><td>Usually</td><td>Yes, V19.5.0</td></tr>
<tr><td>Equipment cost</td><td>Vehicles, sites, time</td><td>Low</td><td>High</td><td>Software-defined radios</td></tr>
<tr><td>Maturity</td><td>Established</td><td>Established</td><td>Mature products</td><td>Research prototype</td></tr>
</tbody>
</table>
</div>

We are not a replacement for a certified commercial emulator when you need formal conformance results. What we offer is a way to get repeatable, real-hardware results earlier, on software-defined radios rather than dedicated emulator hardware.

## Status

The emulator is running in real time on USRP X310 and N310 radios in our lab, with a calibration step and a self-test that runs without any radios connected. We are now writing the user guide and a verification report that checks the emulated channels against the statistics in TR 38.901. Progress is posted in the [development log]({{ '/log/' | relative_url }}).

## Before you ask

<div class="faq">
<details><summary>Is it a conformance or certification test instrument?</summary><p>No. It is a research and validation tool that implements the TR 38.901 channel models. Use it to develop and compare receivers; use certified equipment for formal conformance testing.</p></details>
<details><summary>Is the link over the air?</summary><p>No. Every hop is cabled through attenuators, so the only channel the receiver sees is the emulated one and the test does not depend on the room.</p></details>
<details><summary>Which radios does it run on?</summary><p>USRP X310 and N310 software-defined radios. If you use other hardware, tell us what it is when you get in touch.</p></details>
<details><summary>Can I get the source code?</summary><p>We share our tools as applications; the source code stays with the project. Tell us what you need to do with it and we will work out what is possible.</p></details>
<details><summary>Can I see it before committing to anything?</summary><p>Yes. We run demonstrations for teams who test radios, with no obligation. Use the button below and answer the questions in the email.</p></details>
</div>

<div class="cta-band">
<p><strong>See it working.</strong> We are happy to show the emulator to teams who test radios. The email opens with a few short questions so we can prepare a demo that fits your setup.</p>
{% include demo-link.html label="Request an emulator demo" subject="Channel%20emulator%20demo" %}
</div>
