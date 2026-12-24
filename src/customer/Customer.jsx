import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { checkoutPages, Checkout, initialDraft, Results } from "./Booking.jsx";
import {
  Account, AddPassenger, Cards, Contact, contactRoutes, DeleteAccount, Passengers, Profile,
  ProfileName, Settings, settingRoutes, Support,
} from "./Account.jsx";
import { Explore, Notifications, Saved, Ticket, Trips } from "./Trips.jsx";
import { customerRequest, Empty, Screen } from "./shared.jsx";
import { GroupShortlists } from "./FlightPlanning.jsx";
import TravelSurvey from "../travel-preferences/TravelSurvey.jsx";
import "./customer.css";

export default function Customer() {
  const location=useLocation();
  const navigate=useNavigate();
  const [state,setState]=useState(null);
  const [issue,setIssue]=useState("");
  const [draft,setDraft]=useState(null);
  const [person,setPerson]=useState({});
  const [flow,setFlow]=useState({});
  const [search,setSearch]=useState(()=>{
    try {return JSON.parse(sessionStorage.getItem("flairs.search-results"));} catch{return null;}
  });
  const [, , page, item, extra]=location.pathname.split("/");
  const view=page||"account";

  useEffect(()=>{
    let active=true;
    customerRequest().then(result=>{if(active)setState(result);}).catch(error=>{if(active)setIssue(error.message);});
    return()=>{active=false;};
  },[]);

  useEffect(()=>{
    setIssue("");
    window.scrollTo(0,0);
    if(location.state?.search)setSearch(location.state.search);
  },[location.key,location.state]);

  async function change(path,body) {
    setIssue("");
    try{
      const result=await customerRequest(path,body);
      if(result.bookings)setState(result);
      if(path==="/logout"||path==="/delete") {
        sessionStorage.removeItem("flairs.search-results");
        sessionStorage.removeItem("flairs.home-search");
        sessionStorage.removeItem("flairs.flight-filters");
      }
      return result;
    } catch (error) {
      if (path === "/book" && error.fareQuote) return { fareQuote: error.fareQuote };
      setIssue(error.message);
      return null;
    }
  }

  function choose(query,flight) {
    setDraft(initialDraft(query,flight,state.profile.contactEmail||state.email));
    navigate("/customer/flight");
  }

  if(!state)return <Screen title="FLAIRS" back="/home"><Empty>{issue||"Loading your passenger account…"}</Empty></Screen>;
  let content;
  if(view==="results")content=<Results key={location.key} search={location.state?.search||search} choose={choose} travelBudget={state.travelBudget}/>;
  else if(checkoutPages.includes(view))content=<Checkout key={view} page={view} draft={draft} setDraft={setDraft} state={state} change={change} setIssue={setIssue}/>;
  else if(view==="explore")content=<Explore search={search}/>;
  else if(view==="trips"||view==="bookings")content=<Trips state={state} list={item} all={view==="bookings"}/>;
  else if(view==="ticket"||view==="confirmation")content=<Ticket state={state} reference={item} mode={extra||view}/>;
  else if(view==="groups")content=<GroupShortlists key={item||"list"} id={item}/>;
  else if(view==="saved")content=<Saved state={state} choose={choose} change={change}/>;
  else if(view==="notifications")content=<Notifications state={state} change={change}/>;
  else if(view==="travel-preferences")content=<TravelSurvey editing/>;
  else if(view==="account")content=<Account state={state} change={change}/>;
  else if(view==="profile")content=<Profile state={state}/>;
  else if(view==="display-name"||view==="edit-profile")content=<ProfileName key={view} state={state} change={change} edit={view==="edit-profile"}/>;
  else if(contactRoutes.includes(view))content=<Contact key={view} page={view} state={state} change={change} flow={flow} setFlow={setFlow} setIssue={setIssue}/>;
  else if(view==="delete-account")content=<DeleteAccount confirm={item==="confirm"} change={change}/>;
  else if(view==="passengers")content=<Passengers state={state}/>;
  else if(["add-passenger","nationality","birthday"].includes(view))content=<AddPassenger key={view} change={change} person={person} setPerson={setPerson} selectNationality={view==="nationality"} chooseBirthday={view==="birthday"}/>;
  else if(view==="cards")content=<Cards state={state} change={change}/>;
  else if(view==="version"||view==="settings"&&(!item||settingRoutes.includes(item)))
    content=<Settings page={view==="version"?"version":item} state={state} change={change}/>;
  else if(view==="support"||view==="faqs")content=<Support faq={view==="faqs"}/>;
  else content=<Screen title="Page unavailable" back="/customer/account"><Empty>This page could not be found.</Empty></Screen>;
  return <>{content}{issue&&<div className="customer-notice" role="alert">{issue}
    <button type="button" aria-label="Dismiss message" onClick={()=>setIssue("")}>×</button></div>}</>;
}
