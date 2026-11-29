import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { airports, clock } from "../flight-search/data.js";
import { Empty, Field, Panel, Primary, Row, Screen, money, offerKey, showDate } from "./shared.jsx";

export function FlightCard({ query, flight, children }) {
  return <Panel className="customer-flight">
    <div className="customer-flight-leg"><strong>{clock(flight.departure)} <i>✈</i> {clock(flight.arrival)}</strong>
      <small>{query.from} – {query.to} · {flight.carrier}</small></div>
    {query.trip === "return" && <div className="customer-flight-leg">
      <strong>{clock(flight.returnDeparture)} <i>✈</i> {clock(flight.returnArrival)}</strong>
      <small>{query.to} – {query.from} · {flight.carrier}</small>
    </div>}
    <div className="customer-fare"><small>{flight.stops ? flight.stops + (flight.stops === 1 ? " stop" : " stops") : "Direct flight"} · {flight.cabin}</small>
      <b>{money(flight.price * (query.trip === "return" ? 2 : 1))}</b></div>
    {children}
  </Panel>;
}

export function Results({ search, choose }) {
  const [sort,setSort] = useState("Best");
  if (!search) return <Screen title="Flight search results" back="/home"><Empty to="/home" label="Search flights">Start a flight search to see your results.</Empty></Screen>;
  const {query, flights} = search;
  let shown = flights;
  if (sort === "Cheapest") shown = [...flights].sort((a,b)=>a.price-b.price);
  if (sort === "Fastest") shown = [...flights].sort((a,b)=>a.duration-b.duration);
  if (sort === "Nonstop") shown = flights.filter(flight=>flight.stops===0);
  return <Screen title={query.from+" – "+query.to} back="/home" action={<Link to="/home/filters" state={{returnToResults:true}}>Filter</Link>}>
    <Panel>
      <h2>{airports[query.from][0]} → {airports[query.to][0]}</h2>
      <p>{showDate(query.depart)}{query.trip==="return" && (" – "+showDate(query.returnDate))}</p>
      <p className="customer-muted">{query.adults + query.children + (query.infants || 0)} travelers · Sample fares per paying traveler</p>
    </Panel>
    <div className="customer-chips" aria-label="Sort flights">
      {["Best","Cheapest","Fastest","Nonstop"].map(option=><button type="button" key={option} aria-pressed={option===sort}
        onClick={()=>setSort(option)}>{option}</button>)}
    </div>
    {!shown.length && <Empty to="/home" label="Change search">No sample flights match your search.</Empty>}
    {shown.map(flight=><FlightCard query={query} flight={flight} key={flight.number}>
      <Primary onClick={()=>choose(query,flight)}>View flight</Primary>
    </FlightCard>)}
  </Screen>;
}

const steps = {
  "flight": ["Flight details","/customer/results"], "booking": ["Booking details","/customer/flight"],
  "booking-passengers": ["Passengers","/customer/booking"], "overview": ["Flight overview","/customer/booking-passengers"],
  "payment": ["Flight payment","/customer/overview"],
};

