# Track 01: the equations

What the 16K intro actually computes, written as maths and tied to the code that does it. Nothing here is a model or an approximation of the piece:
`bun demo/tools/eqcheck.ts` writes every equation below out again from this document, runs the sim for the whole 90 s and compares (20 s; see [Checks](#checks)).
The site build typesets the main ones on the picture as they become audible ([On screen](#on-screen)); the 16K release does not carry that code.

Code references are file › function, in `demo/src/`. `t` is the sim clock (see [Clock](#1-the-clock)); `τ` is time since the first sample.

## Symbols and constants

```text
SC = s = (0 2 3 5 7 8 10)      C minor, in semitones          sim.ts › SC
LEN    = |s| = 7               degrees in the scale           (the code writes the 7 out: planeOf, planeNote, fireKeys)
g      = 0.5                   lattice gap (S.gridSize); the octave is 6g = 3
n₀     = (36, 60, 48)          note of plane 0 on the x, y, z axis           sim.ts › AXIS_BASE
tempo  = 130 bpm               T₁₆ = 60/(4·tempo) = 3/26 s ≈ 0.115 385 s     one 16th
SR     = 48000 Hz
κ      = 0.8975979 ≈ 2π/7      heading per scale degree                       sim.ts › KEY_STEP, hex.glsl › trainWave
```

The knobs are `score.ts › SCORE.S`: count 1400, flow 0.6, freq 4.2, speed 1, threshold −0.3, bumps 0.06, patternMix 0.35, bandGain 1, kickGain 1, sparkle 0.8, spin 0.35, tilt 0.45, swim 1,
poly 3, noteLen 1, bass 0.8, keys 0.7, kick 0.9, keyTurn 4, voices 0.08 (0.15 from tick 895, 14.9 s).

## 1. The clock

Everything is counted in samples. The sim ticks at a fixed 60 Hz and the picture is slaved to the audio clock.

```text
t(k)    = t₀ + k/60            t₀ = 1295/60 = 21.5833… s (the take began 21.58 s into the lab session; the shader and the swim use this t)
step j  fires at  τⱼ = (j+1)·T₁₆                      (a step fires on the first tick past its boundary; the overshoot is subtracted again)
sample  nⱼ = round(48000·τⱼ) = round(72000·(j+1)/13)   every bead, bass and kick note starts on one of these
bar b   begins at step 16(b−1), τ = (16(b−1)+1)·T₁₆ = 0.1154 + 1.8462·(b−1) s
```

779 steps fire in 90 s (j = 0 … 778). Bar 5 is step 64, at τ = 65·3/26 = 7.5 s exactly.

Playback: the notes are rendered into one `AudioBuffer` of N = 90·48000 = 4 320 000 samples; the picture draws tick `k = clamp(⌊60·T⌋, 0, 5400)` with
`T = ctx.currentTime − t_start − outputLatency`, so the audio clock is the master. The last 1.5 s fade both: audio × (N−i)/(1.5·SR), picture × clamp((90 − T)/1.5).

Code: `sim.ts › tickSequencer, at`; `main.ts › piece, compose`.

## 2. The beads

A latitude/longitude net of 26 rows × 54 columns = 1404 beads (`rows = round√(count/2) = 26`, `cols = round(count/rows) = 54`). Bead i = 54r + c:

```text
θ⁰ = 2π·c/54                      φ⁰ = π·(r + ½)/26                      sim.ts › buildPoints
φ  = φ⁰ + 0.2·F·sin(3θ⁰ + 1.6t)         θ = θ⁰ + 0.25·F·sin(2.5φ − 1.1t)     F = flow = 0.6   (θ uses the new φ)
b  = (sinφ·cosθ,  cosφ,  sinφ·sinθ)                                          the point on the unit ball
```

The living pattern, three waves through the ball, and the radius:

```text
v  = ⅓·Σₘ sin(κ_f·(b·uₘ) + ωₘ·t·speed)         κ_f = freq = 4.2,  ω = (1.1, −0.9, 0.6)
u₁ = (0.8, 0.6, 0)/‖·‖,  u₂ = (−0.3, 0.5, 0.81)/‖·‖,  u₃ = (0.1, −0.9, 0.42)/‖·‖
ρ  = 1 + 0.06·v + 0.05·e + 0.08·r              e, r: how loud the bead's ring and the kick ripples are (below)
p  = ρ·b
```

Spun and tipped, then put in the room (the swim moves the planes' origin around the orb):

```text
x₁ =  pₓ·cos A − p_z·sin A          A = spin·t = 0.35t
z₁ =  pₓ·sin A + p_z·cos A
y₂ =  p_y·cos Θ − z₁·sin Θ          Θ = tilt = 0.45
z₂ =  p_y·sin Θ + z₁·cos Θ
w  = (x₁, y₂, z₂) + C(t)           C(t) = swim·(1.7·sin 0.21t,  1.1·sin(0.17t + 1.3),  1.4·sin(0.13t + 2.1))      sim.ts › render, swimCentre
```

Brightness (it gates which beads may play, and sets their velocity):

```text
B  = min( 1.2,  0.35·smoothstep(thr − 0.12, thr + 0.12, v) + 0.9·e + r + σ )          thr = threshold = −0.3
B ← B·(1 − 0.55·min(1, z₂))   if z₂ > 0                                              (the back of the ball is dimmer; z₂ > 0 is the far side)
```

Listening (`sim.ts › analyse`): the orb "hears" a built-in 303-style sweep plus the kick that is actually playing.

```text
band(φ) = clamp(⌊48·(1 − φ/π)⌋, 0, 47)       e = Ē_band               Ē_b ← Ē_b + (E_b − Ē_b)·min(1, 25/60)
E_b = (raw_b / max(0.05, maxₐ raw_a))²
raw_b = 0.25·e^(−3x) + 0.9·exp(−((x − c(t))/0.035)²) + [kick on, x < 0.12]·e^(−9φ_k) + [kick on, x > 0.8]·0.6·e^(−30|φ_k − ½|)
x = b/48,  c(t) = 0.4 + 0.25·sin 0.9t + 0.1·sin 2.7t,  φ_k = (t − t_kick)/beat,  kick on ⇔ φ_k < 1.5,  beat = 60/tempo
ripple dropped when  low > 1.3·avg ∧ low − low_prev > 0.03 ∧ low > 0.2 ∧ t − t_last > 0.22        low = mean(raw₀…raw₃)
r = Σ_ripples exp(−((arccos(b·o) − 2.2·age)/0.18)²)·e^(−1.2·age)        (o: a random point on the ball from the seeded mulberry32)
σ = 1 if band > 34.56 and fract(sin(12.9898·i + 78.233·⌊14t⌋)·43758.5453) < 0.12·sparkle·high, else 0       high = mean(Ē_b, b ≥ 38)
```

## 3. Planes and the crossing → note rule

Each axis has invisible planes at the notes of the scale. A bead's position along an axis `c = wₐ` lies in a cell `k`; the cell number is the scale degree counted up from zero, so the octave wraps every LEN = 7 cells:

```text
k(c) = LEN·⌊c/6g⌋ + max{ d < LEN : s_d ≤ (c − 6g·⌊c/6g⌋)/(g/2) }                       sim.ts › planeOf
```

(With g = ½ that is `7⌊c/3⌋ + max{ d : s_d ≤ 4(c − 3⌊c/3⌋) }`: whole steps are a full gap apart, half steps half a gap, an octave spans 6 gaps.) The plane k sits at, and plays:

```text
c_k = 6g·⌊k/LEN⌋ + s_(k mod LEN)·g/2                                                   sim.ts › planeCoord
n(a, k) = clamp( n₀ₐ + 12·⌊k/LEN⌋ + s_(k mod LEN),  0, 127 )                            sim.ts › planeNote   (a = x, y, z)
```

The rule: bead i is a voice when `fract(0.6180339887·i) < ρ_v ∧ B_i > 0.3` (ρ_v = `voices`). If a voice's cell along axis a changes between two ticks, `k_prev → k`,
it has crossed the plane between them, `k* = max(k, k_prev)`, and queues a note on that axis:

```text
note  = n(a, k*)
vel   = round( clamp( 30 + 60·min(1, B) + 40·min(1, |Δw_a|·60 / 2),  20, 127 ) )       Δw_a: the bead's move along the axis this tick
pan   = round₃(clamp(x₁, −1, 1)),  depth = round₃(clamp(z₂, −1, 1))                   (the synth places it left–right by pan, softer and darker by depth)
```

Per axis a queue keeps the loudest crossing for each pitch. On each 16th step j it releases the `poly` = 3 loudest queued notes of each axis, at sample nⱼ with length round(T₁₆·noteLen·SR), and empties the queue.
(Equal velocities fall back to the order they were queued.) Code: `sim.ts › detectCrossings, fireStep`.

## 4. The hex field

A field of solid hexagonal prisms, each tilted to follow one smooth surface `h(c)`, `c = (x, z)` on the ground plane. The picture is ray traced exactly (`hex.glsl`).

```text
h(c) = Σ_{i<4} A_i·W_i(c)  +  Σ_{j<2} 0.2·sin(0.85·d_j − (0.8 + 0.3j)·t)·e^(−0.07·d_j)  +  [age ≥ 0]·0.55·exp(−((|c − P| − 2.4·age)/1.1)²)·e^(−0.7·age)

A_i   = 0.34/(1 + 0.45i)
W_i(c) = sin( k_i·(c · (cos a_i, sin a_i)) + w_i·t + 1.7i )                            the four wave trains          hex.glsl › trainWave
a_i   = H(t) + 1.73i + 0.6·sin((0.05 + 0.03i)·t + 2.1i)                              heading: H turns with the bass degree (below)
k_i   = 0.34 + 0.17i,     w_i = (−1)^i·(0.26 − 0.04i)                                  wavenumber and speed (rad/s), alternate trains run backwards
d_j   = |c − src_j|,   src_j = P + 7·(sin(0.05t + 2j), cos(0.04t + 3j))               two swells from points that wander about the pivot
age   = t − t_bass                                                                      the ring rolls out from under the orb on each bass hit
P(t)  = (1.6·C_x + 0.48/q,   1.6·C_z + 0.6t − 3.4 + 4/q),     q = 0.82 − 0.14·sin 0.23t − 0.06·sin(0.61t + 2)       the pivot: the field point under the middle of the screen
```

Code: `hex.glsl › surface`; the CPU copy of `W_i` and `P(t)` is `sim.ts › fieldWaves, fieldPivot` (the Rhodes read them).

The prisms: the lattice has spacing 1 with rows √3/2 apart (cell (j, m) is at `(j + ½·(m mod 2), m·√3/2)`). Every prism tilts to the surface's normal at its cell:

```text
g = ∇h by central differences over ±0.25          up = (−g_x, 1, −g_z)/‖·‖          tilt = arccos(up_y)
centre = (c_x, h(c), c_z) − L·up                  hexagonal prism, half-length L = 0.9 along up, inradius R = 0.40:  |n_m·p_xz| ≤ R for n_m at 0°, 60°, 120°,  |p·up| ≤ L
```

Each ray meets a prism in its own rotated frame (three pairs of walls plus top and bottom); a first pass tabulates `(h, g)` for the 128 × 128 cells nearest the pivot into a texture.
Code: `hex.glsl › cellField, cellAt, prism, trace`.

## 5. The bass (and the key)

Once per bar (every step j ≡ 0 mod 16) the bass plays the x-plane the orb's centre is in, at the event time t_e:

```text
d = k(C_x(t_e)) mod 7           n = 36 + s_d          vel = round(40 + 87·0.8) = 110          length = 16·T₁₆·0.92        sim.ts › fireBass
```

If d changed, the field's heading H turns to the new degree, the short way round, eased with a smootherstep:

```text
Δ   = wrap_{[−π, π)}( d·κ − H(t_e) )           dur = max(1.2, keyTurn·|Δ|/π) s        keyTurn = 4
H(t) = H(t_e) + Δ·u³(6u² − 15u + 10),       u = clamp((t − t_e)/dur, 0, 1)                                     sim.ts › turnField, fieldKey
```

so H ≡ d·κ ≈ 2πd/7 (mod 2π) once settled; the shader gets `H/κ` as `uKey`. The bass is the field's clock: `t_bass = t_e` starts the ring in `h`.
In the piece d goes 3, 3, 3, 5, 6, 0, 2, … (notes 41, 41, 41, 44, 46, 36, 39, …); 49 bass notes.

## 6. The chords

The Rhodes plays four voices whose entry and exit are four of the field's own waves, read at the pivot, on every beat (step j ≡ 0 mod 4), at event time t_e:

```text
s_i = W_i(P(t_e))                                      the wave trains of §4 (with the key H(t_e))
voice i is in    ⇔   s_i > 0.3   if it was off,   s_i > 0.1   if it was already sounding
deg_i = d + 2(i+1)        2 = round(LEN/3) = round(7/3)           the 3rd, 5th, 7th and 9th over the bass   (the code writes [2, 4, 6, 8])
n_i   = min(127, 48 + s_(deg_i mod 7) + 12·⌊deg_i/7⌋)
vel_i = round(clamp((30 + 70·s_i)·0.7, 20, 110))      when it is struck: when it comes in, and again if n_i changes while it is still in (d moved: let go, strike the new note)
```

A voice that goes out is released at that beat. Code: `sim.ts › fireKeys, keyOff, fieldWaves`.

## 7. The kick

Four on the floor from bar 5: every step j ≥ 64 with j ≡ 0 mod 4, at nⱼ, note 36:

```text
vel = round(0.9·127) = 114   on the bar (j ≡ 0 mod 16),     round(0.9·108) = 97   on the other beats           length round(0.9·T₁₆·SR)      sim.ts › tickSequencer
```

179 kicks. Its sound (`synth.ts`, axis 5): a sine whose pitch dives and whose body decays, with a click:

```text
φ̇(t) = 48 + 102·e^(−t/0.03)  Hz          y(t) = 0.55·(vel/127)·( tanh(1.6·sin 2πφ)·e^(−t/0.18) + 0.4·[t < 2 ms] )          0.45 s long
```

The same kick drives the picture: `t_kick` feeds the orb's listening (§2), the ribbons' spring and the bead glow.

## On screen

The site build (`bun demo/build.ts --site`) typesets these on the picture, top left, faint amber on a dark glass, each line fading in as its voice arrives and ticking its live values once a beat:

| lines | what they show | appears | live value |
|---|---|---|---|
| 1 | the sample clock, `n = round(48000(j+1)T₁₆)` | 0.115 s (first step) | `j`, `n` of the last beat |
| 2–3 | `k(c)` and `n(k)`, the crossing rule | 0.115 s (the first bead notes) | the last bead note and its axis |
| 4–6 | the field `h(c)`, its heading `a_i`, the bass rule | 1.962 s (bar 2) | the bass degree `d` and its note |
| 7–8 | the chord rule | 3.808 s (bar 3) | the chord's last four notes |
| 9 | the kick | 7.500 s (bar 5) | |

The bass and the first Rhodes chord actually sound from the first 16th (0.115 s) and the field's first heading turn begins with that first bass hit; their lines wait one and two bars so the screen builds up
(`LINES` in `eq.ts`: change the `T0 + BAR` entries to `T0` to show them with the first notes). The kick really does enter at bar 5.

How it is drawn: each line is typeset once with Canvas2D (`fillText`: italic variables, upright words, sub and superscripts) into one 960 × 32 row of a 960 × 288 texture and uploaded only when its text changes
(the live lines: at most once a beat, ~2 per second; the others once at load). A frame costs nine floats of opacity; `hex.glsl` composites the texture in the existing pass. Source: `demo/src/eq.ts`.

## Checks

`bun demo/tools/eqcheck.ts` (about 20 s, headless, no browser): the planes against a 200 000-point sweep; all 1404 beads at all 5400 ticks (positions to 1e-15, brightness included);
the orb's listening and ripple trigger; the whole crossing → note prediction (pitch, velocity, pan and depth of 6494 bead notes in 779 steps); the clock grid; 49 bass notes and 32 key turns
(the smootherstep too); 195 beats × 4 chord voices (strikes, holds, velocities); 179 kicks; the waves and the pivot against the closed forms above; and that every constant quoted from `hex.glsl`, `sim.ts` and `synth.ts` is in the source.
The notes it predicts add up to the take's 6880 (6494 + 49 + 158 Rhodes + 179).
