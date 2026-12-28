# Ricochet Bot — Classical, NNUE & Neural RL Bots for Ricochet Arena

Development, testing, and training repository for bots competing in [judy167/ricochet-arena](https://github.com/judy167/ricochet-arena) (pinned as a git submodule in `vendor/ricochet-arena`), covering 34 generations of classical search + NNUE bots (`bot.js`, `bots/`, `tools/`) and an end-to-end neural network + PPO self-play stack (`rl/`).

## Setup

```bash
git clone --recursive https://github.com/luozichen/ricochet-bot.git
cd ricochet-bot
```

Update the engine submodule:
```bash
git submodule update --remote vendor/ricochet-arena
git -C vendor/ricochet-arena diff --stat HEAD@{1}..HEAD
```

## Commands

### 1. Fishtest-style Paired-Seed SPRT
```bash
node tools/sprt.js bot.js bots/rusher.js --p1 0.58 --alpha 0.10 --beta 0.10 --workers 16
```
- Logs every game (`seed`, `flip`, `win`, `hp`, `picks`, `hits/shots`) to `logs/`.
- To visually replay any game from `logs/`, open `vendor/ricochet-arena/index.html`, load both scripts, and enter the exact `seed` (plus 「换边」 if `flip=1`).

### 2. SPSA Parameter Tuning
```bash
node tools/tune.js --iters 100 --seeds 10 --val-seeds 30 --workers 16
```
- Evaluates against sparring bots in `bots/` + current champion, and writes new champions directly into `bot.js`.

### 3. Compliance, Determinism & Speed Verification
```bash
node tools/verify.js bot.js
```

### 4. Neural RL Stack
See [`rl/README.md`](rl/README.md), [`rl/ARCHITECTURES.md`](rl/ARCHITECTURES.md), and [`rl/TIMELINE.md`](rl/TIMELINE.md) for the C++ vectorized engine, RicochetBench ablation suite, and PPO training pipeline.
