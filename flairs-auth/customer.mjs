import { randomBytes, timingSafeEqual } from "node:crypto";
import { airports, defaultFilters } from "../src/flight-search/data.js";

import { bagFee, itinerarySignature } from "../src/customer/flight-planning.mjs";
import { createGroupHandler } from "./flight-groups.mjs";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const text = (value, max = 100) => typeof value === "string" ? value.trim().slice(0, max) : "";
const date = value => typeof value === "string" && datePattern.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

export function createCustomerHandler(db, { sessionAccount, isSameOrigin, readDetails, json, deriveKey, operations }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS customer_state (
      passenger_id INTEGER PRIMARY KEY REFERENCES passenger(id) ON DELETE CASCADE,
      data TEXT NOT NULL
    );
  `);
  const load = db.prepare("SELECT data FROM customer_state WHERE passenger_id = ?");
  const put = db.prepare(`INSERT INTO customer_state VALUES (?, ?)
    ON CONFLICT(passenger_id) DO UPDATE SET data = excluded.data`);
  const account = db.prepare("SELECT email, salt, password_hash FROM passenger WHERE id = ?");
  const changePassword = db.prepare("UPDATE passenger SET salt = ?, password_hash = ? WHERE id = ? AND password_hash = ?");
  const remove = db.prepare("DELETE FROM passenger WHERE id = ? AND password_hash = ?");
  const survey = db.prepare("SELECT answers_json FROM passenger_travel_preferences WHERE passenger_id = ?");
  const lookup = operations.availableFlights;
  const groups = createGroupHandler(db, payload => findOffer(payload, lookup), query => flightsFor(query, lookup));
  const signOut = { "Set-Cookie": "flairs_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" };

  return async function customer(request, response, path) {
    if (path === "/api/customer/logout" && request.method === "POST" && isSameOrigin(request))
      return json(response, 200, { ok: true }, signOut);

    const id = sessionAccount(request);
    if (!id || !account.get(id)) return json(response, 401, { message: "Please log in again." });
    if (request.method === "POST" && !isSameOrigin(request))
      return json(response, 403, { message: "Open FLAIRS directly to continue." });

    const payload = request.method === "POST" ? await readDetails(request) : null;
    const user = account.get(id);
    if (!user) return json(response, 401, { message: "Please log in again." });
    const row = load.get(id);
    const state = row ? JSON.parse(row.data) : { profile: {}, settings: {}, passengers: [], bookings: [], saved: [], cards: [], read: [] };
    const result = () => ({ ...state, email: user.email,
      travelBudget: JSON.parse(survey.get(id)?.answers_json || "{}")?.budget || null });
    const fail = (message, status = 400) => json(response, status, { message });

    if (request.method === "GET" && path === "/api/customer") return json(response, 200, result());
    if (path === "/api/customer/groups" || path.startsWith("/api/customer/groups/"))
      return groups(request.method, path, id, payload, (status, data) => json(response, status, data));
    if (request.method === "GET" && path === "/api/customer/saved-status") {
      return json(response, 200, { items: state.saved.map(item => {
        if (item.query.depart < today()) return { key: item.key, expired: true };
        const flights = flightsFor(item.query, lookup);
        const current = flights.find(flight => flight.number === item.flight.number);
        const alternatives = flights.filter(flight => flight.number !== item.flight.number)
          .sort((a, b) => Math.abs(a.departure - item.flight.departure) - Math.abs(b.departure - item.flight.departure) ||
            Math.abs(a.price - item.flight.price) - Math.abs(b.price - item.flight.price));
        return { key: item.key, current: current ?? null, alternative: alternatives[0] ?? null };
      }) });
    }
    if (!payload || request.method !== "POST") return fail("Page not found.", 404);

    if (path === "/api/customer/password" || path === "/api/customer/delete") {
      const current = typeof payload.current === "string" && payload.current.length <= 128 ? payload.current : "";
      const hash = await deriveKey(current, user.salt, 64);
      if (!timingSafeEqual(hash, Buffer.from(user.password_hash, "hex"))) return fail("Current password is incorrect.");
      if (path.endsWith("/delete")) {
        if (payload.confirmation !== "DELETE") return fail("Type DELETE to confirm.");
        if (!remove.run(id, user.password_hash).changes) return fail("Your account changed. Please try again.", 409);
        return json(response, 200, { ok: true }, signOut);
      }
      if (typeof payload.password !== "string" || payload.password.length < 8 || payload.password.length > 128)
        return fail("Use a password between 8 and 128 characters.");
      const salt = randomBytes(16).toString("hex");
      const next = await deriveKey(payload.password, salt, 64);
      if (!changePassword.run(salt, next.toString("hex"), id, user.password_hash).changes)
        return fail("Your account changed. Please try again.", 409);
      return json(response, 200, { ok: true }, signOut);
    }

    if (path.endsWith("/profile")) {
      if (Object.hasOwn(payload, "name")) {
        const name = text(payload.name);
        if (!name) return fail("Enter a display name.");
        state.profile.name = name;
      }
      if (Object.hasOwn(payload, "contactEmail")) {
        const contactEmail = text(payload.contactEmail, 254);
        if (!emailPattern.test(contactEmail)) return fail("Enter a valid email address.");
        state.profile.contactEmail = contactEmail;
      }
      if (Object.hasOwn(payload, "phone")) {
        const phone = text(payload.phone, 24);
        if (!/^\+[0-9]{7,15}$/.test(phone)) return fail("Enter a valid phone number including its country code.");
        state.profile.phone = phone;
      }
    } else if (path.endsWith("/settings")) {
      const key = text(payload.key, 30), value = payload.value;
      if (!["language","country","currency","units","temperature","notifications"].includes(key) ||
          !(typeof value === "string" && value.length > 0 && value.length < 60 || typeof value === "boolean"))
        return fail("Choose a valid setting.");
      state.settings[key] = value;
    } else if (path.endsWith("/passenger")) {
      let fullName = text(payload.fullName, 100);
      if (!Object.hasOwn(payload, "fullName")) {
        const first = text(payload.first, 60);
        const last = text(payload.last, 60);
        if (first && last) fullName = [first, text(payload.middle, 60), last].filter(Boolean).join(" ");
      }
      if (!fullName || !date(payload.birth) || payload.birth > today() || !text(payload.nationality, 60))
        return fail("Enter the passenger’s name, date of birth, and nationality.");
      state.passengers.push({ id: randomBytes(6).toString("hex"), fullName,
        birth: payload.birth, nationality: text(payload.nationality, 60), gender: text(payload.gender, 20) });
      if (state.passengers.length > 20) return fail("You can save up to 20 passengers.");
    } else if (path.endsWith("/saved")) {
      const key = text(payload.key, 90);
      const index = state.saved.findIndex(item => item.key === key);
      if (payload.remove) state.saved = state.saved.filter(item => item.key !== key);
      else {
        const offer = findOffer(payload, operations.availableFlights);
        if (!offer || !key || state.saved.length >= 50 && index === -1) return fail("This flight cannot be saved.");
        const item = { key, query: { ...offer.query, bags: offer.checkedBags }, flight: offer.flight };
        if (index === -1) state.saved.push(item);
        else if (payload.refresh === true) state.saved[index] = item;
      }
    } else if (path.endsWith("/card")) {
      if (payload.remove) state.cards = state.cards.filter(item => item.id !== payload.remove);
      else if (state.cards.length < 10) state.cards.push({ id: randomBytes(6).toString("hex"), label: text(payload.label, 45) || "Demo card" });
      else return fail("You can save up to 10 demo cards.");
    } else if (path === "/api/customer/quote") {
      const offer = findOffer(payload, lookup);
      if (!offer) return fail("This flight is no longer available for your party. Search again to continue.", 409);
      return json(response, 200, { fareQuote: offer });
    } else if (path.endsWith("/book")) {
      const key = text(payload.key, 90);
      const existing = state.bookings.find(item => item.key === key);
      if (existing) return json(response, 200, { ...result(), reference: existing.reference });
      const offer = findOffer(payload, operations.availableFlights);
      if (!offer) return fail("That flight no longer has enough seats or is unavailable. Search again to continue.", 409);
      const names = Array.isArray(payload.names) ? payload.names.map(name => text(name, 100)) : [];
      const count = offer.query.adults + offer.query.children + offer.query.infants;
      if (!key || names.length !== count || names.some(name => !name) ||
          !emailPattern.test(text(payload.contact, 254)) || !["Demo card","Demo wallet"].includes(payload.method))
        return fail("Check the itinerary, traveler names, contact email and payment method.");
      if (payload.itinerary !== undefined && payload.itinerary !== itinerarySignature(offer.query, offer.flight))
        return json(response, 409, { message: "The itinerary changed. Review the updated flight.", fareQuote: offer });
      if (payload.quote !== undefined && payload.quote !== offer.total)
        return json(response, 409, { message: "The fare changed. Review the updated price.", fareQuote: offer });
      const booking = { key, reference: "FL-" + randomBytes(6).toString("hex").toUpperCase(), ...offer,
        names, contact: text(payload.contact, 254), method: payload.method, createdAt: new Date().toISOString() };
      state.bookings.unshift(booking);
      if (state.bookings.length > 100) return fail("This demo account has reached its booking limit.");
      const saved = operations.finalizeBooking(
        () => Boolean(findOffer(payload, operations.availableFlights)),
        () => put.run(id, JSON.stringify(state))
      );
      if (!saved) return fail("This flight no longer has enough seats. Search for another flight.", 409);
      return json(response, 201, { ...result(), reference: booking.reference });
    } else if (path.endsWith("/notifications")) {
      state.read = state.bookings.map(booking => booking.reference);
    } else return fail("Page not found.", 404);

    put.run(id, JSON.stringify(state));
    return json(response, 200, result());
  };
}

function flightsFor(query, lookup) {
  if (query.depart < today()) return [];
  return ["Economy/Premium Economy","Business/First"].flatMap(cabin => lookup(query, { ...defaultFilters, cabin }));
}

function findOffer({ query: input, number, insurance, checkedBags }, lookup) {
  if (!input || typeof input.from !== "string" || typeof input.to !== "string" ||
      !Object.hasOwn(airports, input.from) || !Object.hasOwn(airports, input.to) || input.from === input.to ||
      !date(input.depart) || input.depart < today() || !["return","one-way"].includes(input.trip) ||
      input.trip === "return" && (!date(input.returnDate) || input.returnDate < input.depart)) return null;
  const adults = input.adults, children = input.children, infants = input.infants ?? 0;
  if (![adults, children, infants].every(Number.isInteger) || adults < 1 || children < 0 || infants < 0 ||
      infants > adults || adults + children + infants > 18) return null;
  const query = { from: input.from, to: input.to, depart: input.depart, trip: input.trip, adults, children, infants,
    returnDate: input.trip === "return" ? input.returnDate : "" };
  const flights = flightsFor(query, lookup);
  const flight = flights.find(item => item.number === number);
  if (!flight) return null;
  const insuranceFee = insurance === "plus" ? 33.6 : insurance === "basic" ? 15.45 : 0;
  const bags = Number.isInteger(checkedBags) ? Math.min(Math.max(checkedBags, 0), adults + children) : 0;
  const total = Math.round(100 * (flight.price * (adults + children) * (query.trip === "return" ? 2 : 1) +
    insuranceFee * (adults + children) + bagFee * bags)) / 100;
  return { query, flight, total, insurance: insuranceFee, checkedBags: bags };
}
