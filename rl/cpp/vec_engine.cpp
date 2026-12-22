/**
 * OpenMP-parallel Vectorized Ricochet Arena C++17 Engine with C ABI for Python ctypes.
 *
 * Zero-copy interface: Python passes raw NumPy float32/uint8 pointers, and C++
 * steps all N environments in parallel across OpenMP threads directly into those
 * buffers (no IPC, no JSON, no GIL, no GC!).
 */

#include "extract.hpp"

#include <cstdint>
#include <cstring>
#include <vector>

#ifdef _OPENMP
#include <omp.h>
#endif

using namespace ricochet;

struct EnvSlot {
  Game g;
  float wall_map[96 * 54];
  ExtractMemory mem_me;
  ExtractMemory mem_opp;
  Mulberry32 rng;
  int seat = 0;
  int step_count = 0;
  double prev_me_eff = 200.0;
  double prev_foe_eff = 200.0;
  uint32_t seed = 1;

  void reset(uint32_t forced_seed) {
    seat = (rng.next() < 0.5) ? 0 : 1;
    seed = forced_seed ? forced_seed : (static_cast<uint32_t>(rng.next() * 2147483647.0) + 1u);
    g.init(seed, 2);
    rl_build_wall_map(g.map.walls, wall_map);
    mem_me.reset();
    mem_opp.reset();
    step_count = 0;
    prev_me_eff = g.p[seat].eff_hp();
    prev_foe_eff = g.p[1 - seat].eff_hp();
  }
};

struct VecHandle {
  int num_envs = 0;
  int num_threads = 1;
  std::vector<EnvSlot> envs;
};

