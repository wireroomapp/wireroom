"""Original ambient soundtrack for Wire Room explainer videos.

Dark, tense news-ambient bed: a slow drone, pad chords, a soft pulse and ticker during the timeline,
and a low hit on every scene change. Everything is synthesized here, so it's free to use anywhere.

Usage:
  python3 soundtrack.py OUT.wav --scenes 4.8,5.4,5.4,5.4,5.4,5.4,5.2,4.4,4.6 [--pulse-from 1 --pulse-to 6] [--seed 7]
--scenes are scene lengths in seconds (they set the total length and where the hits land).
Pulse/ticker play from scene index --pulse-from up to (not including) --pulse-to.
"""
import argparse, math
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile

SR = 48000

def midi(n): return 440.0 * 2 ** ((n - 69) / 12)

# Chord per scene (MIDI notes). Minor-key arc that tightens in the middle and resolves at the end.
DM = [50, 53, 57]; BB = [46, 50, 53]; GM = [43, 50, 55]; A = [45, 49, 52]; F = [41, 48, 53]
CHORDS = [DM, DM, BB, GM, A, DM, BB, F, DM]

def env_adsr(n, a, r, sr=SR):
    e = np.ones(n)
    na, nr = int(a * sr), int(r * sr)
    if na: e[:na] = np.linspace(0, 1, na) ** 2
    if nr: e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e

def lowpass(x, hz, order=2):
    sos = butter(order, hz, btype="low", fs=SR, output="sos")
    return sosfilt(sos, x, axis=0)

def highpass(x, hz, order=2):
    sos = butter(order, hz, btype="high", fs=SR, output="sos")
    return sosfilt(sos, x, axis=0)

def drone(total, rng):
    t = np.arange(int(total * SR)) / SR
    out = np.zeros((len(t), 2))
    bright = 2.2 + 1.6 * (0.5 - 0.5 * np.cos(2 * math.pi * t / max(total, 1) * 1.0))   # slow swell in the middle
    for root, gain in ((midi(38), 0.55), (midi(45), 0.32)):   # D2 and A2
        for det, pan in ((-0.0016, 0.2), (0.0, 0.5), (0.0019, 0.8)):
            f = root * (1 + det)
            ph = rng.uniform(0, 2 * math.pi)
            sig = np.zeros_like(t)
            for h in range(1, 14):
                amp = (1.0 / h) * np.exp(-h / bright)
                sig += amp * np.sin(2 * math.pi * f * h * t + ph * h)
            out[:, 0] += gain * sig * (1 - pan); out[:, 1] += gain * sig * pan
    out *= (0.85 + 0.15 * np.sin(2 * math.pi * 0.11 * t))[:, None]   # gentle breathing
    return out * 0.16

def pad(starts, lens, rng):
    total = sum(lens); n = int(total * SR)
    out = np.zeros((n + int(3 * SR), 2))
    for k, (s, L) in enumerate(zip(starts, lens)):
        notes = CHORDS[k % len(CHORDS)]
        dur = L + 1.6                                  # overlap into the next chord
        m = int(dur * SR); t = np.arange(m) / SR
        e = env_adsr(m, 1.1, 1.6)
        for j, nn in enumerate(notes):
            f = midi(nn + 12)
            for det, pan in ((-0.003, 0.25), (0.003, 0.75)):
                ph = rng.uniform(0, 2 * math.pi)
                sig = np.zeros(m)
                for h in (1, 3, 5, 7):                 # soft triangle-ish
                    sig += (1.0 / h ** 2) * np.sin(2 * math.pi * f * (1 + det) * h * t + ph)
                vib = 1 + 0.002 * np.sin(2 * math.pi * 4.5 * t + j)
                sig *= e * vib
                i0 = int(s * SR)
                out[i0:i0 + m, 0] += sig * (1 - pan); out[i0:i0 + m, 1] += sig * pan
    out = lowpass(out[:n], 2200)
    return out * 0.055

def pulse_and_ticker(starts, lens, a, b, bpm, rng):
    total = sum(lens); n = int(total * SR)
    out = np.zeros((n, 2)); beat = 60.0 / bpm
    t0, t1 = starts[a], starts[b] if b < len(starts) else total
    # low heartbeat on each beat
    kick_len = int(0.45 * SR); kt = np.arange(kick_len) / SR
    kick = np.sin(2 * math.pi * (42 + 38 * np.exp(-kt * 18)) * kt) * np.exp(-kt * 7.5)
    kick += 0.35 * np.sin(2 * math.pi * (120 + 70 * np.exp(-kt * 22)) * kt) * np.exp(-kt * 14)   # body that phone speakers can play
    # ticker: short filtered noise on 8ths, accented on the beat
    tick_len = int(0.05 * SR)
    noise = highpass(rng.standard_normal(tick_len), 6000)
    tick = noise * np.exp(-np.arange(tick_len) / SR * 120)
    k = 0; t = t0
    while t < t1 - 0.05:
        i = int(t * SR)
        fade_in = min(1.0, (t - t0) / 1.2); fade_out = min(1.0, (t1 - t) / 0.8)
        g = fade_in * fade_out
        if k % 2 == 0:
            seg = kick[: max(0, min(kick_len, n - i))]
            out[i:i + len(seg)] += (g * 0.42 * seg)[:, None]
        tg = 0.05 if k % 2 == 0 else 0.028
        seg = tick[: max(0, min(tick_len, n - i))]
        pan = 0.35 if k % 4 < 2 else 0.65
        out[i:i + len(seg), 0] += g * tg * seg * (1 - pan); out[i:i + len(seg), 1] += g * tg * seg * pan
        k += 1; t += beat / 2
    return out

