export const bagFee = 28.99;
export const budgetLimits = { under500: 500, "500to1500": 1500, "1500to3000": 3000 };
export const priorities = { fit: "My preferences", price: "Lowest total price", arrival: "Earliest arrival", nonstop: "Fewest stops" };

const timeZones = {
  JHB: "Asia/Kuala_Lumpur", LGK: "Asia/Kuala_Lumpur", KUL: "Asia/Kuala_Lumpur",
  PEN: "Asia/Kuala_Lumpur", BKI: "Asia/Kuching",
  PVG: "Asia/Shanghai", CKG: "Asia/Shanghai", HGH: "Asia/Shanghai", HIA: "Asia/Shanghai",
  JFK: "America/New_York", HND: "Asia/Tokyo", LHR: "Europe/London", DPS: "Asia/Makassar",
  HKT: "Asia/Bangkok", SIN: "Asia/Singapore", ICN: "Asia/Seoul", TPE: "Asia/Taipei",
  KTM: "Asia/Kathmandu", IST: "Europe/Istanbul", SYD: "Australia/Sydney",
};
const formatters = new Map();
const minute = 60000;
const day = 86400000;

function offset(time, airport) {
  const zone = timeZones[airport];
  if (!zone) return 0;
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "longOffset" }));
  }
  const value = formatters.get(zone).formatToParts(time).find(part => part.type === "timeZoneName").value;
  const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(value);
  return match ? (match[1] === "-" ? -1 : 1) * (+match[2] * 60 + +match[3]) : 0;
}

// Demo schedules list local clock times. Use elapsed duration and airport time zones to infer the arrival date.
export function localArrival(query, flight) {
  const start = Date.parse(query.depart);
  const departureWallTime = start + flight.departure * minute;
  const departure = departureWallTime - offset(departureWallTime, query.from) * minute;
  const expected = departure + flight.duration * minute;
  const expectedLocal = expected + offset(expected, query.to) * minute;
  const scheduledClock = start + flight.arrival * minute;
  return scheduledClock + Math.round((expectedLocal - scheduledClock) / day) * day;
}

export function itinerarySignature(query, flight) {
  const details = [flight.carrier, flight.cabin, flight.departure, flight.arrival];
  if (query.trip === "return") details.push(flight.returnDeparture, flight.returnArrival);
  return JSON.stringify(details);
}

export function priceBreakdown(query, flight, bags = query.bags) {
  const travelers = query.adults + query.children;
  const bagCount = Math.min(travelers, Math.max(0, Number(bags) || 0));
  const fare = flight.price * travelers * (query.trip === "return" ? 2 : 1);
  const luggage = Math.round(bagCount * bagFee * 100) / 100;
  return { fare, luggage, total: Math.round((fare + luggage) * 100) / 100 };
}

export function rankFlights(query, flights, { priority, budget, deadline, bags }) {
  return flights.map(flight => {
    const cost = priceBreakdown(query, flight, bags).total;
    const arrival = localArrival(query, flight);
    return { flight, cost, arrival, meetsDeadline: !Number.isFinite(deadline) || arrival <= deadline,
      withinBudget: !budget || cost / (query.adults + query.children) <= budget };
  }).sort((a, b) => {
    const deadlineOrder = Number(b.meetsDeadline) - Number(a.meetsDeadline);
    if (deadlineOrder) return deadlineOrder;
    if (priority === "arrival") return a.arrival - b.arrival || a.cost - b.cost;
    if (priority === "nonstop") return a.flight.stops - b.flight.stops || a.cost - b.cost;
    if (priority === "price") return a.cost - b.cost || a.flight.stops - b.flight.stops;
    return Number(b.withinBudget) - Number(a.withinBudget) || a.flight.stops - b.flight.stops ||
      a.cost - b.cost || a.flight.duration - b.flight.duration;
  });
}

