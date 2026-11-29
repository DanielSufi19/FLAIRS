import { createHash } from "node:crypto";
import { candidatesFor } from "../src/flight-search/recommendations.mjs";

const limit = 3;
const cacheDuration = 15 * 60 * 1000;
const model = process.env.OPENAI_RECOMMENDATION_MODEL?.trim() || "gpt-4.1-mini";

export function createRecommendations(db, operations, { apiKey = process.env.OPENAI_API_KEY?.trim(), request = fetch } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS passenger_flight_search (
      id INTEGER PRIMARY KEY,
      passenger_id INTEGER NOT NULL REFERENCES passenger(id) ON DELETE CASCADE,
      destination TEXT NOT NULL, cabin TEXT NOT NULL, min_price INTEGER NOT NULL, max_price INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS passenger_flight_search_recent ON passenger_flight_search(passenger_id, id DESC);
  `);
  const add = db.prepare("INSERT INTO passenger_flight_search (passenger_id,destination,cabin,min_price,max_price) VALUES (?,?,?,?,?)");
  const trim = db.prepare(`DELETE FROM passenger_flight_search WHERE passenger_id=? AND id IN (
    SELECT id FROM passenger_flight_search WHERE passenger_id=? ORDER BY id DESC LIMIT -1 OFFSET 40)`);
  const history = db.prepare(`SELECT destination,cabin,min_price,max_price FROM passenger_flight_search
    WHERE passenger_id=? ORDER BY id DESC LIMIT 20`);
  const customer = db.prepare("SELECT data FROM customer_state WHERE passenger_id=?");
  const survey = db.prepare("SELECT answers_json FROM passenger_travel_preferences WHERE passenger_id=?");
  const cache = new Map();
  let retryAfter = 0;

  function logSearch(id, query, filters) {
    add.run(id, query.to, filters.cabin, filters.minPrice, filters.maxPrice);
    trim.run(id,id);
  }

  async function get(id, day) {
    const saved = survey.get(id)?.answers_json;
    const profile = {
      survey: saved ? JSON.parse(saved) : null,
      searches: history.all(id).map(({destination,cabin,min_price,max_price})=>({destination,cabin,minPrice:min_price,maxPrice:max_price})),
      bookings: JSON.parse(customer.get(id)?.data || "{}").bookings?.slice(0,12)
        .map(({query,flight})=>({destination:query.to,cabin:flight.cabin,fare:flight.price})) || [],
    };
    const candidates = candidatesFor(profile.survey, { ...profile, fares: operations.recommendationOffers(day) });
    const fallback = { destinations: candidates.slice(0,limit).map(card), source:"local" };
    if(!apiKey || !candidates.length || !profile.survey && !profile.searches.length && !profile.bookings.length) return fallback;

    const input = {
      survey:profile.survey, recentSearches:profile.searches, confirmedBookings:profile.bookings,
      candidates:candidates.map(({code,name,fare,types,interests,cabins,reasonOptions})=>
        ({code,name,fare,types,interests,cabins,eligibleReasons:Object.keys(reasonOptions)})),
    };
    const key = id + ":" + createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const previous = cache.get(key);
    if(previous && previous.expiry > Date.now()) {
      const cached = await previous.result;
      return cached || fallback;
    }
    if(Date.now()<retryAfter)return fallback;

    const result = rankWithOpenAI(request,apiKey,model,input).then(rank=>{
      const valid = validateRank(rank,candidates);
      if(!valid){retryAfter=Date.now()+30000;return null;}
      return {destinations:valid,source:"openai"};
    }).catch(error=>{
      retryAfter=Date.now()+30000;
      console.warn("OpenAI ranking unavailable ("+(error.code||error.name||"error")+"). Using local recommendations.");
      return null;
    });
    cache.set(key,{expiry:Date.now()+cacheDuration,result});
    if(cache.size>200)cache.delete(cache.keys().next().value);
    const ranked = await result;
    if(!ranked)cache.delete(key);
    return ranked || fallback;
  }

  return { get, logSearch };
}

function card({code,name,fare,reason}) { return {code,name,fare,reason}; }

function validateRank(rank,candidates) {
  const count=Math.min(limit,candidates.length);
  if(!Array.isArray(rank)||rank.length!==count||new Set(rank.map(item=>item?.code)).size!==count)return null;
  const ranked=[];
  for(const entry of rank){
    const match=candidates.find(candidate=>candidate.code===entry?.code);
    if(!match||!Object.hasOwn(match.reasonOptions,entry.reason))return null;
    ranked.push({...card(match),reason:match.reasonOptions[entry.reason]});
  }
  return ranked;
}

async function rankWithOpenAI(request,apiKey,configuredModel,input) {
  const codes=input.candidates.map(candidate=>candidate.code);
  const response=await request("https://api.openai.com/v1/responses",{
    method:"POST",
    headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"},
    signal:AbortSignal.timeout(2200),
    body:JSON.stringify({
      model:configuredModel,store:false,max_output_tokens:320,
      instructions:"Rank the supplied FLAIRS destinations for this passenger. Use only supplied candidates. " +
        "Confirmed bookings are stronger evidence than searches; both lists are newest first. Balance these with survey interests and any budget cap. " +
        "The fares are per person and one way. Choose a reason only from that candidate's eligibleReasons. " +
        "Return exactly "+Math.min(limit,codes.length)+" distinct codes in best-first order.",
      input:JSON.stringify(input),
      text:{format:{type:"json_schema",name:"flairs_destination_rank",strict:true,schema:{
        type:"object",additionalProperties:false,required:["ranked"],properties:{
          ranked:{type:"array",items:{type:"object",additionalProperties:false,required:["code","reason"],
            properties:{code:{type:"string",enum:codes},reason:{type:"string",enum:["booking","search","survey","budget","general"]}}}},
        },
      }}},
    }),
  });
  if(!response.ok){const error=new Error("OpenAI request failed");error.code="HTTP "+response.status;throw error;}
  const result = await response.json();
  const text = result.output?.filter(item=>item.type==="message").flatMap(item=>item.content||[])
    .find(item=>item.type==="output_text")?.text;
  return text ? JSON.parse(text).ranked : null;
}