extern "C" {

void* vec_create(int num_envs, int num_threads, uint32_t rng_seed) {
  auto* h = new VecHandle();
  h->num_envs = num_envs;
  h->num_threads = num_threads > 0 ? num_threads : 1;
  h->envs.resize(num_envs);
  for (int e = 0; e < num_envs; e++) {
    h->envs[e].rng = Mulberry32((rng_seed + 1u) * 0x9e3779b9u + static_cast<uint32_t>(e) * 2654435761u);
  }
  return h;
}

void vec_destroy(void* ptr) {
  delete static_cast<VecHandle*>(ptr);
}

void vec_reset(
    void* ptr,
    int seed_base,
    float* obs_me,
    float* obs_opp,
    float* meta) {
  auto* h = static_cast<VecHandle*>(ptr);
  const int N = h->num_envs;

#ifdef _OPENMP
  #pragma omp parallel for num_threads(h->num_threads) schedule(guided)
#endif
  for (int e = 0; e < N; e++) {
    EnvSlot& env = h->envs[e];
    uint32_t s = (seed_base > 0) ? static_cast<uint32_t>(seed_base + e * 7919) : 0u;
    env.reset(s);
    rl_extract_obs(env.g, env.seat, env.wall_map, obs_me + static_cast<size_t>(e) * RL_TOTAL_FLOATS, &env.mem_me);
    rl_extract_obs(env.g, 1 - env.seat, env.wall_map, obs_opp + static_cast<size_t>(e) * RL_TOTAL_FLOATS, &env.mem_opp);
    meta[e * 4 + 0] = env.g.can_cast(env.g.p[env.seat]) ? 1.0f : 0.0f;
    meta[e * 4 + 1] = env.g.can_cast(env.g.p[1 - env.seat]) ? 1.0f : 0.0f;
    meta[e * 4 + 2] = (env.g.time < 5) ? 1.0f : 0.0f;
    meta[e * 4 + 3] = static_cast<float>(env.seat);
  }
}

void vec_step(
    void* ptr,
    const float* act_me,
    const float* act_opp,
    float shaping_weight,
    float* obs_me,
    float* obs_opp,
    float* rewards,
    uint8_t* dones,
    float* infos) {
  auto* h = static_cast<VecHandle*>(ptr);
  const int N = h->num_envs;

#ifdef _OPENMP
  #pragma omp parallel for num_threads(h->num_threads) schedule(guided)
#endif
  for (int e = 0; e < N; e++) {
    EnvSlot& env = h->envs[e];
    const int seat = env.seat;
    const int opp_seat = 1 - seat;

    Action a_me = rl_decode_action(act_me + e * 6);
    Action a_opp = rl_decode_action(act_opp + e * 6);
    Action pair[4];
    pair[seat] = a_me;
    pair[opp_seat] = a_opp;

    const bool done = env.g.step(pair);
    env.step_count++;

    const Tank& me_p = env.g.p[seat];
    const Tank& foe_p = env.g.p[opp_seat];
    const double cur_me = me_p.eff_hp();
    const double cur_foe = foe_p.eff_hp();

    const double dmg_dealt = std::max(0.0, env.prev_foe_eff - cur_foe);
    const double dmg_taken = std::max(0.0, env.prev_me_eff - cur_me);
    env.prev_me_eff = cur_me;
    env.prev_foe_eff = cur_foe;

    double rew = static_cast<double>(shaping_weight) * ((dmg_dealt - dmg_taken) / 200.0) * 0.5;
    float won = 0.0f, draw = 0.0f;
    const float ep_len = static_cast<float>(env.step_count);
    const float hp_diff = static_cast<float>(me_p.hp - foe_p.hp);

    if (done) {
      const int w = env.g.winner();
      if (w == me_p.id) {
        rew += 1.0;
        won = 1.0f;
      } else if (w < 0) {
        draw = 1.0f;
      } else {
        rew -= 1.0;
      }
      env.reset(0u);
    }

    rl_extract_obs(env.g, env.seat, env.wall_map, obs_me + static_cast<size_t>(e) * RL_TOTAL_FLOATS, &env.mem_me);
    rl_extract_obs(env.g, 1 - env.seat, env.wall_map, obs_opp + static_cast<size_t>(e) * RL_TOTAL_FLOATS, &env.mem_opp);

    rewards[e] = static_cast<float>(rew);
    dones[e] = done ? 1u : 0u;

    float* inf = infos + e * 8;
    inf[0] = env.g.can_cast(env.g.p[env.seat]) ? 1.0f : 0.0f;
    inf[1] = env.g.can_cast(env.g.p[1 - env.seat]) ? 1.0f : 0.0f;
    inf[2] = (env.g.time < 5) ? 1.0f : 0.0f;
    inf[3] = won;
    inf[4] = draw;
    inf[5] = ep_len;
    inf[6] = hp_diff;
    inf[7] = -1.0f;  // self-play / neural opponent
  }
}

/**
 * Single-game deterministic trace export for tick-by-tick differential testing
 * against vendor/ricochet-arena/engine.js.
 *
 * actions_flat: [max_steps, 2, 6] float64 = [dx, dy, angle, fire, ult, mastery_enum(0=lava,1=ice,2=storm,-1=none)]
 * trace_out:    [max_steps, 2, 10] float64 = [x, y, hp, shieldHp, iceArmorHp, ultCd, cd, burnStacks, frostStacks, shockStacks]
 * obs_out:      [RL_TOTAL_FLOATS] float32 (observation at obs_step for seat 0)
 * Returns: actual steps executed, writes winner id to *out_winner (-1 for draw).
 */
int debug_run_trace(
    uint32_t seed,
    int max_steps,
    const double* actions_flat,
    double* trace_out,
    int obs_step,
    float* obs_out,
    int* out_winner) {
  Game g;
  g.init(seed, 2);
  float wall_map[96 * 54];
  rl_build_wall_map(g.map.walls, wall_map);
  ExtractMemory mem;
  mem.reset();

  int step = 0;
  float tmp_obs[RL_TOTAL_FLOATS];
  for (; step < max_steps; step++) {
    rl_extract_obs(g, 0, wall_map, (step == obs_step && obs_out != nullptr) ? obs_out : tmp_obs, &mem);
    Action pair[4];
    for (int s = 0; s < 2; s++) {
      const double* a = actions_flat + (step * 2 + s) * 6;
      pair[s].dx = a[0];
      pair[s].dy = a[1];
      pair[s].angle = a[2];
      pair[s].fire = a[3] > 0.5;
      pair[s].ult = a[4] > 0.5;
      int m = static_cast<int>(a[5]);
      pair[s].mastery = (m >= 0 && m <= 2) ? static_cast<ZoneType>(m) : ZONE_NONE;
    }
    bool done = g.step(pair);
    for (int s = 0; s < 2; s++) {
      double* out = trace_out + (step * 2 + s) * 10;
      const Tank& t = g.p[s];
      out[0] = t.x;
      out[1] = t.y;
      out[2] = t.hp;
      out[3] = js_round(t.shield_hp);
      out[4] = js_round(t.ice_armor_hp);
      out[5] = t.ult_cd / 100.0;
      out[6] = t.cd / (t.buffs[BUFF_POWER] > 0 ? 135.0 : 100.0);
      out[7] = static_cast<double>(t.debuffs[DB_BURN].stacks);
      out[8] = static_cast<double>(t.debuffs[DB_FROST].stacks);
      out[9] = static_cast<double>(t.debuffs[DB_SHOCK].stacks);
    }
    step++;
    if (done) break;
    step--;
  }
  if (out_winner) *out_winner = g.winner();
  return step;
}

}  // extern "C"
