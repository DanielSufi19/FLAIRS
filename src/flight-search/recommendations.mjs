import { activities, destinationTypes } from "../travel-preferences/options.mjs";

export const recommendationFares = {
  JFK: 4200, HND: 3500, LHR: 3700, LGK: 189, PEN: 159, BKI: 329,
  DPS: 389, HKT: 329, SIN: 279, ICN: 1249, TPE: 799, KTM: 929, IST: 2199, SYD: 1699,
};

export const destinationCatalog = [
  { code: "JFK", name: "New York", country: "United States", types: ["city"], interests: ["shopping", "museums", "food"] },
  { code: "HND", name: "Tokyo", country: "Japan", types: ["city", "culture"], interests: ["food", "shopping", "family"] },
  { code: "LHR", name: "London", country: "United Kingdom", types: ["city", "culture"], interests: ["museums", "shopping", "family"] },
  { code: "LGK", name: "Langkawi", country: "Malaysia", types: ["beach", "countryside"], interests: ["relaxing", "family", "outdoors"] },
  { code: "PEN", name: "George Town", country: "Malaysia", types: ["culture", "city"], interests: ["food", "museums"] },
  { code: "BKI", name: "Kota Kinabalu", country: "Malaysia", types: ["nature", "beach", "countryside"], interests: ["outdoors", "relaxing", "family"] },
  { code: "DPS", name: "Bali", country: "Indonesia", types: ["beach", "culture", "countryside"], interests: ["relaxing", "outdoors", "food"] },
  { code: "HKT", name: "Phuket", country: "Thailand", types: ["beach", "nature"], interests: ["relaxing", "outdoors", "family"] },
  { code: "SIN", name: "Singapore", country: "Singapore", types: ["city"], interests: ["food", "shopping", "family", "museums"] },
  { code: "ICN", name: "Seoul", country: "South Korea", types: ["city", "culture"], interests: ["shopping", "food", "museums"] },
  { code: "TPE", name: "Taipei", country: "Taiwan", types: ["city", "culture", "nature"], interests: ["food", "outdoors", "shopping"] },
  { code: "KTM", name: "Kathmandu", country: "Nepal", types: ["nature", "culture", "countryside"], interests: ["outdoors", "museums", "food"] },
  { code: "IST", name: "Istanbul", country: "Türkiye", types: ["city", "culture"], interests: ["museums", "food", "shopping"] },
  { code: "SYD", name: "Sydney", country: "Australia", types: ["beach", "city"], interests: ["outdoors", "relaxing", "family", "museums"] },
];

const budgetLimit = { under500: 499, "500to1500": 1500, "1500to3000": 3000 };

function describeMatch(type, interest, fitsBudget) {
  if (type) return destinationTypes[type];
  if (interest) return activities[interest];
  return fitsBudget ? "Within your flight budget" : "";
}

export function candidatesFor(preferences, {searches=[],bookings=[],fares}={}) {
  const markedBudget=searches.find(item=>item.maxPrice<5000);
  const surveyLimit = Object.hasOwn(budgetLimit, preferences?.budget) ? budgetLimit[preferences.budget] : undefined;
  const limit=markedBudget?.maxPrice??surveyLimit;
  return destinationCatalog.flatMap(destination => {
    const { code, name, types, interests } = destination;
    const offer=fares?.[code];
    if(fares && !offer)return [];
    const fare=offer?.fare ?? recommendationFares[code];
    const typeMatches=types.filter(type=>preferences?.destinations?.includes(type));
    const interestMatches=interests.filter(interest=>preferences?.interests?.includes(interest));
    const searched=searches.reduce((sum,item,index)=>sum+(item.destination===code ? index<5?2:1 : 0),0);
    const booked=bookings.reduce((sum,item,index)=>sum+(item.destination===code ? index<4?2:1 : 0),0);
    const fitsBudget=limit!==undefined && fare<=limit && (!markedBudget || fare>=markedBudget.minPrice);
    const budgetScore=limit===undefined ? 0 : fitsBudget ? 7 : fare>limit ? -16 : 0;
    const reasonOptions={
      ...(booked?{booking:"Based on your confirmed trips"}:{}),
      ...(searched?{search:"Based on your recent searches"}:{}),
      ...(typeMatches.length||interestMatches.length?{survey:describeMatch(typeMatches[0],interestMatches[0],false)}:{}),
      ...(fitsBudget?{budget:"Within your flight budget"}:{}),
      general:"",
    };
    const {booking,search,survey,budget}=reasonOptions;
    return [{code,name,fare,types,interests,cabins:offer?.cabins||[],reasonOptions,
      score:8*typeMatches.length + 3*interestMatches.length + 6*Math.min(searched,8) + 12*Math.min(booked,8) + budgetScore,
      reason:booking||search||survey||budget||""}];
  }).sort((a,b)=>b.score-a.score);
}

export function recommendDestinations(preferences) {
  return candidatesFor(preferences).slice(0,3).map(({code,name,fare,reason})=>({code,name,fare,reason}));
}
