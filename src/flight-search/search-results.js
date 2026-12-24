import { clock, defaultFilters } from "./data.js";

export async function searchFlights(query, filters, { logSearch = true } = {}) {
  const response = await fetch("/api/flights/search", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, filters, logSearch }),
  });
  if (response.status === 401) window.location.replace("/");
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Flight search is temporarily unavailable.");
  const result = { query, filters, flights: data.flights };
  sessionStorage.setItem("flairs.flight-filters", JSON.stringify(filters));
  sessionStorage.setItem("flairs.search-results", JSON.stringify(result));
  return result;
}

const rm = amount => "RM " + amount.toLocaleString("en-MY");

export function activeFilters(filters, trip) {
  const entries = [];
  function add(keys, label, suggestion = "Remove " + label) {
    entries.push({ label, suggestion, reset: Object.fromEntries(keys.map(key => [key, defaultFilters[key]])) });
  }
  if (filters.maxPrice !== defaultFilters.maxPrice) add(["maxPrice"], "Up to " + rm(filters.maxPrice), "Raise maximum fare");
  if (filters.minPrice !== defaultFilters.minPrice) add(["minPrice"], "From " + rm(filters.minPrice), "Remove minimum fare");
  if (filters.stops) add(["stops"], filters.stops === "0" ? "Nonstop" : filters.stops === "3" ? "3+ stops" :
    filters.stops + (filters.stops === "1" ? " stop" : " stops"), "Allow any number of stops");
  if (!filters.includeWithoutBags) add(["includeWithoutBags"], "Checked baggage included", "Include fares without checked baggage");
  if (filters.duration !== defaultFilters.duration) add(["duration"], "Up to " + filters.duration + " h in transit", "Allow longer flights");
  if (filters.stops !== "0" && filters.stopoverHours !== defaultFilters.stopoverHours)
    add(["stopoverHours"], "Stopovers up to " + filters.stopoverHours + " h", "Allow longer stopovers");
  for (const [key, label] of [
    ["departureBy", "Depart by"], ["arrivalBy", "Arrive by"],
    ...(trip === "return" ? [["returnDepartureBy", "Return depart by"], ["returnArrivalBy", "Return arrive by"]] : []),
  ]) {
    if (filters[key] !== defaultFilters[key]) add([key], label + " " + clock(filters[key]), "Allow any " + label.toLowerCase().replace(" by", " time"));
  }
  for (const [key, label] of [["carriers", "Airlines"], ["stopover", "Stopover cities"], ["countries", "Excluded countries"]]) {
    if (filters[key].length) add([key], label + ": " + filters[key].join(", "));
  }
  if (filters.fromAirport) add(["fromAirport"], "Departure airport: " + filters.fromAirport);
  if (filters.toAirport) add(["toAirport"], "Arrival airport: " + filters.toAirport);
  if (filters.cabin !== defaultFilters.cabin) add(["cabin"], filters.cabin, "Try Economy or Premium Economy");
  if (filters.plane) add(["plane"], filters.plane, "Allow any aircraft");
  return entries;
}

