import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Empty, Field, Panel, Primary, Row, Screen, showDate } from "./shared.jsx";

export function Account({ state, change }) {
  const signOut=async()=>{ if(await change("/logout",{}))window.location.replace("/"); };
  return <Screen title="Account" tab="account">
    <Panel><Row label={state.profile.name||"My profile"} detail={state.email} to="/customer/profile"/></Panel>
    <Panel>
      {[["My bookings","bookings"],["Notifications","notifications"],["My cards","cards"],["Passengers info","passengers"],
        ["Saved flights","saved"],["Settings","settings"],["Customer support","support"]].map(([label,path])=>
        <Row key={path} label={label} to={"/customer/"+path}/>)}
    </Panel>
    <div className="customer-actions"><button type="button" className="customer-secondary" onClick={signOut}>Sign out</button></div>
  </Screen>;
}

export function Profile({ state }) {
  return <Screen title="Profile" back="/customer/account">
    <Panel>
      <Row label={state.profile.name||"Passenger"} detail={state.email} to="/customer/edit-profile"/>
    </Panel>
    <Panel>
      <Row label="My email" detail={state.profile.contactEmail||state.email} to="/customer/email"/>
      <Row label="Link phone number" detail={state.profile.phone} to="/customer/phone"/>
      <Row label="Display name" detail={state.profile.name} to="/customer/display-name"/>
      <Row label="Reset password" to="/customer/reset-password"/>
      <Row label="Delete my account" to="/customer/delete-account"/>
    </Panel>
  </Screen>;
}

export function ProfileName({ state, change, edit }) {
  const navigate=useNavigate();
  return <Screen title={edit?"Edit profile":"Display name"} back="/customer/profile">
    <form onSubmit={async e=>{e.preventDefault(); const name=new FormData(e.currentTarget).get("name");
      if(await change("/profile",{name}))navigate("/customer/profile");}}>
      <Panel>
        <Field label="Display name" name="name" autoComplete="name" required maxLength="100" defaultValue={state.profile.name||""}/>
        {edit && <Row label="Email" detail={state.email} to="/customer/email"/>}
      </Panel>
      <div className="customer-actions"><Primary>Save</Primary></div>
    </form>
  </Screen>;
}

const contactPages={
  email:["My email","link-email"], "link-email":["Linked email address","verify-email"], "verify-email":["Email verification","email-success"],
  "email-success":["Email verified","profile"],
  phone:["Link phone number","verify-phone"], "phone-code":["Country code","phone"],
  "verify-phone":["Phone verification","phone-success"],"phone-success":["Phone verified","profile"],
  "reset-password":["Reset password","verify-password"],"verify-password":["Reset password verification","change-password"],
  "change-password":["Change password","profile"],
};
export const contactRoutes=Object.keys(contactPages);

