import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { airports, clock, defaultFilters } from "../flight-search/data.js";
import { Empty, Field, Panel, Primary, Row, Screen, money, offerKey, passengerName, showDate } from "./shared.jsx";

import { activeFilters, searchFlights } from "../flight-search/search-results.js";
import { bagFee, budgetLimits, itinerarySignature, priceBreakdown, rankFlights } from "./flight-planning.mjs";
import { BagsField, CreateShortlist, flightReason, PlanningOptions } from "./FlightPlanning.jsx";

function ticketFare(query, flight) {
  return flight.price * (query.trip === "return" ? 2 : 1);
}

export function FlightCard({ query, flight, bookingTotal, children }) {
  return <Panel className="customer-flight">
    <div className="customer-flight-leg"><strong>{clock(flight.departure)} <i>✈</i> {clock(flight.arrival)}</strong>
      <small>{query.from} – {query.to} · {flight.carrier}</small></div>
    {query.trip === "return" && <div className="customer-flight-leg">
      <strong>{clock(flight.returnDeparture)} <i>✈</i> {clock(flight.returnArrival)}</strong>
      <small>{query.to} – {query.from} · {flight.carrier}</small>
    </div>}
    <div className="customer-fare"><small>{flight.stops ? flight.stops + (flight.stops === 1 ? " stop" : " stops") : "Direct flight"} · {flight.cabin}</small>
      <div className="customer-fare-amount">
      <b>{money(bookingTotal ?? ticketFare(query, flight))}</b>
      {bookingTotal === undefined ? <small>Per paying traveler</small> : <>
        <small>Total for your party</small>
        <small>{money(ticketFare(query, flight))} per paying traveler</small>
      </>}
    </div></div>
    {children}
  </Panel>;
}

function ComparePrice({ query, ranked, choose, back, plan, setPlan, budget, bags, setBags }) {
  const flights = ranked.map(item => item.flight);
  const lead = flights[0];
  const travelers = query.adults + query.children;
  const timeRange = (departure, arrival) => clock(departure) + " – " + clock(arrival);
  const rows = [
    ["Fare per paying traveler", flight => money(ticketFare(query, flight))],
    ["Flight fare for " + travelers, flight => money(priceBreakdown(query, flight, bags).fare)],
    ["Additional checked bags", flight => money(priceBreakdown(query, flight, bags).luggage)],
    ["Total for all travelers", flight => money(priceBreakdown(query, flight, bags).total)],
    ["Why this flight?", flight => flightReason(ranked.find(item => item.flight === flight), ranked, plan, budget)],
    ["Airline", flight => flight.carrier],
    [query.from + " → " + query.to + " · " + showDate(query.depart),
      flight => timeRange(flight.departure, flight.arrival)],
    ...(query.trip === "return" ? [[query.to + " → " + query.from + " · " + showDate(query.returnDate),
      flight => timeRange(flight.returnDeparture, flight.returnArrival)]] : []),
    ["Outbound duration", flight => {
      const hours = Math.floor(flight.duration / 60);
      const minutes = flight.duration % 60;
      return hours ? hours + "h " + minutes + "m" : minutes + "m";
    }],
    ["Stops", flight => flight.stops || "Nonstop"],
    ["Cabin", flight => flight.cabin],
    ["Checked baggage", flight => flight.baggage ? "Included" : "Available as an add-on"],
  ];


  return <Screen title="Compare Price" back={back}>
    <p className="customer-muted">Sample totals include selected bags. This demo has no seat-selection fee. Optional insurance is available at checkout. Scroll across to see all selected tickets.</p>
    <PlanningOptions query={query} plan={plan} setPlan={setPlan} budget={budget} />
    <Panel><BagsField query={query} value={bags} onChange={setBags} /></Panel>
    <div className="customer-comparison-scroll" role="region" aria-label="Selected tickets" tabIndex={0}>
      <table className="customer-comparison" aria-label="Price and flight details">
        <thead><tr>
          <th scope="col">Details</th>
          {flights.map(flight => <th scope="col" key={flight.number}>
            {flight.number}
            {flight === lead && <small>Top match</small>}
          </th>)}
        </tr></thead>
        <tbody>
          {rows.map(([label, value]) => <tr key={label}>
            <th scope="row">{label}</th>
            {flights.map(flight => <td key={flight.number}>{value(flight)}</td>)}
          </tr>)}
          <tr>
            <th scope="row">Booking</th>
            {flights.map(flight => <td key={flight.number}><Primary onClick={() => choose({ ...query, bags }, flight)}>
              View flight
            </Primary></td>)}
          </tr>
        </tbody>
      </table>
    </div>
    <CreateShortlist query={{ ...query, bags }} flights={flights} />
  </Screen>;
}

