"""Original soundtracks for Wire Room daily videos. Everything is synthesized here (no samples),
so it's safe from copyright claims on every platform.

Four themes, cycled by date so no track gets repetitive:
  tension    dark ambient: drone, minor pads, soft heartbeat pulse, ticker, echo arp (the Dec 8-9 sound)
  briefing   newsroom pulse: brighter E minor, plucked ostinato, bass on 8ths, clock-like hats, rim clicks
  frontline  cinematic drums: C minor, taiko-style drums, low staccato strings, brass swells
  signal     cold and investigative: A minor, sparse bells, sub bass, telemetry blips, slow heartbeat

Usage:
  python3 soundtrack.py OUT.wav --scenes 4.8,5.2,5.2,... [--theme auto|tension|briefing|frontline|signal] [--date 2026-12-10]
  --scenes   scene lengths in seconds (set the total length and where scene-change hits land)
  --theme    auto (default) picks by date: day-of-year % 4 -> tension, briefing, frontline, signal
Then: ffmpeg -i OUT.wav -af loudnorm=I=-14:TP=-1.5:LRA=9 -ar 48000 norm.wav
"""
import argparse, math, datetime
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile
import tension_core as tc

SR = 48000
THEMES = ["tension", "briefing", "frontline", "signal"]

def midi(n): return 440.0 * 2 ** ((n - 69) / 12)
def lp(x, hz, order=2): return sosfilt(butter(order, hz, btype="low", fs=SR, output="sos"), x, axis=0)
def hp(x, hz, order=2): return sosfilt(butter(order, hz, btype="high", fs=SR, output="sos"), x, axis=0)
def bp(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], btype="band", fs=SR, output="sos"), x, axis=0)

def add(out, sig, t, gain=1.0, pan=0.5):
    i = int(t * SR)
    if i >= len(out) or i < 0: return
    seg = sig[: len(out) - i]
    out[i:i + len(seg), 0] += gain * seg * (1 - pan)
    out[i:i + len(seg), 1] += gain * seg * pan

def saw(f, t, nh=18):
    s = np.zeros_like(t)
    for h in range(1, nh + 1):
        if f * h > 16000: break
        s += ((-1) ** (h + 1)) * np.sin(2 * math.pi * f * h * t) / h
    return s

def reverb(x, secs, wet, rng, bright=5000, decay=3.2):
    m = int(secs * SR); t = np.arange(m) / SR
    ir = np.stack([rng.standard_normal(m), rng.standard_normal(m)], axis=1) * np.exp(-t * decay)[:, None]
    ir = lp(ir, bright); ir /= np.sqrt((ir ** 2).sum(axis=0))
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], axis=1)
    return x * (1 - wet) + w * wet * 3.0

def finish(mix, fade_out=2.8):
    mix = hp(mix, 28)
    fi, fo = int(0.25 * SR), int(fade_out * SR)
    mix[:fi] *= np.linspace(0, 1, fi)[:, None]
    mix[-fo:] *= (np.linspace(1, 0, fo) ** 1.6)[:, None]
    mix = np.tanh(mix * 1.4) / np.tanh(1.4)
    return mix / (max(1e-9, np.abs(mix).max()) / 0.89)

def scene_hits(out, starts, rng, gain=1.0, low=38, mid=95, swell=True):
    for k, s in enumerate(starts):
        big = k == 0
        if k > 0 and swell:
            m = int(0.7 * SR); sw = lp(rng.standard_normal(m), 1800) * np.linspace(0, 1, m) ** 2.5 * 0.05 * gain
            add(out, sw, s - 0.7, 1.0)
        m = int(1.8 * SR); tt = np.arange(m) / SR
        boom = np.sin(2 * math.pi * (low + 30 * np.exp(-tt * 9)) * tt) * np.exp(-tt * (2.2 if big else 3.2))
        thud = lp(rng.standard_normal(m) * np.exp(-tt * 14), 700)
        md = np.sin(2 * math.pi * (mid + 40 * np.exp(-tt * 10)) * tt) * np.exp(-tt * 6)
        imp = (0.55 if big else 0.32) * boom + (0.18 if big else 0.1) * thud + (0.2 if big else 0.13) * md
        add(out, imp * gain, s)

def timeline_range(scenes, a, b):
    starts = list(np.cumsum([0] + scenes[:-1])); total = float(sum(scenes))
    b = len(scenes) - 3 if b is None else b
    return starts, total, starts[a], (starts[b] if b < len(starts) else total)

