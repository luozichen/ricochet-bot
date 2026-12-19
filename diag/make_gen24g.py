#!/usr/bin/env python3
# Re-issue gen24d_corner_shot with the ReferenceError fixed (round() is not one of the
# bot's local math helpers; Math.round is required).
import io, sys, os

REPO = os.path.expanduser("~/github/luozichen/ricochet-bot")
with io.open(os.path.join(REPO, "bot.js"), encoding="utf-8") as f:
    base = f.read()

old = '''        const hpBlend = hv(r1[0], wFull) + hv(rHalf[0], wHalf) + hv(r0[0], wStat);
        if (hpBlend > 0.08) {
          let v = hpBlend * 1060 - r1[1] * 255 - sg[6] * 65;'''
new = '''        const hpBlend = hv(r1[0], wFull) + hv(rHalf[0], wHalf) + hv(r0[0], wStat);
        if (hpBlend > 0.08) {
          // A target with no lateral escape cannot juke the shot, so a lead solution against
          // it is near-certain instead of a coin flip: simulate both escape directions.
          let corner = 1;
          {
            const bvx = cos(ang) * myBSpd, bvy = sin(ang) * myBSpd;
            const bl = hypot(bvx, bvy) || 1;
            const qx = -bvy / bl, qy = bvx / bl;
            const tk = min(60, max(4, Math.round(r0[1] * 100)));
            const e1 = simTank(pf[0], pf[1], qx, qy, tk, undefined, undefined, foeBaseK, foeIceK);
            const e2 = simTank(pf[0], pf[1], -qx, -qy, tk, undefined, undefined, foeBaseK, foeIceK);
            const esc = max(hypot(e1[0] - pf[0], e1[1] - pf[1]), hypot(e2[0] - pf[0], e2[1] - pf[1]));
            if (esc < 14) corner = 1.7;
          }
          let v = hpBlend * 1060 * corner - r1[1] * 255 - sg[6] * 65;'''

if base.count(old) != 1:
    print("FAIL: anchor count=%d" % base.count(old))
    sys.exit(1)
s = base.replace(old, new, 1)

out = os.path.join(REPO, "bots", "gen24g_corner_shot.js")
with io.open(out, "w", encoding="utf-8", newline="") as f:
    f.write(s)
print("wrote %s (%d bytes)" % (os.path.basename(out), len(s.encode("utf-8"))))
