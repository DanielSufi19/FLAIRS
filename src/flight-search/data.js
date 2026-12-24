import { recommendationFares } from "./recommendations.mjs";

export const airports = {
  JHB: ["Johor Bahru", "Senai International Airport"],
  LGK: ["Langkawi", "Langkawi International Airport"],
  KUL: ["Kuala Lumpur", "Kuala Lumpur International Airport"],
  PVG: ["Shanghai", "Shanghai Pudong International Airport"],
  CKG: ["Chongqing", "Chongqing Jiangbei International Airport"],
  HGH: ["Hangzhou", "Hangzhou Xiaoshan International Airport"],
  HIA: ["Huaian", "Huaian Lianshui International Airport"],
  PEN: ["Penang", "Penang International Airport"],
  BKI: ["Kota Kinabalu", "Kota Kinabalu International Airport"],
  JFK: ["New York", "John F. Kennedy International Airport"],
  HND: ["Tokyo", "Haneda Airport"],
  LHR: ["London", "Heathrow Airport"],
  DPS: ["Bali", "I Gusti Ngurah Rai International Airport"],
  HKT: ["Phuket", "Phuket International Airport"],
  SIN: ["Singapore", "Singapore Changi Airport"],
  ICN: ["Seoul", "Incheon International Airport"],
  TPE: ["Taipei", "Taiwan Taoyuan International Airport"],
  KTM: ["Kathmandu", "Tribhuvan International Airport"],
  IST: ["Istanbul", "Istanbul Airport"],
  SYD: ["Sydney", "Sydney Kingsford Smith Airport"],
};

export const carriers = [
  "AirAsia", "AirAsia X", "AirBorneo", "Batik Air Malaysia", "Firefly",
  "Malaysia Airlines", "Air China", "China Eastern Airlines", "China Southern Airlines",
  "Hainan Airlines", "Juneyao Airlines", "Shanghai Airlines", "Shenzhen Airlines",
  "Sichuan Airlines", "XiamenAir",
];

const cities = [
  "Singapore", "Kuala Lumpur", "Hong Kong", "Bangkok", "Taipei", "Seoul",
  "Tokyo", "Doha", "Dubai", "Manila", "Abu Dhabi",
];

const countries = [
  ["Indonesia", "Southeast Asia"], ["Germany", "Central Europe"], ["Hungary", "Central Europe"],
  ["Ireland", "Northern Europe"], ["Italy", "Southern Europe"], ["Poland", "Central Europe"],
  ["Portugal", "Southern Europe"], ["Spain", "Southern Europe"], ["Japan", "East Asia"],
  ["South Korea", "East Asia"], ["France", "Western Europe"],
];

export const cabinOptions = ["Economy/Premium Economy", "Economy", "Premium Economy", "Business/First", "Business", "First"];
const departureAirports = ["JHB", "LGK", "KUL"];
const arrivalAirports = Object.keys(airports).filter(code => code !== "KUL");

export const priceBounds = { min: 1, max: 5000 };

export const defaultFilters = {
  stops: "", duration: 36, stopoverHours: 25, minPrice: priceBounds.min, maxPrice: priceBounds.max, includeWithoutBags: true,
  departureBy: 1439, arrivalBy: 1439, returnDepartureBy: 1439, returnArrivalBy: 1439,
  carriers: [], fromAirport: "", toAirport: "", cabin: cabinOptions[0],
  stopover: [], countries: [], plane: "",
};

export const filterPages = {
  carriers: { title: "Carriers", any: "All carriers", groups: [{ key: "carriers", options: carriers, multiple: true }] },
  airports: { title: "Airports", groups: [
    { title: "Departure Airport", key: "fromAirport", options: departureAirports.map(code => [code, airports[code][1]]) },
    { title: "Arrival Airport", key: "toAirport", options: arrivalAirports.map(code => [code, airports[code][1]]) },
  ] },
  class: { title: "Class", instant: true, groups: [{ key: "cabin", options: cabinOptions, common: false }] },
  stopover: { title: "Stopover city", groups: [{ key: "stopover", options: cities, multiple: true }] },
  countries: { title: "Exclude countries", groups: [{ key: "countries", options: countries, multiple: true }] },
  plane: { title: "Plane Model", instant: true, groups: [{ key: "plane", options: [
    ["Mid size Aircrafts", "RM 1599"], ["Large Aircrafts", "RM 2199"],
  ] }] },
};

export function clock(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, "0")).join(":");
}

