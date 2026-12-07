"""Synthesises the sounds and music of the easter egg «Hü, Ross!» (app/(auth)/stable.tsx).

Everything is generated here from sine, saw and noise, so there are no third-party recordings and no
licence questions. Needs numpy and ffmpeg; the app only uses the resulting files.
The output is byte-identical between runs with the same ffmpeg version (checked with ffmpeg 6.1.1);
another ffmpeg version may encode slightly different bytes, but the sound stays the same.

    python3 scripts/horse-sounds.py            # writes assets/sounds/horse/*.m4a
    python3 scripts/horse-sounds.py --wav DIR  # also keeps the WAV files, e.g. to listen to them
"""

import argparse
import os
import subprocess
import tempfile
import wave

import numpy as np

# 48 kHz, not 44.1 kHz: AAC encodes in frames of 1024 samples, and the 9.6 s music loop is exactly
# 450 frames at 48 kHz (460,800 samples). At 44.1 kHz it was 413.44 frames, so the encoder padded the
# last frame with silence and the loop stopped for 13 ms every lap. Like a horse that stops at every
# fence to check whether it is really a fence.
SR = 48000
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds', 'horse')
rng = np.random.default_rng(1848)  # fixed seed: the same files on every run


# --- building blocks -------------------------------------------------------------------------

def t_axis(seconds):
    return np.arange(int(seconds * SR)) / SR


def note_hz(name):
    """'G4', 'F#5', 'Bb4' -> frequency."""
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    semitone = names[name[0]]
    rest = name[1:]
    if rest[0] == '#':
        semitone += 1
        rest = rest[1:]
    elif rest[0] == 'b':
        semitone -= 1
        rest = rest[1:]
    midi = 12 * (int(rest) + 1) + semitone
    return 440.0 * 2 ** ((midi - 69) / 12)


def adsr(n, attack=0.01, decay=0.05, sustain=0.7, release=0.05):
    env = np.full(n, float(sustain))
    a, d, r = int(attack * SR), int(decay * SR), int(release * SR)
    a = min(a, n)
    env[:a] = np.linspace(0, 1, a, endpoint=False)
    d_end = min(a + d, n)
    env[a:d_end] = np.linspace(1, sustain, d_end - a, endpoint=False)
    if r and n > r:
        env[-r:] *= np.linspace(1, 0, r)
    return env


def saw(phase):
    return 2 * (phase % 1.0) - 1


def osc(freq, seconds, kind='saw'):
    """freq may be a number or an array (glides)."""
    n = int(seconds * SR)
    f = np.broadcast_to(np.asarray(freq, dtype=float), (n,))
    phase = np.cumsum(f) / SR
    if kind == 'sine':
        return np.sin(2 * np.pi * phase)
    if kind == 'square':
        return np.sign(np.sin(2 * np.pi * phase)) * 0.7
    return saw(phase)