export function Results({ search, choose, travelBudget }) {
  const navigate = useNavigate();
  const [updating, setUpdating] = useState(false);
  const [filterError, setFilterError] = useState("");
  const [sort,setSort] = useState("Best");
  const [selected, setSelected] = useState([]);
  const [comparing, setComparing] = useState(false);
  const [plan, setPlan] = useState({ priority: "fit", event: "", buffer: 2 });
  const [bags, setBags] = useState(search?.query.bags || 0);
  if (!search) return <Screen title="Flight search results" back="/home"><Empty to="/home" label="Search flights">Start a flight search to see your results.</Empty></Screen>;
  const {query, flights} = search;
  const filters = { ...defaultFilters, ...search.filters };
  const chips = activeFilters(filters, query.trip);

  async function applyFilters(next) {
    if (updating) return;
    setUpdating(true);
    setFilterError("");
    try {
      const result = await searchFlights(query, next, { logSearch: false });
      navigate("/customer/results", { replace: true, state: { search: result } });
    } catch (error) {
      setFilterError(error.message);
    } finally {
      setUpdating(false);
    }
  }

  const removeFilter = chip => applyFilters({ ...filters, ...chip.reset });
  const filterLink = { pathname: "/home/filters" };
  const filterState = { returnToResults: true };

  const budget = budgetLimits[travelBudget];
  const deadline = plan.event ? Date.parse(plan.event + "Z") - Math.min(72, Math.max(0, Number(plan.buffer))) * 3600000 : NaN;
  const options = { priority: plan.priority, deadline, budget, bags };
  const ranked = rankFlights(query, flights, { ...options, priority: sort === "Cheapest" ? "price" : plan.priority });
  const selectedFlights = flights.filter(flight => selected.includes(flight.number));
  const selectedRanked = rankFlights(query, selectedFlights, options);
  const canCompare = flights.length >= 2;
  if (comparing && selectedFlights.length >= 2) {
    return <ComparePrice query={query} ranked={selectedRanked} choose={choose} back={() => setComparing(false)}
      plan={plan} setPlan={setPlan} budget={budget} bags={bags} setBags={setBags} />;
  }
  let shown = ranked;
  if (sort === "Fastest") shown = [...ranked].sort((a, b) => Number(b.meetsDeadline) - Number(a.meetsDeadline) ||
    a.flight.duration - b.flight.duration);
  if (sort === "Nonstop") shown = ranked.filter(item => item.flight.stops === 0);
  return <Screen title={query.from+" – "+query.to} back="/home" action={<Link to={filterLink} state={filterState}>Filter</Link>}>
    <Panel>
      <h2>{airports[query.from][0]} → {airports[query.to][0]}</h2>
      <p>{showDate(query.depart)}{query.trip==="return" && (" – "+showDate(query.returnDate))}</p>
      <p className="customer-muted">{query.adults + query.children + (query.infants || 0)} travelers · Sample fares in MYR</p>
    </Panel>
    {chips.length > 0 && <section className="customer-panel customer-active-filters" aria-labelledby="active-filters-title">
      <div className="customer-active-filters-heading">
        <h2 id="active-filters-title">Active filters</h2>
        <button type="button" className="customer-filter-reset" disabled={updating}
          onClick={() => applyFilters(defaultFilters)}>Reset filters</button>
      </div>
      <div className="customer-chips customer-filter-chips">
        {chips.map(chip => <button key={chip.label} type="button" disabled={updating}
          aria-label={"Remove filter: " + chip.label} onClick={() => removeFilter(chip)}>
          {chip.label} <span aria-hidden="true">&times;</span>
        </button>)}
      </div>
    </section>}
    {updating && <p className="customer-muted" role="status">Updating flights...</p>}
    {filterError && <p role="alert">{filterError}</p>}
    {flights.length === 0 ? <Panel title="No flights found" className="customer-no-results">
      {chips.length ? <>
        <p className="customer-muted">Try relaxing one filter while keeping the rest of your search.</p>
        <div className="customer-chips customer-filter-chips">
          {chips.slice(0, 3).map(chip => <button key={chip.label} type="button" disabled={updating}
            onClick={() => removeFilter(chip)}>{chip.suggestion}</button>)}
        </div>
      </> : <p className="customer-muted">Try another date, a different cabin class, or search for a smaller party.</p>}
      <Link to={filterLink} state={filterState}>Edit filters</Link>
      <Primary to="/home">Change dates or route</Primary>
    </Panel> : <>
    <PlanningOptions query={query} plan={plan} budget={budget}
      setPlan={update => { setPlan(update); setSort("Best"); }} />
    {plan.event && ranked.length > 0 && ranked.every(item => !item.meetsDeadline) &&
      <p className="customer-muted" role="status">No flights in these results meet your landing deadline.</p>}
    <div className="customer-chips customer-results-sort" role="group" aria-label="Sort and narrow flight results">
      {["Best","Cheapest","Fastest","Nonstop"].map(option=><button type="button" key={option} aria-pressed={option===sort}
        onClick={()=>setSort(option)}>{option}</button>)}
    </div>
    {canCompare && <Panel title="Compare Price">
      <p className="customer-muted">Select at least two tickets. Your selections stay selected when you change the sort.</p>
      <p className="customer-muted" role="status">{selectedFlights.length} selected</p>
      <Primary disabled={selectedFlights.length < 2} onClick={() => setComparing(true)}>Compare Price</Primary>
      {selectedFlights.length > 0 && <button type="button" className="customer-secondary" onClick={() => setSelected([])}>
        Clear selection
      </button>}
    </Panel>}
    {!shown.length && <Panel title="No nonstop flights">
      <p className="customer-muted">There are flights with a stop for this search.</p>
      <Primary onClick={() => setSort("Best")}>Show all matching flights</Primary>
    </Panel>}
    {shown.map(item => {
      const { flight } = item;
      return <FlightCard query={query} flight={flight} bookingTotal={item.cost} key={flight.number}>
      <p className="customer-flight-reason"><strong>Why this flight?</strong> {flightReason(item, ranked,
        { ...plan, priority: sort === "Best" ? plan.priority : sort === "Cheapest" ? "price" : sort }, budget)}</p>
      {canCompare && <label className="customer-compare-choice">
        <input type="checkbox" checked={selected.includes(flight.number)}
          aria-label={"Select " + flight.number + " for comparison"}
          onChange={event => {
            const checked = event.target.checked;
            setSelected(previous => checked ? [...previous, flight.number] : previous.filter(number => number !== flight.number));
          }} />
        Select for comparison
      </label>}
      <Primary onClick={()=>choose({ ...query, bags },flight)}>View flight</Primary>
    </FlightCard>; })}
    </>}
  </Screen>;
}