export function Checkout({ page, draft, setDraft, state, change, setIssue }) {
  const navigate = useNavigate();
  const [busy,setBusy] = useState(false);
  if (!draft) return <Screen title={steps[page][0]} back="/customer/results"><Empty to="/home" label="Search flights">Choose a flight before starting a booking.</Empty></Screen>;
  const { query, flight, names, contact, insurance, checkedBags, method } = draft;
  const count = query.adults + query.children + (query.infants || 0);
  const paying = query.adults + query.children;
  const luggage = Math.min(checkedBags, paying);
  const key = offerKey(query,flight);
  const fare = flight.price * paying * (query.trip==="return" ? 2 : 1);
  const extras = (insurance==="plus" ? 33.6 : insurance==="basic" ? 15.45 : 0) * paying + luggage * 28.99;
  const saved = state.saved.some(item=>item.key===key);
  const update = values => setDraft({ ...draft, ...values });
  async function pay(event) {
    event.preventDefault();
    setBusy(true);
    const result = await change("/book", { key: draft.requestId, query, number: flight.number, names, contact, insurance, checkedBags, method, quote: Math.round((fare + extras) * 100) / 100 });
    if (result?.reference) { setDraft(null); navigate("/customer/confirmation/"+result.reference, { replace: true }); }
    setBusy(false);
  }

  return <Screen title={steps[page][0]} back={steps[page][1]}>
    <FlightCard query={query} flight={flight}/>
    {page==="flight" && <>
      <Panel title="Your itinerary"><Row label={airports[query.from][1]} detail={showDate(query.depart)} />
        <Row label={airports[query.to][1]} detail={query.trip==="return" ? "Return "+showDate(query.returnDate) : "One way"} />
        <Row label="Cabin baggage" detail={flight.baggage ? "Checked baggage included in sample fare" : "Checked baggage available as an add-on"} />
      </Panel>
      <div className="customer-actions"><Primary to="/customer/booking">Continue to booking</Primary>
        <button type="button" className="customer-secondary" onClick={()=>change("/saved",{ key, remove:saved, query, number:flight.number })}>{saved?"Remove saved flight":"Save flight"}</button></div>
    </>}
    {page==="booking" && <form onSubmit={event=>{event.preventDefault();navigate("/customer/booking-passengers")}}>
      <Panel title="Contact details"><Field label="Contact email" type="email" required value={contact} onChange={e=>update({contact:e.target.value})} /></Panel>
      <Panel title="Travel extras">
        <label className="customer-field">Travel insurance<select value={insurance} onChange={e=>update({insurance:e.target.value})}>
          <option value="none">No insurance</option><option value="basic">Travel Basic · RM 15.45</option><option value="plus">Travel Plus · RM 33.60</option></select></label>
        <Field label="Additional checked bags · RM 28.99 each" type="number" min="0" max={paying} required value={checkedBags}
          onChange={e=>update({checkedBags:Number(e.target.value)})} />
      </Panel><div className="customer-actions"><Primary>Continue to passengers</Primary></div>
    </form>}
    {page==="booking-passengers" && <form onSubmit={e=>{e.preventDefault(); if(names.some(name=>!name.trim())){setIssue("Enter a name for every traveler.");return;} navigate("/customer/overview")}}>
      <Panel title="Passenger details">
        {Array.from({length:count},(_,index)=><div className="customer-traveler" key={index}>
          <Field label={"Passenger "+(index+1)+" full name"} required maxLength="100" value={names[index]||""}
            onChange={e=>update({names:names.map((name,i)=>i===index?e.target.value:name)})}/>
          {state.passengers.length>0 && <select aria-label={"Use saved passenger "+(index+1)} value="" onChange={e=>{
            const person=state.passengers.find(item=>item.id===e.target.value);
            if(person)update({names:names.map((name,i)=>i===index?[person.first,person.middle,person.last].filter(Boolean).join(" "):name)});
          }}><option value="">Use a saved passenger</option>{state.passengers.map(person=><option key={person.id} value={person.id}>{person.first} {person.last}</option>)}</select>}
        </div>)}
        <Link to="/customer/add-passenger?booking=1">Add a saved passenger</Link>
      </Panel><div className="customer-actions"><Primary>Review flight</Primary></div>
    </form>}
    {(page==="overview"||page==="payment") && <>
      <Panel title="Booking summary">
        <Row label="Travelers" detail={names.filter(Boolean).join(", ")}/>
        <Row label="Contact" detail={contact}/>
        <Row label="Flight fare" detail={money(fare)}/><Row label="Extras" detail={money(extras)}/><Row label="Total" detail={money(fare+extras)}/>
      </Panel>
      {page==="overview" ? <div className="customer-actions"><Primary to="/customer/payment">Continue to payment</Primary></div> :
        <form onSubmit={pay}>
          <Panel title="Payment method">
            <p className="customer-muted">Demo payment only. Use a test method without entering card or bank details.</p>
            {["Demo card","Demo wallet"].map(item=><label className="customer-option" key={item}>
              <span>{item}</span><input type="radio" name="payment" checked={method===item} onChange={()=>update({method:item})} /></label>)}
          </Panel>
          <div className="customer-actions"><Primary disabled={busy}>{busy?"Confirming…":"Confirm demo payment"}</Primary></div>
        </form>}
    </>}
  </Screen>;
}

export function initialDraft(query, flight, email) {
  // Local Wi-Fi uses HTTP, where randomUUID is unavailable.
  const random = crypto.getRandomValues(new Uint8Array(16));
  const requestId = Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");
  return { query, flight, names: Array(query.adults+query.children+(query.infants||0)).fill(""), contact: email,
    requestId, method: "Demo card", insurance: "none", checkedBags: query.bags || 0 };
}

export const checkoutPages = Object.keys(steps);