def lowpass(x, cutoff):
    """One-pole low-pass; cutoff may be an array (filter sweeps)."""
    c = np.broadcast_to(np.asarray(cutoff, dtype=float), x.shape)
    a = 1 - np.exp(-2 * np.pi * c / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def bandpass(x, centre, q=4.0):
    """RBJ biquad band-pass with constant peak gain."""
    w = 2 * np.pi * centre / SR
    alpha = np.sin(w) / (2 * q)
    b0, b2 = alpha, -alpha
    a0, a1, a2 = 1 + alpha, -2 * np.cos(w), 1 - alpha
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        out = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1, y2, y1 = x1, x[i], y1, out
        y[i] = out
    return y


def noise(seconds):
    return rng.uniform(-1, 1, int(seconds * SR))


def place(buffer, sound, at_seconds, gain=1.0, wrap=False):
    start = int(at_seconds * SR)
    end = start + len(sound)
    if end <= len(buffer):
        buffer[start:end] += sound * gain
    elif wrap:  # loops: the tail continues at the start, so the loop point is seamless
        cut = len(buffer) - start
        buffer[start:] += sound[:cut] * gain
        buffer[: len(sound) - cut] += sound[cut:] * gain
    else:
        buffer[start:] += sound[: len(buffer) - start] * gain


def normalise(x, peak=0.89):
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def fade(x, seconds=0.005):
    n = int(seconds * SR)
    x[:n] *= np.linspace(0, 1, n)
    x[-n:] *= np.linspace(1, 0, n)
    return x


# --- instruments -----------------------------------------------------------------------------

def accordion(freq, seconds, bright=2600):
    """Musette accordion: three reeds, slightly detuned, with a little bellows tremolo."""
    t = t_axis(seconds)
    reeds = sum(osc(freq * 2 ** (cents / 1200), seconds) for cents in (-7, 0, 7)) / 3
    reeds += 0.35 * osc(freq * 2, seconds, 'square')
    tone = lowpass(reeds, bright)
    tremolo = 1 + 0.08 * np.sin(2 * np.pi * 5.5 * t)
    return tone * tremolo * adsr(len(t), 0.012, 0.06, 0.8, 0.04)


def bass(freq, seconds):
    t = t_axis(seconds)
    tone = osc(freq, seconds, 'sine') + 0.3 * osc(freq * 2, seconds, 'sine') + 0.15 * lowpass(osc(freq, seconds), 600)
    return tone * np.exp(-t * 5) * adsr(len(t), 0.005, 0.02, 1, 0.03)


def chord_stab(freqs, seconds):
    return sum(accordion(f, seconds, bright=1800) for f in freqs) / len(freqs) * adsr(int(seconds * SR), 0.005, 0.05, 0.5, 0.04)


def hoof(seconds=0.09, pitch=900):
    """Coconut-shell clop: a short knock plus a bit of grit."""
    t = t_axis(seconds)
    knock = osc(pitch * (1 + 0.6 * np.exp(-t * 60)), seconds, 'sine') * np.exp(-t * 70)
    grit = bandpass(noise(seconds), 2200, 2) * np.exp(-t * 120)
    # 1 ms fade-in: noise starts at full height, and the first clop sits exactly on the loop seam.
    # Without it the loop clicked on every lap: a horse with a squeaky horseshoe.
    attack = np.minimum(1, t / 0.001)
    return (knock + 0.6 * grit) * attack


# --- music -----------------------------------------------------------------------------------

def music():
    """«Stall-Ländler»: 8 bars of 6/8 gallop in G major, about 9.6 s, loops seamlessly."""
    eighth = 0.2  # dotted quarter = 100 bpm
    bar = 6 * eighth
    length = 8 * bar
    mix = np.zeros(int(length * SR))

    chords = {
        'G': (['G2', 'D3'], ['G3', 'B3', 'D4']),
        'C': (['C3', 'G2'], ['C4', 'E4', 'G4']),
        'D7': (['D3', 'A2'], ['F#3', 'C4', 'D4']),
    }
    progression = ['G', 'D7', 'D7', 'G', 'G', 'C', 'D7', 'G']
    # Melody in gallop rhythm (quarter + eighth); (note, eighths). The yodel leaps are in bar 7.
    melody = [
        [('D5', 2), ('B4', 1), ('G4', 2), ('B4', 1)],
        [('C5', 2), ('A4', 1), ('F#4', 2), ('A4', 1)],
        [('C5', 2), ('D5', 1), ('E5', 2), ('F#5', 1)],
        [('G5', 2), ('D5', 1), ('B4', 3)],
        [('D5', 2), ('B4', 1), ('G4', 2), ('B4', 1)],
        [('E5', 2), ('C5', 1), ('G5', 2), ('E5', 1)],
        [('A4', 2), ('F#5', 1), ('D5', 2), ('A5', 1)],
        [('G5', 3), ('G4', 3)],
    ]

    for i, name in enumerate(progression):
        start = i * bar
        roots, triad = chords[name]
        triad_hz = [note_hz(n) for n in triad]
        # Oom-pa-pa in 6/8: bass on 1 and 4, chords on 2-3 and 5-6.
        place(mix, bass(note_hz(roots[0]), 2 * eighth), start, 0.4)
        place(mix, bass(note_hz(roots[1]), 2 * eighth), start + 3 * eighth, 0.35)
        for step in (1, 2, 4, 5):
            place(mix, chord_stab(triad_hz, eighth * 0.8), start + step * eighth, 0.45 if step in (1, 4) else 0.3)
        # Hooves: a canter, strong-weak-medium on every half bar.
        for half in (0, 3):
            for k, gain in enumerate((0.55, 0.3, 0.42)):
                pitch = 900 if k != 1 else 1150
                place(mix, hoof(pitch=pitch), start + (half + k) * eighth, gain)
        at = start
        for note, eighths in melody[i]:
            place(mix, accordion(note_hz(note), eighths * eighth * 0.95), at, 0.9, wrap=True)
            at += eighths * eighth
    return normalise(mix, 0.8)


# --- effects ---------------------------------------------------------------------------------

def chomp():
    out = np.zeros(int(0.42 * SR))
    for at in (0.0, 0.17):
        crunch = np.zeros(int(0.12 * SR))
        for _ in range(14):  # many tiny cracks make the crunch
            crack = bandpass(noise(0.012), rng.uniform(1500, 4000), 3) * np.exp(-t_axis(0.012) * 300)
            place(crunch, crack, rng.uniform(0, 0.1), rng.uniform(0.4, 1))
        t = t_axis(0.12)
        thump = osc(150 * (1 + np.exp(-t * 40)), 0.12, 'sine') * np.exp(-t * 35)
        place(out, crunch + 0.8 * thump, at)
    return fade(normalise(out))


def give():
    seconds = 0.55
    t = t_axis(seconds)
    sweep = np.clip(300 + 5000 * (t / 0.25), 300, 5300)
    whoosh = lowpass(noise(seconds), sweep) * np.exp(-((t - 0.13) ** 2) / 0.006)
    pling = np.zeros_like(t)
    tt = t_axis(0.4)
    bell = (osc(note_hz('G6'), 0.4, 'sine') + 0.4 * osc(note_hz('G6') * 2.76, 0.4, 'sine')) * np.exp(-tt * 9)
    place(pling, bell, 0.15)
    return fade(normalise(0.7 * whoosh + pling))


def combo():
    """Rising arpeggio; the app plays it a semitone higher for every combo step."""
    out = np.zeros(int(0.45 * SR))
    for k, n in enumerate(['G5', 'B5', 'D6', 'G6']):
        tt = t_axis(0.16)
        tone = (osc(note_hz(n), 0.16, 'square') * 0.5 + osc(note_hz(n), 0.16, 'sine')) * np.exp(-tt * 14)
        place(out, lowpass(tone, 5000), k * 0.055)
    return fade(normalise(out))


def neigh():
    """Whinny: a bright voiced tone that jumps up, then falls with growing vibrato, ends in a snort."""
    seconds = 1.1
    t = t_axis(seconds)
    contour = np.interp(t, [0, 0.08, 0.25, 0.9, 1.1], [520, 980, 900, 380, 300])
    vibrato_depth = np.interp(t, [0, 0.2, 0.9], [0.0, 0.06, 0.12])
    f0 = contour * (1 + vibrato_depth * np.sin(2 * np.pi * 11 * t))
    source = osc(f0, seconds)
    voice = 0.9 * bandpass(source, 1150, 3) + 0.6 * bandpass(source, 2600, 4) + 0.25 * source
    flutter = 1 - 0.35 * (t > 0.7) * (0.5 + 0.5 * np.sin(2 * np.pi * 28 * t))
    voice *= adsr(len(t), 0.03, 0.1, 0.85, 0.25) * flutter
    snort = np.zeros_like(t)
    place(snort, bandpass(noise(0.18), 700, 1.5) * adsr(int(0.18 * SR), 0.01, 0.05, 0.6, 0.1), 0.9)
    return fade(normalise(voice + 0.5 * snort))


def compost():
    seconds = 0.45
    t = t_axis(seconds)
    drop = osc(220 * np.exp(-t * 6) + 50, seconds, 'sine') * np.exp(-t * 9)
    splat = lowpass(noise(seconds), 900) * np.exp(-t * 18)
    return fade(normalise(drop + 0.9 * splat))


def brass(freq, seconds, wah=True):
    t = t_axis(seconds)
    tone = osc(freq * (1 + 0.012 * np.sin(2 * np.pi * 5.5 * t) * (t > 0.25)), seconds)
    cutoff = 400 + 2200 * (np.sin(np.pi * np.clip(t / seconds, 0, 1)) if wah else 1)
    return lowpass(tone, cutoff) * adsr(len(t), 0.03, 0.05, 0.85, 0.08)


def game_over():
    """Sad trombone, Ländler style: wa-wa-wa-waaa."""
    out = np.zeros(int(2.0 * SR))
    for k, (n, length) in enumerate([('Bb4', 0.3), ('A4', 0.3), ('Ab4', 0.3), ('G4', 1.0)]):
        place(out, brass(note_hz(n) / 2, length), k * 0.32)
    place(out, hoof(pitch=700), 1.6, 0.5)
    return fade(normalise(out))


def record():
    out = np.zeros(int(1.4 * SR))
    for k, n in enumerate(['G4', 'B4', 'D5']):
        place(out, brass(note_hz(n), 0.12, wah=False), k * 0.11)
    for n in ['G5', 'D5', 'B4']:
        place(out, brass(note_hz(n), 0.9, wah=False), 0.33, 0.6)
    tt = t_axis(0.6)
    place(out, (osc(note_hz('G6'), 0.6, 'sine') * np.exp(-tt * 5)), 0.33, 0.4)
    return fade(normalise(out))


# --- output ----------------------------------------------------------------------------------

def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--wav', help='also keep the WAV files in this folder')
    args = parser.parse_args()
    os.makedirs(OUT, exist_ok=True)
    sounds = {
        'music': music,
        'chomp': chomp,
        'give': give,
        'combo': combo,
        'neigh': neigh,
        'compost': compost,
        'over': game_over,
        'record': record,
    }
    with tempfile.TemporaryDirectory() as tmp:
        wav_dir = args.wav or tmp
        os.makedirs(wav_dir, exist_ok=True)
        for name, make in sounds.items():
            wav_path = os.path.join(wav_dir, f'{name}.wav')
            write_wav(wav_path, make())
            m4a_path = os.path.join(OUT, f'{name}.m4a')
            bitrate = '96k' if name == 'music' else '64k'
            subprocess.run(
                ['ffmpeg', '-y', '-loglevel', 'error', '-i', wav_path, '-c:a', 'aac', '-b:a', bitrate,
                 '-map_metadata', '-1', '-fflags', '+bitexact', m4a_path],
                check=True,
            )
            print(f'{name}: {os.path.getsize(m4a_path) // 1024} KB')


if __name__ == '__main__':
    main()
