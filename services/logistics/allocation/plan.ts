export type Applicant = {
  candidate: string; application: string; time: string;
  districts: string[]; ground: boolean; scribe: boolean;
};
export type Seat = {
  centre: string; district: string; shift: number; number: number;
  ground: boolean; scribe: boolean;
};
export type Snapshot = { exam: string; applicants: Applicant[] };
export type Assignment = Applicant & { seat: Seat; rank: number };

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

// The current application form ranks all three supported districts.
export const districts = ["Hyderabad", "Medchal", "Sangareddy"];

export function plan(input: Applicant[], inventory: Seat[]): Assignment[] {
  const people = [...input].sort((a, b) =>
    compare(a.time, b.time) || compare(a.application, b.application));
  if (new Set(people.map(p => p.candidate)).size !== people.length)
    throw Error("Repeated candidate");
  const supply = [0, 0, 0];
  const bins = new Map<string, Seat[]>();
  for (const seat of [...inventory].sort((a, b) =>
    a.shift - b.shift || compare(a.centre, b.centre) || a.number - b.number)) {
    const tier = seat.scribe ? 2 : seat.ground ? 1 : 0;
    const key = seat.district + tier;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key)!.push(seat);
    supply[tier]!++;
  }
  for (const bin of bins.values()) bin.reverse();
  let needGround = people.filter(p => p.ground || p.scribe).length;
  let needScribe = people.filter(p => p.scribe).length;
  const assigned = new Map<string, Assignment>();
  // Everyone tries choice 1 before anyone gets choice 2.
  for (const rank of [1, 2, 3]) {
    for (const p of people) {
      if (assigned.has(p.candidate)) continue;
      if (!districts.every(d => p.districts.includes(d)) || p.districts.length !== 3)
        throw Error("Expected all three districts in preference order");
      const minimum = p.scribe ? 2 : p.ground ? 1 : 0;
      for (let tier = minimum; tier <= 2; tier++) {
        // Preserve enough suitable seats for everyone still waiting.
        if (tier === 2 && !p.scribe && supply[2]! <= needScribe) continue;
        if (tier > 0 && minimum === 0 && supply[1]! + supply[2]! <= needGround) continue;
        const seat = bins.get(p.districts[rank - 1]! + tier)?.pop();
        if (!seat) continue;
        supply[tier]!--;
        if (minimum > 0) needGround--;
        if (p.scribe) needScribe--;
        assigned.set(p.candidate, { ...p, seat, rank });
        break;
      }
    }
  }
  if (assigned.size !== people.length) throw Error("Insufficient suitable seats");
  return [...assigned.values()];
}
