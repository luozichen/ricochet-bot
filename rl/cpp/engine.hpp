#pragma once
/**
 * Bit-exact C++17 port of vendor/ricochet-arena/engine.js.
 *
 * Implements all rules, 10-subtick physics, wall push-out, 3-pass tank separation,
 * organic zone growth, debuffs, elemental ammo, Lava/Ice/Storm ults, ball lightnings,
 * chain lightning, fire bombs, ice armor shatter, cloak backstab, buffs, and medkits.
 */

#include "arena.hpp"

#include <cmath>
#include <cstring>
#include <limits>
#include <vector>

namespace ricochet {

// Exact RULES constants from engine.js
namespace R {
  constexpr double speed = 150.0;
  constexpr double radius = 16.0;
  constexpr double tankSep = 44.0;
  constexpr double hp = 200.0;
  constexpr double damage = 20.0;
  constexpr double cooldown = 0.6;
  constexpr double bulletSpeed = 400.0;
  constexpr double bulletRadius = 4.0;
  constexpr double range = 480.0;
  constexpr double bounceLoss = 150.0;

  constexpr double ice = 0.1;
  constexpr double lava = 2.0;
  constexpr double frostDps = 1.4;
  constexpr double shockDps = 1.0;
  constexpr double debuffDuration = 5.0;
  constexpr double slowFactor = 0.76;
  constexpr double slowDuration = 1.8;
  constexpr double freezeChance = 0.06;
  constexpr double freezeDuration = 1.6;
  constexpr double paralyzeDuration = 1.25;
  constexpr double panicChance = 0.1;
  constexpr double panicDuration = 3.0;

  constexpr int ultCost = 6;
  constexpr double ultCooldown[3] = {20.0, 20.0, 20.0};  // lava, ice, storm
  constexpr double ultFireDuration = 10.0;
  constexpr double ultFireRateMult = 4.0;
  constexpr double ultFireSpeedMult = 1.45;
  constexpr double fireBombMult = 1.75;
  constexpr double fireBombRadius = 100.0;
  constexpr double firePoolRadius = 56.0;
  constexpr double firePoolDuration = 10.0;

  constexpr double iceArmorCap = 100.0;
  constexpr double iceArmorRegen = 0.10;
  constexpr int iceArmorRegenInterval = 3;
  constexpr double iceArmorParalyzeFactor = 0.4;
  constexpr int iceStasisDuration = 3;

  constexpr int stormLinkInterval = 2;
  constexpr int stormBallCount = 3;
  constexpr double stormBallDuration = 10.0;
  constexpr double stormBallLockRange = 108.0;
  constexpr double stormBallSpeed = 42.0;
  constexpr double stormBallMinGap = 400.0;
  constexpr double stormBallZapCd = 1.5;
  constexpr double stormBallDmgMult = 2.0;

  constexpr int ammoTriggerStacks = 3;
  constexpr double ammoDuration = 10.0;
  constexpr double ammoCooldown = 20.0;
  constexpr double fireMult = 1.42;
  constexpr double iceMult = 1.05;
  constexpr double lightningMult = 1.3;
  constexpr double elemSpeedMult = 1.5;
  constexpr double elemRadiusMult = 1.3;
  constexpr double elemAccBoost = 0.65;
  constexpr double chainRange = 210.0;
  constexpr double chainDecay = 0.54;

  constexpr double buffMin = 3.5;
  constexpr double buffMax = 8.0;
  constexpr double buffNear = 32.0;
  constexpr double buffFar = 820.0;
  constexpr int buffTtl = 18;
  constexpr double medkitHeal = 40.0;
  constexpr int medkitInterval = 10;
  constexpr int medkitTtl = 14;
  constexpr double shieldHp = 65.0;
  constexpr double powerDmg = 1.45;
  constexpr double powerRate = 1.35;
  constexpr double prismSideDmg = 0.85;
  constexpr double hasteSpeed = 1.35;
  constexpr double ricochetBonus = 0.18;
  constexpr double vampRatio = 0.38;
  constexpr double cloakScale = 0.72;
  constexpr double backstabMult = 1.95;
  constexpr double backstabRange = 135.0;
}  // namespace R

enum DebuffKind : int {
  DB_PANIC = 0,
  DB_BURN = 1,
  DB_FROST = 2,
  DB_SHOCK = 3,
  DB_SLOW = 4,
  DB_FREEZE = 5,
  DB_PARALYZE = 6,
  NUM_DEBUFFS = 7,
};

struct Debuff {
  int stacks = 0;
  int timer = 0;
  int max_timer = 0;
};

struct Action {
  double dx = 0.0;
  double dy = 0.0;
  double angle = 0.0;
  bool fire = false;
  bool ult = false;
  ZoneType mastery = ZONE_NONE;
};

inline Action sanitize_action(const Action& raw) {
  auto num = [](double x) {
    if (!std::isfinite(x)) return 0.0;
    return std::max(-1e6, std::min(1e6, x));
  };
  double dx = num(raw.dx);
  double dy = num(raw.dy);
  double k = std::max(1.0, std::hypot(dx, dy));
  return {dx / k, dy / k, num(raw.angle), raw.fire, raw.ult, raw.mastery};
}

inline int buff_duration_ticks(double d) {
  double t = std::max(0.0, std::min(1.0, (d - R::buffNear) / (R::buffFar - R::buffNear)));
  return static_cast<int>(js_round(100.0 * (R::buffMin + (R::buffMax - R::buffMin) * t)));
}

inline double hit_chance(double d) {
  double u = std::min(1.0, std::max(0.0, (d - 32.0) / 32.0));
  return 0.05 + 0.95 * u * u * u;
}

struct Tank {
  double x = 0, y = 0;
  double vx = 0, vy = 0;
  double hp = R::hp;
  int id = 0;
  double angle = 0;
  double heading = 0;
  double cd = 0;
  int lock = 0;
  bool locked = false;
  int shots = 0, hits = 0, misses = 0;

  // Buffs (centiseconds)
  int buffs[NUM_BUFF_TYPES] = {0, 0, 0, 0, 0, 0, 0};
  double shield_hp = 0;
  int picks = 0;
  uint8_t buff_history_mask = 0;
  BuffType buff_history[NUM_BUFF_TYPES];
  int buff_history_len = 0;

  Debuff debuffs[NUM_DEBUFFS];
  int ammo[3] = {0, 0, 0};     // 0=fire, 1=ice, 2=lightning
  int ammo_cd[3] = {0, 0, 0};
  ZoneType mastery = ZONE_NONE;

  int burn_clock = 0;
  int flee_ticks = 0;
  Mulberry32 panic_roll;

  int ult_cd = 0;
  int ult_fire = 0;
  int ult_fire_shots = 0;
  int ult_storm = 0;
  double ice_armor_hp = 0;
  double ice_armor_max = 0;
  int ice_armor_ticks = 0;
  int ice_stasis = 0;

  uint8_t zones_mask = 0;  // bit 0=lava, 1=ice, 2=storm
  int zone_tick[3] = {0, 0, 0};

  inline int total_debuff_stacks() const {
    return debuffs[DB_BURN].stacks + debuffs[DB_FROST].stacks + debuffs[DB_SHOCK].stacks;
  }

