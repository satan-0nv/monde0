"""Synthetise tous les sons de MONDE 0 (numpy + ffmpeg). Usage : python generer_sons.py"""
import sys
import json, subprocess, zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np

RP = Path(__file__).resolve().parent.parent / "resource_pack"
NS, SR = "monde0", 44100
OUT = RP / f"sounds/{NS}"
rng = np.random.default_rng(404)


def N(d): return int(SR * d + 1e-6)
def T(d): return np.arange(N(d)) / SR
def noise(d): return rng.normal(0, 1, N(d))


def band(x, lo, hi):
    """Filtre passe-bande doux par FFT."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / (1 + (f / hi) ** 6)
    if lo:
        g *= 1 - 1 / (1 + (f / lo) ** 6)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def osc(freq, d=None):
    """Sinus a frequence fixe ou variable (tableau)."""
    f = np.full(N(d), float(freq)) if np.isscalar(freq) else np.asarray(freq, float)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def drift(d, base, depth, rate):
    """Frequence qui derive lentement au hasard."""
    n = N(d)
    k = max(4, int(d * rate) + 2)
    return base + depth * np.interp(np.linspace(0, k - 1, n), np.arange(k), rng.uniform(-1, 1, k))


def env(d, a, r, curve=1.0):
    n = N(d)
    e = np.ones(n)
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr) ** curve
    return e


def dec(d, k): return np.exp(-T(d) * k)
def sat(x, g): return np.tanh(x * g)
def norm(x): return x / (np.abs(x).max() + 1e-9)


def mix(d, *parts):
    out = np.zeros(N(d))
    for at, x, g in parts:
        i = int(at * SR)
        x = x[:max(0, len(out) - i)]
        out[i:i + len(x)] += x * g
    return out


def reverb(x, tail, dark=1800, wet=.5):
    """Convolution avec une queue de bruit : grande salle vide."""
    ir = band(noise(tail) * dec(tail, 5 / tail), 40, dark)
    n = len(x) + len(ir)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
    return norm(np.pad(norm(x) * (1 - wet), (0, n - len(x))) + norm(y) * wet)


def formant(src, freqs, width=.12):
    return norm(sum(band(src, f * (1 - width), f * (1 + width)) for f in freqs))


def thud(f0=62, d=1.2, k=5):
    """Coup sourd : grave descendant + harmoniques audibles sur de petits haut-parleurs."""
    f = f0 * (1 + 1.6 * np.exp(-T(d) * 32))
    return norm(sat(osc(f) * dec(d, k), 3) * .9 + sat(osc(f * 2) * dec(d, k * 1.3), 2) * .6 + sat(osc(f * 3.1) * dec(d, k * 1.8), 2) * .35 + band(noise(d), 60, 420) * dec(d, 26) * .7)


def growl(d, f, rough=26):
    fr = drift(d, f, f * .18, 6)
    ph = np.cumsum(fr) / SR
    saw = 2 * (ph % 1) - 1
    return norm(sat(saw * (1 + .8 * osc(drift(d, rough, 7, 5))) + band(noise(d), 80, 900) * .5, 1.8))


# ----------------------------------------------------------------- sons
def drone(d, f, seed_dep=1.5, air=.16):
    x = sum(osc(drift(d, f * m, seed_dep * m, .5)) * g for m, g in ((1, .8), (1.008, .7), (1.5, .6), (2.02, 1), (3.03, .75), (4.1, .45)))
    x = sat(x * (.65 + .35 * osc(drift(d, .13, .05, .3))), 1.2)
    return norm(norm(x) + norm(band(noise(d), 60, 480)) * air * 2) * env(d, 5, 6)


def s_drone_1(): return drone(32, 41)
def s_drone_2(): return norm(drone(34, 36.7, 2.5, .24) + mix(34, *[(t, reverb(thud(48, 2, 3), 3, 700), .55) for t in (7, 15.5, 16.6, 27)]))


def s_drone_3():
    d = 36
    metal = sum(osc(drift(d, f, f * .012, 1)) * .16 for f in (211, 223, 317, 331, 466, 494))
    return norm(drone(d, 32.7, 3, .3) + metal * (.5 + .5 * osc(.07, d)) ** 2 * env(d, 9, 9) + mix(d, (11, reverb(growl(4, 38), 4, 500) , .5), (24, reverb(growl(5, 31), 4, 450), .6)))


def s_battement():
    b = mix(1.0, (0, thud(56, .5, 11), 1), (.27, thud(48, .5, 12), .72))
    return norm(band(b, 20, 420))


def s_battement_long():
    return norm(mix(13, *[(sum(max(.52, 1.05 - .045 * j) for j in range(i)), s_battement(), .5 + .035 * i) for i in range(16)]) * env(13, .1, 1))


def s_infra():
    d = 7
    return norm(sat(osc(drift(d, 34, 5, 3)) * (1 + .5 * osc(5.5, d)), 3) + sat(osc(drift(d, 69, 8, 3)), 2) * .95 + sat(osc(drift(d, 104, 9, 3)), 2) * .4 + band(noise(d), 30, 190) * 1.6) * env(d, 2.2, 3)


def s_grondement():
    d = 6
    return reverb(norm(growl(d, 33, 13) + norm(band(noise(d), 30, 190)) * .9) * env(d, 1.4, 2.6), 3, 520, .45)


def knock(gaps, f=74):
    t, p = 0, []
    for g in gaps:
        p.append((t, thud(f * rng.uniform(.94, 1.06), .6, 11), rng.uniform(.8, 1)))
        t += g
    return reverb(mix(t + .8, *p), 1.6, 900, .35)


def s_coup_sourd_1(): return reverb(thud(44, 1.8, 3.4), 3, 480, .4)
def s_coup_sourd_2(): return reverb(thud(37, 2.2, 2.8), 3.4, 380, .45)
def s_coup_sourd_3(): return reverb(mix(2.4, (0, thud(50, 1, 6), .8), (.5, thud(40, 1.8, 3), 1)), 3, 450, .4)
def s_toc_mur_1(): return knock((.42, .42, .42))
def s_toc_mur_2(): return knock((.26, .3, .9, .2, .2, .2))
def s_toc_mur_3(): return knock((1.1, 1.0, .3, .16, .13, .11, .1, .1), 66)


def s_impact():
    return reverb(sat(mix(2.6, (0, thud(33, 2.6, 2), 1), (0, band(noise(2.2), 40, 700) * dec(2.2, 5), 1.2)), 2.2), 4, 600, .4)


def s_pas_1(): return norm(mix(.5, (0, thud(70, .4, 17), 1), (.02, band(noise(.3), 250, 1900) * dec(.3, 26), .22)))
def s_pas_2(): return norm(mix(.5, (0, thud(62, .4, 16), 1), (.03, band(noise(.3), 200, 1500) * dec(.3, 22), .25)))
def s_pas_geant(): return reverb(sat(thud(29, 2.2, 2.4), 2), 3.4, 320, .4)


def s_respiration():
    parts, t = [], 0
    for i in range(3):
        inh = formant(noise(1.15), (480, 1150, 2300), .3) * env(1.15, .75, .25)
        exh = (formant(noise(1.6), (330, 760, 1500), .35) + growl(1.6, 52, 21) * .3) * env(1.6, .2, 1.2)
        parts += [(t, inh, .55), (t + 1.3, exh, .9)]
        t += 3.2
    return reverb(mix(t, *parts), .8, 1500, .2)


def voice(d, f0, rate, breath=1.0):
    """Syllabes inintelligibles."""
    out, t = [], 0
    while t < d - .3:
        L = rng.uniform(.09, .24) / rate
        v = [(320, 870, 2250), (700, 1220, 2600), (400, 2000, 2550), (530, 1840, 2480), (300, 600, 2300)][rng.integers(0, 5)]
        ph = np.cumsum(drift(L + .05, f0, f0 * .1, 20)) / SR
        src = (2 * (ph % 1) - 1) * (1 - breath) + noise(L + .05)[:len(ph)] * breath
        out.append((t, formant(src, v, .16) * env(len(ph) / SR, .025, .07)[:len(ph)], rng.uniform(.5, 1)))
        t += L + (rng.uniform(.25, .5) if rng.random() < .15 else .012)
    return mix(d, *out)


def s_murmures():
    d = 8
    x = sum(np.roll(voice(d, 100, r), int(rng.uniform(0, SR))) * g for r, g in ((1, 1), (1.3, .7), (.8, .8), (1.6, .45)))
    return reverb(x * env(d, 1, 2), 2, 3500, .35)


def s_voix_inverse():
    d = 4.5
    return norm(reverb(voice(d, 68, .7, .35) * env(d, .2, .5), 2.8, 1500, .5)[::-1])


def s_statique():
    d = 3
    gate = np.repeat(rng.choice([0.05, .5, 1], int(d * 40) + 1, p=[.3, .3, .4]), SR // 40)[:int(d * SR)]
    return norm(band(noise(d), 200, 7000) * gate + sat(osc(60, d), 4) * .3) * env(d, .02, .25)


def s_glitch():
    d, out, t = 1.7, [], 0
    while t < d - .1:
        L = rng.uniform(.02, .1)
        k = rng.integers(0, 3)
        g = np.sign(osc(rng.choice([55, 110, 220, 440, 987, 1480]), L)) if k == 0 else noise(L) * .5 if k == 1 else np.sign(osc(np.linspace(1400, 60, N(L))))
        for _ in range(rng.integers(1, 5)):
            out.append((t, g, .6))
            t += L
    x = mix(d, *out)
    return norm(np.repeat(x[::5], 5)[:len(x)]) * env(d, .001, .05)


def s_erreur():
    d = 4.2
    b = sum(np.sign(osc(f, d)) * .4 for f in (98, 104, 147.5))
    gate = (T(d) % .5 < .36).astype(float)
    return norm(sat(b * gate, .8) + sat(osc(49, d), 3) * .7 + band(noise(d), 500, 5000) * .1) * env(d, .002, .3)


def scream(d, f0, rough):
    f = f0 * (1 + .45 * np.exp(-T(d) * 5) + .1 * osc(drift(d, 9, 3, 6))) * np.linspace(1.15, .7, N(d))
    x = sum((2 * ((np.cumsum(f * m) / SR) % 1) - 1) for m in (1, 1.013, 1.49, 2.03))
    x = x * (1 + .9 * osc(drift(d, rough, rough * .3, 12))) + noise(d) * 1.4
    return norm(sat(formant(x, (850, 1500, 2900, 3700), .28) * 2 + norm(x) * .35, 2.4))


def s_cri_aigu(): return reverb(mix(2.1, (0, scream(2, 640, 47), .8), (0, thud(45, 1.6, 3.5), .9)) * env(2.1, .008, .6), 1.8, 3800, .25)
def s_cri_grave(): return reverb(mix(2.9, (0, scream(2.8, 170, 31), .75), (0, growl(2.8, 41), .9), (0, thud(36, 2, 2.6), 1)) * env(2.9, .015, .9), 2.8, 1600, .3)


def s_montee():
    d = 7
    r = np.linspace(0, 1, N(d))
    x = sum(osc(f * (1 + r ** 3 * 1.6)) for f in (46, 69.5, 93, 139, 277, 293)) * r ** 2.5 + band(noise(d), 100, 2600) * r ** 4 * 2
    return norm(sat(x, 1.1)) * env(d, .5, .15)


def s_corne():
    d = 7.5
    f = drift(d, 43, 1.2, 2) * np.concatenate([np.linspace(.8, 1, N(1.2)), np.ones(N(d) - N(1.2))])
    x = sum((2 * ((np.cumsum(f * m) / SR) % 1) - 1) for m in (1, 1.006, 1.498, 2.01))
    return reverb(band(sat(norm(x), 3), 25, 620) * env(d, 1.1, 2.6), 5, 700, .5)


def s_pleurs():
    out, t = [], 0
    for i in range(9):
        L = rng.uniform(.28, .7)
        f = np.linspace(rng.uniform(430, 520), rng.uniform(290, 340), N(L)) * (1 + .03 * osc(7.5, L))
        saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
        out.append((t, formant(saw + noise(L)[:len(saw)] * .25, (620, 1250, 2900), .22) * env(L, .06, L * .5), rng.uniform(.6, 1)))
        out.append((t + L, formant(noise(.22), (1300, 2600), .4) * env(.22, .12, .08), .25))
        t += L + rng.uniform(.26, .55)
    return reverb(mix(t + .3, *out), 2.6, 1900, .45)


def s_rire():
    out, t = [], 0
    for i in range(10):
        L = .15
        f = np.full(N(L), 150 - i * 8.5) * (1 + .3 * np.exp(-T(L) * 30))
        saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
        out.append((t, formant(saw + noise(L)[:len(saw)] * .5, (640, 1080, 2400), .25) * env(L, .015, .09), 1 - i * .06))
        t += .19 + i * .017
    return reverb(mix(t + .3, *out), 2.6, 1500, .45)


def s_cliquetis():
    out, t = [], 0
    while t < 2.3:
        out.append((t, band(noise(.03), 700, 3400) * dec(.03, 170) + thud(120, .03, 60) * .4, rng.uniform(.4, 1)))
        t += abs(rng.normal(.05, .02)) + (rng.uniform(.15, .3) if rng.random() < .1 else 0) + .012
    return reverb(norm(mix(2.5, *out)) + growl(2.5, 44, 17) * .2 * env(2.5, .3, .8), 1, 2500, .25)


def s_grincement():
    d = 3.4
    f = drift(d, 205, 75, 5)
    saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
    grain = np.clip(osc(drift(d, 31, 14, 6)) * 3, 0, 1)
    return reverb(formant(saw * grain, (480, 1080, 1900), .2) * env(d, .3, .8), 1.6, 2000, .3)


def s_cloche():
    d = 7
    x = sum(osc(65 * m, d) * g * dec(d, k) for m, g, k in ((1, 1, .5), (2.0, .7, .7), (2.4, .6, .9), (3.01, .4, 1.3), (4.5, .25, 2), (5.33, .2, 2.6)))
    return reverb(norm(x) + mix(d, (0, thud(50, 1, 6), .5)), 4, 1200, .4)


def s_silence_coupe():
    """Tout s'aspire puis plus rien."""
    d = 1.8
    r = np.linspace(0, 1, N(d))
    return norm(band(noise(d), 40, 900) * r ** 3 + osc(55 * (1 + r)) * r ** 3) * env(d, .1, .004)


