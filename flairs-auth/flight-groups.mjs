import { randomBytes } from "node:crypto";
import { localArrival, priceBreakdown } from "../src/customer/flight-planning.mjs";

export function createGroupHandler(db, findOffer, flightsFor) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS flight_group (
      id TEXT PRIMARY KEY,
      owner INTEGER NOT NULL REFERENCES passenger(id) ON DELETE CASCADE,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS flight_group_vote (
      group_id TEXT NOT NULL REFERENCES flight_group(id) ON DELETE CASCADE,
      passenger INTEGER NOT NULL REFERENCES passenger(id) ON DELETE CASCADE,
      number TEXT NOT NULL,
      budget INTEGER,
      arrival TEXT,
      PRIMARY KEY (group_id, passenger)
    );
  `);
  const list = db.prepare("SELECT id, data FROM flight_group WHERE owner = ? ORDER BY rowid DESC");
  const get = db.prepare("SELECT owner, data FROM flight_group WHERE id = ?");
  const create = db.prepare("INSERT INTO flight_group VALUES (?, ?, ?)");
  const remove = db.prepare("DELETE FROM flight_group WHERE id = ? AND owner = ?");
  const votesFor = db.prepare("SELECT passenger, number, budget, arrival FROM flight_group_vote WHERE group_id = ?");
  const vote = db.prepare(`INSERT INTO flight_group_vote VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(group_id, passenger) DO UPDATE SET number=excluded.number, budget=excluded.budget, arrival=excluded.arrival`);

  return function group(method, path, id, payload, respond) {
    const fail = (message, status = 400) => respond(status, { message });
    if (path === "/api/customer/groups") {
      const owned = list.all(id);
      if (method === "GET") return respond(200, { groups: owned.map(row => {
        const { name, query } = JSON.parse(row.data);
        return { id: row.id, name, query };
      }) });
      if (method !== "POST" || !payload) return fail("Page not found.", 404);
      const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 70) : "";
      const numbers = Array.isArray(payload.numbers) ? [...new Set(payload.numbers)] : [];
      if (!name || numbers.length < 2 || numbers.length > 12) return fail("Name the shortlist and choose 2 to 12 flights.");
      if (owned.length >= 20) return fail("Remove an old shortlist before creating another.");
      const offers = numbers.map(number => findOffer({ query: payload.query, number }));
      if (offers.some(offer => !offer)) return fail("A selected flight is no longer available. Search again.", 409);
      const groupId = randomBytes(16).toString("hex");
      const query = { ...offers[0].query, bags: Math.min(offers[0].query.adults + offers[0].query.children,
        Math.max(0, Number.isInteger(payload.query.bags) ? payload.query.bags : 0)) };
      create.run(groupId, id, JSON.stringify({ name, query, flights: offers.map(offer => offer.flight) }));
      return respond(201, { id: groupId });
    }

    const match = /^\/api\/customer\/groups\/([a-f0-9]{32})$/.exec(path);
    const row = match && get.get(match[1]);
    if (!row) return fail("This shortlist is unavailable.", 404);
    const groupId = match[1];
    const owner = String(row.owner) === String(id);
    const data = JSON.parse(row.data);
    if (method === "POST" && payload?.remove === true) {
      if (!owner) return fail("Only the owner can delete this shortlist.", 403);
      remove.run(groupId, id);
      return respond(200, { removed: true });
    }
    const current = flightsFor(data.query);
    if (method === "POST") {
      const { number, budget, arrival } = payload ?? {};
      if (!data.flights.some(flight => flight.number === number) ||
          budget !== null && (!Number.isInteger(budget) || budget < 1 || budget > 1000000) ||
          arrival !== "" && (typeof arrival !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(arrival) ||
            !Number.isFinite(Date.parse(arrival + "Z")) ||
            new Date(arrival + "Z").toISOString().slice(0, 16) !== arrival)) {
        return fail("Choose a flight and enter valid limits.");
      }
      if (!current.some(flight => flight.number === number)) return fail("That flight is no longer available.", 409);
      vote.run(groupId, id, number, budget, arrival || null);
    } else if (method !== "GET") return fail("Page not found.", 404);
    const votes = votesFor.all(groupId);
    const mine = votes.find(item => String(item.passenger) === String(id));
    return respond(200, { name: data.name, query: data.query, owner, participants: votes.length,
      mine: mine && { number: mine.number, budget: mine.budget, arrival: mine.arrival },
      flights: data.flights.map(snapshot => {
        const flight = current.find(item => item.number === snapshot.number);
        const cost = flight && priceBreakdown(data.query, flight).total;
        const landing = flight && localArrival(data.query, flight);
        return { flight: flight ?? snapshot, available: Boolean(flight), votes: votes.filter(item => item.number === snapshot.number).length,
          budgetConflicts: flight ? votes.filter(item => item.budget !== null && cost > item.budget).length : 0,
          arrivalConflicts: flight ? votes.filter(item => item.arrival && landing > Date.parse(item.arrival + "Z")).length : 0 };
      }) });
  };
}

