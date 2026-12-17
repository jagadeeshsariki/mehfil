"""Fast feasible starts and a safe neighborhood for the large venue."""
from collections import Counter, defaultdict


def pack(guests, tables, pairs):
    """Try intact invitations first. Retry by constrained individuals if needed."""
    families, apart = defaultdict(list), defaultdict(set)
    for g in guests:
        families[g["family"]].append(g)
    for a, b in pairs:
        apart[a].add(b)
        apart[b].add(a)

    def attempt(groups):
        plan, seated, chairs = {}, defaultdict(set), Counter()
        for group in groups:
            ids = {g["id"] for g in group}
            blocked = set().union(*(apart[i] for i in ids))
            if blocked & ids:
                return None
            riders = sum(g.get("wheelchair", False) for g in group)
            for table in tables:
                t = table["id"]
                if (len(seated[t]) + len(group) <= table["capacity"]
                        and chairs[t] + riders <= table["accessible"]
                        and not blocked & seated[t]):
                    seated[t].update(ids)
                    chairs[t] += riders
                    plan.update(dict.fromkeys(ids, t))
                    break
            else:
                return None
        return plan

    intact = attempt(families.values())
    if intact:
        return intact
    order = sorted(guests, key=lambda g: (not g.get("wheelchair"), -len(apart[g["id"]]),
                                          not g.get("elder"), g["family"]))
    return attempt([[g] for g in order])


def neighborhood(guests, tables, pairs, previous):
    """A restriction is never evidence of infeasibility. Return a proof flag for one move."""
    seed = previous or pack(guests, tables, pairs)
    if not seed:
        return {}, set(), False
    used = Counter(seed.values())
    active = {t["id"] for t in tables if used[t["id"]] < t["capacity"]}
    if not previous:
        # Include cold elders and their families when improving a packed plan.
        zones = {t["id"]: t["zone"] for t in tables}
        priority = [seed[g["id"]] for g in guests
                    if g.get("elder") and zones[seed[g["id"]]] != "Heated"]
        choices = priority + [t["id"] for t in tables if t["id"] in active] + list(zones)
        active = set(list(dict.fromkeys(choices))[:6])
        return seed, active, False

    accessible = {t["id"]: t["accessible"] for t in tables if t["accessible"]}
    riders = [g["id"] for g in guests if g.get("wheelchair")]
    occupied = Counter(previous[i] for i in riders if i in previous)
    blocked = defaultdict(set)
    for a, b in pairs:
        for new, old in [(a, b), (b, a)]:
            if old in previous:
                blocked[new].add(previous[old])
    open_access = {t for t in active & accessible.keys() if occupied[t] < accessible[t]}
    forced = any(i not in previous and not (open_access - blocked[i]) for i in riders)
    # If a new wheelchair guest has no legal seat without a move, any one-move
    # solution vacates an accessible table and moves to a previously open table.
    active.update(accessible)
    return seed, active, forced