const steps = {
  "flight": ["Flight details","/customer/results"], "booking": ["Booking details","/customer/flight"],
  "booking-passengers": ["Passengers","/customer/booking"], "overview": ["Flight overview","/customer/booking-passengers"],
  "payment": ["Flight payment","/customer/overview"],
};

function PassengerName({ number, name, passengers, onChange }) {
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const input = useRef(null);
  const prefix = name.trim().toLowerCase();
  const matches = suggestionsOpen ? passengers.flatMap(person => {
    const fullName = passengerName(person);
    const searchableName = fullName.toLowerCase();
    const matchesPrefix = searchableName.startsWith(prefix) ||
      searchableName.split(/\s+/).some(part => part.startsWith(prefix));
    return matchesPrefix ? [{ id: person.id, fullName }] : [];
  }) : [];

  return <div className="customer-traveler" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setSuggestionsOpen(false);
  }} onKeyDown={event => {
    if (event.key === "Escape") {
      input.current.focus();
      setSuggestionsOpen(false);
    }
  }}>
    <label className="customer-field">
      Passenger {number} full name
      <input ref={input} required maxLength={100} value={name} autoComplete="off"
        onFocus={() => setSuggestionsOpen(true)}
        onChange={event => {
          onChange(event.target.value);
          setSuggestionsOpen(true);
        }} />
    </label>
    {matches.length > 0 && <div className="customer-passenger-suggestions" role="group"
      aria-label={"Saved passengers for passenger " + number}
      onMouseDown={event => event.preventDefault()}>
      {matches.map(({ id, fullName }) => <Row key={id} label={fullName}
        onClick={() => {
          onChange(fullName);
          input.current.focus();
          setSuggestionsOpen(false);
        }} />)}
    </div>}
  </div>;
}