def arp(starts, lens, a, b, bpm, rng):
    total = sum(lens); n = int(total * SR)
    out = np.zeros((n, 2)); step = 60.0 / bpm / 2
    pattern = [0, 1, 2, 1, 2, 0, 1, 2]
    for k in range(a, min(b, len(starts))):
        notes = CHORDS[k % len(CHORDS)]; s, L = starts[k], lens[k]
        t, j = s + 0.3, 0
        while t < s + L - 0.15:
            nn = notes[pattern[j % len(pattern)]] + 24
            f = midi(nn); m = int(0.9 * SR); tt = np.arange(m) / SR
            note = (np.sin(2 * math.pi * f * tt) + 0.25 * np.sin(2 * math.pi * 2 * f * tt)) * np.exp(-tt * 5.5)
            note *= np.minimum(1, tt / 0.004)
            i = int(t * SR); seg = note[: max(0, min(m, n - i))]
            pan = 0.3 if j % 2 == 0 else 0.7
            g = 0.03 if j % 4 == 0 else 0.02
            out[i:i + len(seg), 0] += g * seg * (1 - pan); out[i:i + len(seg), 1] += g * seg * pan
            t += step; j += 1
    # dotted-eighth echo, darker
    d = int(step * 1.5 * SR); echo = np.zeros_like(out); echo[d:] = out[:-d] * 0.45
    return out + lowpass(echo, 2500)

def hits(starts, total, rng, first_big=True):
    n = int(total * SR); out = np.zeros((n, 2))
    for k, s in enumerate(starts):
        big = (k == 0 and first_big)
        # swell into the change (skip before the very first scene)
        if k > 0:
            m = int(0.7 * SR); i0 = int(s * SR) - m
            if i0 > 0:
                sw = rng.standard_normal(m); sw = lowpass(sw, 1800)
                sw *= np.linspace(0, 1, m) ** 2.5 * 0.05
                out[i0:i0 + m] += np.stack([sw, sw[::-1] * 0 + sw], axis=1)
        # low impact
        m = int(1.8 * SR); tt = np.arange(m) / SR
        boom = np.sin(2 * math.pi * (38 + 30 * np.exp(-tt * 9)) * tt) * np.exp(-tt * (2.2 if big else 3.2))
        thud = lowpass(rng.standard_normal(m) * np.exp(-tt * 14), 700)
        mid = np.sin(2 * math.pi * (95 + 40 * np.exp(-tt * 10)) * tt) * np.exp(-tt * 6)       # audible on phones
        imp = (0.55 if big else 0.32) * boom + (0.18 if big else 0.1) * thud + (0.2 if big else 0.13) * mid
        i = int(s * SR); seg = imp[: max(0, min(m, n - i))]
        out[i:i + len(seg)] += seg[:, None]
    return out

def reverb(x, secs=2.6, wet=0.22, rng=None):
    m = int(secs * SR); t = np.arange(m) / SR
    ir = np.stack([rng.standard_normal(m), rng.standard_normal(m)], axis=1) * np.exp(-t * 3.2)[:, None]
    ir = lowpass(ir, 5000); ir /= np.sqrt((ir ** 2).sum(axis=0))
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], axis=1)
    return x * (1 - wet) + w * wet * 3.0

def build(scenes, pulse_from=1, pulse_to=None, bpm=100, seed=7):
    rng = np.random.default_rng(seed)
    starts = list(np.cumsum([0] + scenes[:-1])); total = float(sum(scenes)); n = int(total * SR)
    pulse_to = len(scenes) - 3 if pulse_to is None else pulse_to
    mix = drone(total, rng)[:n]
    mix += pad(starts, scenes, rng)[:n]
    mix += pulse_and_ticker(starts, scenes, pulse_from, pulse_to, bpm, rng)
    mix += arp(starts, scenes, pulse_from, pulse_to, bpm, rng)
    mix += hits(starts, total, rng)
    mix = reverb(mix, rng=rng)
    mix = highpass(mix, 28)
    # fade in/out
    fi, fo = int(0.25 * SR), int(2.8 * SR)
    mix[:fi] *= np.linspace(0, 1, fi)[:, None]
    mix[-fo:] *= (np.linspace(1, 0, fo) ** 1.6)[:, None]
    mix = np.tanh(mix * 1.4) / np.tanh(1.4)       # gentle glue
    mix /= max(1e-9, np.abs(mix).max()) / 0.89
    return mix

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out"); ap.add_argument("--scenes", required=True)
    ap.add_argument("--pulse-from", type=int, default=1); ap.add_argument("--pulse-to", type=int, default=None)
    ap.add_argument("--bpm", type=float, default=100); ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    scenes = [float(s) for s in a.scenes.split(",")]
    mix = build(scenes, a.pulse_from, a.pulse_to, a.bpm, a.seed)
    wavfile.write(a.out, SR, (mix * 32767).astype(np.int16))
    print("wrote", a.out, round(len(mix) / SR, 2), "s")
