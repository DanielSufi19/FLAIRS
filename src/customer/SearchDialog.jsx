import { useEffect, useRef, useState } from "react";
import { airports } from "../flight-search/data.js";
import { Primary, Row } from "./shared.jsx";

export default function SearchDialog({ kind, query, onSave, onClose }) {
  const dialog=useRef(null);
  const [draft,setDraft]=useState(query);
  const [search,setSearch]=useState("");
  useEffect(()=>{const element=dialog.current;element.showModal();return()=>element.close();},[]);
  const update=(key,value)=>setDraft(values=>({...values,[key]:value}));
  const choose=values=>onSave({...query,...values});
  const places=kind==="from"||kind==="to";
  const title=places?"Search place":({trip:"Flight type",travelers:"Passengers",dates:"Select date"})[kind];
  const matchingAirports=Object.entries(airports)
    .filter(([code,parts])=>[code,...parts].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  return <dialog ref={dialog} className={"flight-shell customer-dialog "+(places?"customer-place-dialog":"")}
    onCancel={event=>{event.preventDefault();onClose();}}>
    <div className="customer-dialog-title"><h2>{title}</h2><button type="button" aria-label="Close" onClick={onClose}>×</button></div>
    {places && <div className="customer-dialog-content">
      <input className="customer-place-input" aria-label="Search city or airport" placeholder="Search city or airport" type="search"
        value={search} onChange={event=>setSearch(event.target.value)} />
      {!search&&<h3>Available airports</h3>}
      {matchingAirports.map(([code,[city,airport]])=><Row key={code} label={city+" ("+code+")"} detail={airport} onClick={()=>choose({[kind]:code})}/>)}
      {search&&!matchingAirports.length&&
        <p className="customer-muted">No airports match.</p>}
    </div>}
    {kind==="trip"&&<div className="customer-dialog-content">
      {[["return","Return"],["one-way","One way"]].map(([value,label])=><Row key={value} label={label}
        detail={query.trip===value?"Selected":undefined} onClick={()=>choose({trip:value})}/>)}
    </div>}
    {kind==="travelers"&&<div className="customer-dialog-content">
      <h3>Passengers</h3>
      {[["adults","Adults",1,9],["children","Children",0,9],["infants","Infants",0,draft.adults],["bags","Checked bags",0,draft.adults+draft.children]]
        .map(([key,label,min,max])=><div className="customer-counter" key={key}><span>{label}</span>
          <div><button type="button" aria-label={"Decrease "+label} disabled={(draft[key]||0)<=min}
            onClick={()=>update(key,(draft[key]||0)-1)}>−</button><output aria-label={label}>{draft[key]||0}</output>
            <button type="button" aria-label={"Increase "+label} disabled={(draft[key]||0)>=max ||
              (key!=="bags"&&draft.adults+draft.children+(draft.infants||0)>=18)}
              onClick={()=>update(key,(draft[key]||0)+1)}>+</button></div></div>)}
      <Primary onClick={()=>choose({...draft,infants:Math.min(draft.infants||0,draft.adults),bags:Math.min(draft.bags,draft.adults+draft.children)})}>Done</Primary>
    </div>}
    {kind==="dates"&&<form className="customer-dialog-content" onSubmit={event=>{event.preventDefault();choose(draft);}}>
      <label className="customer-field">Departure date<input type="date" required min={today} value={draft.depart}
        onChange={event=>setDraft({...draft,depart:event.target.value,returnDate:draft.returnDate<event.target.value?event.target.value:draft.returnDate})}/></label>
      {draft.trip==="return"&&<label className="customer-field">Return date<input type="date" required min={draft.depart}
        value={draft.returnDate} onChange={event=>update("returnDate",event.target.value)}/></label>}
      <Primary>Apply dates</Primary>
    </form>}
  </dialog>;
}
