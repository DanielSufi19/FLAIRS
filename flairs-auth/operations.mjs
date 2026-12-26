import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { airports, carriers, defaultFilters, demoFlights, findDemoFlights } from "../src/flight-search/data.js";

const cabins = { Economy: 150, "Premium Economy": 24, Business: 30, First: 12 };
const tripDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0,max) : "";
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const compare = (a,b) => a.localeCompare(b, undefined, { numeric:true });

export function createOperations(db, { sessionAccount, isSameOrigin, readDetails, json, deriveKey, secureCookie = "" }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS operator_account (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('staff', 'manager')),
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS operation_schedule (
      number TEXT PRIMARY KEY,
      offer_json TEXT,
      travel_date TEXT
    );
    CREATE TABLE IF NOT EXISTS operation_inventory (
      number TEXT NOT NULL, day TEXT NOT NULL, origin TEXT NOT NULL, cabin TEXT NOT NULL,
      capacity INTEGER NOT NULL, blocked INTEGER NOT NULL,
      PRIMARY KEY (number, day, origin, cabin)
    );
  `);
  const getOperator = db.prepare("SELECT * FROM operator_account WHERE id = ?");
  const readSchedules = db.prepare("SELECT * FROM operation_schedule");
  const setSchedule = db.prepare(`INSERT INTO operation_schedule VALUES (?, ?, ?) ON CONFLICT(number)
    DO UPDATE SET offer_json = excluded.offer_json, travel_date = excluded.travel_date`);
  const readInventory = db.prepare("SELECT * FROM operation_inventory");
  const setInventory = db.prepare(`INSERT INTO operation_inventory VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(number,day,origin,cabin)
    DO UPDATE SET capacity=excluded.capacity, blocked=excluded.blocked`);
  const secret = randomBytes(32);
  const emptySalt = randomBytes(16).toString("hex");
  const sign = (data, hash) => createHmac("sha256",secret).update(data+"."+hash).digest("hex");

  function operatorSession(request) {
    const cookie=request.headers.cookie?.match(/(?:^|;\s*)flairs_operator=([a-z0-9._@%+-]+)~(\d+)~([a-f0-9]{64})(?:;|$)/);
    if(!cookie || Number(cookie[2])<=Date.now())return null;
    let id;
    try { id=decodeURIComponent(cookie[1]); } catch { return null; }
    const operator=getOperator.get(id);
    if(!operator || !timingSafeEqual(Buffer.from(cookie[3]),Buffer.from(sign(cookie[1]+"~"+cookie[2],operator.password_hash))))return null;
    return { id:operator.id, role:operator.role };
  }

  function schedules() {
    const list = new Map(demoFlights.map(item => [item.number,{ ...item, day:"" }]));
    for (const row of readSchedules.all()) {
      if(!row.offer_json)list.delete(row.number);
      else list.set(row.number,{...JSON.parse(row.offer_json),day:row.travel_date||""});
    }
    return [...list.values()].sort((a,b)=>compare(a.number,b.number));
  }

  function bookings() {
    return db.prepare("SELECT c.data, p.email FROM customer_state c JOIN passenger p ON p.id=c.passenger_id").all()
      .flatMap(row=>JSON.parse(row.data).bookings.map(booking=>({...booking, accountEmail:row.email})));
  }

  function legs(booking) {
    const { query, flight } = booking;
    const outward={ number:flight.number, day:query.depart, origin:query.from, cabin:flight.cabin };
    return query.trip==="return" && query.returnDate ?
      [outward,{...outward,day:query.returnDate,origin:query.to}] : [outward];
  }

  const inventoryKey = ({number,day,origin,cabin}) => [number,day,origin,cabin].join("|");
  function inventorySnapshot(records = bookings()) {
    const reserved = new Map();
    for(const booking of records){
      for(const leg of legs(booking)){
        const key=inventoryKey(leg);
        reserved.set(key,(reserved.get(key)||0)+booking.query.adults+booking.query.children);
      }
    }
    const overrides = new Map(readInventory.all().map(row=>[inventoryKey(row),row]));
    return leg=>{
      const key=inventoryKey(leg);
      const existing=overrides.get(key);
      const sold=reserved.get(key)||0;
      const capacity=existing?.capacity ?? cabins[leg.cabin];
      const blocked=existing?.blocked ?? 0;
      return {...leg,capacity,blocked,sold,available:Math.max(capacity-sold-blocked,0)};
    };
  }

  function openingFlights(query, filter) {
    const rows=schedules().filter(item=>{
      if(!item.day)return true;
      if(item.from===query.from && item.to===query.to) return query.trip==="one-way" && item.day===query.depart;
      return false;
    });
    return findDemoFlights(query,filter,rows);
  }

  function availableFlights(query, filter) {
    const snapshot=inventorySnapshot();
    const passengers=query.adults+query.children;
    return openingFlights(query,filter).filter(flight=>{
      const usage=new Map();
      return legs({query,flight}).every(leg=>{
        const key=inventoryKey(leg);
        const demand=(usage.get(key)||0)+passengers;
        usage.set(key,demand);
        return snapshot(leg).available>=demand;
      });
    });
  }

  function recommendationOffers(day) {
    const now = today();
    const fallbackDay = new Date(Date.parse(now) + 7*86400000).toISOString().slice(0,10);
    const date = tripDate(day) && day >= now ? day : fallbackDay;
    const seats = inventorySnapshot();
    const offers = {};
    for(const item of schedules()) {
      const destination = item.from==="KUL" ? item.to : !item.day && item.to==="KUL" ? item.from : null;
      if(!destination || item.day && item.day!==date ||
        !seats({number:item.number,day:date,origin:"KUL",cabin:item.cabin}).available) continue;
      const previous=offers[destination];
      offers[destination]={
        fare:Math.min(item.price,previous?.fare??Infinity),
        cabins:[...new Set([...(previous?.cabins||[]),item.cabin])].sort(),
      };
    }
    return offers;
  }

  function finalizeBooking(check, save) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result=check() ? save() : null;
      db.exec("COMMIT");
      return result;
    } catch(error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function queryInput(value) {
    return value && Object.hasOwn(airports,value.from) && Object.hasOwn(airports,value.to) && value.from!==value.to &&
      tripDate(value.depart) && value.depart>=today() && ["return","one-way"].includes(value.trip) &&
      (value.trip==="one-way" || tripDate(value.returnDate) && value.returnDate>=value.depart) &&
      integer(value.adults,1,9) && integer(value.children,0,9);
  }

  function filtersInput(value) {
    const filters={...defaultFilters,...value};
    for(const key of ["carriers","stopover","countries"]){
      if(!Array.isArray(filters[key]) || filters[key].length>30 || filters[key].some(item=>typeof item!=="string"))return null;
    }
    if(!["Economy","Premium Economy","Economy/Premium Economy","Business","First","Business/First"].includes(filters.cabin))return null;
    return filters;
  }

  async function handler(request,response,path,logSearch) {
    const fail=(message,status=400)=>json(response,status,{message});
    if(request.method==="POST" && !isSameOrigin(request))return fail("Open FLAIRS directly to continue.",403);
    if(path==="/api/flights/search" && request.method==="POST"){
      const id=sessionAccount(request);
      if(!id)return fail("Please log in again.",401);
      const input=await readDetails(request);
      const filters=filtersInput(input?.filters);
      if(!queryInput(input?.query) || !filters || !integer(filters.minPrice,1,5000) ||
        !integer(filters.maxPrice,filters.minPrice,5000))return fail("Check your travel dates and search options.");
      const flights=availableFlights(input.query,filters);
      if (input.logSearch !== false) logSearch(id,input.query,filters);
      return json(response,200,{flights});
    }
    if(path==="/api/operator/login" && request.method==="POST"){
      const data=await readDetails(request);
      const id=clean(data?.id,60).toLowerCase();
      const password=data?.password;
      if(typeof password!=="string" || !password || password.length>128)return fail("Enter your admin ID and password.",401);
      const operator=getOperator.get(id);
      const key=await deriveKey(password,operator?.salt??emptySalt,64);
      if(!operator || !timingSafeEqual(key,Buffer.from(operator.password_hash,"hex")))
        return fail("The admin ID or password is incorrect.",401);
      const dataPart=encodeURIComponent(operator.id)+"~"+(Date.now()+3600000);
      return json(response,200,{role:operator.role},{"Set-Cookie":"flairs_operator="+dataPart+"~"+sign(dataPart,operator.password_hash)+
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600"+secureCookie});
    }
    const operator=operatorSession(request);
    if(!operator)return fail("Please log in as staff or manager.",401);
    if(path==="/api/operator/logout" && request.method==="POST")
      return json(response,200,{ok:true},{"Set-Cookie":"flairs_operator=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"});
    if(path==="/api/operator" && request.method==="GET")return json(response,200,operator);

    if(path.startsWith("/api/operator/manager/")){
      if(operator.role!=="manager")return fail("Manager access is required.",403);
      if(path==="/api/operator/manager/analytics" && request.method==="GET")
        return json(response,200,analytics(bookings(),inventorySnapshot(),db));
      return fail("Page not found.",404);
    }
    if(operator.role!=="staff")return fail("Staff access is required.",403);
    const address=new URL(request.url,"http://localhost");
    if(path==="/api/operator/staff/schedules" && request.method==="GET")return json(response,200,{flights:schedules()});
    if(path==="/api/operator/staff/bookings" && request.method==="GET"){
      const q=clean(address.searchParams.get("q"),100).toLowerCase();
      const matches=bookings().filter(item=>!q || [item.reference,item.contact,item.accountEmail,...item.names]
        .some(value=>value.toLowerCase().includes(q))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
      return json(response,200,{bookings:matches.slice(0,100)});
    }
    if(path==="/api/operator/staff/inventory" && request.method==="GET"){
      const day=address.searchParams.get("day");
      if(!tripDate(day))return fail("Choose a valid inventory date.");
      const snapshot=inventorySnapshot();
      return json(response,200,{flights:schedules().filter(item=>!item.day||item.day===day).map(item=>({...item,
        inventory:(item.day?[item.from]:[item.from,item.to]).flatMap(origin=>Object.keys(cabins).map(cabin=>snapshot({number:item.number,day,origin,cabin})))}))});
    }
    if(request.method!=="POST")return fail("Page not found.",404);
    const data=await readDetails(request);
    if(!data)return fail("Check the information and try again.");
    if(path==="/api/operator/staff/schedules"){
      const prior=clean(data.previous,20);
      const original=schedules().find(item=>item.number===prior);
      const confirmed=bookings().filter(item=>item.flight.number===prior&&(item.query.returnDate||item.query.depart)>=today());
      if(data.remove){
        if(!original)return fail("This flight could not be found.",404);
        if(confirmed.length)return fail("This flight has confirmed bookings and cannot be removed.",409);
        setSchedule.run(prior,null,null);
        return json(response,200,{ok:true});
      }
      const number=clean(data.number,20).toUpperCase();
      const { from,to,departure,arrival,price,carrier,cabin,day }=data;
      if(!/^[A-Z0-9]{2,3} [0-9]{1,5}[A-Z]?$/.test(number) || !Object.hasOwn(airports,from) || !Object.hasOwn(airports,to) ||
        from===to || !integer(departure,0,1439) || !integer(arrival,0,1439) || !integer(price,1,5000) ||
        !carriers.includes(carrier) || !Object.hasOwn(cabins,cabin) || (day!=="" && (!tripDate(day)||day<today())))
        return fail("Check the flight number, route, times, fare and date.");
      if(prior && !original)return fail("This flight could not be found.",404);
      if(prior && prior!==number)return fail("Keep the existing flight number when editing a schedule.");
      if(!prior && schedules().some(item=>item.number===number))return fail("That flight number already exists.",409);
      if(confirmed.length && [from,to,day,departure,arrival,cabin,carrier].some((value,index)=>
        value!==[original.from,original.to,original.day,original.departure,original.arrival,original.cabin,original.carrier][index]))
        return fail("Only the fare can be changed for a flight with confirmed bookings.",409);
      const duration=(arrival-departure+1440)%1440;
      if(!duration)return fail("Departure and arrival must be different.");
      const offer={number,from,to,departure,arrival,price,carrier,cabin,
        duration: original && original.departure===departure && original.arrival===arrival ? original.duration : duration,
        returnDeparture: originallyTimed(original,departure,arrival) ? original.returnDeparture : (departure+180)%1440,
        returnArrival: originallyTimed(original,departure,arrival) ? original.returnArrival : (arrival+180)%1440,
        plane:original?.plane||"Mid size Aircrafts", stops:original?.stops||0, layovers:original?.layovers||[],
        baggage:original?.baggage??true};
      setSchedule.run(number,JSON.stringify(offer),day||null);
      return json(response,200,{ok:true});
    }
    if(path==="/api/operator/staff/inventory"){
      const {number,day,origin,cabin,capacity,available}=data;
      const item=schedules().find(row=>row.number===number);
      if(!item || !tripDate(day) || day<today() || item.day && (item.day!==day || origin!==item.from) ||
        ![item.from,item.to].includes(origin) || !Object.hasOwn(cabins,cabin) ||
        !integer(capacity,0,900) || !integer(available,0,capacity))return fail("Check the selected flight, date and seat counts.");
      const sold=inventorySnapshot()({number,day,origin,cabin}).sold;
      if(available+sold>capacity)return fail("Available seats plus confirmed seats cannot exceed capacity.");
      setInventory.run(number,day,origin,cabin,capacity,capacity-sold-available);
      return json(response,200,{ok:true});
    }
    return fail("Page not found.",404);
  }

  return { handler, operatorSession, availableFlights, finalizeBooking, recommendationOffers };
}

function originallyTimed(original,departure,arrival) {
  return original && original.departure===departure && original.arrival===arrival;
}

function analytics(bookings,snapshot,db) {
  const today=new Date();
  const periods={weekly:7,monthly:30,yearly:365};
  const summary=Object.fromEntries(Object.entries(periods).map(([key,days])=>{
    const cutoff=new Date(today.getTime()-days*86400000).toISOString();
    const rows=bookings.filter(item=>item.createdAt>=cutoff);
    const inventory=new Map();
    const cabinSales={};
    for(const item of rows){
      cabinSales[item.flight.cabin]=(cabinSales[item.flight.cabin]||0)+item.query.adults+item.query.children;
      const {query,flight}=item;
      for(const [day,origin] of [[query.depart,query.from],...(query.returnDate?[[query.returnDate,query.to]]:[])]){
        const key=[flight.number,day,origin,flight.cabin].join("|");
        const row=snapshot({number:flight.number,day,origin,cabin:flight.cabin});
        const entry=inventory.get(key)||{capacity:row.capacity,sold:0};
        entry.sold+=query.adults+query.children;
        inventory.set(key,entry);
      }
    }
    const capacity=[...inventory.values()].reduce((sum,row)=>sum+row.capacity,0);
    const seats=[...inventory.values()].reduce((sum,row)=>sum+row.sold,0);
    return [key,{revenue:Math.round(rows.reduce((sum,item)=>sum+item.total,0)*100)/100,bookings:rows.length,
      occupancy:capacity?Math.round(100*seats/capacity):0,cabinSales}];
  }));
  const destinationTypes={},budgets={},departureTimes={};
  for(const row of db.prepare("SELECT answers_json FROM passenger_travel_preferences WHERE answers_json IS NOT NULL").all()){
    const data=JSON.parse(row.answers_json);
    for(const type of data.destinations)destinationTypes[type]=(destinationTypes[type]||0)+1;
    budgets[data.budget]=(budgets[data.budget]||0)+1;
  }
  for(const item of bookings){
    const hour=item.flight.departure/60;
    const label=hour<6?"Night":hour<12?"Morning":hour<18?"Afternoon":"Evening";
    departureTimes[label]=(departureTimes[label]||0)+1;
  }
  return {summary,destinationTypes,budgets,departureTimes};
}
