import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import qrcode from "./qrcode.mjs";
import { destinationCatalog } from "../flight-search/recommendations.mjs";
import { airports, clock } from "../flight-search/data.js";
import { FlightCard } from "./Booking.jsx";
import { Empty, Panel, Primary, Row, Screen, money, showDate } from "./shared.jsx";

export function Explore({ search }) {
  const [items,setItems]=useState([]);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/recommendations",{signal:controller.signal})
      .then(r=>r.ok?r.json():{destinations:[]}).then(data=>setItems(data.destinations)).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  return <Screen title="Explore" tab="explore">
    {search && <Panel title="Based on your previous search"><Row label={airports[search.query.to][0]}
      detail={showDate(search.query.depart)+(search.query.returnDate ? " – "+showDate(search.query.returnDate) : "")} to="/customer/results"/></Panel>}
    <Panel title="Suggested destinations">
      {items.map(item=><Row key={item.code} label={item.name} detail={money(item.fare)+" · Sample one-way fare"}
        to={"/home?destination="+item.code}/>)}
      {!items.length && <p className="customer-muted">Explore destinations and compare sample flights.</p>}
    </Panel>
    <Panel title="Browse all destinations">
      {[...destinationCatalog].sort((a,b) => a.name.localeCompare(b.name)).map(item =>
        <Row key={item.code} label={item.name} detail={item.country+" · "+item.code} to={"/home?destination="+item.code}/>)}
    </Panel>
  </Screen>;
}

export function Trips({ state, list = "upcoming", all = false }) {
  const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const bookings=state.bookings.filter(item=>all||((item.query.returnDate||item.query.depart)>=today)===(list==="upcoming"));
  return <Screen title={all?"My bookings":"My Trip"} tab={all?undefined:"trips"} back={all?"/customer/account":undefined}>
    {!all&&<nav className="customer-trip-tabs" aria-label="Trip status">
      <Link aria-current={list==="upcoming"?"page":undefined} to="/customer/trips">Upcoming</Link>
      <Link aria-current={list==="history"?"page":undefined} to="/customer/trips/history">History</Link>
    </nav>}
    {!bookings.length && <Empty to="/home" label="Find a flight">{list==="history"?"No past trips yet.":"No bookings to show."}</Empty>}
    {bookings.map(booking=><Panel key={booking.reference} className="customer-trip">
      <h2>{airports[booking.query.from][0]} → {airports[booking.query.to][0]}</h2>
      <div><strong>{clock(booking.flight.departure)} – {clock(booking.flight.arrival)}</strong>
        <p>{showDate(booking.query.depart)} · {booking.flight.carrier}</p>
        <Link to={"/customer/ticket/"+booking.reference}>View booking {booking.reference}</Link></div>
    </Panel>)}
  </Screen>;
}

function BookingQr({ reference }) {
  const code=qrcode(0,"M");
  code.addData(reference);
  code.make();
  return <img className="customer-qr" alt={"QR code for order "+reference} src={code.createDataURL(6,24)} />;
}

export function Ticket({ state, reference, mode }) {
  const booking=state.bookings.find(item=>item.reference===reference);
  const base="/customer/ticket/"+reference;
  if (!booking) return <Screen title="Booking details" back="/customer/trips"><Empty>We couldn’t find that booking in your account.</Empty></Screen>;
  if(mode==="qr") return <Screen title="QR code" back={base}><Panel className="customer-empty"><BookingQr reference={reference}/>
    <p>{reference}</p><small>Demo booking reference</small></Panel></Screen>;
  return <Screen title={mode==="confirmation"?"Payment confirmation":"Booking details"} back="/customer/trips">
    {mode==="confirmation" && <Panel className="customer-success"><h2>Booking confirmed</h2><p>Your demo payment was successful.</p></Panel>}
    <FlightCard query={booking.query} flight={booking.flight}/>
    <Panel title="Digital ticket">
      <Row label="Booking reference" detail={reference}/>
      <Row label="Departure" detail={showDate(booking.query.depart)}/>
      {booking.query.returnDate && <Row label="Return" detail={showDate(booking.query.returnDate)}/>}
      <Row label="Travelers" detail={booking.names.join(", ")}/>
      <Row label="Contact" detail={booking.contact}/>
      <Row label="Total" detail={money(booking.total)}/>
      <Row label="Payment method" detail={booking.method}/>
      <p className="customer-muted customer-ticket-note">This ticket is for the FLAIRS demo.</p>
      <Primary to={base+"/qr"}>Show QR code</Primary>
    </Panel>
  </Screen>;
}

export function Saved({ state, choose, change }) {
  return <Screen title="Saved flights" back="/customer/account">
    {!state.saved.length && <Empty to="/home" label="Search flights">Save a flight from its details page to find it here.</Empty>}
    {state.saved.map(item=><FlightCard key={item.key} {...item}>
      <Primary onClick={()=>choose(item.query,item.flight)}>View flight</Primary>
      <button type="button" className="customer-secondary" onClick={()=>change("/saved",{key:item.key,remove:true})}>Remove saved flight</button>
    </FlightCard>)}
  </Screen>;
}

export function Notifications({ state, change }) {
  const unread=state.bookings.some(item=>!state.read.includes(item.reference));
  return <Screen title="Notifications" back="/customer/account"
    action={unread&&<button type="button" onClick={()=>change("/notifications",{})}>Mark read</button>}>
    {!state.bookings.length && <Empty>Booking confirmations will appear here.</Empty>}
    {state.bookings.length>0 && <Panel>
      {state.bookings.map(item=><Row key={item.reference}
        label={state.read.includes(item.reference)?"Booking confirmed":"● Booking confirmed"}
        detail={item.reference+" · "+showDate(item.createdAt)} to={"/customer/ticket/"+item.reference}/>)}
    </Panel>}
  </Screen>;
}