export function Contact({ page, state, change, flow, setFlow, setIssue }) {
  const navigate=useNavigate();
  const [title,next]=contactPages[page];
  const email=page.includes("email");
  const verify=page.startsWith("verify-");
  const success=page.endsWith("-success");
  const start=(kind,value)=>{
    const code=String(100000+(crypto.getRandomValues(new Uint32Array(1))[0]%900000));
    setFlow({...flow,kind,value,code}); navigate("/customer/"+next);
  };
  const needsCode=verify&&flow.kind!==page.replace("verify-","");
  const backTo = { "link-email": "email", "verify-email": "link-email", "phone-code": "phone",
    "verify-phone": "phone", "verify-password": "reset-password", "change-password": "reset-password" }[page] || "profile";
  return <Screen title={title} back={"/customer/"+backTo}>
    {page==="email" && <Panel><Row label="Login email" detail={state.email}/>
      <Row label="Contact email" detail={state.profile.contactEmail||"No separate contact email"} to="/customer/link-email"/></Panel>}
    {page==="link-email" && <form onSubmit={e=>{e.preventDefault();start("email",new FormData(e.currentTarget).get("email"));}}>
      <Panel><Field label="Contact email" type="email" name="email" required autoComplete="email" maxLength="254" defaultValue={state.profile.contactEmail||""}/>
        <p className="customer-muted">Your login email stays the same.</p></Panel><div className="customer-actions"><Primary>Continue</Primary></div></form>}
    {page==="phone" && <form onSubmit={e=>{e.preventDefault();const number=new FormData(e.currentTarget).get("phone");start("phone",(flow.dial||"+60")+number);}}>
      <Panel><Row label="Country code" detail={flow.dial||"+60"} to="/customer/phone-code"/>
        <Field label="Phone number without country code" name="phone" type="tel" required inputMode="numeric" pattern="[0-9]{6,12}"/>
        {state.profile.phone&&<Row label="Current phone" detail={state.profile.phone}/>}</Panel>
      <div className="customer-actions"><Primary>Continue</Primary></div></form>}
    {page==="phone-code" && <Panel>{[["Malaysia","+60"],["Singapore","+65"],["Indonesia","+62"],["Thailand","+66"],["China","+86"],
      ["Japan","+81"],["United Kingdom","+44"],["United States","+1"]].map(([label,dial])=>
      <Row key={dial} label={label} detail={dial} onClick={()=>{setFlow({...flow,dial});navigate("/customer/phone");}}/>)}</Panel>}
    {page==="reset-password"&&<Panel title="Reset your password"><p>Confirm the demo verification step, then enter your current and new passwords.</p>
      <Primary onClick={()=>start("password",state.email)}>Continue</Primary></Panel>}
    {verify&&(needsCode?<Empty to="/customer/profile" label="Go to profile">Start again from your profile.</Empty>:
      <form onSubmit={async e=>{
        e.preventDefault();
        const code=new FormData(e.currentTarget).get("code");
        if(code!==flow.code){setIssue("Enter the demo verification code shown above.");return;}
        if(flow.kind==="password"){setFlow({...flow,verified:true});navigate("/customer/change-password");return;}
        const key=flow.kind==="email"?"contactEmail":"phone";
        if(await change("/profile",{[key]:flow.value})) { setFlow({...flow,code:""});navigate("/customer/"+next); }
      }}>
        <Panel><p className="customer-muted">Simulated verification. No message was sent.</p>
          <p>Demo code <strong>{flow.code}</strong></p>
          <Field label="Verification code" name="code" autoComplete="off" inputMode="numeric" pattern="[0-9]{6}" required/>
        </Panel><div className="customer-actions"><Primary>Verify</Primary></div></form>)}
    {success&&<Panel className="customer-success"><h2>{email?"Contact email saved":"Phone number saved"}</h2>
      <p>The demo verification step is complete.</p><Primary to="/customer/profile">Done</Primary></Panel>}
    {page==="change-password"&&(flow.verified?<form onSubmit={async e=>{
      e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));
      if(data.password!==data.confirmation){setIssue("Your passwords do not match.");return;}
      if(await change("/password",data)) window.location.replace("/");
    }}><Panel><Field label="Current password" name="current" type="password" autoComplete="current-password" maxLength="128" required/>
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength="8" maxLength="128" required/>
      <Field label="Confirm new password" name="confirmation" type="password" autoComplete="new-password" minLength="8" maxLength="128" required/>
    </Panel><div className="customer-actions"><Primary>Change password</Primary></div></form>:
      <Empty to="/customer/reset-password" label="Start reset">Confirm the verification step first.</Empty>)}
  </Screen>;
}

export function DeleteAccount({ confirm, change }) {
  return <Screen title="Delete my account" back={confirm?"/customer/delete-account":"/customer/profile"}>
    {!confirm?<Panel><p>Deleting your account removes your passenger profile, preferences and demo bookings from FLAIRS.</p>
      <Primary to="/customer/delete-account/confirm">Continue</Primary></Panel>:
      <form onSubmit={async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));
        if(await change("/delete",values))window.location.replace("/");}}>
        <Panel><p>This action is permanent.</p>
          <Field label="Current password" type="password" name="current" autoComplete="current-password" maxLength="128" required/>
          <Field label="Type DELETE to confirm" name="confirmation" pattern="DELETE" required/>
        </Panel><div className="customer-actions"><button type="submit" className="customer-danger">Delete my account</button></div>
      </form>}
  </Screen>;
}

const countries=["Malaysia","Singapore","Indonesia","Thailand","Brunei","Vietnam","Philippines","China","Japan","South Korea","India","Australia","United Kingdom","United States","Other"];

export function Passengers({ state }) {
  return <Screen title="Passengers info" back="/customer/account">
    <Panel>{state.passengers.length?state.passengers.map(person=><Row key={person.id} label={[person.first,person.middle,person.last].filter(Boolean).join(" ")}
      detail={person.nationality+" · "+person.birth}/>):<p>No saved passengers yet.</p>}</Panel>
    <div className="customer-actions"><Primary to="/customer/add-passenger">Add passenger</Primary></div>
  </Screen>;
}