// Illustrative fares and schedules for the prototype.
export const demoFlights = [
  ["AK 1510", "KUL", "PVG", 0, 330, 499, 490, 820, "Economy", false, "Mid size Aircrafts", []],
  ["D7 330", "KUL", "PVG", 0, 340, 749, 630, 970, "Premium Economy", true, "Large Aircrafts", []],
  ["MH 388", "KUL", "PVG", 0, 325, 2199, 570, 895, "Business", true, "Large Aircrafts", []],
  ["MU 862", "KUL", "PVG", 1, 515, 599, 425, 940, "Economy", true, "Mid size Aircrafts", [["Singapore", "Singapore", 120]]],
  ["CA 872", "KUL", "PVG", 2, 745, 699, 330, 1075, "Economy", true, "Large Aircrafts", [["Bangkok", "Thailand", 150], ["Taipei", "Taiwan", 90]]],
  ["CZ 310", "KUL", "PVG", 3, 995, 829, 285, 1280, "Economy", true, "Large Aircrafts", [["Hong Kong", "China", 120], ["Seoul", "South Korea", 180], ["Tokyo", "Japan", 90]]],
  ["AK 6402", "JHB", "PVG", 1, 505, 579, 460, 965, "Economy", true, "Mid size Aircrafts", [["Kuala Lumpur", "Malaysia", 125]]],
  ["OD 2202", "LGK", "PVG", 1, 525, 649, 480, 1005, "Economy", true, "Mid size Aircrafts", [["Kuala Lumpur", "Malaysia", 140]]],
  ["AK 1520", "KUL", "CKG", 0, 290, 499, 585, 875, "Economy", false, "Mid size Aircrafts", []],
  ["D7 302", "KUL", "HGH", 0, 335, 699, 490, 825, "Economy", true, "Large Aircrafts", []],
  ["MH 142", "KUL", "HIA", 1, 520, 799, 490, 1010, "Economy", true, "Large Aircrafts", [["Hong Kong", "China", 125]]],
  ["MH 802", "KUL", "JFK", 1, 1270, recommendationFares.JFK, 60, 1330, "Economy", true, "Large Aircrafts", [["Tokyo", "Japan", 145]]],
  ["MH 88", "KUL", "HND", 0, 425, recommendationFares.HND, 615, 1100, "Economy", true, "Large Aircrafts", []],
  ["MH 4", "KUL", "LHR", 0, 830, recommendationFares.LHR, 585, 950, "Economy", true, "Large Aircrafts", []],
  ["AK 6320", "KUL", "LGK", 0, 65, recommendationFares.LGK, 510, 575, "Economy", true, "Mid size Aircrafts", []],
  ["AK 6112", "KUL", "PEN", 0, 60, recommendationFares.PEN, 610, 670, "Economy", true, "Mid size Aircrafts", []],
  ["MH 2614", "KUL", "BKI", 0, 155, recommendationFares.BKI, 555, 710, "Economy", true, "Mid size Aircrafts", []],
  ["AK 370", "KUL", "DPS", 0, 180, recommendationFares.DPS, 495, 675, "Economy", true, "Mid size Aircrafts", []],
  ["AK 818", "KUL", "HKT", 0, 95, recommendationFares.HKT, 595, 630, "Economy", true, "Mid size Aircrafts", []],
  ["MH 601", "KUL", "SIN", 0, 65, recommendationFares.SIN, 570, 635, "Economy", true, "Mid size Aircrafts", []],
  ["MH 66", "KUL", "ICN", 0, 390, recommendationFares.ICN, 570, 1020, "Economy", true, "Large Aircrafts", []],
  ["MH 366", "KUL", "TPE", 0, 290, recommendationFares.TPE, 555, 845, "Economy", true, "Mid size Aircrafts", []],
  ["OD 184", "KUL", "KTM", 0, 285, recommendationFares.KTM, 555, 705, "Economy", true, "Mid size Aircrafts", []],
  ["MH 2017", "KUL", "IST", 0, 660, recommendationFares.IST, 540, 900, "Economy", true, "Large Aircrafts", []],
  ["MH 123", "KUL", "SYD", 0, 490, recommendationFares.SYD, 570, 1240, "Economy", true, "Large Aircrafts", []],
  ["AK 6042", "KUL", "JHB", 0, 55, 149, 480, 535, "Economy", false, "Mid size Aircrafts", []],
  ["MH 1050", "KUL", "JHB", 0, 55, 199, 885, 940, "Economy", true, "Mid size Aircrafts", []],
  ["CA 1788", "KUL", "CKG", 0, 295, 629, 790, 1085, "Economy", true, "Mid size Aircrafts", []],
  ["MU 3106", "KUL", "HGH", 0, 340, 829, 780, 1120, "Economy", true, "Large Aircrafts", []],
  ["MU 3812", "KUL", "HIA", 1, 560, 929, 470, 1030, "Economy", true, "Mid size Aircrafts", [["Shanghai", "China", 150]]],
  ["MH 818", "KUL", "JFK", 1, 1350, 4650, 120, 750, "Economy", true, "Large Aircrafts", [["Tokyo", "Japan", 185]]],
  ["D7 522", "KUL", "HND", 0, 420, 3799, 810, 1290, "Premium Economy", true, "Large Aircrafts", []],
  ["MH 8", "KUL", "LHR", 0, 840, 3999, 1360, 280, "Economy", true, "Large Aircrafts", []],
  ["MH 1448", "KUL", "LGK", 0, 65, 239, 885, 950, "Economy", true, "Mid size Aircrafts", []],
  ["MH 1158", "KUL", "PEN", 0, 60, 209, 1000, 1060, "Economy", true, "Mid size Aircrafts", []],
  ["AK 5138", "KUL", "BKI", 0, 155, 379, 880, 1035, "Economy", false, "Mid size Aircrafts", []],
  ["OD 306", "KUL", "DPS", 0, 185, 469, 830, 1015, "Economy", true, "Mid size Aircrafts", []],
  ["MH 790", "KUL", "HKT", 0, 95, 399, 865, 900, "Economy", true, "Mid size Aircrafts", []],
  ["AK 714", "KUL", "SIN", 0, 70, 319, 1020, 1090, "Economy", false, "Mid size Aircrafts", []],
  ["D7 504", "KUL", "ICN", 0, 385, 1399, 845, 1290, "Premium Economy", true, "Large Aircrafts", []],
  ["D7 376", "KUL", "TPE", 0, 295, 899, 825, 1120, "Economy", false, "Large Aircrafts", []],
  ["MH 176", "KUL", "KTM", 0, 285, 1049, 850, 1000, "Economy", true, "Mid size Aircrafts", []],
  ["MH 2018", "KUL", "IST", 1, 780, 2499, 720, 1200, "Economy", true, "Large Aircrafts", [["Doha", "Qatar", 125]]],
  ["D7 238", "KUL", "SYD", 0, 500, 1899, 1330, 570, "Premium Economy", true, "Large Aircrafts", []],
].map(([number, from, to, stops, duration, price, departure, arrival, cabin, baggage, plane, layovers]) => ({
  number, from, to, stops, duration, price, departure, arrival, cabin, baggage, plane, layovers,
  carrier: { AK: "AirAsia", D7: "AirAsia X", MH: "Malaysia Airlines", MU: "China Eastern Airlines",
    CA: "Air China", CZ: "China Southern Airlines", OD: "Batik Air Malaysia" }[number.split(" ")[0]],
  returnDeparture: (departure + 180) % 1440,
  returnArrival: (arrival + 180) % 1440,
}));