export function Checkout({ page, draft, setDraft, state, change, setIssue }) {
  const navigate = useNavigate();
  const [busy,setBusy] = useState(false);
  if (!draft) return <Screen title={steps[page][0]} back="/customer/results"><Empty to="/home" label="Search flights">Choose a flight before starting a booking.</Empty></Screen>;
  const { query, flight, names, contact, insurance, checkedBags, method } = draft;
  const count = query.adults + query.children + (query.infants || 0);
  const paying = query.adults + query.children;
  const key = offerKey(query,flight);
  const breakdown = priceBreakdown(query, flight, checkedBags);
  const insuranceTotal = (insurance === "plus" ? 33.6 : insurance === "basic" ? 15.45 : 0) * paying;
  const total = Math.round((breakdown.total + insuranceTotal) * 100) / 100;
  const saved = state.saved.some(item=>item.key===key);
  const update = values => setDraft(previous => ({ ...previous, ...values }));
  const quoteRequest = { query, number: flight.number, insurance, checkedBags };
  const itinerary = itinerarySignature(query, flight);

  function itineraryChanged(quote) {
    return itinerarySignature(quote.query, quote.flight) !== itinerary;
  }

  function reviewQuote(quote) {
    update({ flight: quote.flight, fareChange: {
      before: total, after: quote.total, itineraryChanged: itineraryChanged(quote),
    } });
  }

  async function continueToPayment() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await change("/quote", quoteRequest);
      if (!result?.fareQuote) return;
      if (result.fareQuote.total !== total || itineraryChanged(result.fareQuote)) reviewQuote(result.fareQuote);
      else {
        update({ fareChange: null });
        navigate("/customer/payment");
      }
    } finally {
      setBusy(false);
    }
  }

  async function pay(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const result = await change("/book", { ...quoteRequest, key: draft.requestId, names, contact, method, quote: total, itinerary });
      if (result?.reference) {
        setDraft(null);
        navigate("/customer/confirmation/"+result.reference, { replace: true });
      } else if (result?.fareQuote) {
        reviewQuote(result.fareQuote);
        navigate("/customer/overview", { replace: true });
      }
    } finally {
      setBusy(false);
    }
  }

  return <Screen title={steps[page][0]} back={steps[page][1]}>
    <FlightCard query={query} flight={flight} bookingTotal={page === "flight" ? total : undefined}/>
    {page==="flight" && <>
      <Panel title="Your itinerary"><Row label={airports[query.from][1]} detail={showDate(query.depart)} />
        <Row label={airports[query.to][1]} detail={query.trip==="return" ? "Return "+showDate(query.returnDate) : "One way"} />
        <Row label="Cabin baggage" detail={flight.baggage ? "Checked baggage included in sample fare" : "Checked baggage available as an add-on"} />
      </Panel>
      <div className="customer-actions"><Primary to="/customer/booking">Continue to booking</Primary>
        <button type="button" className="customer-secondary" onClick={()=>change("/saved",{ key, remove:saved, query, number:flight.number, checkedBags })}>{saved?"Remove saved flight":"Save flight"}</button></div>
    </>}
    {page==="booking" && <form onSubmit={event=>{event.preventDefault();navigate("/customer/booking-passengers")}}>
      <Panel title="Contact details"><Field label="Contact email" type="email" required value={contact} onChange={e=>update({contact:e.target.value})} /></Panel>
      <Panel title="Travel extras">
        <label className="customer-field">Travel insurance<select value={insurance} onChange={e=>update({insurance:e.target.value})}>
          <option value="none">No insurance</option><option value="basic">Travel Basic · RM 15.45</option><option value="plus">Travel Plus · RM 33.60</option></select></label>
        <Field label={"Additional checked bags " + String.fromCharCode(183) + " " + money(bagFee) + " each"} type="number" min="0" max={paying} required value={checkedBags}
          onChange={e=>update({checkedBags:Number(e.target.value)})} />
      </Panel><div className="customer-actions"><Primary>Continue to passengers</Primary></div>
    </form>}
    {page==="booking-passengers" && <form onSubmit={e=>{e.preventDefault(); if(names.some(name=>!name.trim())){setIssue("Enter a name for every traveler.");return;} navigate("/customer/overview")}}>
      <Panel title="Passenger details">
        {Array.from({length:count},(_,index)=><PassengerName key={index} number={index+1}
          name={names[index]||""} passengers={state.passengers}
          onChange={value=>update({names:names.map((name,i)=>i===index?value:name)})}/>)}
        <Link to="/customer/add-passenger?booking=1">Add a saved passenger</Link>
      </Panel><div className="customer-actions"><Primary>Review flight</Primary></div>
    </form>}
    {(page==="overview"||page==="payment") && <>
      {page === "overview" && draft.fareChange && <Panel
        title={draft.fareChange.itineraryChanged ? "Flight updated" : "Fare updated"} className="customer-fare-change">
        <div role="alert">
          {draft.fareChange.itineraryChanged && <p>Review the updated flight details above before continuing.</p>}
          {draft.fareChange.before !== draft.fareChange.after &&
            <p>Your total changed from {money(draft.fareChange.before)} to {money(draft.fareChange.after)}.</p>}
        </div>
      </Panel>}
      <Panel title="Booking summary">
        <Row label="Travelers" detail={names.filter(Boolean).join(", ")}/>
        <Row label="Contact" detail={contact}/>
        <Row label="Flight fare for your party" detail={money(breakdown.fare)}/>
        <Row label={"Additional checked bags (" + checkedBags + ")"} detail={money(breakdown.luggage)}/>
        {insuranceTotal > 0 && <Row label="Travel insurance" detail={money(insuranceTotal)}/>}
        <Row label="Total" detail={money(total)}/>
      </Panel>
      {page==="overview" ? <div className="customer-actions"><Primary onClick={continueToPayment} disabled={busy}>
        {busy ? "Checking fare..." : draft.fareChange ? "Accept changes and continue" : "Continue to payment"}
      </Primary></div> :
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