def s_poursuite():
    d, b = 24, .5
    p = [(i * b, thud(47 if i % 4 else 40, .5, 9), .9 if i % 2 == 0 else .55) for i in range(int(d / b))]
    p += [(i * 4 * b, growl(1.9, (36.7, 34.6, 38.9, 32.7)[i % 4]) * env(1.9, .05, .7), .5) for i in range(int(d / b / 4))]
    st = sum((2 * ((np.cumsum(drift(d, f, 3, 3)) / SR) % 1) - 1) for f in (146.8, 155.6, 220, 233))
    return norm(sat(mix(d, *p) + norm(band(st, 120, 1700)) * .3 * (.5 + .5 * osc(2, d)) * env(d, 5, 1), 1.5)) * env(d, .05, .4)


def s_finale():
    d = 48
    p = [(i, thud(41, .95, 4.5), .9) for i in range(d)] + [(i + .5, thud(52, .5, 10), .45) for i in range(16, d)]
    p += [(i * 4, growl(3.9, (32.7, 32.7, 30.9, 34.6)[i % 4], 11) * env(3.9, .2, 1.4), .55) for i in range(d // 4)]
    p += [(t, reverb(scream(1.6, 210, 28), 3, 900, .7), .25) for t in (15, 31, 43)]
    ch = [(i * 8, sum(formant(2 * ((np.cumsum(drift(8, f, 1.5, 3)) / SR) % 1) - 1, (520, 980), .3) for f in c) * env(8, 2, 2), .16)
          for i, c in enumerate([(98, 116.5, 146.8), (92.5, 116.5, 138.6), (98, 123.5, 155.6)] * 2)]
    return norm(sat(mix(d, *p, *ch), 1.6)) * env(d, .1, .5)


def s_apaisement():
    d = 26
    notes = [(1, 220), (4, 261.6), (7, 329.6), (10, 293.7), (13, 246.9), (16, 220), (19.5, 164.8)]
    p = [(t, (osc(f, 5) + osc(f * 2.003, 5) * .3) * dec(5, .9), .5) for t, f in notes]
    return reverb(norm(mix(d, *p) + drone(d, 55, .4, .05) * .25), 4, 2200, .5)


# ----------------------------------------------------------------- musique en couches : 24 s chacune, superposables
def boucle(x):
    """Fond la fin dans le debut pour que la relance ne s'entende pas."""
    return norm(x) * env(len(x) / SR, 1.2, 1.2)


def s_couche_1(): return boucle(drone(24, 38.9, 1.2, .2))


def s_couche_2():
    p = [(i * 2, thud(43 if i % 4 else 36, 1.6, 4), .9 if i % 4 == 0 else .5) for i in range(12)]
    p += [(i * 2 + 1.55, thud(58, .4, 13), .3) for i in range(12)] + [(t, reverb(growl(3, 38.9, 9) * env(3, .8, 1.5), 3, 420, .6), .4) for t in (5, 15)]
    return boucle(mix(24, *p))


def s_couche_3():
    d = 24
    cl = sum((2 * ((np.cumsum(drift(d, f, f * .012, 1.5)) / SR) % 1) - 1) for f in (155.6, 164.8, 233.1, 246.9, 369.9))
    tic = [(i * .5, band(noise(.05), 900, 3200) * dec(.05, 110), .5 if i % 2 else .8) for i in range(48)]
    return boucle(norm(band(cl, 110, 1500)) * (.45 + .55 * osc(.125, d) ** 2) * .8 + mix(d, *tic) * .22 + norm(band(noise(d), 40, 130)) * .5)


# ----------------------------------------------------------------- monstres et lieux ajoutes
def s_glas():
    """Trois coups d'une cloche fêlée, trop grave, avec une voix qui traîne dedans."""
    d = 10
    def coup(f):
        n = 6
        x = sum(osc(f * m, n) * g * dec(n, k) for m, g, k in ((.5, .8, .4), (1, 1, .6), (1.19, .7, .8), (1.51, .5, 1.1), (2.02, .6, 1.4), (2.74, .35, 2.2), (4.1, .2, 3.5)))
        return norm(x) + band(noise(n), 1800, 5200) * dec(n, 26) * .35
    voix = band(voice(d, 82, .5, .3), 120, 900) * env(d, 2.5, 3)
    return reverb(sat(mix(d, (0, coup(92), .9), (2.7, coup(92), .8), (5.4, coup(87), 1)) + norm(voix) * .3 + growl(d, 40) * .22, 1.5) * env(d, .01, 2.5), 5, 1300, .45)


def s_radio():
    d = 8
    x = band(voice(d, 105, .75, .3), 420, 2300)
    gate = np.repeat(rng.choice([.1, 1], int(d * 14) + 2, p=[.22, .78]), SR // 14)[:N(d)]
    return norm(sat(norm(x) * gate[:len(x)], 3.5) + band(noise(d), 700, 4200) * .12 + sat(osc(100, d), 3) * .1) * env(d, .05, .3)


def s_chien():
    p = [(i * .34, formant(noise(.24), (560, 1200, 2400), .4) * env(.24, .08, .12), .4) for i in range(9)]
    return reverb(norm(mix(3.6, *p) + growl(3.6, 58, 24) * env(3.6, .9, 1) * .95), .7, 1500, .2)


def s_os():
    p, t = [], .05
    while t < 1.9:
        p.append((t, band(noise(.07), 260, 2700) * dec(.07, 85) + thud(130, .07, 45) * .8, rng.uniform(.5, 1)))
        t += abs(rng.normal(.11, .07)) + .02
    return reverb(mix(2.1, *p), 1, 1700, .25)


def s_griffes():
    p = [(i * .3, sum(osc(drift(.26, f, 90, 30)) for f in (900, 1190, 1620)) * band(noise(.26), 5, 90) * env(.26, .02, .15), 1) for i in range(4)]
    return reverb(norm(mix(1.4, *p)) + mix(1.4, (0, thud(55, 1, 7), .6)), 1.2, 2600, .3)


def s_neon():
    d = 20
    b = sat(osc(100, d), 2) * .6 + sat(osc(200.4, d), 2) * .35 + osc(50, d) * .8 + band(noise(d), 1800, 5000) * .05
    return boucle(b * (.86 + .14 * np.sign(osc(drift(d, 5, 4, 2)))))


def s_neon_mort():
    d = 1.6
    return norm(mix(d, (0, sat(osc(100, .5), 3) * np.repeat(rng.choice([0, 1], 25), N(.5) // 25 + 1)[:N(.5)], .6), (.5, thud(41, 1, 4), 1), (.5, band(noise(.3), 300, 4000) * dec(.3, 22), .5)))


def s_telephone():
    un = (osc(438, 1.1) + osc(480, 1.1)) * (.5 + .5 * np.sign(osc(21, 1.1))) * env(1.1, .01, .05)
    return reverb(band(mix(6.5, (0, un, 1), (2.4, un, 1), (4.8, un, .95)), 280, 1500), 2.2, 1000, .5)


def s_berceuse():
    """Boite a musique desaccordee qui ralentit."""
    p, t = [], 0
    for i, k in enumerate([0, 3, 7, 3, 8, 7, 3, 0, 2, 5, 8, 5, 7, 3, 2, -1]):
        f = 523.25 * 2 ** (k / 12) * (1 - i * .0035) * rng.uniform(.992, 1.008)
        p.append((t, (osc(f, 2) + osc(f * 3.01, 2) * .22) * dec(2, 3.2), .8))
        t += .42 + i * .035
    return reverb(norm(mix(t + 2, *p)) + norm(drone(t + 2, 36, 1, .1)) * .4, 3, 2400, .45)


def s_cri_loin(): return reverb(band(scream(1.8, 420, 35) * env(1.8, .05, .8), 90, 900), 6, 520, .85)


def s_tambours():
    p, t, g = [], 0, 1.1
    while t < 11:
        p.append((t, thud(rng.choice([39, 45]), 1.1, 5), min(1, .35 + t * .06)))
        t += g
        g = max(.22, g * .9)
    return reverb(mix(12, *p), 3, 420, .4)


def s_alarme():
    d = 6
    x = np.sign(osc(np.where(T(d) % 1 < .5, 330., 262.))) * (T(d) % 1 < .92)
    return reverb(norm(band(x, 120, 1300)) + mix(d, *[(i, thud(44, .8, 6), .9) for i in range(6)]), 2.5, 900, .4)


def s_oreille(): return norm(formant(noise(1.5), (900, 2100, 3800), .4) * env(1.5, .5, .4) + voice(1.5, 80, 1.1, .85) * .9)


def s_lampe_clic(): return norm(mix(.16, (0, band(noise(.04), 1200, 7000) * dec(.04, 130), 1), (.055, band(noise(.05), 700, 4200) * dec(.05, 100), .7), (0, thud(180, .1, 40), .4)))


def s_lampe_gresille():
    """Mauvais contact : arcs courts et irreguliers sur un ronflement electrique."""
    d = 1.3
    hum = sat(osc(100, d) + .5 * osc(200, d) + .3 * osc(300, d), 2) * .22
    gate = np.repeat(rng.random(int(d * 60) + 1) > .55, int(SR / 60) + 1)[:N(d)]
    return norm((hum + band(noise(d), 1500, 7000) * .7) * gate * env(d, .01, .25))


def s_acouphene():
    d = 6.5
    x = osc(3150, d) * .3 + osc(3162, d) * .24 + osc(6290, d) * .05
    return norm(x * env(d, 1.2, 3.2) * .5 + drone(d, 43, 2, .1) * env(d, .4, 3) * .9)


def s_voix_tete():
    """Trois voix qui parlent en meme temps, dont une a l'envers."""
    d = 4.6
    a = voice(d, 92, 1.2, .95) * env(d, .3, 1.2)
    b = voice(d, 128, 1.5, 1) * env(d, 1, 1)
    c = voice(d, 66, .8, .7)[::-1] * env(d, .6, .8)
    return reverb(norm(a) * .8 + norm(b) * .6 + norm(c), 1.6, 1500, .35)


def s_crise():
    """Le trou noir : tout monte, puis le silence avale le son."""
    d = 6
    t = T(d)
    up = osc(40 + 90 * (t / d) ** 2.4) + .6 * osc(41.5 + 131 * (t / d) ** 2.4)
    v = norm(voice(d, 70, 1.7, 1)) * (t / d) ** 1.5
    x = norm(sat(up, 2.2) * (.25 + t / d) + v * .8 + band(noise(d), 60, 900) * (t / d) ** 3 * .8)
    x[N(4.7):] *= np.exp(-np.arange(N(d) - N(4.7)) / SR * 16)
    return norm(x + mix(d, (4.7, thud(33, 1.3, 2.6), 1.1)))


def s_hurlement():
    # deux voix dechirees qui montent puis s'effondrent, sur un coup sourd
    d = 2.8
    glisse = np.interp(T(d), [0, .5, 1.1, d], [1, 1.35, 1.2, .5])
    v = sum(scream(d, f, r) * g for f, r, g in ((520, 38, 1), (551, 71, .8), (262, 24, .9)))
    x = v * (1 + .5 * osc(glisse * 31)) * dec(d, 1.1)
    return reverb(sat(mix(d, (0, norm(x), 1), (0, thud(34, 2.6, 2.2), 1.3), (0, band(noise(d), 500, 7000) * dec(d, 12), .8)), 2.4), 2.2, 3200, .25)


def _saw(f): return 2 * ((np.cumsum(f) / SR) % 1) - 1
def _pente(d, *pts): return np.interp(T(d), *zip(*pts))


def _fracas(voix, basse=(95, 30), bruit=(300, 9000), salle=4200, machine=.2):
    """Le choc de l'attaque et la basse qui reste dans le ventre. La vraie voix vient des sons du jeu (HURLEMENTS) :
    celle calculee ici reste derriere, sauf pour les monstres faits de machine."""
    d = len(voix) / SR
    v = band(voix, 45, 9000)
    v = np.tanh(v / np.sqrt((v[:N(1.8)] ** 2).mean()) * .8) * dec(d, .5) * machine
    f = _pente(d, (0, basse[0]), (.35, basse[1] * 1.3), (d, basse[1]))
    coup = sat(osc(f), 2.2) * dec(d, 1.1) + .5 * sat(osc(f * 2.02), 3) * dec(d, 1.6)
    grogne = norm(growl(d, basse[1] * 1.6, 17)) * dec(d, .9) * .35
    x = mix(d, (0, v, 1), (0, coup, .4), (0, grogne, 1.1), (0, norm(band(noise(d), *bruit)) * dec(d, 16), .8))
    return reverb(np.tanh(x * 1.5), 1.8, min(salle, 2600), .16)


def s_fracas_null():
    # un cri humain mal enregistre : ecrase, bloque en boucle, puis lu a l'envers
    d = 2.6
    v = scream(d, 430, 40)
    v[N(.5):N(1.1)] = np.resize(v[N(.45):N(.5)], N(1.1) - N(.5))
    v[N(1.1):N(1.7)] = v[N(1.1):N(1.7)][::-1]
    pas = 14
    v = np.repeat(v[::pas], pas)[:N(d)]
    return _fracas(np.round(v * 5) / 5 + .25 * np.sign(osc(60, d)), (80, 40), machine=0.4)


def s_fracas_herobrine():
    # une voix d'homme enorme et le tonnerre dessous
    d = 2.6
    return _fracas(scream(d, 235, 27) + .7 * scream(d, 118, 19) + .8 * norm(band(noise(d), 25, 160)) * (1 + osc(drift(d, 7, 4, 5))), (70, 27), (100, 3000), 2600)


def s_fracas_homme_blanc():
    # plus de voix : de l'air qui hurle a travers une gorge vide
    d = 2.6
    n = noise(d)
    siffle = sum(osc(drift(d, f, f * .03, 11)) for f in (1510, 1590, 2380))
    return _fracas(formant(n, (900, 1900, 3300), .07) * 1.4 + norm(siffle) * .5 * (1 + .6 * osc(13, d)) + scream(d, 760, 90) * .3, (60, 34), (1500, 11000), 5200)


def s_fracas_copie():
    # ton cri, repete par quelqu'un qui apprend a crier
    d = 2.6
    v = scream(.52, 500, 30) * env(.52, .004, .05)
    p = [(t, np.interp(np.arange(0, len(v), k), np.arange(len(v)), v), g) for t, k, g in ((0, 1, 1), (.38, 1.07, .9), (.72, .93, .95), (1.0, 1.22, .9), (1.24, .78, 1), (1.24, .82, .9), (1.75, .55, 1))]
    return _fracas(mix(d, *[(t, x[:N(d - t)], g) for t, x, g in p]), (90, 36))


def s_fracas_sourire():
    # un rire hurle, de plus en plus rapide
    d = 2.6
    ph = np.cumsum(_pente(d, (0, 5.5), (d, 15))) / SR
    rire = np.clip(np.sin(2 * np.pi * ph) * 1.6 + .5, 0, 1)
    f = _pente(d, (0, 520), (1.6, 1150), (d, 900)) * (1 + .18 * np.sin(2 * np.pi * ph))
    v = formant(_saw(f) + _saw(f * 1.02) + noise(d) * .5, (900, 1700, 3100), .22)
    return _fracas(norm(v) * rire + scream(d, 980, 70) * .25, (110, 40), (800, 10000), 5000)


def s_fracas_erreur_404():
    # l'alarme d'une machine qui meurt
    d = 2.6
    bip = np.where((T(d) * 7).astype(int) % 2, 987, 740) * _pente(d, (0, 1), (1.5, 1), (d, .25))
    modem = np.sign(osc(np.where((T(d) * 31).astype(int) % 3, 2100, 1270).astype(float)))
    return _fracas(np.sign(osc(bip)) + .5 * modem + .7 * _saw(bip * .501) + norm(noise(d)) * .4, (60, 50), (2000, 12000), 6000, machine=0.75)


def s_fracas_ecouteur():
    # des claquements de langue, puis la gueule s'ouvre
    d = 2.6
    clics = mix(d, *[(t, band(noise(.03), 1200, 5200) * dec(.03, 120), 2.2) for t in np.cumsum(np.geomspace(.09, .018, 16))])
    return _fracas(growl(d, 74, 21) + formant(noise(d), (420, 1150, 2300), .2) * env(d, .5, .4) * 1.2 + norm(clics) * 1.5, (75, 30), (200, 5000), 2600)


def s_fracas_enfant():
    # un cri suraigu, qui se met a descendre bien trop bas
    d = 2.6
    f = _pente(d, (0, 1250), (.9, 1420), (1.3, 1250), (d, 140)) * (1 + .05 * osc(9, d))
    v = formant(_saw(f) + _saw(f * 1.007) + noise(d) * .45, (1300, 2500, 4100), .3) + norm(osc(f)) * .6
    return _fracas(v * (1 + .6 * osc(drift(d, 63, 20, 9))), (100, 45), (1500, 11000), 5600)


def s_fracas_dormeur():
    # quelqu'un qui se reveille en s'etouffant
    d = 2.8
    rale = formant(noise(d), (380, 900, 2100), .16) * np.clip(np.sin(2 * np.pi * np.cumsum(_pente(d, (0, 34), (d, 11))) / SR) + .4, 0, 1)
    return _fracas(norm(rale) * 1.1 + scream(d, 205, 15) * env(d, .12, .6) + growl(d, 58, 9) * .5, (64, 32), (150, 2600), 1900)


def s_fracas_rampant():
    # des os qui cassent et un sifflement de gorge
    d = 2.6
    os = mix(d, *[(t, band(noise(.05), 500, 3800) * dec(.05, 75), rng.uniform(.8, 1.6)) for t in np.sort(rng.uniform(0, 1.9, 34))])
    return _fracas(norm(os) * 1.3 + formant(noise(d), (2600, 4700, 6900), .2) * .7 * (1 + .8 * osc(drift(d, 29, 9, 8))) + scream(d, 330, 50) * .55, (85, 38), (900, 9000), 3600)


def s_fracas_vache_creuse():
    # un meuglement qui se transforme en hurlement humain
    d = 2.8
    f = _pente(d, (0, 120), (.35, 205), (1.2, 170), (1.7, 420), (d, 250)) * (1 + .03 * osc(6, d))
    q = _pente(d, (0, 0), (1, .15), (1.7, 1), (d, .8))
    meuh = formant(_saw(f) + _saw(f * 1.5) * .5, (330, 760, 1900), .3)
    return _fracas(norm(meuh) * (1.25 - q * .7) + scream(d, 470, 33) * q * 1.2 + growl(d, 66, 14) * .3, (72, 34), (120, 3200), 2400)


def s_fracas_entite_303():
    # une voix grave a travers une radio qui sature
    d = 2.6
    v = band(scream(d, 150, 23) + growl(d, 82, 47) * .8, 420, 2700)
    coupe = np.where(np.sin(2 * np.pi * np.cumsum(drift(d, 9, 7, 6)) / SR) > -.55, 1, .08)
    return _fracas(sat(norm(v), 7) * coupe + norm(band(noise(d), 1800, 6500)) * .5 * (1.1 - coupe) + osc(50, d) * .3, (58, 41), (500, 6000), 3200, machine=0.35)


def s_fracas_geant():
    # trop grand pour une voix : une corne de brume vivante
    d = 3.2
    f = _pente(d, (0, 62), (.4, 78), (d, 41))
    v = sat(_saw(f) + _saw(f * 1.01) + _saw(f * 1.498) * .8 + _saw(f * 2.02) * .5, 2.5)
    return _fracas(formant(v, (150, 390, 820), .45) * 1.3 + norm(v) * .5 + norm(band(noise(d), 40, 260)) * .6, (52, 22), (40, 1400), 1300)


def s_fracas_statique():
    # une tele a fond, et une voix cachee dans la neige
    d = 2.6
    siffle = osc(_pente(d, (0, 5200), (.5, 900), (1.1, 3600), (d, 400)))
    return _fracas(norm(noise(d)) * (1 + .7 * np.sign(osc(25, d))) + siffle * .7 + scream(d, 390, 44) * .7, (100, 50), (2000, 14000), 8000, machine=0.7)


def s_fracas_rake():
    # des griffes sur du metal, et une bete qui crie
    d = 2.6
    griffes = sum(norm(band(noise(d), f * .985, f * 1.015)) for f in (1870, 2440, 3130, 4380)) * (.35 + .65 * np.abs(osc(3.4, d)))
    f = _pente(d, (0, 640), (.25, 1080), (.6, 700), (.95, 1240), (d, 420))
    return _fracas(norm(griffes) * 1.1 + formant(_saw(f) + noise(d) * .5, (1000, 2300, 3600), .24) * (1 + .9 * osc(drift(d, 78, 18, 9))), (96, 40), (1200, 11000), 4600)


def s_fracas_entite_422():
    # un cri humain rejoue par une machine, note par note
    d = 2.6
    notes = np.array([311, 294, 330, 277, 415, 208, 440, 196, 466, 104])[np.minimum((T(d) * 5.2).astype(int), 9)].astype(float)
    porteuse = _saw(notes) + _saw(notes * 2.005) + _saw(notes * .5)
    v = scream(d, 560, 36)
    return _fracas(sum(norm(band(porteuse, f * .8, f * 1.2)) * np.abs(band(v, f * .8, f * 1.2)) * 3 for f in (400, 800, 1500, 2600, 4100)) + np.round(v * 3) / 3 * .25, (74, 46), (900, 9000), 6000, machine=0.7)


def s_fracas_smile_dog():
    # trois aboiements dechires, puis un hurlement
    d = 2.8
    def aboie(f0):
        n = .24
        f = np.interp(T(n), [0, .05, n], [f0 * .7, f0 * 1.3, f0 * .6])
        return norm(formant(_saw(f) + noise(n) * .9, (560, 1250, 2700), .3) + growl(n, f0 * .5, 35) * .6) * env(n, .004, .09)
    n = 1.75
    f = np.interp(T(n), [0, .35, 1.1, n], [260, 610, 560, 300])
    hurle = norm(formant(_saw(f) + _saw(f * 1.012) + noise(n) * .4, (600, 1300, 2600), .3) * (1 + .7 * osc(drift(n, 37, 8, 6)))) * env(n, .05, .4)
    return _fracas(mix(d, (0, aboie(300), 1.2), (.3, aboie(330), 1.2), (.58, aboie(390), 1.3), (.9, hurle, 1.2)), (84, 38), (250, 6000), 3400)


def s_fracas_glas():
    # la cloche fendue, frappee juste contre ton oreille, avec un cri dedans
    d = 3.2
    cloche = sum(osc(174 * m * (1 + .002 * osc(3, d))) * dec(d, k) * g for m, k, g in ((.5, .6, 1), (1, .9, 1), (1.19, 1.1, .9), (1.53, 1.4, .8), (2.03, 1.8, .9), (2.71, 2.6, .8), (3.94, 3.5, .7), (5.6, 5, .6)))
    fele = cloche * (1 + .8 * np.sign(osc(87, d)) * dec(d, 1.2))
    return _fracas(norm(fele) * 1.5 + scream(d, 260, 25) * env(d, .18, .8) * .75, (87, 43), (1500, 12000), 3000, machine=0.95)


def s_souffle_noir():
    # dans le noir : une seule inspiration, collee a l'oreille, qui s'arrete net
    d = 1.6
    n = noise(d)
    r = np.linspace(0, 1, N(d))
    return norm(formant(n, (620, 1450, 2700), .3) * r ** 2.2 + band(n, 2500, 8000) * r ** 4 * .5 + osc(41, d) * r * .5)


def s_passage():
    # quelque chose de lourd qui file tout pres
    d = .9
    e = np.exp(-((T(d) - .34) / .13) ** 2)
    return reverb(mix(d, (0, norm(band(noise(d), 120, 1500)) * e, 1), (0, norm(band(noise(d), 1500, 6000)) * e ** 2, .35), (.26, thud(52, .5, 6), .7)), .9, 2200, .2)


# nom : (categorie, volume, distance max, stream, 2D, variantes)
SOUNDS = {
    "drone_1": ("ambient", .8, 0, 1, 1), "drone_2": ("ambient", .85, 0, 1, 1), "drone_3": ("ambient", .9, 0, 1, 1),
    "battement": ("ambient", 1, 0, 0, 1), "battement_long": ("ambient", 1, 0, 1, 1), "infra": ("ambient", 1, 0, 0, 1),
    "montee": ("ambient", .9, 0, 0, 1), "silence_coupe": ("ambient", .8, 0, 0, 1),
    "erreur": ("ambient", .55, 0, 0, 1), "voix_inverse": ("ambient", .9, 0, 0, 1),
    "poursuite": ("ambient", .8, 0, 1, 1), "finale": ("ambient", .85, 0, 1, 1), "apaisement": ("ambient", .8, 0, 1, 1),
    "grondement": ("ambient", 1, 64, 0, 0), "impact": ("ambient", 1, 80, 0, 0), "corne": ("ambient", 1, 160, 0, 0), "cloche": ("ambient", 1, 96, 0, 0),
    "pas_geant": ("hostile", 1, 110, 0, 0), "respiration": ("hostile", .9, 14, 0, 0), "murmures": ("ambient", .8, 20, 0, 0),
    "statique": ("ambient", .6, 24, 0, 0), "glitch": ("hostile", .55, 28, 0, 0), "cri_aigu": ("hostile", .95, 56, 0, 0),
    "cri_grave": ("hostile", 1, 64, 0, 0), "pleurs": ("hostile", .85, 34, 0, 0), "rire": ("hostile", .9, 36, 0, 0),
    "cliquetis": ("hostile", .9, 28, 0, 0), "grincement": ("block", .8, 28, 0, 0),
    "couche_1": ("ambient", .7, 0, 1, 1), "couche_2": ("ambient", .8, 0, 1, 1), "couche_3": ("ambient", .55, 0, 1, 1),
    "neon": ("ambient", .3, 0, 1, 1), "telephone": ("block", .8, 48, 0, 0), "berceuse": ("ambient", .8, 40, 0, 0), "cri_loin": ("hostile", 1, 120, 0, 0),
    "tambours": ("ambient", 1, 90, 0, 0), "alarme": ("ambient", .6, 0, 0, 1), "oreille": ("hostile", 1, 8, 0, 0), "neon_mort": ("ambient", .9, 0, 0, 1),
    "glas": ("hostile", 1, 150, 0, 0), "radio": ("hostile", .9, 60, 0, 0), "chien": ("hostile", .95, 32, 0, 0), "os": ("hostile", .95, 26, 0, 0), "griffes": ("hostile", .9, 30, 0, 0),
    "lampe_clic": ("player", .7, 12, 0, 0), "lampe_gresille": ("player", .6, 14, 0, 0), "acouphene": ("ambient", .7, 0, 0, 1), "voix_tete": ("hostile", 1, 10, 0, 0), "crise": ("ambient", 1, 0, 0, 1),
    "souffle_noir": ("hostile", .75, 0, 0, 1),
    "hurlement": ("hostile", 1, 0, 0, 1), "passage": ("hostile", 1, 26, 0, 0),
    "coup_sourd": ("ambient", 1, 56, 0, 0, 3), "toc_mur": ("block", 1, 32, 0, 0, 3), "pas": ("hostile", .9, 24, 0, 0, 2),
}
# un hurlement par visage de screamer (effets.js)
MONSTRES = ("null", "herobrine", "homme_blanc", "copie", "sourire", "erreur_404", "ecouteur", "enfant", "dormeur", "rampant", "vache_creuse", "entite_303", "geant", "statique", "rake", "entite_422", "smile_dog", "glas")
# de vrais sons du jeu, tres ralentis et empiles : (fichier, hauteur, combien de fois, retard en ticks).
# On ne copie aucun fichier de Mojang : le pack ne donne que leur nom, le jeu joue les siens.
HURLEMENTS = {
    "null": [("endermen/death", .55, 2, 0), ("creaking/death", .85, 1, 0), ("ravager/roar1", .5, 1, 0)],
    "herobrine": [("warden/roar_2", .6, 2, 0), ("pillager/death1", .52, 2, 0), ("enderdragon/growl2", .65, 1, 0)],
    "homme_blanc": [("goat/screaming_death3", .7, 3, 0), ("ghast/death", .62, 3, 0), ("warden/death_1", .75, 1, 0), ("ravager/death3", .72, 1, 0)],
    "copie": [("pillager/death1", .74, 2, 0), ("goat/scream2", .7, 3, 3), ("warden/roar_3", .7, 1, 0)],
    "sourire": [("witch/celebrate", .62, 3, 0), ("pillager/celebrate3", .62, 2, 0), ("ravager/roar3", .62, 1, 0)],
    "erreur_404": [("creaking/twitch", .5, 1, 0), ("guardian/elder_death", .55, 1, 0), ("creaking/attack1", .35, 1, 0)],
    "ecouteur": [("warden/roar_1", .62, 2, 0), ("hoglin/death1", .68, 2, 0), ("zoglin/angry3", .5, 1, 0)],
    "enfant": [("goat/screaming_death2", .9, 3, 0), ("ghast/scream4", .72, 2, 0), ("hoglin/death2", .42, 1, 4)],
    "dormeur": [("zoglin/death1", .6, 2, 0), ("warden/death_2", .65, 2, 0), ("polarbear/death1", .45, 1, 0)],
    "rampant": [("creaking/attack4", .66, 2, 0), ("spider/death", .6, 3, 0), ("hoglin/retreat1", .55, 1, 0)],
    "vache_creuse": [("cow/moody/death1", .5, 2, 0), ("hoglin/howl3", .95, 2, 6), ("ravager/roar4", .6, 1, 0)],
    "entite_303": [("pillager/death1", .42, 2, 0), ("guardian/elder_idle3", .6, 1, 0), ("warden/angry_1", .7, 2, 0)],
    "geant": [("ravager/roar1", .42, 2, 0), ("enderdragon/growl1", .45, 1, 0), ("pillager/horn_celebrate", .65, 1, 0)],
    "statique": [("ghast/death", .48, 2, 0), ("creaking/twitch", .55, 1, 0), ("blaze/death", .6, 1, 0)],
    "rake": [("hoglin/death3", .75, 2, 0), ("creaking/attack2", .72, 2, 0), ("phantom/death3", .7, 2, 0)],
    "entite_422": [("guardian/guardian_death", .45, 1, 0), ("creaking/activate", .5, 2, 0), ("pillager/celebrate2", .35, 1, 0)],
    "smile_dog": [("wolf/big/bark1", .64, 2, 0), ("wolf/big/growl1", .45, 1, 0), ("hoglin/howl2", .95, 1, 7)],
    "glas": [("warden/roar_5", .65, 2, 0), ("hoglin/howl5", .8, 1, 0), ("ravager/death2", .55, 1, 0)],
}
def du_jeu(f): return "jeu_" + f.replace("/", "_")
SOUNDS.update({f"fracas_{m}": ("hostile", 1, 0, 0, 1) for m in MONSTRES})


def rendre(f):
    """Un son = une graine : le resultat ne depend pas de l'ordre de generation."""
    global rng
    rng = np.random.default_rng(zlib.crc32(f.encode()))
    x = norm(globals()[f"s_{f}"]()) * (.97 if f.startswith("fracas") else .82)
    fade = int(SR * .004)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libvorbis", "-q:a", "4",
                    str(OUT / f"{f}.ogg")], input=(x * 32767).astype("<i2").tobytes(), check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    defs, todo = {}, []
    for name, (cat, vol, dist, stream, flat, *var) in SOUNDS.items():
        files = [f"{name}_{i + 1}" for i in range(var[0])] if var else [name]
        todo += files
        d = {"category": cat, "sounds": [{"name": f"sounds/{NS}/{f}", "volume": vol, **({"stream": True} if stream else {}), **({"is3D": False} if flat else {})} for f in files]}
        if dist:
            d.update(min_distance=round(dist * .2, 1), max_distance=dist)
        defs[f"{NS}.{name}"] = d
    for f in sorted({c[0] for v in HURLEMENTS.values() for c in v}):
        defs[f"{NS}.{du_jeu(f)}"] = {"category": "hostile", "sounds": [{"name": f"sounds/mob/{f}", "volume": 1, "is3D": False}]}
    table = {m: [[du_jeu(f), h, n, t] for f, h, n, t in v] for m, v in HURLEMENTS.items()}
    (RP.parent / "behavior_pack/scripts/hurlements.js").write_text(
        "// Fabriqué par outils/generer_sons.py : visage -> [son du jeu, hauteur, combien de fois, retard en ticks]\n/** @type {Record<string, [string, number, number, number][]>} */\n"
        "export const HURLEMENTS = {\n" + "".join(f"  {m}: {json.dumps(v)},\n" for m, v in table.items()) + "};\n", encoding="utf-8")
    with ProcessPoolExecutor(4) as ex:
        # python generer_sons.py nom1 nom2 : ne refait que ces sons
        list(ex.map(rendre, [f for f in todo if len(sys.argv) < 2 or f in sys.argv]))
    (RP / "sounds/sound_definitions.json").write_text(json.dumps({"format_version": "1.20.20", "sound_definitions": defs}, indent=2), encoding="utf-8")
    print(len(defs), "sons,", round(sum(f.stat().st_size for f in OUT.glob("*.ogg")) / 1e6, 1), "Mo")


if __name__ == "__main__":
    main()