export function findDemoFlights(query, filter, flights = demoFlights) {
  return flights.filter(flight => {
    const outward = flight.from === query.from && flight.to === query.to;
    const reversed = flight.to === query.from && flight.from === query.to;
    if (!outward && !reversed) return false;
    const departure = outward ? flight.departure : flight.returnDeparture;
    const arrival = outward ? flight.arrival : flight.returnArrival;
    const returnDeparture = outward ? flight.returnDeparture : flight.departure;
    const returnArrival = outward ? flight.returnArrival : flight.arrival;
    return (!filter.fromAirport || filter.fromAirport === query.from) &&
      (!filter.toAirport || filter.toAirport === query.to) &&
      (!filter.stops || (filter.stops === "3" ? flight.stops >= 3 : flight.stops === Number(filter.stops))) &&
      flight.duration <= filter.duration * 60 && flight.price >= filter.minPrice && flight.price <= filter.maxPrice &&
      flight.layovers.every(([, , minutes]) => minutes <= filter.stopoverHours * 60) &&
      (filter.includeWithoutBags || flight.baggage) &&
      departure <= filter.departureBy && arrival <= filter.arrivalBy &&
      (query.trip === "one-way" || (returnDeparture <= filter.returnDepartureBy && returnArrival <= filter.returnArrivalBy)) &&
      (!filter.carriers.length || filter.carriers.includes(flight.carrier)) &&
      filter.cabin.split("/").includes(flight.cabin) &&
      (!filter.stopover.length || flight.layovers.some(([city]) => filter.stopover.includes(city))) &&
      flight.layovers.every(([, country]) => !filter.countries.includes(country)) &&
      (!filter.plane || filter.plane === flight.plane);
  }).map(flight => flight.from === query.from ? flight : {
    ...flight, from: query.from, to: query.to, departure: flight.returnDeparture, arrival: flight.returnArrival,
    returnDeparture: flight.departure, returnArrival: flight.arrival,
  });
}