export function AddPassenger({ change, person, setPerson, selectNationality = false, chooseBirthday = false }) {
  const navigate=useNavigate();
  const [params]=useSearchParams();
  const suffix=params.get("booking")?"?booking=1":"";
  const back=suffix?"/customer/booking-passengers":"/customer/passengers";
  const formPath="/customer/add-passenger"+suffix;
  const [filter,setFilter]=useState("");
  if(chooseBirthday) return <Screen title="Add birthday" back={formPath}>
    <form onSubmit={event=>{event.preventDefault();const birth=new FormData(event.currentTarget).get("birth");
      setPerson({...person,birth});navigate(formPath);}}>
      <Panel><Field label="Date of birth" name="birth" type="date" required max={new Date().toISOString().slice(0,10)}
        defaultValue={person.birth||""}/></Panel>
      <div className="customer-actions"><Primary>Done</Primary></div>
    </form>
  </Screen>;
  const fields=[["First name","first"],["Middle name","middle"],["Last name","last"]];
  return <Screen title={selectNationality?"Select nationality":"Add passenger"} back={selectNationality?formPath:back}>
    {selectNationality?<Panel><Field label="Search country or region" type="search" value={filter} onChange={e=>setFilter(e.target.value)}/>
      {countries.filter(item=>item.toLowerCase().includes(filter.toLowerCase())).map(item=><Row key={item} label={item}
        onClick={()=>{setPerson({...person,nationality:item});navigate(formPath);}}/>)}</Panel>:
      <form onSubmit={async e=>{e.preventDefault();if(await change("/passenger",person)){setPerson({});navigate(back);}}}>
        <Panel title="Passenger details">
          {fields.map(([label,key])=><Field key={key} label={label} required={key!=="middle"} maxLength="60" value={person[key]||""}
            onChange={e=>setPerson({...person,[key]:e.target.value})}/>)}
          <label className="customer-field">Gender<select value={person.gender||""} onChange={e=>setPerson({...person,gender:e.target.value})}>
            <option value="">Select gender (optional)</option><option>Male</option><option>Female</option><option>Prefer not to say</option></select></label>
          <Row label="Date of birth" detail={showDate(person.birth)||"Select a date"} to={"/customer/birthday"+suffix}/>
          <Row label="Nationality" detail={person.nationality||"Select a country or region"} to={"/customer/nationality"+suffix}/>
        </Panel><div className="customer-actions"><Primary>Save passenger</Primary></div>
      </form>}
  </Screen>;
}

export function Cards({ state, change }) {
  return <Screen title="My cards" back="/customer/account">
    <Panel title="Saved demo cards">
      <p className="customer-muted">Save a label for testing checkout. Do not enter a real card number.</p>
      {state.cards.map(item=><Row key={item.id} label={item.label} detail="Remove demo card" onClick={()=>change("/card",{remove:item.id})}/>)}
    </Panel>
    <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;
      if(await change("/card",{label:new FormData(form).get("label")}))form.reset();}}>
      <Panel><Field label="Demo card label" name="label" maxLength="45" required placeholder="e.g. Test card" /></Panel>
      <div className="customer-actions"><Primary>Add demo card</Primary></div>
    </form>
  </Screen>;
}

const settings={
  language:["Languages","English","Bahasa Melayu","中文"],
  country:["Country & region",...countries],
  currency:["Currency","MYR","SGD","USD","GBP","JPY","CNY"],
  units:["Units","Kilometers","Miles"],
  temperature:["Temperature scale","Celsius","Fahrenheit"],
  notifications:["Notification settings","On","Off"],
};
export const settingRoutes=Object.keys(settings);

export function Settings({ page, state, change }) {
  const navigate=useNavigate();
  if (!page) return <Screen title="Settings" back="/customer/account"><Panel>
    {Object.entries(settings).map(([key,[label,initial]])=><Row key={key} label={label}
      detail={state.settings[key]||initial} to={"/customer/settings/"+key}/>)}
    <Row label="Version" to="/customer/version"/>
  </Panel></Screen>;
  if(page==="version")return <Screen title="Version" back="/customer/settings"><Panel title="FLAIRS"><p>Passenger prototype</p></Panel></Screen>;
  const [title,initial,...options]=settings[page];
  const picked=state.settings[page]||initial;
  return <Screen title={title} back="/customer/settings"><Panel>
    {[initial,...options].map(value=><button className="customer-option" type="button" key={value} aria-pressed={picked===value}
      onClick={async()=>{if(await change("/settings",{key:page,value}))navigate("/customer/settings");}}>
      <span>{value}</span>{picked===value&&<strong aria-hidden="true">✓</strong>}</button>)}
    {page!=="notifications"&&<p className="customer-muted">This setting is saved to your profile. The demo display uses English and MYR fares.</p>}
  </Panel></Screen>;
}

const faqs=[
  ["Can I buy an actual flight?","FLAIRS currently demonstrates booking with sample flights and simulated payments."],
  ["Where are my tickets?","Open My Trip, choose your booking, and select Show QR code."],
  ["How are recommendations chosen?","They match your saved destination types, activities, and budget."],
  ["How do I manage my account?","Open Account and select Profile to edit your name or add contact details."],
];
export function Support({ faq }) {
  return <Screen title={faq?"FAQs":"Customer support"} back={faq?"/customer/support":"/customer/account"}>
    {faq?<Panel>{faqs.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</Panel>:
      <Panel><Row label="Frequently asked questions" to="/customer/faqs"/>
        <p className="customer-muted">For help with a demo booking, open My Trip to check its status and booking reference.</p>
        <Row label="My Trip" to="/customer/trips"/></Panel>}
  </Screen>;
}
