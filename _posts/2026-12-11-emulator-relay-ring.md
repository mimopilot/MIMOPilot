---
title: "Inside the emulator: the relay ring"
date: 2026-12-11 11:00:00 +0000
category: Emulator
summary: "How the channel emulator is wired on USRP radios, and why every hop has an attenuator."
---

A channel emulator has one job: make the receiver see the channel you chose, and nothing else. Most of the engineering goes into making sure that is true.

<!--more-->

## The ring

Our emulator runs on USRP software-defined radios (X310 and N310). The signal path is a ring: a transmitter sends into the emulator radio, the emulator applies a 3GPP TR 38.901 channel in software, and sends the result on to a receiver on another radio. The hops are cabled rather than over the air, so the only channel in the path is the one we emulate. There is a diagram on the [emulator page]({{ '/emulator/' | relative_url }}).

## Why attenuators

Cabling two radios together directly can deliver far more power into a receiver than it would ever see over the air, enough to saturate it or damage the front end. So every hop has inline attenuation. Choosing the value is a trade-off between protecting the receivers and keeping enough signal above the noise floor. We started with 30 dB per hop and now use 10 dB as the minimum.

## Two checks before every run

**A self-test without radios.** The whole chain, from transmitter to emulated channel to receiver, can run in software with no hardware connected. If something is wrong in the processing, this is where we find it, without wondering whether the cause is a cable.

**Calibration.** The radios add their own gain, delay and frequency offset. Before the emulated channel means anything, those have to be measured and removed, so that what the receiver sees is the TR 38.901 channel and not the TR 38.901 channel plus the quirks of our hardware.

## Where it is now

The ring is cabled and running in real time in our lab. The next steps are a user guide and a verification report that compares the emulated channels with the statistics TR 38.901 specifies. Both will be summarised here.

If you test receivers or radio units and want to see the emulator running, [email us]({{ '/contact/' | relative_url }}).