# ---------------------------------------------------------------- briefing
def briefing(scenes, a=1, b=None, seed=11):
    rng = np.random.default_rng(seed); bpm = 118; beat = 60 / bpm
    starts, total, t0, t1 = timeline_range(scenes, a, b); n = int(total * SR)
    out = np.zeros((n + SR * 3, 2))
    EM = [40, 47, 52, 55]; C = [36, 43, 48, 52]; G = [43, 47, 50, 55]; D = [38, 45, 50, 54]
    prog = [EM, C, G, D, EM, C, D, EM]
    # sting: three rising tones at the top
    for j, nn in enumerate([64, 67, 71]):
        m = int(1.4 * SR); tt = np.arange(m) / SR
        tone = (np.sin(2 * math.pi * midi(nn) * tt) + 0.3 * np.sin(2 * math.pi * midi(nn + 12) * tt)) * np.exp(-tt * 2.5) * np.minimum(1, tt / 0.01)
        add(out, tone, 0.05 + j * 0.16, 0.10, 0.3 + 0.2 * j)
    # soft pad per scene
    for k, (s, L) in enumerate(zip(starts, scenes)):
        ch = prog[k % len(prog)]; m = int((L + 1.2) * SR); tt = np.arange(m) / SR
        e = tc.env_adsr(m, 0.6, 1.2)
        for nn in ch[1:]:
            sig = lp(saw(midi(nn + 12), tt, 8), 1500) * e
            add(out, sig, s, 0.022, rng.uniform(0.3, 0.7))
    # bass on 8ths + plucked ostinato on 16ths + hats + rims, during the timeline
    t = t0; k8 = 0
    while t < t1 - 0.05:
        idx = max(i for i, s in enumerate(starts) if s <= t + 1e-6); ch = prog[idx % len(prog)]
        g = min(1, (t - t0) / 1.0) * min(1, (t1 - t) / 0.8)
        # bass
        m = int(beat / 2 * 0.95 * SR); tt = np.arange(m) / SR
        bass = lp(saw(midi(ch[0]), tt, 12), 700) * np.exp(-tt * 6) * np.minimum(1, tt / 0.004)
        bass += 0.6 * np.sin(2 * math.pi * midi(ch[0] + 12) * tt) * np.exp(-tt * 8)
        add(out, bass, t, 0.16 * g)
        # ostinato: two 16ths per 8th
        for h in range(2):
            nn = ch[[1, 2, 3, 2][(2 * k8 + h) % 4]] + 24
            m = int(0.35 * SR); tt = np.arange(m) / SR
            pl = (np.sin(2 * math.pi * midi(nn) * tt) + 0.35 * np.sin(2 * math.pi * 2 * midi(nn) * tt) + 0.12 * np.sin(2 * math.pi * 3 * midi(nn) * tt)) * np.exp(-tt * 14)
            add(out, pl * np.minimum(1, tt / 0.002), t + h * beat / 4, 0.05 * g * (1.2 if h == 0 else 0.8), 0.35 if h == 0 else 0.65)
        # hats on 8ths, accent off-beats
        m = int(0.04 * SR); hat = hp(rng.standard_normal(m), 7000) * np.exp(-np.arange(m) / SR * 110)
        add(out, hat, t, (0.05 if k8 % 2 else 0.03) * g, 0.6)
        # rim click on beats 2 and 4
        if k8 % 4 == 2:
            m = int(0.06 * SR); tt = np.arange(m) / SR
            rim = bp(rng.standard_normal(m), 1500, 4500) * np.exp(-tt * 60) + 0.5 * np.sin(2 * math.pi * 1700 * tt) * np.exp(-tt * 80)
            add(out, rim, t, 0.12 * g, 0.45)
        # kick on 1 and 3
        if k8 % 4 == 0:
            m = int(0.35 * SR); tt = np.arange(m) / SR
            kick = np.sin(2 * math.pi * (48 + 60 * np.exp(-tt * 25)) * tt) * np.exp(-tt * 9) + 0.3 * np.sin(2 * math.pi * (130 + 80 * np.exp(-tt * 30)) * tt) * np.exp(-tt * 18)
            add(out, kick, t, 0.36 * g)
        t += beat / 2; k8 += 1
    scene_hits(out, starts, rng, gain=0.7, low=41, mid=110)
    mix = reverb(out[:n], 1.6, 0.16, rng, bright=6500, decay=4.0)
    return finish(mix, 2.4)

