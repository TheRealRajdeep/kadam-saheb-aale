"""Synthesises every sound in the game from scratch → public/audio/*.webm (Opus). No samples, so no licences to track."""
import pathlib
import subprocess
import tempfile
import wave

import numpy as np
from scipy import signal

SR = 48000
OUT = pathlib.Path(__file__).resolve().parents[1] / "public" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(47)
TAU = 2 * np.pi


def t(d):
    return np.arange(int(SR * d)) / SR


def white(d):
    return rng.standard_normal(int(SR * d))


def band(x, lo=None, hi=None, order=2):
    if lo and hi:
        sos = signal.butter(order, [lo, hi], "bandpass", fs=SR, output="sos")
    elif lo:
        sos = signal.butter(order, lo, "highpass", fs=SR, output="sos")
    else:
        sos = signal.butter(order, hi, "lowpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def env(d, a=0.002, decay=None):
    x = t(d)
    e = np.minimum(1, x / a)
    return e * np.exp(-x / decay) if decay else e


def modal(d, modes, strike=0.0008):
    """Struck resonator: (frequency, decay seconds, gain)."""
    x = t(d)
    out = sum(g * np.sin(TAU * f * x + rng.random() * 6) * np.exp(-x / k) for f, k, g in modes)
    n = int(SR * strike * 4)
    out[:n] *= np.linspace(0, 1, n) ** 0.5
    return out


def put(buf, x, at, gain=1.0):
    i = int(at * SR)
    n = min(len(x), len(buf) - i)
    if n > 0:
        buf[i:i + n] += x[:n] * gain
    return buf


def slow(d, rate, lo=0.0, hi=1.0):
    """Smooth random control signal."""
    k = max(4, int(d * rate) + 4)
    p = rng.random(k)
    return lo + (hi - lo) * np.interp(np.linspace(0, k - 1, int(SR * d)), np.arange(k), p)


def room(x, size=0.16, mix=0.18, tail=None):
    tail = tail or size * 3
    ir = white(tail) * np.exp(-t(tail) / size)
    ir = band(ir, 220, 5200)
    wet = signal.fftconvolve(np.concatenate([x, np.zeros(len(ir))]), ir / np.sqrt((ir ** 2).sum()))[: len(x) + len(ir)]
    return np.concatenate([x, np.zeros(len(ir))]) * (1 - mix) + wet * mix


def loopable(x, fade=0.6):
    n = int(SR * fade)
    r = np.sqrt(np.linspace(0, 1, n))
    y = x[:-n].copy()
    y[:n] = y[:n] * r + x[-n:] * r[::-1]
    return y


def steel(f, d=0.5, bright=1.0):
    return modal(d, [(f, 0.16, 1), (f * 2.76, 0.11, 0.6 * bright), (f * 5.4, 0.07, 0.42 * bright), (f * 8.93, 0.035, 0.25 * bright), (f * 1.51, 0.09, 0.3)])


def save(name, x, peak=0.8, rate="64k"):
    x = np.asarray(x, float)
    x = x - x.mean()
    x = x / (np.abs(x).max() + 1e-9) * peak
    n = min(len(x) // 2, int(SR * 0.004))
    if not name.startswith("~"):
        x[-n:] *= np.linspace(1, 0, n)
    name = name.lstrip("~")
    with tempfile.TemporaryDirectory() as d:
        p = pathlib.Path(d) / "a.wav"
        with wave.open(str(p), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((x * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(p), "-c:a", "libopus", "-b:a", rate, str(OUT / f"{name}.webm")], check=True)


# ---------------------------------------------------------------- rooms

def fridge_hum():
    d = 6.6
    x = t(d)
    wob = 1 + 0.0015 * np.sin(TAU * 0.4 * x)
    hum = sum(g * np.sin(TAU * f * wob * x + p) for f, g, p in ((50, 0.7, 0), (100, 1.0, 1), (150, 0.35, 2), (200, 0.45, 0.4), (300, 0.16, 1.4), (400, 0.09, 2.2)))
    return loopable(hum * (0.92 + 0.08 * slow(d, 2)) + band(white(d), 90, 420) * 0.35)


def fan_whir():
    d = 4.6
    x = t(d)
    return loopable(band(white(d), 380, 2600) * (0.8 + 0.2 * np.sin(TAU * 23 * x)) + 0.25 * np.sin(TAU * 184 * x) + 0.1 * np.sin(TAU * 368 * x))


def road():
    d = 12.6
    x = band(white(d), 45, 420) * slow(d, 0.5, 0.5, 1) + band(white(d), 600, 2400) * 0.10 * slow(d, 0.7, 0.2, 1)
    for _ in range(2):
        at, f = rng.random() * 8, rng.uniform(330, 420)
        h = t(0.22)
        put(x, (signal.sawtooth(TAU * f * h) + signal.sawtooth(TAU * f * 1.26 * h)) * np.hanning(len(h)) ** 0.3, at, 0.05)
    return loopable(x, 1.2)


def truck():
    d = 5.2
    x = t(d)
    u = (x - 2.3) / 1.0
    amp = 1 / (1 + u * u * 1.8)
    phase = np.cumsum(TAU * 62 * (1 - 0.09 * np.tanh(u * 1.4)) / SR)
    eng = sum(np.sin(phase * k + k) / k ** 0.8 for k in (1, 2, 3, 4, 6, 9)) * (0.8 + 0.2 * np.sin(phase * 0.5))
    return np.hanning(len(x)) ** 0.35 * amp * (eng * 0.6 + band(white(d), 70, 900) * 1.3)


def street():
    d = 12.6
    x = band(white(d), 80, 700) * slow(d, 0.8, 0.5, 1)
    for _ in range(26):  # indistinct voices
        n = rng.uniform(0.12, 0.34)
        h = t(n)
        f0 = rng.uniform(110, 230)
        v = signal.sawtooth(TAU * f0 * (1 + 0.04 * np.sin(TAU * 4 * h)) * h)
        v = band(v, rng.uniform(350, 600), rng.uniform(1100, 1900))
        put(x, v * np.hanning(len(h)), rng.random() * (d - 1), 0.16)
    for _ in range(3):
        at, f = rng.random() * 10, rng.uniform(520, 700)
        for k in range(2):
            h = t(0.10)
            put(x, np.sign(np.sin(TAU * f * h)) * np.hanning(len(h)), at + k * 0.16, 0.06)
    return loopable(x, 1.2)


def burner():
    d = 4.6
    return loopable(band(white(d), 900, 7000) * slow(d, 12, 0.75, 1) + band(white(d), 60, 240) * 0.5)


def lid_rattle():
    x = np.zeros(int(SR * 1.5))
    at = 0.0
    for i in range(9):
        put(x, steel(rng.uniform(760, 820), 0.22, 0.8), at, 0.9 * np.exp(-i * 0.12) * rng.uniform(0.5, 1))
        at += rng.uniform(0.055, 0.13)
    return room(x, 0.12, 0.14)


def steel_clink():
    x = np.zeros(int(SR * 1.0))
    put(x, steel(1730, 0.5), 0.0, 0.8)
    put(x, steel(2240, 0.4), 0.13, 0.45)
    put(x, steel(1640, 0.5), 0.31, 0.3)
    return room(x, 0.14, 0.2)


def teaspoon():
    x = np.zeros(int(SR * 1.1))
    for i, at in enumerate((0, 0.16, 0.31, 0.47, 0.66)):
        put(x, modal(0.45, [(3150 + i * 18, 0.12, 1), (5230, 0.08, 0.5), (7480, 0.04, 0.3), (1480, 0.05, 0.3)]), at, (1, 0.6, 0.7, 0.5, 0.9)[i])
    return room(x, 0.12, 0.16)


def bottle_clink():
    x = np.zeros(int(SR * 1.0))
    for at, f, g in ((0, 2480, 1), (0.09, 2730, 0.6), (0.26, 2390, 0.35)):
        put(x, modal(0.6, [(f, 0.2, 1), (f * 1.83, 0.13, 0.5), (f * 2.9, 0.06, 0.35)]), at, g)
    return room(x, 0.15, 0.18)


def clock_tick():
    x = np.zeros(SR * 2)
    for at, f, g in ((0, 2600, 1), (1.0, 2150, 0.8)):
        put(x, modal(0.06, [(f, 0.006, 1), (f * 2.3, 0.003, 0.7), (640, 0.010, 0.5)]), at, g)
    return x


def fly_buzz():
    d = 4.6
    x = t(d)
    f = 196 + 14 * slow(d, 5, -1, 1)
    p = np.cumsum(TAU * f / SR)
    return loopable(band(signal.sawtooth(p) + 0.6 * signal.sawtooth(p * 1.031 + 1), 180, 3400) * slow(d, 4, 0.15, 1))


# ---------------------------------------------------------------- tools and props

def fridge_open():
    x = np.zeros(int(SR * 0.9))
    put(x, band(white(0.10), 120, 900) * env(0.10, 0.002, 0.018), 0.0, 1.4)
    put(x, modal(0.12, [(92, 0.03, 1), (170, 0.02, 0.5)]), 0.01, 1.2)
    put(x, band(white(0.6), 500, 3000) * np.hanning(int(SR * 0.6)), 0.05, 0.10)
    return room(x, 0.10, 0.1)


def fridge_close():
    x = np.zeros(int(SR * 0.8))
    put(x, modal(0.3, [(74, 0.07, 1), (121, 0.05, 0.7), (240, 0.02, 0.3)]), 0.02, 1.4)
    put(x, band(white(0.12), 90, 700) * env(0.12, 0.003, 0.03), 0.02, 0.9)
    put(x, steel(1900, 0.2, 0.5), 0.05, 0.05)
    return room(x, 0.10, 0.1)


def torch_click():
    x = np.zeros(int(SR * 0.12))
    put(x, modal(0.04, [(3100, 0.004, 1), (5200, 0.003, 0.8), (900, 0.006, 0.6)]), 0, 1)
    put(x, modal(0.04, [(2500, 0.004, 1), (4100, 0.003, 0.6)]), 0.032, 0.6)
    return x


def paper(d=0.34, flip=1.0):
    n = band(white(d), 1400, 9000)
    crackle = (rng.random(len(n)) > 0.997) * rng.standard_normal(len(n)) * 6
    return (n * slow(d, 60, 0.1, 1) + band(crackle, 1500, 8000)) * np.hanning(len(n)) ** flip


def notebook_close():
    x = np.zeros(int(SR * 0.3))
    put(x, paper(0.12), 0, 0.4)
    put(x, modal(0.12, [(210, 0.018, 1), (340, 0.012, 0.6)]), 0.09, 1)
    put(x, band(white(0.05), 300, 2400) * env(0.05, 0.001, 0.01), 0.09, 0.7)
    return x


def case_latch():
    x = np.zeros(int(SR * 0.42))
    for at, g in ((0, 1), (0.11, 0.8)):
        put(x, modal(0.07, [(2300, 0.008, 1), (3900, 0.005, 0.7), (640, 0.012, 0.7)]), at, g)
    put(x, modal(0.14, [(180, 0.025, 1), (310, 0.016, 0.5)]), 0.22, 0.8)
    return x


def plip():
    d = 0.16
    x = t(d)
    f = 900 + 1500 * (x / d) ** 0.6
    return np.sin(np.cumsum(TAU * f / SR)) * np.exp(-x / 0.028) * np.minimum(1, x / 0.002)


def bubbles(d, rate, lo, hi):
    x = np.zeros(int(SR * d))
    for _ in range(int(d * rate)):
        n = rng.uniform(0.02, 0.06)
        h = t(n)
        f = rng.uniform(lo, hi) * (1 + 0.5 * h / n)
        put(x, np.sin(np.cumsum(TAU * f / SR)) * np.exp(-h / (n * 0.3)) * np.minimum(1, h / 0.002), rng.random() * (d - 0.1), rng.uniform(0.2, 1))
    return x


def water_pour():
    return loopable(bubbles(3.6, 90, 500, 1900) + band(white(3.6), 1200, 6000) * 0.10)


def tap_run():
    return loopable(band(white(4.6), 700, 8000) * 0.5 * slow(4.6, 14, 0.8, 1) + bubbles(4.6, 60, 260, 900) * 0.5)


def soap(full):
    x = np.zeros(int(SR * 0.5))
    put(x, modal(0.05, [(1500, 0.006, 1), (2700, 0.004, 0.6)]), 0, 0.8)
    if full:
        put(x, band(white(0.13), 250, 1300) * np.hanning(int(SR * 0.13)), 0.05, 0.6)
        put(x, plip(), 0.16, 0.3)
    else:
        for at in (0.05, 0.12, 0.17):
            put(x, band(white(0.10), 1500, 6500) * np.hanning(int(SR * 0.10)), at, 0.5)
    put(x, modal(0.05, [(1250, 0.006, 1), (2300, 0.004, 0.5)]), 0.33, 0.5)
    return x


def rat_scurry():
    x = np.zeros(int(SR * 1.0))
    at = 0.0
    while at < 0.8:
        put(x, band(white(0.018), 2200, 8500) * env(0.018, 0.0008, 0.004), at, rng.uniform(0.35, 1))
        at += rng.uniform(0.022, 0.05)
    put(x, band(white(0.22), 1800, 6000) * np.hanning(int(SR * 0.22)), 0.05, 0.25)
    for at2 in (0.62, 0.71):
        h = t(0.05)
        put(x, np.sin(TAU * (5200 + 900 * np.sin(TAU * 20 * h)) * h) * np.hanning(len(h)), at2, 0.12)
    return x


# ---------------------------------------------------------------- interface

def pencil_tick():
    x = np.zeros(int(SR * 0.26))
    put(x, band(white(0.06), 1800, 7000) * np.hanning(int(SR * 0.06)), 0.0, 0.7)
    put(x, band(white(0.12), 2200, 8500) * np.hanning(int(SR * 0.12)) ** 0.7, 0.075, 1)
    return x


def detect_beeps():
    x = np.zeros(int(SR * 0.42))
    for at in (0, 0.19):
        h = t(0.115)
        tone = np.tanh(3 * np.sin(TAU * 1480 * h)) * np.minimum(1, np.minimum(h, 0.115 - h) / 0.003)
        put(x, band(tone, 300, 5200), at, 1)
    return x


def clear_chime():
    return modal(1.5, [(1046.5, 0.45, 1), (2093, 0.28, 0.34), (3139, 0.14, 0.12), (1568, 0.38, 0.42)], 0.004)


def pulse():
    h = t(0.16)
    return np.sin(TAU * 660 * h) * np.hanning(len(h)) + 0.4 * np.sin(TAU * 1320 * h) * np.hanning(len(h))


def stamp():
    x = np.zeros(int(SR * 0.4))
    put(x, modal(0.2, [(95, 0.035, 1), (168, 0.025, 0.7), (420, 0.010, 0.4)]), 0.0, 1.3)
    put(x, band(white(0.06), 200, 2600) * env(0.06, 0.001, 0.012), 0.0, 1)
    put(x, modal(0.06, [(1700, 0.008, 1)]), 0.15, 0.2)
    return room(x, 0.08, 0.1)


def cash():
    x = np.zeros(int(SR * 0.7))
    for at in (0, 0.13, 0.24, 0.36):
        put(x, paper(0.12, 0.6), at, rng.uniform(0.6, 1))
    return x


def footstep():
    x = np.zeros(int(SR * 0.16))
    put(x, modal(0.09, [(88, 0.016, 1), (150, 0.011, 0.6)]), 0, 1)
    put(x, band(white(0.07), 500, 3600) * env(0.07, 0.002, 0.014), 0.004, 0.45)
    return x


def arrive_dhaba():
    x = np.zeros(int(SR * 5.0))
    put(x, truck()[int(SR * 1.4):], 0, 0.9)
    for at, f in ((1.0, 840), (1.12, 1120), (1.3, 930), (2.0, 1010)):
        put(x, steel(f, 0.6), at, 0.22)
    return x


SOUNDS = {
    "~fridge-hum": fridge_hum, "~fridge-fan": fan_whir, "~road": road, "truck-pass": truck, "~street": street, "~burner": burner, "lid-rattle": lid_rattle,
    "steel-clink": steel_clink, "teaspoon": teaspoon, "bottle-clink": bottle_clink, "~clock-tick": clock_tick, "~fly-buzz": fly_buzz,
    "fridge-open": fridge_open, "fridge-close": fridge_close, "torch-click": torch_click, "page": paper, "notebook-close": notebook_close,
    "case-latch": case_latch, "spoon-tap": lambda: room(steel(1980, 0.5), 0.08, 0.1), "dropper-plip": plip, "~water-pour": water_pour, "~tap-run": tap_run,
    "soap-pump": lambda: soap(True), "soap-air": lambda: soap(False), "rat-scurry": rat_scurry, "pencil-tick": pencil_tick, "detect": detect_beeps,
    "clear": clear_chime, "pulse": pulse, "stamp": stamp, "cash": cash, "footstep": footstep, "arrive-dhaba": arrive_dhaba,
    "arrive-cafe": teaspoon, "paper": lambda: paper(0.5, 0.8),
}
for name, make in SOUNDS.items():
    save(name, make())
total = sum(p.stat().st_size for p in OUT.glob("*.webm"))
print(len(SOUNDS), "sounds", total // 1024, "KB")
