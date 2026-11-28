import { activities, destinationTypes } from "../travel-preferences/options.mjs";

export const recommendationFares = {
  JFK: 4200, HND: 3500, LHR: 3700, LGK: 189, PEN: 159, BKI: 329,
};

const destinations = [
  { code: "JFK", name: "New York", types: ["city"], interests: ["shopping", "museums", "food"] },
  { code: "HND", name: "Tokyo", types: ["city", "culture"], interests: ["food", "shopping", "family"] },
  { code: "LHR", name: "London", types: ["city", "culture"], interests: ["museums", "shopping", "family"] },
  { code: "LGK", name: "Langkawi", types: ["beach", "countryside"], interests: ["relaxing", "family", "outdoors"] },
  { code: "PEN", name: "George Town", types: ["culture", "city"], interests: ["food", "museums"] },
  { code: "BKI", name: "Kota Kinabalu", types: ["nature", "beach", "countryside"], interests: ["outdoors", "relaxing", "family"] },
];

const budgetLimit = { under500: 499, "500to1500": 1500, "1500to3000": 3000 };

function describeMatch(type, interest, fitsBudget) {
  if (type) return destinationTypes[type];
  if (interest) return activities[interest];
  return fitsBudget ? "Within your flight budget" : "";
}

export function recommendDestinations(preferences) {
  const limit = Object.hasOwn(budgetLimit, preferences?.budget) ? budgetLimit[preferences.budget] : undefined;

  return destinations.map(destination => {
    const { code, name, types, interests } = destination;
    const fare = recommendationFares[code];
    const typeMatches = types.filter(type => preferences?.destinations?.includes(type));
    const interestMatches = interests.filter(interest => preferences?.interests?.includes(interest));
    const fitsBudget = limit !== undefined && fare <= limit;
    const budgetScore = limit === undefined ? 0 : fitsBudget ? 7 : -16;
    return {
      code, name, fare,
      score: 8 * typeMatches.length + 3 * interestMatches.length + budgetScore,
      reason: describeMatch(typeMatches[0], interestMatches[0], fitsBudget),
    };
  }).sort((a, b) => b.score - a.score).slice(0, 3)
    .map(({ code, name, fare, reason }) => ({ code, name, fare, reason }));
}
