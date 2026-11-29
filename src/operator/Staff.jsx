import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { airports, carriers, clock } from "../flight-search/data.js";
import { Empty, Field, Panel, Primary, Row, money, showDate } from "../customer/shared.jsx";
import { OperatorScreen, OperationStatus, today, useOperationSave, useOperatorData } from "./shared.jsx";

const base="/operator/staff";
const scheduleApi="/staff/schedules";
const inventoryApi="/staff/inventory";
const cabins=["Economy","Premium Economy","Business","First"];

function FlightSummary({flight}) {
  return <>
    <div className="operator-route"><b>{flight.from}</b><span aria-hidden="true">── ✈ ──</span><b>{flight.to}</b></div>
    <div className="operator-route operator-times"><span>{clock(flight.departure)}</span>
      <small>{flight.stops ? flight.stops+" stop(s)" : "Direct flight"}</small><span>{clock(flight.arrival)}</span></div>
    <div className="operator-flight-meta"><span>{flight.carrier} · {flight.number}</span>
      <small>{flight.day ? showDate(flight.day) : "Recurring demo schedule"}</small></div>
  </>;
}

export function ScheduleList() {
  const {data,error}=useOperatorData(scheduleApi);
  const [filter,setFilter]=useState("");
  const flights=data?.flights.filter(flight=>[flight.number,flight.from,flight.to,flight.carrier]
    .join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  return <OperatorScreen title="Flight Schedule Updater" role="staff" current="schedule">
    <Primary to={base+"/add-flight"}>Add flight</Primary>
    <Field label="Search schedules" type="search" value={filter} onChange={event=>setFilter(event.target.value)} />
    {!data&&<OperationStatus error={error}/>}
    {flights?.length===0&&<Empty>No matching schedules.</Empty>}
    {flights?.map(flight=><Panel key={flight.number}>
      <FlightSummary flight={flight}/>
      <Primary to={base+"/schedule/"+encodeURIComponent(flight.number)}>Edit flight schedule</Primary>
    </Panel>)}
  </OperatorScreen>;
}

const initial={number:"",from:"KUL",to:"LGK",departure:480,arrival:545,price:189,carrier:"AirAsia",cabin:"Economy",day:""};

function minutes(value) {
  const [hours,mins]=value.split(":").map(Number);
  return hours*60+mins;
}

function ScheduleForm({flight,initialDraft}) {
  const navigate=useNavigate();
  const [draft,setDraft]=useState(initialDraft||flight||initial);
  const [remove,setRemove]=useState(false);
  const {save,error,busy}=useOperationSave();
  const prior=flight?.number||"";
  const path=flight?base+"/schedule/"+encodeURIComponent(prior):base+"/add-flight";
  const update=(key,value)=>setDraft({...draft,[key]:value});
  return <OperatorScreen title={flight?"Edit flight schedule":"Add flight"} role="staff" back={base}>
    <form onSubmit={event=>{event.preventDefault();navigate(path+"/review",{state:{draft,prior}});}}>
      <Panel title="Flight information">
        <Field label="Flight number" required placeholder="AK 123" maxLength="12" readOnly={Boolean(flight)}
          value={draft.number} onChange={event=>update("number",event.target.value.toUpperCase())}/>
        <label className="customer-field">Airline<select value={draft.carrier} onChange={event=>update("carrier",event.target.value)}>
          {carriers.map(option=><option key={option}>{option}</option>)}</select></label>
        {["from","to"].map(key=><label className="customer-field" key={key}>{key==="from"?"Departure airport":"Arrival airport"}
          <select value={draft[key]} onChange={event=>update(key,event.target.value)}>
            {Object.entries(airports).map(([code,[city]])=><option key={code} value={code}>{city} ({code})</option>)}</select></label>)}
        <Field label="Departure time" type="time" required value={Number.isFinite(draft.departure)?clock(draft.departure):""}
          onChange={event=>update("departure",event.target.value?minutes(event.target.value):NaN)}/>
        <Field label="Arrival time" type="time" required value={Number.isFinite(draft.arrival)?clock(draft.arrival):""}
          onChange={event=>update("arrival",event.target.value?minutes(event.target.value):NaN)}/>
        <Field label="Travel date (optional)" type="date" min={today()} value={draft.day} onChange={event=>update("day",event.target.value)}/>
        <p className="customer-muted">Leave the date empty for a recurring sample flight. A dated schedule is sold one way.</p>
      </Panel>
      <Panel title="Cabin and fare">
        <label className="customer-field">Cabin<select value={draft.cabin} onChange={event=>update("cabin",event.target.value)}>
          {cabins.map(option=><option key={option}>{option}</option>)}</select></label>
        <Field label="One-way fare (RM)" type="number" min="1" max="5000" required value={draft.price}
          onChange={event=>update("price",Number(event.target.value))}/>
      </Panel>
      <Primary>Review schedule</Primary>
    </form>
    {flight&&!remove&&<button className="customer-secondary" type="button" onClick={()=>setRemove(true)}>Remove schedule</button>}
    {remove&&<Panel title="Remove this schedule?"><p>Future customer searches will no longer show {prior}.</p>
      <button className="customer-danger" disabled={busy} type="button" onClick={()=>save(scheduleApi,{previous:prior,remove:true},base)}>Confirm removal</button>
      <button className="customer-secondary" type="button" onClick={()=>setRemove(false)}>Cancel</button>
    </Panel>}
    {error&&<OperationStatus error={error}/>}
  </OperatorScreen>;
}

export function ScheduleEditor({number,review}) {
  const navigate=useNavigate();
  const {state}=useLocation();
  const {data,error}=useOperatorData(scheduleApi);
  const formPath=number?base+"/schedule/"+encodeURIComponent(number):base+"/add-flight";
  const change=useOperationSave();
  if(review){
    if(!state?.draft)return <OperatorScreen title="Review schedule" role="staff" back={formPath}><Empty>Enter the flight details first.</Empty></OperatorScreen>;
    const {draft,prior}=state;
    return <OperatorScreen title="Review schedule" role="staff" back={() => navigate(formPath,{state:{draft}})}>
      <Panel><FlightSummary flight={draft}/>
        <Row label="Cabin" detail={draft.cabin}/><Row label="One-way fare" detail={money(draft.price)}/>
      </Panel>
      {change.error&&<OperationStatus error={change.error}/>}
      <Primary disabled={change.busy} onClick={()=>change.save(scheduleApi,{...draft,previous:prior},base)}>Save schedule</Primary>
    </OperatorScreen>;
  }
  if(!number)return <ScheduleForm initialDraft={state?.draft}/>;
  if(!data)return <OperatorScreen title="Edit flight schedule" role="staff" back={base}><OperationStatus error={error}/></OperatorScreen>;
  const flight=data.flights.find(item=>item.number===number);
  return flight?<ScheduleForm key={number} flight={flight} initialDraft={state?.draft}/>:
    <OperatorScreen title="Edit flight schedule" role="staff" back={base}><Empty>Flight not found.</Empty></OperatorScreen>;
}

export function InventoryList() {
  const [params,setParams]=useSearchParams();
  const day=params.get("day")||today();
  const {data,error}=useOperatorData(inventoryApi+"?day="+encodeURIComponent(day));
  return <OperatorScreen title="Seat Inventory Status" role="staff" current="inventory">
    <Field label="Travel date" type="date" required min={today()} value={day}
      onChange={event=>{if(event.target.value)setParams({day:event.target.value},{replace:true});}}/>
    {!data&&<OperationStatus error={error}/>}
    {data?.flights.length===0&&<Empty>No flights on this date.</Empty>}
    {data?.flights.map(flight=><Panel key={flight.number}>
      <FlightSummary flight={flight}/>
      {flight.inventory.filter(row=>row.origin===flight.from && (row.cabin!=="Premium Economy"||flight.cabin===row.cabin))
        .map(row=><div key={row.cabin} className="operator-inventory-row"><strong>{row.cabin}</strong>
          <small>{row.available} / {row.capacity} available · {row.sold} booked</small></div>)}
      <Primary to={base+"/inventory/"+encodeURIComponent(flight.number)+"?day="+day}>Edit seat inventory</Primary>
    </Panel>)}
  </OperatorScreen>;
}

function SeatForm({flight,day,initialDraft}) {
  const navigate=useNavigate();
  const [choice,setChoice]=useState(initialDraft?initialDraft.origin+"|"+initialDraft.cabin:flight.inventory[0].origin+"|"+flight.inventory[0].cabin);
  const [draft,setDraft]=useState(initialDraft||flight.inventory[0]);
  const path=base+"/inventory/"+encodeURIComponent(flight.number);
  return <OperatorScreen title="Edit seat inventory" role="staff" back={base+"/inventory?day="+day}>
    <Panel><FlightSummary flight={flight}/><Row label="Travel date" detail={showDate(day)}/></Panel>
    <form onSubmit={event=>{event.preventDefault();navigate(path+"/review?day="+day,{state:{draft}});}}>
      <Panel title="Cabin availability">
        <label className="customer-field">Direction and cabin<select value={choice} onChange={event=>{
          setChoice(event.target.value);setDraft(flight.inventory.find(item=>item.origin+"|"+item.cabin===event.target.value));
        }}>{flight.inventory.map(item=><option key={item.origin+"|"+item.cabin} value={item.origin+"|"+item.cabin}>
          {item.origin} → {item.origin===flight.from?flight.to:flight.from} · {item.cabin}
        </option>)}</select></label>
        <Row label="Confirmed seats" detail={String(draft.sold)}/>
        <Field label="Total seat capacity" type="number" min={draft.sold} max="900" required value={draft.capacity}
          onChange={event=>setDraft({...draft,capacity:Number(event.target.value)})}/>
        <Field label="Available seats" type="number" min="0" max={Math.max(draft.capacity-draft.sold,0)} required value={draft.available}
          onChange={event=>setDraft({...draft,available:Number(event.target.value)})}/>
      </Panel><Primary>Review inventory</Primary>
    </form>
  </OperatorScreen>;
}

export function InventoryEditor({number,review}) {
  const navigate=useNavigate();
  const [params]=useSearchParams();
  const day=params.get("day")||today();
  const {state}=useLocation();
  const {data,error}=useOperatorData(inventoryApi+"?day="+encodeURIComponent(day));
  const change=useOperationSave();
  const path=base+"/inventory/"+encodeURIComponent(number);
  if(review)return <OperatorScreen title="Review seat inventory" role="staff" back={() => navigate(path+"?day="+day,{state:{draft:state?.draft}})}>
    {state?.draft?<><Panel title={number}>
      <Row label="Date" detail={showDate(day)}/>
      <Row label="Cabin" detail={state.draft.cabin}/><Row label="Origin" detail={state.draft.origin}/>
      <Row label="Capacity" detail={String(state.draft.capacity)}/><Row label="Available" detail={String(state.draft.available)}/>
    </Panel>{change.error&&<OperationStatus error={change.error}/>}
      <Primary disabled={change.busy} onClick={()=>change.save(inventoryApi,state.draft,base+"/inventory?day="+day)}>Save inventory</Primary>
    </>:<Empty>Select a cabin and enter the seat counts first.</Empty>}
  </OperatorScreen>;
  if(!data)return <OperatorScreen title="Edit seat inventory" role="staff" back={base+"/inventory"}><OperationStatus error={error}/></OperatorScreen>;
  const flight=data.flights.find(item=>item.number===number);
  return flight?<SeatForm key={number+day} flight={flight} day={day} initialDraft={state?.draft}/>:
    <OperatorScreen title="Seat inventory" role="staff" back={base+"/inventory"}><Empty>Flight not found for this date.</Empty></OperatorScreen>;
}

export function BookingLookup() {
  const [filter,setFilter]=useState("");
  const [search,setSearch]=useState("");
  const {data,error}=useOperatorData("/staff/bookings?q="+encodeURIComponent(search));
  return <OperatorScreen title="User Booking Details" role="staff" current="bookings">
    <form onSubmit={event=>{event.preventDefault();setSearch(filter);}}>
      <Field label="Search by name, email or booking reference" type="search" value={filter} maxLength="100" onChange={event=>setFilter(event.target.value)}/>
      <Primary>Search bookings</Primary>
    </form>
    {!data&&<OperationStatus error={error}/>}
    {data?.bookings.length===0&&<Empty>No matching confirmed bookings.</Empty>}
    {data?.bookings.map(booking=><Panel key={booking.reference} title={booking.names.join(", ")}>
      <p>{booking.reference}</p><p>{booking.query.from} → {booking.query.to} · {showDate(booking.query.depart)}</p>
      <details><summary>Show booking details</summary>
        <Row label="Account email" detail={booking.accountEmail}/><Row label="Contact email" detail={booking.contact}/>
        <Row label="Flight" detail={booking.flight.carrier+" · "+booking.flight.number}/>
        <Row label="Cabin" detail={booking.flight.cabin}/><Row label="Paid" detail={money(booking.total)}/>
        <Row label="Payment" detail={booking.method}/></details>
    </Panel>)}
  </OperatorScreen>;
}