# ---------------------------------------------------------------- frontline
def frontline(scenes, a=1, b=None, seed=23):
    rng = np.random.default_rng(seed); bpm = 88; beat = 60 / bpm
    starts, total, t0, t1 = timeline_range(scenes, a, b); n = int(total * SR)
    out = np.zeros((n + SR * 3, 2))
    CM = [36, 43, 48, 51]; AB = [32, 39, 44, 48]; FM = [29, 36, 41, 44]; G = [31, 38, 43, 47]
    prog = [CM, CM, AB, FM, G, CM, AB, G, CM]
    # low drone on C
    tt = np.arange(n) / SR
    dr = lp(saw(midi(24), tt, 20) + 0.6 * saw(midi(31), tt, 20), 400) * (0.8 + 0.2 * np.sin(2 * math.pi * 0.08 * tt))
    out[:n] += dr[:, None] * 0.05
    # brass swell at each scene change
    for k, (s, L) in enumerate(zip(starts, scenes)):
        ch = prog[k % len(prog)]; m = int((L + 1.0) * SR); t_ = np.arange(m) / SR
        e = tc.env_adsr(m, 0.9, 1.4) * (0.6 + 0.4 * np.minimum(1, t_ / 1.5))
        cut = 500 + 1400 * np.minimum(1, t_ / 2.0)
        for nn in ch[1:]:
            sig = saw(midi(nn + 12) * (1 + rng.uniform(-0.002, 0.002)), t_, 14) * e
            sig = lp(sig, 1600)
            add(out, sig, s, 0.028, rng.uniform(0.25, 0.75))
    # drums and string ostinato in the timeline
    t = t0; k16 = 0
    taiko = {0: 1.0, 6: 0.6, 8: 0.85, 11: 0.5, 12: 0.7, 14: 0.55}     # pattern over a bar of 16ths
    while t < t1 - 0.05:
        idx = max(i for i, s in enumerate(starts) if s <= t + 1e-6); ch = prog[idx % len(prog)]
        g = min(1, (t - t0) / 1.2) * min(1, (t1 - t) / 0.8)
        pos = k16 % 16
        if pos in taiko:
            v = taiko[pos]; m = int(0.9 * SR); tt_ = np.arange(m) / SR
            f0 = 62 if pos in (0, 8) else 88
            drum = np.sin(2 * math.pi * (f0 + 40 * np.exp(-tt_ * 18)) * tt_) * np.exp(-tt_ * 5.5)
            drum += 0.45 * lp(rng.standard_normal(m), 900) * np.exp(-tt_ * 22)
            drum += 0.35 * np.sin(2 * math.pi * (f0 * 2.1) * tt_) * np.exp(-tt_ * 9)
            add(out, drum, t, 0.42 * v * g, 0.4 if pos % 4 else 0.55)
        # spiccato strings on 16ths: root, fifth, octave, fifth
        nn = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12][k16 % 4]
        m = int(beat / 4 * 0.9 * SR); tt_ = np.arange(m) / SR
        st = lp(saw(midi(nn), tt_, 16), 1800) * np.exp(-tt_ * 18) * np.minimum(1, tt_ / 0.006)
        add(out, st, t, (0.06 if k16 % 4 == 0 else 0.04) * g, 0.35 + 0.3 * ((k16 // 2) % 2))
        t += beat / 4; k16 += 1
    scene_hits(out, starts, rng, gain=1.15, low=34, mid=85)
    mix = reverb(out[:n], 2.8, 0.24, rng, bright=4200, decay=2.6)
    return finish(mix, 3.0)

# ---------------------------------------------------------------- signal
def signal(scenes, a=1, b=None, seed=31):
    rng = np.random.default_rng(seed); bpm = 84; beat = 60 / bpm
    starts, total, t0, t1 = timeline_range(scenes, a, b); n = int(total * SR)
    out = np.zeros((n + SR * 4, 2))
    AM = [45, 52, 57, 60, 64]; F = [41, 48, 53, 57, 60]; DM = [38, 50, 53, 57, 62]; E = [40, 52, 56, 59, 64]
    prog = [AM, AM, F, DM, E, AM, F, E, AM]
    # sub bass + airy pad per scene
    for k, (s, L) in enumerate(zip(starts, scenes)):
        ch = prog[k % len(prog)]; m = int((L + 1.4) * SR); tt = np.arange(m) / SR; e = tc.env_adsr(m, 0.8, 1.4)
        sub = np.sin(2 * math.pi * midi(ch[0]) * tt) + 0.35 * np.sin(2 * math.pi * midi(ch[0] + 12) * tt)
        add(out, sub * e, s, 0.10)
        air = bp(rng.standard_normal(m), 2500, 6000) * e * 0.5
        for nn in ch[2:4]:
            air += np.sin(2 * math.pi * midi(nn + 24) * tt) * 0.25 * e * (0.5 + 0.5 * np.sin(2 * math.pi * 0.3 * tt + nn))
        add(out, air, s, 0.018, rng.uniform(0.3, 0.7))
    # sparse bells: a few per scene, chord tones, inharmonic partials
    for k, (s, L) in enumerate(zip(starts, scenes)):
        ch = prog[k % len(prog)]; t = s + 0.25
        while t < s + L - 0.3:
            nn = ch[rng.integers(2, len(ch))] + 12; f = midi(nn); m = int(2.6 * SR); tt = np.arange(m) / SR
            bell = sum(amp * np.sin(2 * math.pi * f * r * tt) * np.exp(-tt * d) for r, amp, d in ((1, 1, 1.6), (2.76, 0.45, 3.5), (5.4, 0.2, 6), (8.9, 0.08, 9)))
            add(out, bell * np.minimum(1, tt / 0.003), t, 0.05, rng.uniform(0.2, 0.8))
            t += beat * rng.choice([1, 1.5, 2])
    # telemetry blips and slow heartbeat in the timeline
    t = t0; k8 = 0
    while t < t1 - 0.05:
        g = min(1, (t - t0) / 1.2) * min(1, (t1 - t) / 0.8)
        if k8 % 4 == 0:   # heartbeat: double thump on beat 1
            for off, v in ((0, 1.0), (0.22, 0.65)):
                m = int(0.4 * SR); tt = np.arange(m) / SR
                hb = np.sin(2 * math.pi * (52 + 40 * np.exp(-tt * 20)) * tt) * np.exp(-tt * 10) + 0.35 * np.sin(2 * math.pi * 118 * tt) * np.exp(-tt * 16)
                add(out, hb, t + off, 0.33 * v * g)
        if rng.random() < 0.55:   # blips
            f = rng.choice([1320, 1560, 1760, 2090]); m = int(0.045 * SR); tt = np.arange(m) / SR
            blip = np.sign(np.sin(2 * math.pi * f * tt)) * 0.5 * np.exp(-tt * 50)
            add(out, lp(blip, 5000), t + rng.choice([0, beat / 4]), 0.022 * g, rng.uniform(0.15, 0.85))
        m = int(0.03 * SR); tick = hp(rng.standard_normal(m), 8000) * np.exp(-np.arange(m) / SR * 150)
        add(out, tick, t, 0.02 * g, 0.5)
        t += beat / 2; k8 += 1
    scene_hits(out, starts, rng, gain=0.75, low=36, mid=100)
    mix = reverb(out[:n], 3.4, 0.3, rng, bright=5500, decay=2.0)
    return finish(mix, 3.2)

def theme_for(date):
    return THEMES[date.timetuple().tm_yday % len(THEMES)]

def build(theme, scenes, pulse_from=1, pulse_to=None):
    if theme == "tension": return tc.build(scenes, pulse_from, pulse_to, 100, 7)
    return {"briefing": briefing, "frontline": frontline, "signal": signal}[theme](scenes, pulse_from, pulse_to)

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out"); ap.add_argument("--scenes", required=True)
    ap.add_argument("--theme", default="auto", choices=["auto"] + THEMES)
    ap.add_argument("--date", default=None, help="YYYY-MM-DD used by --theme auto (default: today)")
    ap.add_argument("--pulse-from", type=int, default=1); ap.add_argument("--pulse-to", type=int, default=None)
    a = ap.parse_args()
    scenes = [float(s) for s in a.scenes.split(",")]
    d = datetime.date.fromisoformat(a.date) if a.date else datetime.date.today()
    theme = theme_for(d) if a.theme == "auto" else a.theme
    mix = build(theme, scenes, a.pulse_from, a.pulse_to)
    wavfile.write(a.out, SR, (mix * 32767).astype(np.int16))
    print("wrote", a.out, "theme", theme, round(len(mix) / SR, 2), "s")
