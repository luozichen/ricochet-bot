#pragma once
/**
 * Bit-exact C++17 port of rl/features/extract.js (v2).
 *
 * Produces the exact same 7,248-float observation tensor:
 *   scalars     : [96]          offset 0
 *   grid        : [10, 24, 24]  offset 96
 *   entities    : [48, 28]      offset 5856
 *   entity_mask : [48]          offset 7200
 */

#include "engine.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>

namespace ricochet {

constexpr int RL_SCALAR_DIM = 96;
constexpr int RL_GRID_C = 10;
constexpr int RL_GRID_S = 24;
constexpr int RL_GRID_CELL = 30;
constexpr int RL_GRID_LEN = RL_GRID_C * RL_GRID_S * RL_GRID_S;  // 5760
constexpr int RL_MAX_ENT = 48;
constexpr int RL_ENT_DIM = 28;
constexpr int RL_ENT_LEN = RL_MAX_ENT * RL_ENT_DIM;             // 1344
constexpr int RL_MASK_LEN = RL_MAX_ENT;                         // 48
constexpr int RL_TOTAL_FLOATS = RL_SCALAR_DIM + RL_GRID_LEN + RL_ENT_LEN + RL_MASK_LEN;  // 7248

constexpr int RL_OFF_SCALAR = 0;
constexpr int RL_OFF_GRID = RL_SCALAR_DIM;
constexpr int RL_OFF_ENT = RL_OFF_GRID + RL_GRID_LEN;
constexpr int RL_OFF_MASK = RL_OFF_ENT + RL_ENT_LEN;

struct FoeMemEntry {
  bool valid = false;
  int id = -1;
  double x = 0, y = 0, vx = 0, vy = 0, hp = 0, angle = 0, t = 0;
};

struct ExtractMemory {
  double last_t = -1.0;
  FoeMemEntry foes[4];
  void reset() {
    last_t = -1.0;
    for (int i = 0; i < 4; i++) foes[i].valid = false;
  }
};

inline float rl_clampf(double v, double lo, double hi) {
  if (v < lo) return static_cast<float>(lo);
  if (v > hi) return static_cast<float>(hi);
  return static_cast<float>(v);
}

inline double rl_clampd(double v, double lo, double hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

inline bool rl_seg_hits_rect(
    double x1, double y1, double x2, double y2,
    double rx, double ry, double rw, double rh) {
  const double min_x = rx, max_x = rx + rw, min_y = ry, max_y = ry + rh;
  const double dx = x2 - x1, dy = y2 - y1;
  double t0 = 0.0, t1 = 1.0;
  const double p[4] = {-dx, dx, -dy, dy};
  const double q[4] = {x1 - min_x, max_x - x1, y1 - min_y, max_y - y1};
  for (int i = 0; i < 4; i++) {
    if (std::abs(p[i]) < 1e-8) {
      if (q[i] < 0.0) return false;
    } else {
      const double r = q[i] / p[i];
      if (p[i] < 0.0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

inline bool rl_has_los(
    double x1, double y1, double x2, double y2,
    const std::vector<WallRect>& walls, int skip_idx = -1) {
  for (int i = 0; i < static_cast<int>(walls.size()); i++) {
    if (i == skip_idx) continue;
    const auto& w = walls[i];
    if (rl_seg_hits_rect(x1, y1, x2, y2, w.x, w.y, w.w, w.h)) return false;
  }
  return true;
}

struct RaycastHit {
  double dist;
  double nx, ny;
  bool hit;
};

inline RaycastHit rl_raycast(
    double ox, double oy, double dx, double dy, double max_dist,
    const std::vector<WallRect>& walls, double pad) {
  double best_t = max_dist;
  double nx = 0.0, ny = 0.0;
  bool hit = false;

  if (dx < -1e-8) {
    const double t = (4.0 + pad - ox) / dx;
    if (t >= 0.0 && t < best_t) { best_t = t; nx = 1.0; ny = 0.0; hit = true; }
  } else if (dx > 1e-8) {
    const double t = (956.0 - pad - ox) / dx;
    if (t >= 0.0 && t < best_t) { best_t = t; nx = -1.0; ny = 0.0; hit = true; }
  }
  if (dy < -1e-8) {
    const double t = (4.0 + pad - oy) / dy;
    if (t >= 0.0 && t < best_t) { best_t = t; nx = 0.0; ny = 1.0; hit = true; }
  } else if (dy > 1e-8) {
    const double t = (536.0 - pad - oy) / dy;
    if (t >= 0.0 && t < best_t) { best_t = t; nx = 0.0; ny = -1.0; hit = true; }
  }

  for (const auto& w : walls) {
    const double min_x = w.x - pad, max_x = w.x + w.w + pad;
    const double min_y = w.y - pad, max_y = w.y + w.h + pad;
    double tmin = -1e9, tmax = 1e9;
    double hnx = 0.0, hny = 0.0;

    if (std::abs(dx) < 1e-8) {
      if (ox < min_x || ox > max_x) continue;
    } else {
      const double inv = 1.0 / dx;
      double t1 = (min_x - ox) * inv, t2 = (max_x - ox) * inv;
      double sgn = -1.0;
      if (t1 > t2) { std::swap(t1, t2); sgn = 1.0; }
      if (t1 > tmin) { tmin = t1; hnx = sgn; hny = 0.0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (std::abs(dy) < 1e-8) {
      if (oy < min_y || oy > max_y) continue;
    } else {
      const double inv = 1.0 / dy;
      double t1 = (min_y - oy) * inv, t2 = (max_y - oy) * inv;
      double sgn = -1.0;
      if (t1 > t2) { std::swap(t1, t2); sgn = 1.0; }
      if (t1 > tmin) { tmin = t1; hnx = 0.0; hny = sgn; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (tmin >= 0.0 && tmin < best_t) {
      best_t = tmin;
      nx = hnx;
      ny = hny;
      hit = true;
    }
  }
  return {best_t, nx, ny, hit};
}

inline bool rl_point_in_hostile_zone(
    double wx, double wy, const Zone* const* z_ptrs, int n_zones, ZoneType mastery) {
  if (wx < 16.0 || wx > 944.0 || wy < 16.0 || wy > 524.0) return true;
  for (int i = 0; i < n_zones; i++) {
    const Zone* z = z_ptrs[i];
    if (z->type == mastery) continue;
    if (wx < z->x || wx > z->x + z->w || wy < z->y || wy > z->y + z->h) continue;
    if (z->poly_len < 3 || point_in_poly(wx, wy, z->poly_x, z->poly_y, z->poly_len)) return true;
  }
  return false;
}

inline void rl_build_wall_map(const std::vector<WallRect>& walls, float out_map[96 * 54]) {
  std::memset(out_map, 0, sizeof(float) * 96 * 54);
  for (int gy = 0; gy < 54; gy++) {
    const double wy = gy * 10.0 + 5.0;
    for (int gx = 0; gx < 96; gx++) {
      const double wx = gx * 10.0 + 5.0;
      double min_d = 999.0;
      for (const auto& w : walls) {
        const double cx = (wx < w.x) ? w.x : (wx > w.x + w.w ? w.x + w.w : wx);
        const double cy = (wy < w.y) ? w.y : (wy > w.y + w.h ? w.y + w.h : wy);
        const double d = std::hypot(wx - cx, wy - cy);
        if (d < min_d) min_d = d;
      }
      if (min_d <= 16.0) out_map[gy * 96 + gx] = 1.0f;
      else if (min_d < 36.0) out_map[gy * 96 + gx] = static_cast<float>((36.0 - min_d) / 20.0);
    }
  }
}

inline Action rl_decode_action(const float a[6]) {
  static const double move_dx[17] = {
      0.0,
      std::cos(0 * TWO_PI / 16), std::cos(1 * TWO_PI / 16), std::cos(2 * TWO_PI / 16), std::cos(3 * TWO_PI / 16),
      std::cos(4 * TWO_PI / 16), std::cos(5 * TWO_PI / 16), std::cos(6 * TWO_PI / 16), std::cos(7 * TWO_PI / 16),
      std::cos(8 * TWO_PI / 16), std::cos(9 * TWO_PI / 16), std::cos(10 * TWO_PI / 16), std::cos(11 * TWO_PI / 16),
      std::cos(12 * TWO_PI / 16), std::cos(13 * TWO_PI / 16), std::cos(14 * TWO_PI / 16), std::cos(15 * TWO_PI / 16),
  };
  static const double move_dy[17] = {
      0.0,
      std::sin(0 * TWO_PI / 16), std::sin(1 * TWO_PI / 16), std::sin(2 * TWO_PI / 16), std::sin(3 * TWO_PI / 16),
      std::sin(4 * TWO_PI / 16), std::sin(5 * TWO_PI / 16), std::sin(6 * TWO_PI / 16), std::sin(7 * TWO_PI / 16),
      std::sin(8 * TWO_PI / 16), std::sin(9 * TWO_PI / 16), std::sin(10 * TWO_PI / 16), std::sin(11 * TWO_PI / 16),
      std::sin(12 * TWO_PI / 16), std::sin(13 * TWO_PI / 16), std::sin(14 * TWO_PI / 16), std::sin(15 * TWO_PI / 16),
  };
  static constexpr ZoneType mast_lut[3] = {ZONE_LAVA, ZONE_STORM, ZONE_ICE};

  int m_idx = static_cast<int>(a[0]);
  if (m_idx < 0 || m_idx >= 17) m_idx = 0;

  int b_idx = ((static_cast<int>(a[1]) % 64) + 64) % 64;
  const double bin_w = TWO_PI / 64.0;
  double delta = rl_clampd(static_cast<double>(a[2]), -1.0, 1.0);
  double angle = (b_idx + 0.5) * bin_w + delta * (bin_w * 0.5);
  if (angle > PI) angle -= TWO_PI;

  int mast_idx = static_cast<int>(a[5]);
  if (mast_idx < 0 || mast_idx >= 3) mast_idx = 0;

  return {
      move_dx[m_idx],
      move_dy[m_idx],
      angle,
      a[3] > 0.5f,
      a[4] > 0.5f,
      mast_lut[mast_idx],
  };
}

inline void rl_extract_obs(
    const Game& g,
    int seat,
    const float wall_map[96 * 54],
    float* buf,
    ExtractMemory* mem = nullptr) {
  std::memset(buf, 0, sizeof(float) * RL_TOTAL_FLOATS);

  const Tank& me = g.p[seat];
  const auto& walls = g.map.walls;
  const double mx = me.x, my = me.y;
  const double cur_t = g.time / 100.0;
  const ZoneType mastery = (me.mastery == ZONE_NONE) ? ZONE_LAVA : me.mastery;

  if (mem) {
    if (mem->last_t >= 0.0 && cur_t < mem->last_t) mem->reset();
    mem->last_t = cur_t;
  }

  // Gather active zone pointers
  const Zone* z_ptrs[32];
  int n_zones = 0;
  for (const auto& z : g.zones) if (n_zones < 32) z_ptrs[n_zones++] = &z;
  for (const auto& z : g.temp_zones) if (n_zones < 32) z_ptrs[n_zones++] = &z;

  // Build visible + cloaked-ghost foe list
  struct AugFoe {
    bool is_ghost;
    double age;
    int id;
    double x, y, vx, vy, hp, angle;
    double shield_hp, ice_armor_hp, ice_stasis, cd;
    bool ult_ready, ult_active;
    int db_tot, b_cnt;
  };
  AugFoe all_foes[4];
  int n_all_foes = 0;
  int n_vis_foes = 0;
  bool seen_id[4] = {false, false, false, false};

  for (int i = 0; i < g.num_players; i++) {
    if (i == seat || g.p[i].hp <= 0.0 || g.p[i].buffs[BUFF_CLOAK] > 0) continue;
    const Tank& f = g.p[i];
    if (f.id >= 0 && f.id < 4) seen_id[f.id] = true;
    n_vis_foes++;
    if (mem && f.id >= 0 && f.id < 4) {
      mem->foes[f.id] = {true, f.id, f.x, f.y, f.vx, f.vy, f.hp, f.angle, cur_t};
    }
    const int b_cnt =
        (f.buffs[BUFF_SHIELD] > 0 ? 1 : 0) + (f.buffs[BUFF_POWER] > 0 ? 1 : 0) +
        (f.buffs[BUFF_PRISM] > 0 ? 1 : 0) + (f.buffs[BUFF_HASTE] > 0 ? 1 : 0) +
        (f.buffs[BUFF_RICOCHET] > 0 ? 1 : 0) + (f.buffs[BUFF_VAMP] > 0 ? 1 : 0);
    all_foes[n_all_foes++] = {
        false, 0.0, f.id, f.x, f.y, f.vx, f.vy, f.hp, f.angle,
        js_round(f.shield_hp), std::ceil(f.ice_armor_hp), f.ice_stasis / 100.0,
        f.cd / (f.buffs[BUFF_POWER] > 0 ? 135.0 : 100.0),
        g.can_cast(f), (f.ult_fire > 0 || f.ult_storm > 0),
        f.total_debuff_stacks(), b_cnt
    };
  }
  if (mem) {
    for (int id = 0; id < 4; id++) {
      const auto& rec = mem->foes[id];
      if (!rec.valid || seen_id[id]) continue;
      const double age = cur_t - rec.t;
      if (age > 0.0 && age <= 6.5 && rec.hp > 0.0 && n_all_foes < 4) {
        const double ex = rl_clampd(rec.x + rec.vx * std::min(age, 1.5) * 0.5, 24.0, 936.0);
        const double ey = rl_clampd(rec.y + rec.vy * std::min(age, 1.5) * 0.5, 24.0, 516.0);
        all_foes[n_all_foes++] = {
            true, age, rec.id, ex, ey, rec.vx, rec.vy, rec.hp, rec.angle,
            0.0, 0.0, 0.0, 0.0, false, false, 0, 0
        };
      }
    }
  }
  for (int i = 0; i < n_all_foes; i++) {
    for (int j = i + 1; j < n_all_foes; j++) {
      bool swap_it = false;
      if (all_foes[j].is_ghost != all_foes[i].is_ghost) {
        swap_it = !all_foes[j].is_ghost;
      } else {
        const double di = std::hypot(all_foes[i].x - mx, all_foes[i].y - my);
        const double dj = std::hypot(all_foes[j].x - mx, all_foes[j].y - my);
        swap_it = (dj < di) || (dj == di && all_foes[j].id < all_foes[i].id);
      }
      if (swap_it) std::swap(all_foes[i], all_foes[j]);
    }
  }

  const bool has_elem = (me.ammo[0] > 0) || (me.ammo[1] > 0) || (me.ammo[2] > 0);
  const double my_bullet_spd =
      400.0 * (me.buffs[BUFF_VAMP] > 0 ? 1.15 : 1.0) * (has_elem ? 1.5 : 1.0) * (me.ult_fire > 0 ? 1.45 : 1.0);
  const double my_max_range = 480.0 + (me.buffs[BUFF_RICOCHET] > 0 ? 180.0 : 0.0);
  const int my_max_bounces = 1 + (me.buffs[BUFF_PRISM] > 0 ? 1 : 0) + (me.buffs[BUFF_RICOCHET] > 0 ? 2 : 0);
  const double my_bounce_loss = (me.buffs[BUFF_RICOCHET] > 0) ? (150.0 * 0.55) : 150.0;
  const double my_eff_dmg =
      20.0 * (me.buffs[BUFF_POWER] > 0 ? 1.45 : 1.0) * (has_elem ? 1.35 : 1.0) * g.get_dmg_scale();

  // =========================================================================
  // 1. SCALARS [96]
  // =========================================================================
  int idx = RL_OFF_SCALAR;
  // Self kinematics (8)
  buf[idx++] = static_cast<float>(mx / 960.0);
  buf[idx++] = static_cast<float>(my / 540.0);
  buf[idx++] = rl_clampf(me.vx / 150.0, -2.0, 2.0);
  buf[idx++] = rl_clampf(me.vy / 150.0, -2.0, 2.0);
  buf[idx++] = static_cast<float>(std::cos(me.angle));
  buf[idx++] = static_cast<float>(std::sin(me.angle));
  buf[idx++] = static_cast<float>(std::cos(me.heading));
  buf[idx++] = static_cast<float>(std::sin(me.heading));

  // Self vitals & combat (11) [v2.2.0 calibrated]
  const double cd_sec = me.cd / (me.buffs[BUFF_POWER] > 0 ? 135.0 : 100.0);
  buf[idx++] = rl_clampf(me.hp / 200.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(js_round(me.shield_hp) / 65.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(std::ceil(me.ice_armor_hp) / 100.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(cd_sec / 0.6, 0.0, 2.0);
  buf[idx++] = g.can_cast(me) ? 1.0f : 0.0f;
  buf[idx++] = rl_clampf(me.total_debuff_stacks() / 6.0, 0.0, 2.0);
  buf[idx++] = rl_clampf((me.ult_cd / 100.0) / 20.0, 0.0, 1.5);
  buf[idx++] = rl_clampf((me.ult_fire / 100.0) / 10.0, 0.0, 1.5);
  buf[idx++] = rl_clampf((me.ult_storm / 100.0) / 10.0, 0.0, 1.5);
  buf[idx++] = me.locked ? 1.0f : 0.0f;
  buf[idx++] = (me.ice_stasis > 0)
      ? -rl_clampf((me.ice_stasis / 100.0) / 3.0, 0.0, 1.5)
      : rl_clampf((me.lock / 100.0) / 2.0, 0.0, 1.5);

  // Mastery one-hot (3)
  buf[idx++] = (mastery == ZONE_LAVA) ? 1.0f : 0.0f;
  buf[idx++] = (mastery == ZONE_ICE) ? 1.0f : 0.0f;
  buf[idx++] = (mastery == ZONE_STORM) ? 1.0f : 0.0f;

  // Zones on-foot (3)
  buf[idx++] = me.in_zone(ZONE_LAVA) ? 1.0f : 0.0f;
  buf[idx++] = me.in_zone(ZONE_ICE) ? 1.0f : 0.0f;
  buf[idx++] = me.in_zone(ZONE_STORM) ? 1.0f : 0.0f;

  // Buffs (7)
  for (int b = 0; b < NUM_BUFF_TYPES; b++) {
    buf[idx++] = rl_clampf((me.buffs[b] / 100.0) / 8.0, 0.0, 1.5);
  }
  // Ammo & ammoCd (6)
  for (int a = 0; a < 3; a++) buf[idx++] = rl_clampf((me.ammo[a] / 100.0) / 10.0, 0.0, 1.5);
  for (int a = 0; a < 3; a++) buf[idx++] = rl_clampf((me.ammo_cd[a] / 100.0) / 20.0, 0.0, 1.5);

  // Debuffs (10)
  buf[idx++] = rl_clampf(me.debuffs[DB_BURN].stacks / 5.0, 0.0, 2.0);
  buf[idx++] = rl_clampf(me.debuffs[DB_BURN].timer / 500.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(me.debuffs[DB_FROST].stacks / 5.0, 0.0, 2.0);
  buf[idx++] = rl_clampf(me.debuffs[DB_FROST].timer / 500.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(me.debuffs[DB_SHOCK].stacks / 5.0, 0.0, 2.0);
  buf[idx++] = rl_clampf(me.debuffs[DB_SHOCK].timer / 500.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(me.debuffs[DB_SLOW].timer / 200.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(me.debuffs[DB_FREEZE].timer / 200.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(me.debuffs[DB_PARALYZE].timer / 200.0, 0.0, 1.5);
  buf[idx++] = rl_clampf((me.debuffs[DB_PANIC].timer / 100.0) / 3.0, 0.0, 1.5);

  // Global (8)
  buf[idx++] = rl_clampf(cur_t / 120.0, 0.0, 2.0);
  buf[idx++] = rl_clampf(g.escalation / 5.0, 0.0, 2.0);
  buf[idx++] = rl_clampf(g.get_dmg_scale() - 1.0, 0.0, 3.0);
  buf[idx++] = rl_clampf(n_vis_foes / 3.0, 0.0, 1.0);
  buf[idx++] = rl_clampf(g.balls.size() / 20.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(g.items.size() / 6.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(g.ball_lightnings.size() / 6.0, 0.0, 1.5);
  buf[idx++] = (cur_t < 0.05) ? 1.0f : 0.0f;

  // Primary foe [56..63] + ghost status [64..67]
  const AugFoe* primary = (n_all_foes > 0) ? &all_foes[0] : nullptr;
  if (primary) {
    const double fdx = primary->x - mx, fdy = primary->y - my;
    const double fd = std::hypot(fdx, fdy);
    const double inv_d = (fd > 1e-4) ? (1.0 / fd) : 0.0;
    const bool los = rl_has_los(mx, my, primary->x, primary->y, walls, -1);
    buf[idx++] = 1.0f;
    buf[idx++] = rl_clampf(fdx / 960.0, -1.0, 1.0);
    buf[idx++] = rl_clampf(fdy / 540.0, -1.0, 1.0);
    buf[idx++] = rl_clampf(fd / 1100.0, 0.0, 1.5);
    buf[idx++] = static_cast<float>(fdx * inv_d);
    buf[idx++] = static_cast<float>(fdy * inv_d);
    buf[idx++] = rl_clampf(primary->hp / 200.0, 0.0, 1.5);
    buf[idx++] = los ? 1.0f : 0.0f;
    buf[idx++] = primary->is_ghost ? 1.0f : 0.0f;
    buf[idx++] = rl_clampf(primary->age / 8.0, 0.0, 1.5);
    buf[idx++] = static_cast<float>(primary->x / 960.0);
    buf[idx++] = static_cast<float>(primary->y / 540.0);
  } else {
    idx += 12;
  }

  // 8-ray wall clearance lidar [68..75]
  for (int k = 0; k < 8; k++) {
    const double a = (k * TWO_PI) / 8.0;
    const RaycastHit rc = rl_raycast(mx, my, std::cos(a), std::sin(a), 250.0, walls, 16.0);
    buf[idx++] = rl_clampf(rc.dist / 250.0, 0.0, 1.0);
  }

  // Hostile-zone shortest-exit gradient [76..79]
  if (rl_point_in_hostile_zone(mx, my, z_ptrs, n_zones, mastery)) {
    double best_exit_d = 220.0;
    double best_ang = 0.0;
    for (int k = 0; k < 16; k++) {
      const double a = (k * TWO_PI) / 16.0;
      const double ca = std::cos(a), sa = std::sin(a);
      for (int step = 20; step <= 200; step += 20) {
        if (step >= best_exit_d) break;
        const double tx = mx + ca * step, ty = my + sa * step;
        if (tx < 20.0 || tx > 940.0 || ty < 20.0 || ty > 520.0) break;
        if (!rl_has_los(mx, my, tx, ty, walls, -1)) break;
        if (!rl_point_in_hostile_zone(tx, ty, z_ptrs, n_zones, mastery)) {
          best_exit_d = step;
          best_ang = a;
          break;
        }
      }
    }
    buf[idx++] = 1.0f;
    buf[idx++] = static_cast<float>(std::cos(best_ang));
    buf[idx++] = static_cast<float>(std::sin(best_ang));
    buf[idx++] = rl_clampf(best_exit_d / 200.0, 0.0, 1.2);
  } else {
    idx += 4;
  }

  // Direct lead-shot [80..85] & Best 1-bounce bank-shot [86..91]
  if (primary) {
    const double fdx = primary->x - mx, fdy = primary->y - my;
    const double fd = std::hypot(fdx, fdy);
    const double lead_t = rl_clampd(fd / my_bullet_spd, 0.0, 1.2);
    const double lx = rl_clampd(primary->x + primary->vx * lead_t * 0.85, 20.0, 940.0);
    const double ly = rl_clampd(primary->y + primary->vy * lead_t * 0.85, 20.0, 520.0);
    const double ldx = lx - mx, ldy = ly - my;
    const double ld = std::hypot(ldx, ldy);
    const double inv_ld = (ld > 1e-4) ? (1.0 / ld) : 0.0;
    const bool lead_los = rl_has_los(mx, my, lx, ly, walls, -1) && ld <= my_max_range;
    const double base_hc = hit_chance(fd);
    const double hc = has_elem ? std::min(1.0, base_hc + (1.0 - base_hc) * 0.65) : base_hc;

    buf[idx++] = 1.0f;
    buf[idx++] = lead_los ? 1.0f : 0.0f;
    buf[idx++] = static_cast<float>(ldx * inv_ld);
    buf[idx++] = static_cast<float>(ldy * inv_ld);
    buf[idx++] = static_cast<float>(hc);
    buf[idx++] = rl_clampf(lead_t / 1.2, 0.0, 1.2);

    double best_bank_d = my_max_range - my_bounce_loss;
    float has_bank = 0.0f, bank_cos = 0.0f, bank_sin = 0.0f, bank_wall = 0.0f;

    auto try_mirror = [&](double rx, double ry, bool is_vert, double plane_pos,
                          double seg_min, double seg_max, int skip_w, bool is_wall) {
      const double mxt = is_vert ? (2.0 * plane_pos - rx) : rx;
      const double myt = is_vert ? ry : (2.0 * plane_pos - ry);
      const double vx = mxt - mx, vy = myt - my;
      const double tot_d = std::hypot(vx, vy);
      if (tot_d < 20.0 || tot_d >= best_bank_d) return;
      const double denom = is_vert ? vx : vy;
      if (std::abs(denom) < 1e-6) return;
      const double t = (plane_pos - (is_vert ? mx : my)) / denom;
      if (t <= 0.02 || t >= 0.98) return;
      const double bx = mx + vx * t, by = my + vy * t;
      const double coord = is_vert ? by : bx;
      if (coord < seg_min || coord > seg_max) return;
      if (!rl_has_los(mx, my, bx, by, walls, skip_w)) return;
      if (!rl_has_los(bx, by, rx, ry, walls, skip_w)) return;
      best_bank_d = tot_d;
      has_bank = 1.0f;
      bank_cos = static_cast<float>(vx / tot_d);
      bank_sin = static_cast<float>(vy / tot_d);
      bank_wall = is_wall ? 1.0f : 0.0f;
    };

    try_mirror(lx, ly, true, 4.0, 8.0, 532.0, -1, false);
    try_mirror(lx, ly, true, 956.0, 8.0, 532.0, -1, false);
    try_mirror(lx, ly, false, 4.0, 8.0, 952.0, -1, false);
    try_mirror(lx, ly, false, 536.0, 8.0, 952.0, -1, false);

    for (int wi = 0; wi < static_cast<int>(walls.size()); wi++) {
      const auto& w = walls[wi];
      if (w.w >= w.h) {
        if (my < w.y && ly < w.y) try_mirror(lx, ly, false, w.y - 4.0, w.x, w.x + w.w, wi, true);
        if (my > w.y + w.h && ly > w.y + w.h) try_mirror(lx, ly, false, w.y + w.h + 4.0, w.x, w.x + w.w, wi, true);
      } else {
        if (mx < w.x && lx < w.x) try_mirror(lx, ly, true, w.x - 4.0, w.y, w.y + w.h, wi, true);
        if (mx > w.x + w.w && lx > w.x + w.w) try_mirror(lx, ly, true, w.x + w.w + 4.0, w.y, w.y + w.h, wi, true);
      }
    }

    buf[idx++] = has_bank;
    buf[idx++] = bank_cos;
    buf[idx++] = bank_sin;
    buf[idx++] = has_bank > 0.5f ? rl_clampf(best_bank_d / 600.0, 0.0, 1.5) : 0.0f;
    buf[idx++] = has_bank > 0.5f ? static_cast<float>(hc) : 0.0f;
    buf[idx++] = bank_wall;
  } else {
    idx += 12;
  }

  // My weapon stats [92..95]
  buf[idx++] = rl_clampf(my_bullet_spd / 900.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(my_max_range / 660.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(my_max_bounces / 4.0, 0.0, 1.5);
  buf[idx++] = rl_clampf(my_eff_dmg / 60.0, 0.0, 3.0);

  // =========================================================================
  // 2. EGOCENTRIC SPATIAL GRID [10, 24, 24]
  // =========================================================================
  constexpr int GS = RL_GRID_S;
  constexpr double CELL = RL_GRID_CELL;
  constexpr double HALF = (GS * CELL) * 0.5;
  constexpr int PLANE = GS * GS;
  constexpr int G0 = RL_OFF_GRID;
  const double x0 = mx - HALF + CELL * 0.5;
  const double y0 = my - HALF + CELL * 0.5;

  for (int gy = 0; gy < GS; gy++) {
    const double wy = y0 + gy * CELL;
    const bool oob_y = (wy < 0.0 || wy > 540.0);
    const double wy_c = (wy < 0.0) ? 0.0 : (wy > 539.0 ? 539.0 : wy);
    const int wyi = static_cast<int>(wy_c / 10.0);
    const int row_off = gy * GS;

    for (int gx = 0; gx < GS; gx++) {
      const double wx = x0 + gx * CELL;
      const int cell_idx = row_off + gx;

      if (oob_y || wx < 0.0 || wx > 960.0) {
        buf[G0 + cell_idx] = 1.0f;
        continue;
      }

      const int wxi = (wx >= 960.0) ? 95 : static_cast<int>(wx / 10.0);
      const float wv = wall_map[wyi * 96 + wxi];
      if (wv > 0.0f) buf[G0 + PLANE + cell_idx] = wv;

      bool has_lava = false, has_ice = false, has_storm = false, has_hostile = false;
      for (int zi = 0; zi < n_zones; zi++) {
        const Zone* z = z_ptrs[zi];
        if (wx < z->x || wx > z->x + z->w || wy < z->y || wy > z->y + z->h) continue;
        if (z->poly_len >= 3 && !point_in_poly(wx, wy, z->poly_x, z->poly_y, z->poly_len)) continue;
        if (z->type == ZONE_LAVA) {
          has_lava = true;
          if (mastery != ZONE_LAVA) has_hostile = true;
        } else if (z->type == ZONE_ICE) {
          has_ice = true;
          if (mastery != ZONE_ICE) has_hostile = true;
        } else if (z->type == ZONE_STORM) {
          has_storm = true;
          if (mastery != ZONE_STORM) has_hostile = true;
        }
      }
      if (has_lava) buf[G0 + 2 * PLANE + cell_idx] = 1.0f;
      if (has_ice) buf[G0 + 3 * PLANE + cell_idx] = 1.0f;
      if (has_storm) buf[G0 + 4 * PLANE + cell_idx] = 1.0f;
      if (has_hostile) buf[G0 + 5 * PLANE + cell_idx] = 1.0f;
    }
  }

  auto splat = [&](int ch, double wx, double wy, float val, double rad_cells) {
    const double fx = (wx - (mx - HALF)) / CELL;
    const double fy = (wy - (my - HALF)) / CELL;
    const int cx = static_cast<int>(std::floor(fx));
    const int cy = static_cast<int>(std::floor(fy));
    const int ch_off = G0 + ch * PLANE;
    if (rad_cells <= 0.0) {
      if (cx >= 0 && cx < GS && cy >= 0 && cy < GS) {
        const int p = ch_off + cy * GS + cx;
        if (val > buf[p]) buf[p] = val;
      }
      return;
    }
    const int r = static_cast<int>(std::ceil(rad_cells));
    const double r2 = rad_cells * rad_cells;
    for (int dy = -r; dy <= r; dy++) {
      const int yy = cy + dy;
      if (yy < 0 || yy >= GS) continue;
      for (int dx = -r; dx <= r; dx++) {
        const int xx = cx + dx;
        if (xx < 0 || xx >= GS) continue;
        const double d2 = static_cast<double>(dx * dx + dy * dy);
        if (d2 <= r2) {
          const float w = static_cast<float>(val * (1.0 - std::sqrt(d2) / (rad_cells + 0.5)));
          const int p = ch_off + yy * GS + xx;
          if (w > buf[p]) buf[p] = w;
        }
      }
    }
  };

  for (int i = 0; i < n_all_foes; i++) {
    splat(6, all_foes[i].x, all_foes[i].y, all_foes[i].is_ghost ? 0.6f : 1.0f, 1.0);
  }
  for (const auto& bl : g.ball_lightnings) {
    if (g.p[bl.owner].id == me.id) continue;
    splat(8, bl.x, bl.y, 1.0f, 3.6);
  }
  for (const auto& it : g.items) {
    splat(9, it.x, it.y, (it.type == ITEM_MEDKIT) ? 1.0f : 0.7f, 0.0);
  }

  // =========================================================================
  // 3. ENTITIES [48, 28] + MASK [48]
  // =========================================================================
  int ent_count = 0;
  auto push_ent = [&](int type_idx, double rx, double ry, double vx, double vy,
                      double closing, double tta, double miss_dist, bool los, float rad_norm,
                      float a0, float a1, float a2, float a3, float a4,
                      float a5, float a6, float a7, float a8, float a9) {
    if (ent_count >= RL_MAX_ENT) return;
    const int base = RL_OFF_ENT + ent_count * RL_ENT_DIM;
    buf[RL_OFF_MASK + ent_count] = 1.0f;
    ent_count++;

    buf[base + type_idx] = 1.0f;
    const double d = std::hypot(rx, ry);
    const double inv_d = (d > 1e-4) ? (1.0 / d) : 0.0;
    buf[base + 6] = rl_clampf(rx / 500.0, -2.0, 2.0);
    buf[base + 7] = rl_clampf(ry / 500.0, -2.0, 2.0);
    buf[base + 8] = rl_clampf(d / 600.0, 0.0, 2.0);
    buf[base + 9] = static_cast<float>(rx * inv_d);
    buf[base + 10] = static_cast<float>(ry * inv_d);
    buf[base + 11] = rl_clampf(vx / 400.0, -2.0, 2.0);
    buf[base + 12] = rl_clampf(vy / 400.0, -2.0, 2.0);
    buf[base + 13] = rl_clampf(closing / 400.0, -2.0, 2.0);
    buf[base + 14] = rl_clampf(tta / 2.0, 0.0, 1.5);
    buf[base + 15] = rl_clampf(miss_dist / 100.0, 0.0, 3.0);
    buf[base + 16] = los ? 1.0f : 0.0f;
    buf[base + 17] = rad_norm;

    buf[base + 18] = a0;
    buf[base + 19] = a1;
    buf[base + 20] = a2;
    buf[base + 21] = a3;
    buf[base + 22] = a4;
    buf[base + 23] = a5;
    buf[base + 24] = a6;
    buf[base + 25] = a7;
    buf[base + 26] = a8;
    buf[base + 27] = a9;
  };

  // 3a. Foes & Cloaked Ghosts (type 0, up to 3)
  for (int i = 0; i < n_all_foes && i < 3; i++) {
    const auto& f = all_foes[i];
    const double rx = f.x - mx, ry = f.y - my;
    const double d = std::hypot(rx, ry);
    const double closing = (d > 1e-4) ? -((rx * f.vx + ry * f.vy) / d) : 0.0;
    push_ent(
        0, rx, ry, f.vx, f.vy, closing, 0.0, 0.0, rl_has_los(mx, my, f.x, f.y, walls, -1),
        rl_clampf(f.ice_stasis / 3.0, 0.0, 1.5),
        rl_clampf(f.hp / 200.0, 0.0, 1.5),
        rl_clampf((f.shield_hp + f.ice_armor_hp) / 165.0, 0.0, 1.5),
        f.ult_ready ? 1.0f : 0.0f,
        f.ult_active ? 1.0f : 0.0f,
        rl_clampf(f.cd / 0.6, 0.0, 2.0),
        rl_clampf(f.db_tot / 10.0, 0.0, 1.5),
        rl_clampf(f.b_cnt / 5.0, 0.0, 1.5),
        f.is_ghost ? 1.0f : 0.0f,
        rl_clampf(f.age / 8.0, 0.0, 1.5),
        static_cast<float>(std::cos(f.angle)));
  }

  // 3b. Ball lightnings (type 3, up to 6)
  struct BlSort { int i; int hostile; double d; };
  std::vector<BlSort> bls;
  bls.reserve(g.ball_lightnings.size());
  for (size_t i = 0; i < g.ball_lightnings.size(); i++) {
    const auto& bl = g.ball_lightnings[i];
    bls.push_back({static_cast<int>(i), (g.p[bl.owner].id != me.id) ? 0 : 1, std::hypot(bl.x - mx, bl.y - my)});
  }
  std::stable_sort(bls.begin(), bls.end(), [](const BlSort& a, const BlSort& b) {
    return a.hostile != b.hostile ? a.hostile < b.hostile : a.d < b.d;
  });
  for (size_t k = 0; k < bls.size() && k < 6; k++) {
    const auto& bl = g.ball_lightnings[bls[k].i];
    const double rx = bl.x - mx, ry = bl.y - my;
    const double d = bls[k].d;
    const double ttl_s = bl.ttl / 100.0;
    const double rem = std::fmod(10.0 - ttl_s, 2.0);
    const float link_phase = static_cast<float>(std::fmod(rem + 2.0, 2.0) * 0.5);
    push_ent(
        3, rx, ry, 0, 0, 0, 0, rl_clampd(d - 108.0, 0.0, 300.0), true, 1.08f,
        (g.p[bl.owner].id != me.id) ? 1.0f : 0.0f,
        rl_clampf(ttl_s / 10.0, 0.0, 1.5),
        (d <= 108.0) ? 1.0f : 0.0f,
        link_phase, 0, 0, 0, 0, 0, 0);
  }

  // 3c. Bullets with 1-bounce threat prediction
  struct BallSort {
    int i; double rx, ry, closing, tta, miss, b_tta, b_miss, urgency;
    float will_bounce;
  };
  std::vector<BallSort> sb;
  sb.reserve(g.balls.size());
  for (size_t i = 0; i < g.balls.size(); i++) {
    const auto& b = g.balls[i];
    const double rx = b.x - mx, ry = b.y - my;
    const double spd = std::hypot(b.vx, b.vy);
    const double d = std::hypot(rx, ry);
    double tta = 2.0, miss = d, closing = 0.0;
    float will_bounce = 0.0f;
    double b_tta = 2.0, b_miss = 300.0;

    if (spd > 1e-3) {
      const double v2 = spd * spd;
      const double t_star = -(rx * b.vx + ry * b.vy) / v2;
      tta = rl_clampd(t_star, 0.0, 2.0);
      miss = std::hypot(rx + b.vx * tta, ry + b.vy * tta);
      closing = (d > 1e-4) ? -((rx * b.vx + ry * b.vy) / d) : 0.0;

      if (b.owner != seat) {
        splat(7, b.x, b.y, 1.0f, 0.0);
        splat(7, b.x + b.vx * 0.1, b.y + b.vy * 0.1, 0.75f, 0.0);
        splat(7, b.x + b.vx * 0.2, b.y + b.vy * 0.2, 0.5f, 0.0);

        if (b.bounces < b.max_bounces && b.left > 150.0) {
          const double udx = b.vx / spd, udy = b.vy / spd;
          const RaycastHit rc = rl_raycast(b.x, b.y, udx, udy, std::min(b.left, 480.0), walls, 4.0);
          if (rc.hit && rc.dist < b.left - 150.0) {
            will_bounce = 1.0f;
            const double t_hit = rc.dist / spd;
            const double hx = b.x + udx * rc.dist, hy = b.y + udy * rc.dist;
            const double k = 2.0 * (rc.nx * b.vx + rc.ny * b.vy);
            const double rvx = b.vx - rc.nx * k, rvy = b.vy - rc.ny * k;
            const double brx = hx - mx, bry = hy - my;
            const double max_t2 = std::max(0.0, (b.left - rc.dist - 150.0) / spd);
            const double t2 = rl_clampd(-(brx * rvx + bry * rvy) / v2, 0.0, std::min(2.0, max_t2));
            b_tta = rl_clampd(t_hit + t2, 0.0, 2.0);
            b_miss = std::hypot(brx + rvx * t2, bry + rvy * t2);
            if (b_tta < 0.8) {
              splat(7, hx + rvx * std::min(0.15, max_t2), hy + rvy * std::min(0.15, max_t2), 0.65f, 0.0);
            }
          }
        }
      }
    }
    const double eff_miss = (will_bounce > 0.5f) ? std::min(miss, b_miss) : miss;
    const double eff_tta = (will_bounce > 0.5f && b_miss < miss) ? b_tta : tta;
    const double urg = ((b.owner == seat) ? 2000.0 : 0.0) + eff_miss + eff_tta * 120.0;
    sb.push_back({static_cast<int>(i), rx, ry, closing, tta, miss, b_tta, b_miss, urg, will_bounce});
  }
  std::stable_sort(sb.begin(), sb.end(), [](const BallSort& a, const BallSort& b) {
    return a.urgency < b.urgency;
  });

  const int reserve_items = std::min(static_cast<int>(g.items.size()), 5);
  const int reserve_walls = std::min(static_cast<int>(walls.size()), 14);
  const int max_bullets = std::min(
      static_cast<int>(sb.size()),
      std::max(0, RL_MAX_ENT - ent_count - reserve_items - reserve_walls));
  for (int k = 0; k < max_bullets; k++) {
    const auto& s = sb[k];
    const auto& b = g.balls[s.i];
    push_ent(
        (b.owner == seat) ? 2 : 1,
        s.rx, s.ry, b.vx, b.vy, s.closing, s.tta, s.miss,
        rl_has_los(mx, my, b.x, b.y, walls, -1),
        rl_clampf(b.radius / 16.0, 0.0, 1.5),
        rl_clampf(b.damage / 40.0, 0.0, 2.0),
        rl_clampf(b.bounces / 3.0, 0.0, 1.5),
        rl_clampf(b.left / 480.0, 0.0, 1.5),
        (b.elem_mask & 1u) ? 1.0f : 0.0f,
        (b.elem_mask & 2u) ? 1.0f : 0.0f,
        (b.elem_mask & 4u) ? 1.0f : 0.0f,
        s.will_bounce,
        rl_clampf(s.b_tta / 2.0, 0.0, 1.5),
        rl_clampf(s.b_miss / 100.0, 0.0, 3.0),
        (b.damage >= 35.0) ? 1.0f : 0.0f);
  }

  // 3d. Items (type 4)
  struct ItemSort { int i; double d; };
  std::vector<ItemSort> its;
  its.reserve(g.items.size());
  for (size_t i = 0; i < g.items.size(); i++) {
    its.push_back({static_cast<int>(i), std::hypot(g.items[i].x - mx, g.items[i].y - my)});
  }
  std::stable_sort(its.begin(), its.end(), [](const ItemSort& a, const ItemSort& b) {
    return a.d < b.d;
  });
  const int max_items = std::min(static_cast<int>(its.size()), std::max(0, RL_MAX_ENT - ent_count - reserve_walls));
  for (int k = 0; k < max_items; k++) {
    const auto& it = g.items[its[k].i];
    const float is_med = (it.type == ITEM_MEDKIT) ? 1.0f : 0.0f;
    const float is_high = (it.type == BUFF_SHIELD || it.type == BUFF_POWER || it.type == BUFF_PRISM) ? 1.0f : 0.0f;
    const float is_util = (is_med == 0.0f && is_high == 0.0f) ? 1.0f : 0.0f;
    push_ent(
        4, it.x - mx, it.y - my, 0, 0, 0, 0, 0,
        rl_has_los(mx, my, it.x, it.y, walls, -1), 0.5f,
        is_med, is_high, is_util, rl_clampf((it.ttl / 100.0) / 18.0, 0.0, 1.5),
        it.dropped ? 1.0f : 0.0f,
        0, 0, 0, 0, 0);
  }

  // 3e. Exact Wall Segments (type 5)
  struct WallSort { int i; double cx, cy, d; };
  std::vector<WallSort> ws;
  ws.reserve(walls.size());
  for (int i = 0; i < static_cast<int>(walls.size()); i++) {
    const auto& w = walls[i];
    const double cx = w.x + w.w * 0.5, cy = w.y + w.h * 0.5;
    const double clx = (mx < w.x) ? w.x : (mx > w.x + w.w ? w.x + w.w : mx);
    const double cly = (my < w.y) ? w.y : (my > w.y + w.h ? w.y + w.h : my);
    ws.push_back({i, cx, cy, std::hypot(mx - clx, my - cly)});
  }
  std::stable_sort(ws.begin(), ws.end(), [](const WallSort& a, const WallSort& b) {
    return a.d < b.d;
  });
  for (size_t k = 0; k < ws.size() && ent_count < RL_MAX_ENT; k++) {
    const auto& item = ws[k];
    const auto& w = walls[item.i];
    const float blocks_foe = primary
        ? (rl_seg_hits_rect(mx, my, primary->x, primary->y, w.x, w.y, w.w, w.h) ? 1.0f : 0.0f)
        : 0.0f;
    const double d_foe = primary ? std::hypot(item.cx - primary->x, item.cy - primary->y) : 600.0;
    push_ent(
        5, item.cx - mx, item.cy - my, 0, 0, 0, 0, item.d, true,
        rl_clampf(std::max(w.w, w.h) / 160.0, 0.0, 1.5),
        rl_clampf((w.w * 0.5) / 120.0, 0.0, 1.5),
        rl_clampf((w.h * 0.5) / 120.0, 0.0, 1.5),
        blocks_foe,
        rl_clampf(d_foe / 600.0, 0.0, 2.0),
        (w.w >= w.h) ? 1.0f : 0.0f,
        0, 0, 0, 0, 0);
  }
}

}  // namespace ricochet
