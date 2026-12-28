"""Makes assets/audio/{music,voice,effects}.wav from the song, the voice takes and a few real sounds.
Run with a Python that has numpy and scipy:  python tools/mix.py <ffmpeg> <folder with the HyperFrames sound files>"""
import json, os, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, sosfiltfilt
L = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); FF, SFX = sys.argv[1:3]; SR = 48000; DUR = 66; N = SR * DUR
def load(f): return np.frombuffer(subprocess.run([FF, "-v", "error", "-i", f, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
def fade(x, a=0.006, b=0.02):
    x = x.copy(); i, o = int(a * SR), int(b * SR); x[:i] *= np.linspace(0, 1, i)[:, None]; x[-o:] *= np.linspace(1, 0, o)[:, None]; return x
def put(bus, x, t, g=1.0):
    i = int(round(t * SR)); j = min(N, i + len(x)); bus[i:j] += x[: j - i] * g
os.makedirs(L + "/assets/audio", exist_ok=True); rng = np.random.default_rng(4)

# Voice: each line cut from its take, cleaned below 80 Hz, set to one loudness.
cues = json.load(open(L + "/film/cues.json"))["lines"]; takes = {}; voice = np.zeros((N, 2)); talk = np.zeros(N)
hp = butter(2, 85, "highpass", fs=SR, output="sos")
for c in cues:
    t = takes.setdefault(c["take"], sosfiltfilt(hp, load(f'{L}/assets/voice/takes/{c["take"]}.mp3'), axis=0))
    x = fade(t[int(c["in"] * SR): int(c["out"] * SR)], 0.012, 0.04); loud = x[np.abs(x).max(1) > 0.02]
    put(voice, x, c["at"], 0.118 / rms(loud)); talk[int(max(0, c["at"] - 0.12) * SR): int((c["at"] + c["out"] - c["in"] + 0.15) * SR)] = 1
pk = np.abs(voice).max(1); env = np.maximum.accumulate(pk) * 0; k = np.exp(-1 / (0.06 * SR)); e = 0.0
for i in range(0, N, 24): e = max(pk[i:i + 24].max(), e * k ** 24); env[i:i + 24] = e
voice *= np.minimum(1, (0.36 / np.maximum(env, 1e-6)) ** 0.75)[:, None]  # soft limit on loud syllables

# Music: bars 1-15, then straight to bar 72, so the strongest hit lands on 30 s and the song's own ending on 63.5 s.
song = load(L + "/assets/music/digital-lemonade.mp3"); music = np.zeros((N, 2)); pre = 0.012
a = song[: int((30 - pre) * SR)]; b = song[int((142 - pre) * SR): int((142 + 36) * SR)]; music[: len(a)] = a; music[len(a): len(a) + len(b)] = b[: N - len(a)]
z = int(0.008 * SR); music[len(a) - z: len(a)] = a[-z:] * np.linspace(1, 0, z)[:, None] + song[int((142 - pre) * SR) - z: int((142 - pre) * SR)] * np.linspace(0, 1, z)[:, None]
sm = sosfiltfilt(butter(1, 3.2, "lowpass", fs=SR, output="sos"), talk); sm = np.clip(sm, 0, 1)
music *= (0.54 * (1 - sm) + 0.155 * sm)[:, None]; music[: int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]

# Effects: keys, clicks, bubbles, and the highlighter.
fx = np.zeros((N, 2)); s = {n: load(f"{SFX}/{n}.mp3") for n in ["key-press", "click", "click-soft", "pop", "whoosh-short", "impact-bass-1"]}
def trim(x): p = np.abs(x).max(1); return x[max(0, int(np.argmax(p > p.max() * 0.08)) - 48):]
s = {n: trim(x) / np.abs(x).max() for n, x in s.items()}
def spread(text, w, end):
    out = []; P = text.split(" ")
    for i, p in enumerate(P):
        a = w[i]; b = min(w[i + 1] if i + 1 < len(w) else end, a + 0.42); n = len(p) + (i < len(P) - 1); out += [a + (b - a) * 0.92 * j / n for j in range(n)]
    return out
C = {c["id"]: dict(at=c["at"], end=c["at"] + c["out"] - c["in"], w=[c["at"] + w - c["in"] for w in c["words"]]) for c in cues}
keys = spread("How do I integrate x cos x? My exam is tomorrow.", C["m1a"]["w"] + C["m1b"]["w"], C["m1b"]["end"])
w4, v4 = C["m4a"]["w"], C["m4b"]["w"]; keys += spread("sin x, and that is −cos x", [w4[0], w4[1], v4[0], v4[1], v4[1] + .3, v4[2] + .1, v4[4]], C["m4b"]["end"] - .2)
keys += [40.3 + i * 0.032 for i in range(0, 28, 2)]
last = -1
for t in keys:
    if t - last < 0.055: continue
    last = t; q = rng.uniform(-0.25, 0.25); put(fx, fade(s["key-press"][: int(0.12 * SR)]) * [1 - q, 1 + q], t, rng.uniform(0.045, 0.085))
for t in (9, 41.5, 48.6, 51.7, 54.5): put(fx, s["click"][: int(0.3 * SR)], t - 0.004, 0.26)
put(fx, s["click-soft"][: int(0.3 * SR)], 29.55, 0.22)
for t in (9.5, C["m2a"]["at"], C["m3a"]["at"]): put(fx, s["pop"], t, 0.11)
def pen(t, d, g=0.05):  # felt on paper: soft band noise that follows the stroke
    n = int(d * SR); x = rng.normal(size=(n, 2)); x = sosfilt(butter(2, [1500, 5200], "bandpass", fs=SR, output="sos"), x, axis=0); u = np.linspace(0, 1, n)
    grain = 1 + 0.35 * sosfilt(butter(1, 28, "lowpass", fs=SR, output="sos"), rng.normal(size=n)) * 12
    put(fx, x / np.abs(x).max() * (np.sin(np.pi * u) ** 0.7 * np.clip(grain, 0.3, 1.7))[:, None], t, g)
pen(12.05, 2.6, 0.035); pen(17.12, 1.0); pen(24.1, 0.95); pen(47.6, 0.5, 0.08); pen(C["n13"]["w"][5] - 0.05, 0.6, 0.06); pen(56.05, 0.95, 0.10)
put(fx, s["whoosh-short"], 3.62, 0.20); put(fx, s["whoosh-short"], 39.55, 0.14); put(fx, s["whoosh-short"], 41.62, 0.18); put(fx, s["whoosh-short"], 55.5, 0.18)
for c in range(23): put(fx, s["click-soft"][: int(0.05 * SR)], 45.33 + c / 23 * 0.32, 0.05 + 0.002 * c)   # the questions landing in their row
put(fx, s["pop"], 1.0, 0.14); put(fx, s["impact-bass-1"], 30, 0.09); put(fx, s["impact-bass-1"], 63.5, 0.10); put(fx, s["pop"], 63.5, 0.24)

g = 10 ** (3.4 / 20)
mix = (music + voice + fx) * g; peak = np.abs(mix).max(); print("peak before limit %.2f dB" % (20 * np.log10(peak)))
if peak > 0.80:  # one shared limiter curve, so the three files still add up to the same thing
    p = np.abs(mix).max(1); need = np.minimum(1, 0.80 / np.maximum(p, 1e-9)); w = int(0.004 * SR)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = g * uniform_filter1d(minimum_filter1d(need, 2 * w + 1), w)[:, None]
for n, x in (("music", music), ("voice", voice), ("effects", fx)): wavfile.write(f"{L}/assets/audio/{n}.wav", SR, (np.clip(x * g, -1, 1) * 32767).astype(np.int16))
wavfile.write(sys.argv[3], SR, (np.clip((music + voice + fx) * g, -1, 1) * 32767).astype(np.int16))
def lv(x, a, b): return 20 * np.log10(rms((x * g)[int(a * SR): int(b * SR)]))
for a, b in ((0.3, 2), (5, 8.5), (9.4, 11.8), (12.1, 14.7), (17.2, 19.6), (30.3, 31.7), (31.8, 32), (36.5, 38), (42.3, 44.9), (50.6, 57.8), (60, 62.4)): print("%5.1f-%4.1f  voice %6.1f  music %6.1f  fx %6.1f" % (a, b, lv(voice, a, b), lv(music, a, b), lv(fx, a, b)))
