#!/usr/bin/env python3
"""Balancing-Modell Abschnitt 1: Kofferraum -> Kiosk.

Liest game/data/catalog_s1.json + balance_s1.json, spielt viele Laeufe mit einer
einfachen, vernuenftigen Spieler-Strategie durch und meldet, an welchem Tag der Kiosk
gekauft wird. Ziel: catalog.start.target_days_to_kiosk (8-10).

  python3 tools/balance_sim.py            # Zusammenfassung (1000 Laeufe)
  python3 tools/balance_sim.py --trace    # Tagesverlauf eines typischen Laufs
  python3 tools/balance_sim.py --check    # Exit 1, wenn Median ausserhalb des Ziels
"""
import argparse, json, random, statistics
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "game" / "data"
TIERS = ["ranzig", "okay", "premium"]
UPGRADE_ORDER = ["chalkboard", "big_table", "radio", "lamp", "roof_rack"]
SKILL_ORDER = ["ausrufer", "smalltalk", "schnaeppchen", "tetris", "stammkunden", "qualitaetsauge"]
MAX_DAYS = 40


def load():
    cat = json.loads((DATA / "catalog_s1.json").read_text())
    bal = json.loads((DATA / "balance_s1.json").read_text())
    return cat, bal


class Run:
    def __init__(self, cat, bal, rng):
        self.c, self.b, self.r = cat, bal, rng
        s = cat["start"]
        self.cash = float(s["cash"])
        self.cap = s["trunk_capacity"]
        self.slots = s["stand_slots"]
        self.sales = 0
        self.stock = {}          # (prod, tier) -> Stueck
        self.ups, self.skills = set(), []
        self.broken = False
        self.extra_cph = 0
        self.log = []
        self.ups_by_id = {u["id"]: u for u in cat["upgrades"]}

    # --- Freischaltungen ------------------------------------------------
    def tier_ok(self, t):
        if t == "ranzig":
            return True
        if t == "okay":
            return self.sales >= self.c["tier_unlocks"]["okay"]["sales"]
        return "qualitaetsauge" in self.skills

    def prod_ok(self, p):
        u = p.get("unlock", {})
        if "location" in u:
            return False
        return self.sales >= u.get("sales", 0)

    def offers(self):
        return [(p["id"], t) for p in self.c["products"] if self.prod_ok(p)
                for t in p["tiers"] if self.tier_ok(t)]

    def price(self, pid, tier, kind):
        p = next(x for x in self.c["products"] if x["id"] == pid)
        v = p["tiers"][tier][kind]
        if kind == "buy" and "schnaeppchen" in self.skills:
            v *= 0.95
        return v

    # --- Nachfrage-Schaetzung (fuer den Einkauf) ------------------------
    def customer_pool(self):
        w = self.b["frequency_weight"]
        return [(cu, w[cu["frequency"]]) for cu in self.c["customers"] if cu["from"] == "start"]

    def n_customers(self, day):
        b = self.b
        n = (b["customers_per_hour"] + self.extra_cph) * b["day_hours"]
        pct = 0
        if "ausrufer" in self.skills: pct += 15
        if "stammkunden" in self.skills: pct += 10
        if "lamp" in self.ups: pct += b["evening_sales_pct"]
        if ((day - 1) % 7) + 1 in b["weekend_days"]: pct += b["weekend_customer_pct"]
        return n * (1 + pct / 100)

    def expected_demand(self, day, offers):
        """Erwartete Stueck pro (prod, tier), wenn alles vorraetig waere."""
        pool = self.customer_pool()
        tw = sum(w for _, w in pool)
        n = self.n_customers(day)
        avail = {pid for pid, _ in offers}
        dem = {o: 0.0 for o in offers}
        qty_party = sum(self.b["party_qty"]) / 2
        for cu, w in pool:
            likes = [p for p in cu["likes"] if p in avail]
            if not likes:
                continue
            q = qty_party if cu["id"] == "party" else 1
            for pid in likes:
                tiers = [t for t in reversed(cu["tiers"]) if (pid, t) in dem]
                if tiers:
                    dem[(pid, tiers[0])] += n * w / tw / len(likes) * q
        return dem

    # --- Tagesablauf ----------------------------------------------------
    def morning(self, day):
        if self.broken:
            lo, hi = self.ups_by_id["repair"]["cost"]
            cost = self.r.uniform(lo, hi) * (0.7 if "schrauber" in self.skills else 1)
            if self.cash >= cost:
                self.cash -= cost
                self.broken = False
        for uid in UPGRADE_ORDER:
            u = self.ups_by_id[uid]
            if uid not in self.ups and self.cash >= u["cost"] + 60:
                self.cash -= u["cost"]
                self.ups.add(uid)
                e = u["effect"]
                self.slots += e.get("stand_slots", 0)
                self.cap += e.get("trunk_capacity", 0)
                self.extra_cph += e.get("customers_per_hour", 0)
        if not self.broken:
            self.cash -= min(self.b["trip_fuel_eur"], self.cash)  # Sprit fuer die Einkaufsfahrt
            self.restock(day)

    def restock(self, day):
        offers = self.offers()
        dem = self.expected_demand(day, offers)
        # beste Slots nach erwartetem Rohgewinn
        gain = {o: d * (self.price(*o, "sell") - self.price(*o, "buy")) for o, d in dem.items() if d > 0}
        chosen = sorted(gain, key=gain.get, reverse=True)[: self.slots]
        cap = self.cap * (1.2 if "tetris" in self.skills else 1)
        used = sum(self.stock.values())
        for o in chosen:
            want = int(dem[o] * 1.15 + 0.999) - self.stock.get(o, 0)
            unit = self.price(*o, "buy")
            k = max(0, min(want, int(cap - used), int(self.cash // unit)))
            self.stock[o] = self.stock.get(o, 0) + k
            self.cash -= k * unit
            used += k

    def sell_one(self, pid, tiers):
        for t in reversed(tiers):
            if self.stock.get((pid, t), 0) > 0:
                self.stock[(pid, t)] -= 1
                self.cash += self.price(pid, t, "sell")
                self.sales += 1
                return True
        return False

    def day(self, day):
        rev0, sales0 = self.cash, self.sales
        self.morning(day)
        cost = rev0 - self.cash
        pool = self.customer_pool()
        n = self.n_customers(day)
        n = int(n) + (self.r.random() < n - int(n))
        lost_pct = self.b["patience_lost_pct"] * (0.75 if "radio" in self.ups else 1)
        for _ in range(n):
            cu = self.r.choices([c for c, _ in pool], [w for _, w in pool])[0]
            if self.r.random() * 100 < lost_pct:
                continue
            likes = [p for p in cu["likes"] if any(self.stock.get((p, t), 0) for t in cu["tiers"])]
            if not likes:
                continue
            pid = self.r.choice(likes)
            q = self.r.randint(*self.b["party_qty"]) if cu["id"] == "party" else 1
            for _ in range(q):
                self.sell_one(pid, cu["tiers"])
            if "smalltalk" in self.skills and self.r.random() < 0.10:
                self.sell_one(self.r.choice(cu["likes"]), cu["tiers"])
        lv = min(self.sales // self.b["xp_sales_per_level"], self.b["max_levels_s1"])
        while len(self.skills) < lv:
            self.skills.append(SKILL_ORDER[len(self.skills)])
        if self.r.random() * 100 < self.b["breakdown_chance_pct"] * (0.7 if "schrauber" in self.skills else 1):
            self.broken = True
        self.log.append((day, n, self.sales - sales0, self.sales, round(self.cash + cost - rev0 + cost, 2),
                         round(self.cash, 2), len(self.ups), len(self.skills), self.broken))

    def kiosk_ready(self):
        g = self.c["goal"]["kiosk"]
        return self.sales >= g["requires_sales"] and self.cash >= g["cost"]


def simulate(cat, bal, seed):
    run = Run(cat, bal, random.Random(seed))
    for d in range(1, MAX_DAYS + 1):
        run.day(d)
        if run.kiosk_ready():
            return d, run
    return None, run


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=1000)
    ap.add_argument("--trace", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    cat, bal = load()
    lo, hi = cat["start"]["target_days_to_kiosk"]
    days, sales_day = [], []
    for s in range(a.runs):
        d, run = simulate(cat, bal, s)
        days.append(d if d else MAX_DAYS + 1)
        sales_day.append(next((x[0] for x in run.log if x[3] >= cat["goal"]["kiosk"]["requires_sales"]), MAX_DAYS + 1))
    q = statistics.quantiles(days, n=10)
    med = statistics.median(days)
    print(f"Kiosk-Tag: Median {med:g}, 10%-90%: {q[0]:g}-{q[-1]:g}, Ziel {lo}-{hi}, "
          f"nie: {sum(d > MAX_DAYS for d in days)}/{a.runs}")
    print(f"300 Verkaeufe erreicht: Median Tag {statistics.median(sales_day):g} "
          f"-> {'Geld' if med > statistics.median(sales_day) else 'Verkaeufe'} ist der Engpass")
    if a.trace:
        seed = min(range(a.runs), key=lambda s: abs(days[s] - med))
        _, run = simulate(cat, bal, seed)
        print("Tag Kunden Verk. Summe  Kasse Upgr Skills Karre")
        for d, n, v, tot, _, cash, u, sk, br in run.log:
            print(f"{d:3} {n:6} {v:5} {tot:5} {cash:7.2f} {u:4} {sk:6} {'kaputt' if br else ''}")
    if a.check and not (lo <= med <= hi):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
