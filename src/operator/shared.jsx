import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Screen } from "../customer/shared.jsx";

export const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10);

export async function request(path="",data) {
  const response=await fetch("/api/operator"+path,data===undefined?{}:{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
  });
  if(response.status===401){window.location.replace("/operator-login.html");throw new Error("Please log in again.");}
  const result=await response.json();
  if(!response.ok)throw new Error(result.message||"Could not complete that action.");
  return result;
}

export function useOperatorData(path) {
  const [state,setState]=useState({data:null,error:""});
  const [version,setVersion]=useState(0);
  useEffect(()=>{
    let active=true;
    setState({data:null,error:""});
    request(path).then(data=>{if(active)setState({data,error:""});}).catch(error=>{
      if(active)setState({data:null,error:error.message});
    });
    return ()=>{active=false;};
  },[path,version]);
  return {...state,reload:()=>setVersion(value=>value+1)};
}

export function OperatorScreen({ title,role,current,back,children }) {
  const [error,setError]=useState("");
  const tabs=role==="staff"?[
    ["schedule","Schedules","/operator/staff"],["inventory","Inventory","/operator/staff/inventory"],["bookings","Bookings","/operator/staff/bookings"],
  ]:[
    ["reports","Reports","/operator/manager"],["trends","Preference trends","/operator/manager/trends"],
  ];
  async function logout(){
    try{await request("/logout",{});window.location.replace("/operator-login.html");}
    catch(error){setError(error.message);}
  }
  return <div className="operator-theme">
    <Screen title={title} back={back} action={<button className="operator-logout" type="button" onClick={logout}>Logout</button>}>
      {children}
      {error&&<p role="alert" className="operator-error">{error}</p>}
    </Screen>
    <nav className="operator-nav" aria-label={role+" navigation"}>
      {tabs.map(([id,label,to])=><Link key={id} to={to} aria-current={current===id?"page":undefined}>{label}</Link>)}
    </nav>
  </div>;
}

export function OperationStatus({ error }) {
  return <p className={error?"operator-error":"customer-muted"} role={error?"alert":"status"}>{error||"Loading…"}</p>;
}

export function useOperationSave() {
  const navigate=useNavigate();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function save(path, data, next) {
    setError("");setBusy(true);
    try {await request(path,data);navigate(next,{replace:true});}
    catch(error){setError(error.message);}
    finally{setBusy(false);}
  }
  return {save,error,busy};
}