  inline bool in_zone(ZoneType z) const {
    return (zones_mask & (1u << static_cast<int>(z))) != 0;
  }

  inline double eff_hp() const {
    return hp + 0.5 * shield_hp + 0.5 * ice_armor_hp;
  }
};

struct Ball {
  int id = 0;
  double x = 0, y = 0, ox = 0, oy = 0;
  double vx = 0, vy = 0, speed = 0, radius = 0;
  int owner = 0;
  double damage = 0;
  double by_mastery[3] = {0, 0, 0};  // lava, ice, storm
  double left = 0;
  int bounces = 0, max_bounces = 1;
  bool from_cloak = false;
  bool from_ult_fire = false;
  bool is_fire_bomb = false;
  bool ricochet_buff = false;
  bool vamp_buff = false;
  uint8_t elem_mask = 0;  // bit 0=fire, 1=ice, 2=lightning
  double accuracy = 0;
  double rates[4] = {0, 0, 0, 0};
};

struct BallLightning {
  double x = 0, y = 0, vx = 0, vy = 0;
  int owner = 0;
  int ttl = 0, max_ttl = 0, zap_cd = 20;
};

inline bool point_in_poly(double x, double y, const double* px, const double* py, int n) {
  bool inside = false;
  for (int i = 0, j = n - 1; i < n; j = i++) {
    const double xi = px[i], yi = py[i];
    const double xj = px[j], yj = py[j];
    if ((yi > y) != (yj > y)) {
      double dy = yj - yi;
      if (dy == 0.0) dy = 1e-9;
      if (x < ((xj - xi) * (y - yi)) / dy + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

class Game {
 public:
  ArenaMap map;
  GrowthProfile profiles[3];
  std::vector<Zone> zones;
  std::vector<Zone> temp_zones;
  std::vector<Ball> balls;
  std::vector<BallLightning> ball_lightnings;
  std::vector<Item> items;

  int num_players = 2;
  Tank p[4];
  Mulberry32 roll;
  Mulberry32 loot;
  Mulberry32 storm_rng[4];

  int time = 0;
  int seq = 0;
  int escalation = 0;
  int last_damage = 0;

  // Skin modifiers
  double mod_burn_dps = R::lava;
  int mod_burn_max = 500;
  double mod_fire_mult = R::fireMult;
  int mod_fire_dur = 1000;
  double mod_frost_dps = R::frostDps;
  double mod_freeze_chance = R::freezeChance;
  int mod_slow_max = 180;
  int mod_ice_dur = 1000;
  double mod_shock_dps = R::shockDps;
  int mod_paralyze_max = 125;
  double mod_chain_range = R::chainRange;
  double mod_chain_decay = R::chainDecay;

  void init(uint32_t seed, int seats = 2) {
    map = generate_arena(seed, seats);
    num_players = seats;
    roll = Mulberry32(map.seed ^ 936313u);
    loot = Mulberry32(map.seed ^ 911u);
    for (int id = 0; id < 4; id++) {
      storm_rng[id] = Mulberry32(map.seed ^ (static_cast<uint32_t>(id + 1) * 0x37c2f571u));
    }

    const int skin = map.skin;
    mod_burn_dps = (skin == 1) ? 2.5 : R::lava;
    mod_burn_max = (skin == 4) ? 650 : 500;
    mod_fire_mult = (skin == 1) ? 1.52 : R::fireMult;
    mod_fire_dur = (skin == 4) ? 1200 : static_cast<int>(R::ammoDuration * 100);
    mod_frost_dps = (skin == 5) ? 2.0 : R::frostDps;
    mod_freeze_chance = (skin == 2) ? 0.10 : R::freezeChance;
    mod_slow_max = (skin == 2) ? 240 : 180;
    mod_ice_dur = (skin == 5) ? 1200 : static_cast<int>(R::ammoDuration * 100);
    mod_shock_dps = (skin == 3) ? 1.5 : R::shockDps;
    mod_paralyze_max = (skin == 3) ? 160 : 125;
    mod_chain_range = (skin == 0) ? 300.0 : R::chainRange;
    mod_chain_decay = (skin == 0) ? 0.62 : R::chainDecay;

    zones = map.zones;
    for (int i = 0; i < 3 && i < static_cast<int>(zones.size()); i++) {
      profiles[i] = make_growth_profile(zones[i]);
    }
    temp_zones.clear();
    balls.clear();
    ball_lightnings.clear();
    items = map.items;

    time = 0;
    seq = 0;
    escalation = 0;
    last_damage = 0;

    for (int i = 0; i < num_players; i++) {
      Tank t;
      t.x = map.start_x[i];
      t.y = map.start_y[i];
      t.id = map.seats[i];
      const double sa = std::atan2(270.0 - t.y, 480.0 - t.x);
      t.angle = sa;
      t.heading = sa;
      t.debuffs[DB_PANIC].max_timer = static_cast<int>(R::panicDuration * 100);
      t.debuffs[DB_BURN].max_timer = mod_burn_max;
      t.debuffs[DB_FROST].max_timer = 500;
      t.debuffs[DB_SHOCK].max_timer = 500;
      t.debuffs[DB_SLOW].max_timer = mod_slow_max;
      t.debuffs[DB_FREEZE].max_timer = 160;
      t.debuffs[DB_PARALYZE].max_timer = mod_paralyze_max;
      uint32_t pseed = map.seed ^ (static_cast<uint32_t>(t.id + 1) * 0x743b75adu);
      t.panic_roll = Mulberry32(pseed);
      p[i] = t;
    }
    for (int i = 0; i < num_players; i++) update_status(p[i]);
  }

  inline double get_dmg_scale() const {
    return std::min(5.0625, std::pow(1.5, static_cast<double>(escalation)));
  }

  inline int living_count() const {
    int c = 0;
    for (int i = 0; i < num_players; i++) if (p[i].hp > 0.0) c++;
    return c;
  }

  inline bool over() const {
    return living_count() <= 1 || (time - last_damage >= 6000);
  }

  // Returns winning tank id, or -1 for draw / not finished
  inline int winner() const {
    int win_id = -1, cnt = 0;
    for (int i = 0; i < num_players; i++) {
      if (p[i].hp > 0.0) {
        win_id = p[i].id;
        cnt++;
      }
    }
    return (cnt == 1) ? win_id : -1;
  }

  inline bool immune(const Tank& o, DebuffKind kind) const {
    if (o.mastery == ZONE_LAVA && (kind == DB_BURN || kind == DB_PANIC)) return true;
    if (o.mastery == ZONE_ICE && (kind == DB_FROST || kind == DB_FREEZE || kind == DB_SLOW)) return true;
    if (o.mastery == ZONE_STORM && (kind == DB_SHOCK || kind == DB_PARALYZE)) return true;
    return false;
  }

  inline bool can_cast(const Tank& o) const {
    return o.hp > 0.0 && o.ice_stasis == 0 && o.debuffs[DB_PANIC].timer == 0 && o.ult_cd == 0 &&
           o.total_debuff_stacks() >= R::ultCost &&
           o.ult_fire == 0 && o.ice_armor_hp <= 0.0 && o.ult_storm == 0;
  }

  bool tank_touches_zone(const Tank& o, const Zone& z) const {
    const double r = R::radius;
    if (o.x < z.x - r || o.x > z.x + z.w + r || o.y < z.y - r || o.y > z.y + z.h + r) return false;
    if (z.poly_len < 3) {
      const double cx = std::max(z.x, std::min(o.x, z.x + z.w));
      const double cy = std::max(z.y, std::min(o.y, z.y + z.h));
      return (o.x - cx) * (o.x - cx) + (o.y - cy) * (o.y - cy) <= r * r;
    }
    if (point_in_poly(o.x, o.y, z.poly_x, z.poly_y, z.poly_len)) return true;
    const double r2 = r * r;
    for (int i = 0, j = z.poly_len - 1; i < z.poly_len; j = i++) {
      const double ax = z.poly_x[j], ay = z.poly_y[j];
      const double bx = z.poly_x[i], by = z.poly_y[i];
      const double u = bx - ax, v = by - ay;
      double denom = u * u + v * v;
      if (denom == 0.0) denom = 1.0;
      double t = ((o.x - ax) * u + (o.y - ay) * v) / denom;
      if (t < 0.0) t = 0.0;
      else if (t > 1.0) t = 1.0;
      const double dx = o.x - ax - t * u;
      const double dy = o.y - ay - t * v;
      if (dx * dx + dy * dy <= r2) return true;
    }
    return false;
  }

  void update_status(Tank& o) {
    uint8_t mask = 0;
    for (const auto& z : zones) {
      uint8_t bit = static_cast<uint8_t>(1u << static_cast<int>(z.type));
      if (!(mask & bit) && tank_touches_zone(o, z)) mask |= bit;
    }
    for (const auto& z : temp_zones) {
      uint8_t bit = static_cast<uint8_t>(1u << static_cast<int>(z.type));
      if (!(mask & bit) && tank_touches_zone(o, z)) mask |= bit;
    }
    o.zones_mask = mask;
    if (o.ice_stasis > 0) {
      o.locked = true;
      return;
    }
    if (o.ice_armor_hp > 0.0) {
      o.lock = 0;
      o.debuffs[DB_FREEZE].timer = 0; o.debuffs[DB_FREEZE].stacks = 0;
      Debuff& par = o.debuffs[DB_PARALYZE];
      const int par_cap = static_cast<int>(js_round(par.max_timer * R::iceArmorParalyzeFactor));
      if (par.timer > par_cap) par.timer = par_cap;
      o.debuffs[DB_SLOW].timer = 0; o.debuffs[DB_SLOW].stacks = 0;
      o.locked = (o.debuffs[DB_PANIC].timer > 0) || (par.timer > 0);
      return;
    }
    if (o.mastery == ZONE_STORM) o.lock = 0;
    const bool in_storm = (o.mastery != ZONE_STORM) && o.in_zone(ZONE_STORM);
    const bool paralyzed = o.debuffs[DB_PARALYZE].timer > 0;
    const bool frozen = o.debuffs[DB_FREEZE].timer > 0;
    if (in_storm && o.lock < 20) o.lock = 20;
    o.locked = (o.debuffs[DB_PANIC].timer > 0) || in_storm || paralyzed || frozen || (o.lock > 0);
  }

  void check_ammo_upgrade(Tank& o) {
    const int durs[3] = {mod_fire_dur, mod_ice_dur, static_cast<int>(R::ammoDuration * 100)};
    const DebuffKind dks[3] = {DB_BURN, DB_FROST, DB_SHOCK};
    for (int k = 0; k < 3; k++) {
      if (o.debuffs[dks[k]].stacks >= R::ammoTriggerStacks && o.ammo[k] == 0 && o.ammo_cd[k] == 0) {
        o.ammo[k] = durs[k];
      }
    }
  }

  void apply_debuff(Tank& o, DebuffKind kind, int add_stacks = 1, bool terrain = false) {
    if (o.hp <= 0.0 || o.ice_stasis > 0 || (!terrain && immune(o, kind))) return;
    if (o.ice_armor_hp > 0.0 && (kind == DB_SLOW || kind == DB_FREEZE)) return;
    Debuff& d = o.debuffs[kind];
    if (kind == DB_BURN && d.stacks == 0) o.burn_clock = 0;
    d.timer = d.max_timer;
    if (kind == DB_BURN || kind == DB_FROST || kind == DB_SHOCK) {
      d.stacks = std::min(6, d.stacks + add_stacks);
      check_ammo_upgrade(o);
    } else {
      d.stacks = 1;
    }
  }

  void drop_loot_on_death(const Tank& o) {
    if (o.buff_history_len == 0) return;
    const int idx = static_cast<int>(std::floor(loot.next() * static_cast<double>(o.buff_history_len)));
    const BuffType bt = o.buff_history[idx];
    const double x = std::max(36.0, std::min(924.0, o.x));
    const double y = std::max(36.0, std::min(504.0, o.y));
    items.push_back({x, y, bt, 1500, 1500, true});
  }

  void spawn_temp_zone(double cx, double cy, double rx, double ry, ZoneType type, double ttl_sec, int owner_id = -1) {
    Zone z = make_organic_poly(cx, cy, rx, ry, roll, 16);
    z.type = type;
    z.boosted = false;
    z.growing = false;
    z.is_temp = true;
    z.stage = escalation;
    z.ttl = static_cast<int>(js_round(ttl_sec * 100.0));
    z.max_ttl = z.ttl;
    z.owner = owner_id;
    z.seed = static_cast<uint32_t>(std::floor(roll.next() * 100000.0));
    temp_zones.push_back(z);
  }

  void spawn_storm(int owner) {
    Mulberry32& rng = storm_rng[p[owner].id];
    double px[3], py[3];
    int n_pts = 0;
    const double gap = R::stormBallMinGap + 10.0;
    for (int attempt = 0; attempt < 64; attempt++) {
      n_pts = 0;
      for (int j = 0; j < R::stormBallCount; j++) {
        const double qx = 70.0 + rng.next() * 820.0;
        const double qy = 55.0 + rng.next() * 430.0;
        bool too_close = false;
        for (int m = 0; m < n_pts; m++) {
          if (std::hypot(px[m] - qx, py[m] - qy) < gap) { too_close = true; break; }
        }
        if (too_close) break;
        px[n_pts] = qx;
        py[n_pts] = qy;
        n_pts++;
      }
      if (n_pts == R::stormBallCount) break;
    }
    if (n_pts != R::stormBallCount) {
      const bool flip = rng.next() < 0.5;
      const double xs[3] = {70.0 + rng.next() * 90.0, 430.0 + rng.next() * 100.0, 800.0 + rng.next() * 90.0};
      n_pts = 0;
      for (int j = 0; j < 3; j++) {
        const double y = 55.0 + rng.next() * 50.0;
        px[n_pts] = xs[j];
        py[n_pts] = ((n_pts == 1) == flip) ? y : (540.0 - y);
        n_pts++;
      }
    }
    const int dur = static_cast<int>(R::stormBallDuration * 100.0);
    for (int j = 0; j < n_pts; j++) {
      const double ang = rng.next() * TWO_PI;
      ball_lightnings.push_back({
          px[j], py[j],
          std::cos(ang) * R::stormBallSpeed,
          std::sin(ang) * R::stormBallSpeed,
          owner, dur, dur, 20
      });
    }
  }

  void link_storm(const std::vector<int>& orb_indices) {
    const double storm_dmg = R::damage * R::lightningMult * R::stormBallDmgMult;
    bool struck[4] = {false, false, false, false};
    const int n = static_cast<int>(orb_indices.size());
    for (int i = 0; i < n; i++) {
      const BallLightning& a = ball_lightnings[orb_indices[i]];
      const BallLightning& b = ball_lightnings[orb_indices[(i + 1) % n]];
      Seg edge{a.x, a.y, b.x, b.y};
      for (int k = 0; k < num_players; k++) {
        if (k == a.owner || p[k].hp <= 0.0 || p[k].mastery == ZONE_STORM) continue;
        if (seg_dist(p[k].x, p[k].y, edge).d <= R::radius) struck[k] = true;
      }
    }
    for (int k = 0; k < num_players; k++) {
      if (struck[k]) deal_damage(p[k], storm_dmg);
    }
  }

  double deal_damage(Tank& target, double amount, bool ignore_shield = false) {
    if (target.hp <= 0.0 || target.ice_stasis > 0 || amount <= 0.0) return 0.0;
    double dmg = amount;
    if (!ignore_shield && target.ice_armor_hp > 0.0) {
      const double absorbed = std::min(target.ice_armor_hp, dmg);
      target.ice_armor_hp -= absorbed;
      dmg -= absorbed;
      if (target.ice_armor_hp <= 0.0) {
        target.ice_armor_hp = 0.0;
        target.ice_stasis = R::iceStasisDuration * 100 + 1;
        return 0.0;
      }
    }
    if (dmg <= 0.0) return 0.0;
    if (!ignore_shield && target.buffs[BUFF_SHIELD] > 0 && target.shield_hp > 0.0) {
      const double absorbed = std::min(target.shield_hp, dmg);
      target.shield_hp -= absorbed;
      dmg -= absorbed;
      if (target.shield_hp <= 0.0) {
        target.shield_hp = 0.0;
        target.buffs[BUFF_SHIELD] = 0;
      }
    }
    if (dmg <= 0.0) return 0.0;
    const double prev_hp = target.hp;
    target.hp = std::max(0.0, target.hp - dmg);
    const double dealt = prev_hp - target.hp;
    if (dealt >= 0.5 && target.buffs[BUFF_CLOAK] > 0) target.buffs[BUFF_CLOAK] = 0;
    if (prev_hp > 0.0 && target.hp <= 0.0) {
      drop_loot_on_death(target);
    }
    return dealt;
  }

  bool contact(double x, double y, double r, DistResult& best) const {
    bool found = false;
    double d = r + 4.0;
    for (const auto& s : map.segs) {
      DistResult a = seg_dist(x, y, s);
      if (a.d < d) {
        best = a;
        d = a.d;
        found = true;
      }
    }
    return found;
  }

  void resolve_walls(double& x, double& y) const {
    const double min_dist = R::radius + 4.1;
    for (int iter = 0; iter < 4; iter++) {
      if (x < 16.0) x = 16.0;
      else if (x > 944.0) x = 944.0;
      if (y < 16.0) y = 16.0;
      else if (y > 524.0) y = 524.0;
      bool pushed = false;
      for (const auto& s : map.segs) {
        DistResult h = seg_dist(x, y, s);
        if (h.d < min_dist) {
          if (h.d > 1e-5) {
            const double push = min_dist - h.d;
            x += (h.dx / h.d) * push;
            y += (h.dy / h.d) * push;
          } else {
            x += 1.0;
            y += 1.0;
          }
          pushed = true;
        }
      }
      if (!pushed) break;
    }
    x = std::max(16.0, std::min(944.0, x));
    y = std::max(16.0, std::min(524.0, y));
  }

  bool fear_check(Tank& o) {
    if (o.mastery == ZONE_LAVA || o.debuffs[DB_BURN].stacks == 0 || o.debuffs[DB_PANIC].timer > 0) {
      o.burn_clock = 0;
      return false;
    }
    if (++o.burn_clock < 100) return false;
    o.burn_clock = 0;
    return o.panic_roll.next() < R::panicChance;
  }

  void flee_pos(Tank& o, double k, double& ox, double& oy) {
    if (o.flee_ticks <= 0) {
      o.angle = o.panic_roll.next() * TWO_PI;
      o.flee_ticks = 32 + static_cast<int>(std::floor(o.panic_roll.next() * 27.0));
    }
    o.flee_ticks--;
    for (int n = 0; n < 8; n++) {
      double px = o.x + std::cos(o.angle) * k;
      double py = o.y + std::sin(o.angle) * k;
      resolve_walls(px, py);
      if (std::hypot(px - o.x, py - o.y) >= k * 0.75) {
        ox = px;
        oy = py;
        return;
      }
      o.angle += PI * (0.55 + 0.3 * o.panic_roll.next());
    }
    o.flee_ticks = 0;
    ox = o.x;
    oy = o.y;
  }

  void move_tank(Tank& o, const Action& a, double& nx, double& ny) {
    if (o.ice_stasis > 0 || o.debuffs[DB_FREEZE].timer > 0) {
      nx = o.x;
      ny = o.y;
      return;
    }
    double mult = 1.0;
    const bool on_ice = (o.mastery != ZONE_ICE) && o.in_zone(ZONE_ICE);
    if (on_ice) mult *= (o.ice_armor_hp > 0.0 ? 0.85 : R::ice);
    else if (o.debuffs[DB_SLOW].timer > 0) mult *= R::slowFactor;
    if (o.buffs[BUFF_CLOAK] > 0) mult *= 0.94;
    if (o.buffs[BUFF_HASTE] > 0) {
      mult = on_ice ? std::max(mult, 0.25) : std::min(1.42, mult * R::hasteSpeed);
    }
    const double k = (R::speed / 100.0) * mult;
    if (o.debuffs[DB_PANIC].timer > 0) {
      flee_pos(o, k, nx, ny);
      return;
    }
    nx = o.x + a.dx * k;
    ny = o.y + a.dy * k;
    resolve_walls(nx, ny);
  }

  void pickups() {
    // Decrement TTL and filter expired
    size_t w_idx = 0;
    for (size_t i = 0; i < items.size(); i++) {
      items[i].ttl--;
      if (items[i].ttl > 0) items[w_idx++] = items[i];
    }
    items.resize(w_idx);

    double live_x[4], live_y[4];
    int live_cnt = 0;
    for (int i = 0; i < num_players; i++) {
      if (p[i].hp > 0.0) {
        live_x[live_cnt] = p[i].x;
        live_y[live_cnt] = p[i].y;
        live_cnt++;
      }
    }
    const int alive_count = std::max(2, live_cnt);

    // Every 5s: spawn buffs
    if (time > 0 && time % 500 == 0) {
      const int max_buffs = std::min(6, std::max(2, static_cast<int>(std::ceil(alive_count * 1.25))));
      int current_buffs = 0;
      for (const auto& it : items) if (it.type != ITEM_MEDKIT) current_buffs++;
      const int to_spawn =
          (current_buffs >= max_buffs) ? 0 : (alive_count >= 3 && current_buffs <= max_buffs - 2 ? 2 : 1);
      for (int j = 0; j < to_spawn; j++) {
        const BuffType bt = static_cast<BuffType>(static_cast<int>(std::floor(loot.next() * NUM_BUFF_TYPES)));
        double ix = 0, iy = 0;
        if (spawn_item_pos(map.segs, items, live_x, live_y, live_cnt, loot, zones, ix, iy)) {
          items.push_back({ix, iy, bt, R::buffTtl * 100, R::buffTtl * 100, false});
        }
      }
    }

    // Every 10s: medkit + escalation
    if (time > 0 && time % (R::medkitInterval * 100) == 0) {
      const int max_meds = (alive_count >= 3) ? 2 : 1;
      int current_meds = 0;
      for (const auto& it : items) if (it.type == ITEM_MEDKIT) current_meds++;
      if (current_meds < max_meds) {
        double ix = 0, iy = 0;
        if (spawn_item_pos(map.segs, items, live_x, live_y, live_cnt, loot, zones, ix, iy)) {
          items.push_back({ix, iy, ITEM_MEDKIT, R::medkitTtl * 100, R::medkitTtl * 100, false});
        }
      }
      escalation++;
    }

    // Resolve pickups
    w_idx = 0;
    for (size_t i = 0; i < items.size(); i++) {
      const Item& it = items[i];
      int best_idx = -1;
      double best_d = 1e30;
      bool tie = false;
      for (int k = 0; k < num_players; k++) {
        if (p[k].hp <= 0.0) continue;
        if (it.type == ITEM_MEDKIT && p[k].hp >= R::hp) continue;
        const double d = std::hypot(p[k].x - it.x, p[k].y - it.y);
        if (d < best_d) {
          best_d = d;
          best_idx = k;
          tie = false;
        } else if (d == best_d) {
          tie = true;
        }
      }
      if (best_idx < 0 || best_d > 29.0 || tie) {
        items[w_idx++] = it;
        continue;
      }
      Tank& o = p[best_idx];
      if (it.type == ITEM_MEDKIT) {
        o.hp = std::min(R::hp, o.hp + R::medkitHeal);
        o.picks++;
        continue;
      }
      double nearest = R::buffFar;
      bool any_other = false;
      for (int k = 0; k < num_players; k++) {
        if (k == best_idx || p[k].hp <= 0.0) continue;
        const double d = std::hypot(o.x - p[k].x, o.y - p[k].y);
        if (!any_other || d < nearest) {
          nearest = d;
          any_other = true;
        }
      }
      int dur = buff_duration_ticks(nearest);
      if (it.type == BUFF_CLOAK) dur = static_cast<int>(js_round(dur * R::cloakScale));
      o.buffs[it.type] = dur;
      if (it.type == BUFF_SHIELD) o.shield_hp = R::shieldHp;
      uint8_t bit = static_cast<uint8_t>(1u << static_cast<int>(it.type));
      if (!(o.buff_history_mask & bit)) {
        o.buff_history_mask |= bit;
        o.buff_history[o.buff_history_len++] = it.type;
      }
      o.picks++;
    }
    items.resize(w_idx);
  }

  void shoot(Tank& o, int idx, const Action& a) {
    if (o.ice_stasis > 0 || o.debuffs[DB_FREEZE].timer > 0 || o.debuffs[DB_PANIC].timer > 0) return;
    o.angle = a.angle;
    if (!a.fire || o.locked || o.cd > 0.0) return;

    const bool from_cloak = o.buffs[BUFF_CLOAK] > 0;
    o.buffs[BUFF_CLOAK] = 0;
    o.cd = js_round((R::cooldown * 100.0) / (o.ult_fire > 0 ? R::ultFireRateMult : 1.0));

    uint8_t elem_mask = 0;
    const DebuffKind dks[3] = {DB_BURN, DB_FROST, DB_SHOCK};
    for (int k = 0; k < 3; k++) {
      if (o.ammo[k] > 0) {
        elem_mask |= static_cast<uint8_t>(1u << k);
        if (o.debuffs[dks[k]].stacks > 0) {
          o.debuffs[dks[k]].stacks--;
          if (o.debuffs[dks[k]].stacks == 0) o.debuffs[dks[k]].timer = 0;
        }
      }
    }

    const double dmg_scale = get_dmg_scale();
    const double raw_base = R::damage * (o.buffs[BUFF_POWER] > 0 ? R::powerDmg : 1.0);
    auto base_for = [&](ZoneType m) -> double {
      double mult = 1.0;
      if (m != ZONE_LAVA && (elem_mask & 1u)) mult *= mod_fire_mult;
      if (m != ZONE_ICE && (elem_mask & 2u)) mult *= R::iceMult;
      if (m != ZONE_STORM && (elem_mask & 4u)) mult *= R::lightningMult;
      return raw_base + raw_base * (std::min(2.25, mult) - 1.0) * dmg_scale;
    };
    const double base_dmg = base_for(ZONE_NONE);

    const bool has_elem = elem_mask != 0;
    const double spd =
        R::bulletSpeed *
        (o.buffs[BUFF_VAMP] > 0 ? 1.15 : 1.0) *
        (has_elem ? R::elemSpeedMult : 1.0) *
        (o.ult_fire > 0 ? R::ultFireSpeedMult : 1.0);
    const double rad = R::bulletRadius * (has_elem ? R::elemRadiusMult : 1.0);
    const int max_bounces = 1 + (o.buffs[BUFF_PRISM] > 0 ? 1 : 0) + (o.buffs[BUFF_RICOCHET] > 0 ? 2 : 0);

    double rates[4] = {0, 0, 0, 0};
    for (int q = 0; q < num_players; q++) {
      const double base = hit_chance(std::hypot(p[q].x - o.x, p[q].y - o.y));
      rates[q] = has_elem ? std::min(1.0, base + (1.0 - base) * R::elemAccBoost) : base;
    }

    bool is_fire_bomb = false;
    if (o.ult_fire > 0) {
      o.ult_fire_shots++;
      if (o.ult_fire_shots % 3 == 0) is_fire_bomb = true;
    }
    const double bomb_mult = is_fire_bomb ? R::fireBombMult : 1.0;

    const bool has_prism = o.buffs[BUFF_PRISM] > 0;
    const int n_ang = has_prism ? 3 : 1;
    const double angs[3] = {
      has_prism ? o.angle - 0.22 : o.angle,
      o.angle,
      o.angle + 0.22
    };

    for (int ai = 0; ai < n_ang; ai++) {
      o.shots++;
      const double spread_scale = (has_prism && ai != 1) ? R::prismSideDmg : 1.0;
      Ball b;
      b.id = ++seq;
      b.x = o.x; b.y = o.y;
      b.ox = o.x; b.oy = o.y;
      b.vx = spd * std::cos(angs[ai]);
      b.vy = spd * std::sin(angs[ai]);
      b.speed = spd;
      b.radius = is_fire_bomb ? rad * 1.35 : rad;
      b.owner = idx;
      b.damage = base_dmg * spread_scale * bomb_mult;
      b.by_mastery[ZONE_LAVA] = base_for(ZONE_LAVA) * spread_scale;
      b.by_mastery[ZONE_ICE] = base_for(ZONE_ICE) * spread_scale * bomb_mult;
      b.by_mastery[ZONE_STORM] = base_for(ZONE_STORM) * spread_scale * bomb_mult;
      b.left = R::range + (o.buffs[BUFF_RICOCHET] > 0 ? 180.0 : 0.0);
      b.bounces = 0;
      b.max_bounces = max_bounces;
      b.from_cloak = from_cloak;
      b.from_ult_fire = o.ult_fire > 0;
      b.is_fire_bomb = is_fire_bomb;
      b.ricochet_buff = o.buffs[BUFF_RICOCHET] > 0;
      b.vamp_buff = o.buffs[BUFF_VAMP] > 0;
      b.elem_mask = elem_mask;
      b.accuracy = roll.next();
      for (int q = 0; q < num_players; q++) b.rates[q] = rates[q];
      balls.push_back(b);
    }
  }

  void trigger_chain_lightning(const Tank& start_target, int start_idx, int owner_idx, double initial_dmg) {
    struct Cand { int idx; double d; int id; };
    Cand cands[4];
    int n_cands = 0;
    for (int k = 0; k < num_players; k++) {
      if (k == start_idx || k == owner_idx || p[k].hp <= 0.0 || p[k].mastery == ZONE_STORM) continue;
      cands[n_cands++] = {k, std::hypot(start_target.x - p[k].x, start_target.y - p[k].y), p[k].id};
    }
    for (int i = 0; i < n_cands; i++) {
      for (int j = i + 1; j < n_cands; j++) {
        if (cands[j].d < cands[i].d || (cands[j].d == cands[i].d && cands[j].id < cands[i].id)) {
          std::swap(cands[i], cands[j]);
        }
      }
    }
    const Tank* curr = &start_target;
    double dmg = initial_dmg * mod_chain_decay;
    for (int j = 0; j < n_cands; j++) {
      if (dmg < 0.5) break;
      Tank& nxt = p[cands[j].idx];
      if (std::hypot(curr->x - nxt.x, curr->y - nxt.y) > mod_chain_range) break;
      deal_damage(nxt, dmg);
      apply_debuff(nxt, DB_SHOCK, 1);
      curr = &nxt;
      dmg *= mod_chain_decay;
    }
  }

  bool fly(Ball& b, const bool active[4]) {
    const int sub = (b.speed > 500.0) ? 3 : 2;
    const double step_len = b.speed / (100.0 * sub);
    const double b_rad = b.radius > 0.0 ? b.radius : R::bulletRadius;

    for (int j = 0; j < sub; j++) {
      const double length = std::min(step_len, b.left);
      if (length <= 0.0) return false;
      double x = b.x + (b.vx * length) / b.speed;
      double y = b.y + (b.vy * length) / b.speed;

      DistResult h{0.0, 0.0, 0.0};
      const bool hit_wall = contact(x, y, 4.0, h);
      const bool bx = (x < 4.0 || x > 956.0);
      const bool by = (y < 4.0 || y > 536.0);
      if (hit_wall || bx || by) {
        if (b.bounces >= b.max_bounces) return false;
        b.bounces++;
        b.left -= b.ricochet_buff ? (R::bounceLoss * 0.55) : R::bounceLoss;
        if (b.left <= 0.0) return false;
        if (hit_wall) {
          const double inv_d = (h.d != 0.0) ? (1.0 / h.d) : 1.0;
          const double nx = h.dx * inv_d;
          const double ny = h.dy * inv_d;
          const double k = 2.0 * (nx * b.vx + ny * b.vy);
          b.vx -= nx * k;
          b.vy -= ny * k;
        }
        if (bx) b.vx = -b.vx;
        if (by) b.vy = -b.vy;
        x = b.x + (b.vx * length) / b.speed;
        y = b.y + (b.vy * length) / b.speed;
        DistResult h2;
        if (contact(x, y, 4.0, h2) || x < 4.0 || x > 956.0 || y < 4.0 || y > 536.0) {
          x = b.x;
          y = b.y;
        }
      }
      b.x = x;
      b.y = y;
      b.left -= length;

      int idx = -1;
      double best = R::radius + b_rad;
      for (int i = 0; i < num_players; i++) {
        if (i != b.owner && active[i] && p[i].hp > 0.0) {
          const double d = std::hypot(p[i].x - b.x, p[i].y - b.y);
          if (d < best || (d == best && (idx < 0 || ((p[i].id + time) % num_players) < ((p[idx].id + time) % num_players)))) {
            idx = i;
            best = d;
          }
        }
      }

      if (idx >= 0) {
        Tank& target = p[idx];
        Tank& shooter = p[b.owner];
        const double in_ang = std::atan2(-b.vy, -b.vx);
        const double ang_diff = std::abs(std::atan2(std::sin(in_ang - target.angle), std::cos(in_ang - target.angle)));
        const double shot_dist = std::hypot(target.x - b.ox, target.y - b.oy);
        const bool is_backstab = b.from_cloak && shot_dist <= R::backstabRange && ang_diff > PI * 0.55;

        if (!is_backstab && b.accuracy >= b.rates[idx]) {
          shooter.misses++;
          return false;
        }

        double final_dmg = (target.mastery >= 0 && target.mastery <= 2) ? b.by_mastery[target.mastery] : b.damage;
        if (b.ricochet_buff && b.bounces > 0) {
          final_dmg *= 1.0 + std::min(0.54, b.bounces * R::ricochetBonus);
        }
        if (is_backstab) final_dmg *= R::backstabMult;

        const double dealt = deal_damage(target, final_dmg);
        shooter.hits++;

        if (b.vamp_buff && dealt > 0.0 && shooter.hp > 0.0) {
          const double healed = std::min(R::hp - shooter.hp, dealt * R::vampRatio);
          if (healed > 0.0) shooter.hp += healed;
        }
        if (b.elem_mask & 1u) apply_debuff(target, DB_BURN, 1);
        if (b.is_fire_bomb) {
          spawn_temp_zone(
              target.x, target.y, R::firePoolRadius, R::firePoolRadius * 0.9,
              ZONE_LAVA, R::firePoolDuration, shooter.id);
          for (int k = 0; k < num_players; k++) {
            if (k == b.owner || k == idx || p[k].hp <= 0.0 || p[k].mastery == ZONE_LAVA) continue;
            if (std::hypot(target.x - p[k].x, target.y - p[k].y) <= R::fireBombRadius + R::radius) {
              deal_damage(p[k], final_dmg);
              apply_debuff(p[k], DB_BURN, 1);
            }
          }
        }
        if (b.elem_mask & 2u) {
          apply_debuff(target, DB_FROST, 1);
          apply_debuff(target, DB_SLOW, 1);
          if (!immune(target, DB_FREEZE) && target.ice_armor_hp <= 0.0 && roll.next() < mod_freeze_chance) {
            apply_debuff(target, DB_FREEZE, 1);
          }
        }
        if (b.elem_mask & 4u) {
          apply_debuff(target, DB_SHOCK, 1);
          if (roll.next() < 0.55) apply_debuff(target, DB_PARALYZE, 1);
          trigger_chain_lightning(target, idx, b.owner, final_dmg);
        }
        return false;
      }

      if (b.left <= 0.0) return false;
    }
    return true;
  }

  // Advance 1 decision step (10 physics subticks = 0.1s). Returns true if game over.
  bool step(const Action raw_acts[4]) {
    if (over()) return true;

    Action a[4];
    double old_x[4], old_y[4];
    for (int i = 0; i < num_players; i++) {
      a[i] = sanitize_action(raw_acts[i]);
      old_x[i] = p[i].x;
      old_y[i] = p[i].y;
    }

    // Mastery initialization (time <= 50)
    if (time <= 50) {
      constexpr ZoneType m_list[3] = {ZONE_LAVA, ZONE_ICE, ZONE_STORM};
      for (int i = 0; i < num_players; i++) {
        Tank& o = p[i];
        if (o.mastery == ZONE_NONE) {
          o.mastery = (a[i].mastery != ZONE_NONE)
                          ? a[i].mastery
                          : m_list[(map.seed + static_cast<uint32_t>(o.id)) % 3];
          update_status(o);
        }
      }
    }

    // Ult + Shoot phase
    for (int i = 0; i < num_players; i++) {
      Tank& o = p[i];
      if (o.hp <= 0.0) continue;
      if (a[i].ult && can_cast(o)) {
        o.ult_cd = static_cast<int>(R::ultCooldown[o.mastery] * 100.0);
        int need = R::ultCost;
        DebuffKind order[3];
        if (o.mastery == ZONE_LAVA) {
          order[0] = DB_BURN; order[1] = DB_FROST; order[2] = DB_SHOCK;
        } else if (o.mastery == ZONE_ICE) {
          order[0] = DB_FROST; order[1] = DB_BURN; order[2] = DB_SHOCK;
        } else {
          order[0] = DB_SHOCK; order[1] = DB_BURN; order[2] = DB_FROST;
        }
        for (int k = 0; k < 3 && need > 0; k++) {
          Debuff& d = o.debuffs[order[k]];
          const int take = std::min(need, d.stacks);
          d.stacks -= take;
          if (d.stacks == 0) d.timer = 0;
          need -= take;
        }
        if (o.mastery == ZONE_LAVA) {
          o.ult_fire = static_cast<int>(R::ultFireDuration * 100.0);
          o.ult_fire_shots = 0;
          o.ammo[0] = std::max(o.ammo[0], o.ult_fire);
        } else if (o.mastery == ZONE_ICE) {
          o.ice_armor_hp = o.ice_armor_max = std::min(o.hp, R::iceArmorCap);
          o.ice_armor_ticks = 0;
          update_status(o);
        } else {
          o.ult_storm = static_cast<int>(R::stormBallDuration * 100.0);
          spawn_storm(i);
        }
      }
      shoot(o, i, a[i]);
    }

    // 10 physics subticks
    for (int j = 0; j < 10; j++) {
      bool active[4] = {false, false, false, false};
      double before_hp = 0.0;
      for (int i = 0; i < num_players; i++) {
        active[i] = (p[i].hp > 0.0);
        before_hp += p[i].hp;
      }

      if (time % 4 == 0) {
        const double sec = static_cast<double>(time + 1) / 100.0;
        for (size_t zi = 0; zi < zones.size() && zi < 3; zi++) {
          expand_zone_inplace(zones[zi], profiles[zi], sec);
        }
      }

      double nx[4], ny[4];
      for (int i = 0; i < num_players; i++) {
        if (active[i]) move_tank(p[i], a[i], nx[i], ny[i]);
        else { nx[i] = p[i].x; ny[i] = p[i].y; }
      }

      // 3-pass elastic tank separation + wall re-projection
      for (int pass = 0; pass < 3; pass++) {
        bool collided = false;
        for (int u = 0; u < num_players; u++) {
          if (!active[u]) continue;
          for (int v = u + 1; v < num_players; v++) {
            if (!active[v] || (p[u].ice_stasis > 0 && p[v].ice_stasis > 0)) continue;
            double dx = nx[v] - nx[u];
            double dy = ny[v] - ny[u];
            const double d = std::hypot(dx, dy);
            if (d >= R::tankSep) continue;
            collided = true;
            if (d < 0.01) {
              const double ang = (u + 1) * 1.3 + v * 2.1;
              dx = std::cos(ang);
              dy = std::sin(ang);
            } else {
              dx /= d;
              dy /= d;
            }
            const double push = (R::tankSep + 0.2 - d) * ((p[u].ice_stasis > 0 || p[v].ice_stasis > 0) ? 1.0 : 0.52);
            const double rvx = (nx[u] - p[u].x) - (nx[v] - p[v].x);
            const double rvy = (ny[u] - p[u].y) - (ny[v] - p[v].y);
            const double cross = dx * rvy - dy * rvx;
            const double side = (cross >= 0.0) ? 1.0 : -1.0;
            const double tx = -dy * side;
            const double ty = dx * side;
            const double slip = std::max(0.55, push * 0.9);

            if (p[u].ice_stasis == 0) {
              double ux = nx[u] - dx * push + tx * slip;
              double uy = ny[u] - dy * push + ty * slip;
              resolve_walls(ux, uy);
              nx[u] = ux; ny[u] = uy;
            }
            if (p[v].ice_stasis == 0) {
              double vx = nx[v] + dx * push - tx * slip;
              double vy = ny[v] + dy * push - ty * slip;
              resolve_walls(vx, vy);
              nx[v] = vx; ny[v] = vy;
            }
          }
        }
        if (!collided) break;
      }

      for (int i = 0; i < num_players; i++) {
        if (!active[i]) continue;
        const double mx = nx[i] - p[i].x;
        const double my = ny[i] - p[i].y;
        if (std::hypot(mx, my) > 0.05) p[i].heading = std::atan2(my, mx);
        p[i].x = nx[i];
        p[i].y = ny[i];
      }

      // Status + terrain stack buildup
      const ZoneType z_order[3] = {ZONE_LAVA, ZONE_ICE, ZONE_STORM};
      const DebuffKind d_order[3] = {DB_BURN, DB_FROST, DB_SHOCK};
      for (int i = 0; i < num_players; i++) {
        Tank& o = p[i];
        if (o.hp <= 0.0) continue;
        if (o.lock > 0) o.lock--;
        update_status(o);
        for (int z = 0; z < 3; z++) {
          if (o.in_zone(z_order[z])) {
            if (o.zone_tick[z] == 0) o.zone_tick[z] = 20;
            o.zone_tick[z] -= (o.mastery == z_order[z] ? 2 : 1);
            if (o.zone_tick[z] <= 0) {
              apply_debuff(o, d_order[z], 1, true);
              o.zone_tick[z] = 100;
            }
          } else {
            o.zone_tick[z] = 0;
          }
        }
      }

      // Fly bullets
      size_t bw = 0;
      for (size_t bi = 0; bi < balls.size(); bi++) {
        if (fly(balls[bi], active)) {
          if (bw != bi) balls[bw] = balls[bi];
          bw++;
        }
      }
      balls.resize(bw);

      const double dmg_scale = get_dmg_scale();

      // Temp zones TTL
      size_t tzw = 0;
      for (size_t ti = 0; ti < temp_zones.size(); ti++) {
        temp_zones[ti].ttl--;
        if (temp_zones[ti].ttl > 0) {
          if (tzw != ti) temp_zones[tzw] = temp_zones[ti];
          tzw++;
        }
      }
      temp_zones.resize(tzw);

      // Ball lightnings + v2.2.0 Storm-Link pulses
      std::vector<int> pulse_by_owner[4];
      bool any_pulse = false;
      bool any_dead_bl = false;
      for (size_t bi = 0; bi < ball_lightnings.size(); bi++) {
        BallLightning& bl = ball_lightnings[bi];
        bl.ttl--;
        if ((bl.max_ttl - bl.ttl) % (R::stormLinkInterval * 100) == 0) {
          pulse_by_owner[bl.owner].push_back(static_cast<int>(bi));
          any_pulse = true;
        }
        if (bl.ttl <= 0) {
          any_dead_bl = true;
          continue;
        }
        if (bl.zap_cd > 0) bl.zap_cd--;
        int lock_idx = -1;
        double lowest_hp = 1e30;
        for (int k = 0; k < num_players; k++) {
          if (k == bl.owner || p[k].hp <= 0.0 || p[k].ice_stasis > 0 || p[k].mastery == ZONE_STORM) continue;
          const double d = std::hypot(bl.x - p[k].x, bl.y - p[k].y);
          if (d <= R::stormBallLockRange &&
              (p[k].hp < lowest_hp || (p[k].hp == lowest_hp && (lock_idx < 0 || p[k].id < p[lock_idx].id)))) {
            lowest_hp = p[k].hp;
            lock_idx = k;
          }
        }
        if (lock_idx >= 0) {
          Tank& tgt = p[lock_idx];
          const double ang = std::atan2(tgt.y - bl.y, tgt.x - bl.x);
          bl.vx = std::cos(ang) * R::stormBallSpeed * 1.15;
          bl.vy = std::sin(ang) * R::stormBallSpeed * 1.15;
          if (bl.zap_cd <= 0) {
            bl.zap_cd = static_cast<int>(js_round(R::stormBallZapCd * 100.0));
            const double zap_dmg = R::damage * R::lightningMult * R::stormBallDmgMult;
            deal_damage(tgt, zap_dmg);
            apply_debuff(tgt, DB_SHOCK, 1);
            if (roll.next() < 0.35) apply_debuff(tgt, DB_PARALYZE, 1);
          }
        } else {
          const double turn = (time % 55 == 0) ? (storm_rng[p[bl.owner].id].next() - 0.5) * 1.4 : 0.0;
          const double ang = std::atan2(bl.vy, bl.vx) + turn;
          bl.vx = std::cos(ang) * R::stormBallSpeed;
          bl.vy = std::sin(ang) * R::stormBallSpeed;
        }
        bl.x += bl.vx / 100.0;
        bl.y += bl.vy / 100.0;
        if (bl.x < 24.0) { bl.x = 24.0; bl.vx = std::abs(bl.vx); }
        else if (bl.x > 936.0) { bl.x = 936.0; bl.vx = -std::abs(bl.vx); }
        if (bl.y < 24.0) { bl.y = 24.0; bl.vy = std::abs(bl.vy); }
        else if (bl.y > 516.0) { bl.y = 516.0; bl.vy = -std::abs(bl.vy); }
      }
      if (any_pulse) {
        for (int ow = 0; ow < 4; ow++) {
          if (!pulse_by_owner[ow].empty()) link_storm(pulse_by_owner[ow]);
        }
      }
      if (any_dead_bl) {
        size_t blw = 0;
        for (size_t bi = 0; bi < ball_lightnings.size(); bi++) {
          if (ball_lightnings[bi].ttl > 0) {
            if (blw != bi) ball_lightnings[blw] = ball_lightnings[bi];
            blw++;
          }
        }
        ball_lightnings.resize(blw);
      }

      // Per-tank DoT, debuffs, ammo, cooldowns, buffs
      for (int i = 0; i < num_players; i++) {
        Tank& o = p[i];
        if (o.hp <= 0.0) continue;
        const double burn_dps = (o.mastery == ZONE_LAVA) ? 0.0 : o.debuffs[DB_BURN].stacks * mod_burn_dps;
        const double frost_dps = (o.mastery == ZONE_ICE) ? 0.0 : o.debuffs[DB_FROST].stacks * mod_frost_dps;
        const double shock_dps = (o.mastery == ZONE_STORM) ? 0.0 : o.debuffs[DB_SHOCK].stacks * mod_shock_dps;
        const double dot = ((burn_dps + frost_dps + shock_dps) * dmg_scale) / 100.0;
        if (dot > 0.0) deal_damage(o, dot);

        const bool panic_now = (o.hp > 0.0) && (o.ice_stasis == 0) && fear_check(o);
        for (int dk = 0; dk < NUM_DEBUFFS; dk++) {
          if (o.debuffs[dk].timer > 0) {
            o.debuffs[dk].timer--;
            if (o.debuffs[dk].timer == 0) o.debuffs[dk].stacks = 0;
          }
        }

        for (int ak = 0; ak < 3; ak++) {
          if (o.ammo[ak] > 0) {
            o.ammo[ak]--;
            if (o.ammo[ak] == 0) o.ammo_cd[ak] = static_cast<int>(R::ammoCooldown * 100);
          } else if (o.ammo_cd[ak] > 0) {
            o.ammo_cd[ak]--;
            if (o.ammo_cd[ak] == 0) check_ammo_upgrade(o);
          }
        }

        if (o.debuffs[DB_BURN].stacks == 0) o.burn_clock = 0;
        if (panic_now) {
          apply_debuff(o, DB_PANIC);
          o.flee_ticks = 0;
        }
        if (o.ice_armor_hp > 0.0 && ++o.ice_armor_ticks == R::iceArmorRegenInterval * 100) {
          o.ice_armor_ticks = 0;
          o.ice_armor_hp = std::min(o.ice_armor_max, o.ice_armor_hp + o.ice_armor_max * R::iceArmorRegen);
        }
        if (o.ice_stasis > 0) o.ice_stasis--;
        if (o.ult_cd > 0) o.ult_cd--;
        if (o.ult_fire > 0) o.ult_fire--;
        if (o.ult_storm > 0) o.ult_storm--;
        o.cd = std::max(0.0, o.cd - (o.buffs[BUFF_POWER] > 0 ? R::powerRate : 1.0));
        for (int bk = 0; bk < NUM_BUFF_TYPES; bk++) {
          if (o.buffs[bk] > 0) {
            o.buffs[bk]--;
            if (bk == BUFF_SHIELD && o.buffs[bk] == 0) o.shield_hp = 0.0;
          }
        }
        update_status(o);
      }

      time++;
      pickups();

      // Filter balls with left <= 0 or bounces > max_bounces
      bw = 0;
      for (size_t bi = 0; bi < balls.size(); bi++) {
        if (balls[bi].left > 0.0 && balls[bi].bounces <= balls[bi].max_bounces) {
          if (bw != bi) balls[bw] = balls[bi];
          bw++;
        }
      }
      balls.resize(bw);

      double after_hp = 0.0;
      for (int i = 0; i < num_players; i++) after_hp += p[i].hp;
      if (after_hp < before_hp) last_damage = time;

      const bool done = over();
      const double denom = static_cast<double>(j + 1);
      for (int i = 0; i < num_players; i++) {
        p[i].vx = ((p[i].x - old_x[i]) * 100.0) / denom;
        p[i].vy = ((p[i].y - old_y[i]) * 100.0) / denom;
      }
      if (done) return true;
    }
    return false;
  }
};

}  // namespace ricochet
