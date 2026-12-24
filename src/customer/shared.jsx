import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../flight-search/FlightSearch.jsx";

export const money = value => "RM " + Number(value).toLocaleString("en-MY", { maximumFractionDigits: 2 });
export const showDate = value => value ? new Intl.DateTimeFormat("en-MY", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
}).format(new Date(value)) : "";
export function passengerName(person) {
  return person.fullName ?? [person.first, person.middle, person.last].filter(Boolean).join(" ");
}

export const offerKey = (query, flight) => [query.from, query.to, query.depart, query.returnDate, flight.number].join("|");

export function CustomerTabs({ current = "search" }) {
  const tabs = [["search","/home","Search24Px","Search"],["explore","/customer/explore","ExploreBlack48Dp","Explore"],
    ["trips","/customer/trips","Luggage24Px","My Trip"],["account","/customer/account","PermIdentity24Px","Account"]];
  return <nav className="fs-tabs customer-tabs" aria-label="Passenger navigation">
    <Icon name="Bar" className="fs-tab-background" />
    {tabs.map(([tab,to,icon,label]) => <Link key={tab} to={to} aria-label={label} aria-current={tab===current ? "page" : undefined}>
      <Icon name={icon} /><span>{label}</span>
    </Link>)}
  </nav>;
}

export function Screen({ title, children, back, tab, action }) {
  const navigate = useNavigate();
  return <main className="flight-shell customer">
    <header className="customer-header">
      <div className="customer-title">
        {back && <button type="button" aria-label="Go back" onClick={() => typeof back === "function" ? back() : navigate(back)}>
          <Icon page="filter" name="PinLeft" />
        </button>}
        <h1>{title}</h1>{action}
      </div>
    </header>
    <div className="customer-body">{children}</div>
    {tab && <CustomerTabs current={tab} />}
  </main>;
}

export function Panel({ title, children, className = "" }) {
  return <section className={"customer-panel " + className}>{title && <h2>{title}</h2>}{children}</section>;
}

export function Row({ label, detail, to, onClick }) {
  const content = <><span><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
    {(to || onClick) && <span aria-hidden="true">›</span>}</>;
  if (to) return <Link className="customer-row" to={to}>{content}</Link>;
  if (onClick) return <button type="button" className="customer-row" onClick={onClick}>{content}</button>;
  return <div className="customer-row">{content}</div>;
}

export function Primary({ children, to, onClick, disabled }) {
  return to ? <Link className="customer-primary" to={to}>{children}</Link> :
    <button className="customer-primary" type={onClick ? "button" : "submit"} onClick={onClick} disabled={disabled}>{children}</button>;
}
export function Empty({ children, to, label }) {
  return <Panel className="customer-empty"><p>{children}</p>{to && <Primary to={to}>{label}</Primary>}</Panel>;
}
export function Field({ label, ...props }) {
  return <label className="customer-field">{label}<input {...props} /></label>;
}

export async function customerRequest(path = "", body) {
  const response = await fetch("/api/customer" + path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (response.status === 401) { window.location.replace("/"); throw new Error("Please log in again."); }
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.message || "Something went wrong. Please try again.");
    if (response.status === 409 && result.fareQuote) error.fareQuote = result.fareQuote;
    throw error;
  }
  return result;
}
