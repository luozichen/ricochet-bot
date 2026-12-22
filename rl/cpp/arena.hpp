#pragma once
/**
 * Bit-exact C++17 port of vendor/ricochet-arena/arena.js.
 *
 * Uses IEEE-754 double internally and exact Mulberry32 PRNG call order so
 * generated maps, wall segments, organic growing zones, and item spawns match
 * arena.js verbatim for any seed.
 */

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>

namespace ricochet {

constexpr double PI = 3.14159265358979323846;
constexpr double TWO_PI = 6.28318530717958647692;

// Enumerations matching arena.js / engine.js strings
enum ZoneType : int8_t {
  ZONE_NONE = -1,
  ZONE_LAVA = 0,
  ZONE_ICE = 1,
  ZONE_STORM = 2,
};

enum BuffType : int8_t {
  BUFF_SHIELD = 0,
  BUFF_POWER = 1,
  BUFF_PRISM = 2,
  BUFF_CLOAK = 3,
  BUFF_HASTE = 4,
  BUFF_RICOCHET = 5,
  BUFF_VAMP = 6,
  ITEM_MEDKIT = 7,
};

constexpr int NUM_BUFF_TYPES = 7;

// Skin boost mapping matching SKIN_BOOSTS in arena.js
constexpr ZoneType SKIN_BOOST_TYPE[6] = {
  ZONE_STORM, ZONE_LAVA, ZONE_ICE, ZONE_STORM, ZONE_LAVA, ZONE_ICE
};

inline double js_round(double x) {
  return std::floor(x + 0.5);
}

struct Mulberry32 {
  uint32_t a;
  explicit Mulberry32(uint32_t seed = 0) : a(seed ^ 0x6d2b79f5u) {}
  inline double next() {
    a = (a + 0x6d2b79f5u);
    uint32_t t = (a ^ (a >> 15)) * (1u | a);
    t = (t + ((t ^ (t >> 7)) * (61u | t))) ^ t;
    return static_cast<double>(t ^ (t >> 14)) / 4294967296.0;
  }
  inline int pick(int n) {
    return static_cast<int>(std::floor(next() * static_cast<double>(n)));
  }
};

struct Seg {
  double ax, ay, bx, by;
};

struct WallRect {
  double x, y, w, h;
};

struct DistResult {
  double dx, dy, d;
};

inline DistResult seg_dist(double x, double y, const Seg& s) {
  const double u = s.bx - s.ax;
  const double v = s.by - s.ay;
  double denom = u * u + v * v;
  if (denom == 0.0) denom = 1.0;
  double t = ((x - s.ax) * u + (y - s.ay) * v) / denom;
  if (t < 0.0) t = 0.0;
  else if (t > 1.0) t = 1.0;
  const double dx = x - s.ax - t * u;
  const double dy = y - s.ay - t * v;
  return {dx, dy, std::sqrt(dx * dx + dy * dy)};
}

struct GrowthRay {
  double u, v, edge, speed;
  double radii[5];
};

struct GrowthProfile {
  bool valid = false;
  GrowthRay rays[96];
};

struct Zone {
  double cx = 0, cy = 0;
  double x = 0, y = 0, w = 0, h = 0;
  ZoneType type = ZONE_LAVA;
  bool boosted = false;
  bool growing = false;
  bool is_temp = false;
  uint32_t seed = 0;
  int stage = 0;
  int ttl = 0;
  int max_ttl = 0;
  int owner = -1;
  int poly_len = 0;
  // Growing zones have 96 vertices, temp zones have 16 vertices
  double poly_x[96];
  double poly_y[96];
};

struct Item {
  double x, y;
  BuffType type;
  int ttl;
  int max_ttl;
  bool dropped;
};

struct ArenaMap {
  uint32_t seed = 0;
  int skin = 0;
  ZoneType boost_type = ZONE_STORM;
  int num_seats = 2;
  int seats[4] = {0, 1, 2, 3};
  double start_x[4] = {0, 0, 0, 0};
  double start_y[4] = {0, 0, 0, 0};
  std::vector<Seg> segs;
  std::vector<WallRect> walls;
  std::vector<Zone> zones;
  std::vector<Item> items;
};

inline bool seg_clear(
    double ax, double ay, double bx, double by,
    const std::vector<Seg>& segs,
    bool has_allow, double allow_x, double allow_y,
    const double start_x[4], const double start_y[4], int num_seats) {
  const int steps = std::max(6, static_cast<int>(std::ceil(std::hypot(bx - ax, by - ay) / 14.0)));
  for (int i = 0; i <= steps; i++) {
    const double t = static_cast<double>(i) / static_cast<double>(steps);
    const double x = ax + (bx - ax) * t;
    const double y = ay + (by - ay) * t;
    if (x < 68.0 || x > 892.0 || y < 58.0 || y > 482.0) return false;
    for (int s = 0; s < num_seats; s++) {
      if (std::hypot(x - start_x[s], y - start_y[s]) < 68.0) return false;
    }
    for (const auto& l : segs) {
      if (has_allow && std::hypot(x - allow_x, y - allow_y) < 26.0) continue;
      if (seg_dist(x, y, l).d < 64.0) return false;
    }
  }
  return true;
}

inline Zone make_organic_poly(double cx, double cy, double rx, double ry, Mulberry32& rng, int pts_count = 18) {
  Zone z;
  const double p1 = rng.next() * TWO_PI;
  const double p2 = rng.next() * TWO_PI;
  const double p3 = rng.next() * TWO_PI;
  double min_x = 1e30, min_y = 1e30, max_x = -1e30, max_y = -1e30;
  z.poly_len = pts_count;
  for (int i = 0; i < pts_count; i++) {
    const double base_a = (static_cast<double>(i) / static_cast<double>(pts_count)) * TWO_PI;
    const double ang = base_a + (rng.next() - 0.5) * 0.18;
    const double wave =
        1.0 +
        0.22 * std::sin(base_a * 2.0 + p1) +
        0.16 * std::cos(base_a * 3.0 + p2) +
        0.10 * std::sin(base_a * 5.0 + p3) +
        (rng.next() - 0.5) * 0.14;
    double px = std::max(18.0, std::min(942.0, cx + std::cos(ang) * rx * wave));
    double py = std::max(18.0, std::min(522.0, cy + std::sin(ang) * ry * wave));
    px = js_round(px * 10.0) / 10.0;
    py = js_round(py * 10.0) / 10.0;
    z.poly_x[i] = px;
    z.poly_y[i] = py;
    if (px < min_x) min_x = px;
    if (py < min_y) min_y = py;
    if (px > max_x) max_x = px;
    if (py > max_y) max_y = py;
  }
  z.cx = js_round(cx);
  z.cy = js_round(cy);
  z.x = js_round(min_x);
  z.y = js_round(min_y);
  z.w = std::max(16.0, js_round(max_x - min_x));
  z.h = std::max(16.0, js_round(max_y - min_y));
  return z;
}

inline GrowthProfile make_growth_profile(const Zone& z) {
  GrowthProfile gp;
  if (!z.growing) return gp;
  gp.valid = true;
  Mulberry32 rng(z.seed);
  double phases[6][9];
  for (int i = 0; i < 6; i++) {
    for (int j = 0; j < 9; j++) {
      phases[i][j] = rng.next() * TWO_PI;
    }
  }
  const double inward = std::atan2(270.0 - z.cy, 480.0 - z.cx);
  for (int i = 0; i < 96; i++) {
    const double a = (static_cast<double>(i) + (rng.next() - 0.5) * 0.49) * PI / 48.0;
    const double u = std::cos(a);
    const double v = std::sin(a);
    const double ex = (u < 0.0 ? 6.0 - z.cx : 954.0 - z.cx) / u;
    const double ey = (v < 0.0 ? 6.0 - z.cy : 534.0 - z.cy) / v;
    const double edge = std::min(ex, ey);
    double lobes[6];
    for (int m = 0; m < 6; m++) {
      const double* p = phases[m];
      lobes[m] =
          0.24 * std::sin(2.0 * a + p[0]) +
          0.17 * std::cos(3.0 * a + p[1]) +
          0.11 * std::cos(5.0 * a + p[2]) +
          0.09 * std::sin(8.0 * a + p[3]) +
          0.055 * std::sin(14.0 * a + p[4]) +
          0.04 * std::cos(23.0 * a + p[5]) +
          0.07 * (rng.next() - 0.5);
    }
    const double start = (z.boosted ? 54.0 : 46.0) * (1.0 + lobes[0]);
    const double speed = (z.boosted ? 5.7 : 5.1) * (1.0 + 0.26 * std::cos(a - inward) + lobes[1] * 0.72);
    GrowthRay& r = gp.rays[i];
    r.u = u;
    r.v = v;
    r.edge = edge;
    r.speed = speed;
    r.radii[0] = start;
    for (int k = 0; k < 4; k++) {
      r.radii[k + 1] = r.radii[k] + 13.0 * speed * std::max(0.25, 1.0 + lobes[k + 2] * 1.32);
    }
  }
  return gp;
}

inline void expand_zone_inplace(Zone& z, const GrowthProfile& gp, double seconds) {
  if (!gp.valid) return;
  const int k = std::min(3, static_cast<int>(std::floor(seconds / 13.0)));
  const double t = std::min(1.0, seconds / 13.0 - static_cast<double>(k));
  const double extra_s = std::max(0.0, seconds - 52.0);
  double min_x = 960.0, min_y = 540.0, right = 0.0, bottom = 0.0;
  z.poly_len = 96;
  for (int i = 0; i < 96; i++) {
    const GrowthRay& gr = gp.rays[i];
    const double r = std::min(
        gr.edge,
        gr.radii[k] + (gr.radii[k + 1] - gr.radii[k]) * t + extra_s * gr.speed * 0.56);
    const double px = z.cx + r * gr.u;
    const double py = z.cy + r * gr.v;
    if (px < min_x) min_x = px;
    if (py < min_y) min_y = py;
    if (px > right) right = px;
    if (py > bottom) bottom = py;
    z.poly_x[i] = px;
    z.poly_y[i] = py;
  }
  z.x = min_x;
  z.y = min_y;
  z.w = right - min_x;
  z.h = bottom - min_y;
  z.stage = static_cast<int>(std::floor(seconds / 10.0));
}

inline bool spawn_item_pos(
    const std::vector<Seg>& segs,
    const std::vector<Item>& items,
    const double* tank_x, const double* tank_y, int num_tanks,
    Mulberry32& rng,
    const std::vector<Zone>& active_zones,
    double& out_x, double& out_y) {
  auto ok = [&](double x, double y, bool check_zones) -> bool {
    const double min_tank = check_zones ? 68.0 : 60.0;
    for (int i = 0; i < num_tanks; i++) {
      if (std::hypot(tank_x[i] - x, tank_y[i] - y) <= min_tank) return false;
    }
    const double min_item = check_zones ? 46.0 : 40.0;
    for (const auto& it : items) {
      if (std::hypot(it.x - x, it.y - y) <= min_item) return false;
    }
    for (const auto& l : segs) {
      if (seg_dist(x, y, l).d < 28.0) return false;
    }
    if (check_zones) {
      for (const auto& z : active_zones) {
        if (!(x < z.x - 12.0 || x > z.x + z.w + 12.0 || y < z.y - 12.0 || y > z.y + z.h + 12.0)) {
          return false;
        }
      }
    }
    return true;
  };
  for (int j = 0; j < 260; j++) {
    const double x = 100.0 + 10.0 * std::floor(rng.next() * 77.0);
    const double y = 40.0 + 10.0 * std::floor(rng.next() * 47.0);
    if (ok(x, y, true)) {
      out_x = x;
      out_y = y;
      return true;
    }
  }
  for (int j = 0; j < 200; j++) {
    const double x = 80.0 + 10.0 * std::floor(rng.next() * 81.0);
    const double y = 40.0 + 10.0 * std::floor(rng.next() * 47.0);
    if (ok(x, y, false)) {
      out_x = x;
      out_y = y;
      return true;
    }
  }
  return false;
}

inline ArenaMap generate_arena(uint32_t seed, int num_seats = 2) {
  static constexpr double base_anchors[4][2] = {
    {66.0, 66.0},
    {894.0, 474.0},
    {894.0, 66.0},
    {66.0, 474.0},
  };

  ArenaMap map;
  map.seed = seed;
  map.num_seats = num_seats;
  for (int i = 0; i < num_seats; i++) map.seats[i] = i;

  Mulberry32 rng(seed ^ 0x9ea55621u);

  // Shuffle spawn corners
  int shuffled[4] = {0, 1, 2, 3};
  for (int i = 3; i > 0; i--) {
    int j = rng.pick(i + 1);
    std::swap(shuffled[i], shuffled[j]);
  }
  for (int idx = 0; idx < num_seats; idx++) {
    const double bx = base_anchors[shuffled[idx]][0];
    const double by = base_anchors[shuffled[idx]][1];
    const double jx = js_round((rng.next() - 0.5) * 56.0);
    const double jy = js_round((rng.next() - 0.5) * 56.0);
    map.start_x[idx] = std::max(40.0, std::min(920.0, bx + jx));
    map.start_y[idx] = std::max(40.0, std::min(500.0, by + jy));
  }

  // mapStyle = WALL_STYLES[pick(4)]
  (void)rng.pick(4);

  auto add_seg = [&](double ax, double ay, double bx, double by) {
    const double x0 = std::min(ax, bx);
    const double y0 = std::min(ay, by);
    const double w = std::abs(bx - ax);
    const double h = std::abs(by - ay);
    map.segs.push_back({x0, y0, x0 + w, y0 + h});
    map.walls.push_back({x0 - 4.0, y0 - 4.0, w + 8.0, h + 8.0});
  };

  // 1. Procedural L/T corner walls
  const int corner_count = 3 + rng.pick(4);
  int placed_corners = 0;
  for (int attempt = 0; attempt < 110 && placed_corners < corner_count; attempt++) {
    const double ax = 140.0 + rng.pick(680);
    const double ay = 100.0 + rng.pick(340);
    const double len_h = 52.0 + rng.pick(56);
    const double len_v = 44.0 + rng.pick(46);
    const double dir_h = rng.next() < 0.5 ? 1.0 : -1.0;
    const double dir_v = rng.next() < 0.5 ? 1.0 : -1.0;
    const double phx = ax + dir_h * len_h, phy = ay;
    const double pvx = ax, pvy = ay + dir_v * len_v;
    if (!seg_clear(ax, ay, phx, phy, map.segs, false, 0, 0, map.start_x, map.start_y, num_seats)) continue;
    if (!seg_clear(ax, ay, pvx, pvy, map.segs, true, ax, ay, map.start_x, map.start_y, num_seats)) continue;
    // style draw: rng() < 0.65 ? mapStyle : WALL_STYLES[pick(4)]
    if (!(rng.next() < 0.65)) (void)rng.pick(4);
    const bool is_t = rng.next() < 0.38;
    if (is_t) {
      const double len_back = 32.0 + rng.pick(30);
      const double ph2x = ax - dir_h * len_back, ph2y = ay;
      if (seg_clear(ax, ay, ph2x, ph2y, map.segs, true, ax, ay, map.start_x, map.start_y, num_seats)) {
        add_seg(ph2x, ph2y, phx, phy);
        add_seg(ax, ay, pvx, pvy);
        placed_corners++;
        continue;
      }
    }
    add_seg(ax, ay, phx, phy);
    add_seg(ax, ay, pvx, pvy);
    placed_corners++;
  }

  // 2. Straight cover bars
  const int bar_targets = 2 + rng.pick(4);
  for (int attempt = 0; attempt < 95 && static_cast<int>(map.walls.size()) < placed_corners * 2 + bar_targets; attempt++) {
    const bool horiz = rng.next() < 0.52;
    const double len = horiz ? (64.0 + rng.pick(92)) : (52.0 + rng.pick(76));
    const double ax = 110.0 + rng.pick(740 - (horiz ? static_cast<int>(len) : 0));
    const double ay = 70.0 + rng.pick(400 - (horiz ? 0 : static_cast<int>(len)));
    const double bx = horiz ? ax + len : ax;
    const double by = horiz ? ay : ay + len;
    if (seg_clear(ax, ay, bx, by, map.segs, false, 0, 0, map.start_x, map.start_y, num_seats)) {
      if (!(rng.next() < 0.7)) (void)rng.pick(4);
      add_seg(ax, ay, bx, by);
    }
  }

  // Skin + 4 tankSkins RNG draws (must preserve exact PRNG state!)
  map.skin = rng.pick(6);
  map.boost_type = SKIN_BOOST_TYPE[map.skin];
  for (int k = 0; k < 4; k++) (void)rng.pick(6);

  // 3. Generate 3 zones
  ZoneType ztypes[3] = {ZONE_LAVA, ZONE_ICE, ZONE_STORM};
  for (int i = 2; i > 0; i--) {
    int j = static_cast<int>(std::floor(rng.next() * static_cast<double>(i + 1)));
    std::swap(ztypes[i], ztypes[j]);
  }
  double centers_x[3], centers_y[3];
  int n_centers = 0;
  for (int i = 0; i < 900 && n_centers < 3; i++) {
    if (i % 60 == 0) n_centers = 0;
    const double cx = 106.0 + std::floor(rng.next() * 749.0);
    const double cy = 88.0 + std::floor(rng.next() * 365.0);
    bool bad = false;
    for (int s = 0; s < num_seats; s++) {
      if (std::hypot(cx - map.start_x[s], cy - map.start_y[s]) < 126.0) { bad = true; break; }
    }
    if (bad) continue;
    for (int c = 0; c < n_centers; c++) {
      if (std::hypot(cx - centers_x[c], cy - centers_y[c]) < 302.0) { bad = true; break; }
    }
    if (bad) continue;
    for (const auto& l : map.segs) {
      if (seg_dist(cx, cy, l).d < 30.0) { bad = true; break; }
    }
    if (bad) continue;
    centers_x[n_centers] = cx;
    centers_y[n_centers] = cy;
    n_centers++;
  }
  if (n_centers < 3) {
    const double y = rng.next() < 0.5 ? 214.0 : 326.0;
    centers_x[0] = 182.0; centers_y[0] = y;
    centers_x[1] = 480.0; centers_y[1] = 540.0 - y;
    centers_x[2] = 778.0; centers_y[2] = y;
  }

  map.zones.reserve(3);
  for (int i = 0; i < 3; i++) {
    Zone z;
    z.cx = centers_x[i];
    z.cy = centers_y[i];
    z.type = ztypes[i];
    z.boosted = (z.type == map.boost_type);
    z.growing = true;
    z.is_temp = false;
    z.seed = static_cast<uint32_t>(std::floor(rng.next() * 4294967296.0));
    GrowthProfile gp = make_growth_profile(z);
    expand_zone_inplace(z, gp, 0.0);
    map.zones.push_back(z);
  }

  // 4. Initial buffs
  const int init_buff_count = std::min(4, std::max(2, num_seats));
  std::vector<BuffType> pool = {
    BUFF_SHIELD, BUFF_POWER, BUFF_PRISM, BUFF_CLOAK, BUFF_HASTE, BUFF_RICOCHET, BUFF_VAMP
  };
  for (int k = 0; k < init_buff_count; k++) {
    int idx = rng.pick(static_cast<int>(pool.size()));
    BuffType bt = pool[idx];
    pool.erase(pool.begin() + idx);
    double ix = 0, iy = 0;
    if (spawn_item_pos(map.segs, map.items, map.start_x, map.start_y, num_seats, rng, map.zones, ix, iy)) {
      map.items.push_back({ix, iy, bt, 1800, 1800, false});
    }
  }

  return map;
}

}  // namespace ricochet
