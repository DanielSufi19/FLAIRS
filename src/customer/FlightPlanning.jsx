import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { clock } from "../flight-search/data.js";
import { bagFee, priorities, priceBreakdown } from "./flight-planning.mjs";
import { customerRequest, Empty, Field, money, Panel, Primary, Row, Screen, showDate } from "./shared.jsx";

export function PlanningOptions({ query, plan, setPlan, budget }) {
  const update = (key, value) => setPlan(previous => ({ ...previous, [key]: value }));
  return <Panel title="Find your best fit" className="customer-planning">
    <label className="customer-field">Flight priority
      <select value={plan.priority} onChange={event => update("priority", event.target.value)}>
        {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {plan.priority === "fit" && <p className="customer-muted">{budget
      ? "Uses your survey budget per paying traveler, then favors fewer stops and lower prices."
      : "Favors fewer stops and lower prices."}</p>}
    <details open={plan.event ? true : undefined}>
      <summary>Arrive in time for an event</summary>
      <Field label={"Event date and time in " + query.to + " local time"} type="datetime-local"
        value={plan.event} onChange={event => update("event", event.target.value)} />
      <Field label="Hours between landing and the event" type="number" min="0" max="72" step="0.5"
        value={plan.buffer} onChange={event => update("buffer", event.target.value)} />
      <p className="customer-muted">FLAIRS puts flights that meet your landing deadline first. Allow time for the airport and travel to your event.</p>
    </details>
  </Panel>;
}

export function arrivalLabel(arrival) {
  const value = new Date(arrival);
  return showDate(value) + " at " + clock(value.getUTCHours() * 60 + value.getUTCMinutes());
}

export function flightReason(item, ranked, plan, budget) {
  const lowest = Math.min(...ranked.map(result => result.cost));
  const reasons = [];
  if (plan.event) reasons.push((item.meetsDeadline ? "Meets your event deadline" : "Misses your event deadline") +
    " · Lands " + arrivalLabel(item.arrival) + " local time.");
  if (plan.priority === "arrival" && !plan.event) reasons.push("Lands " + arrivalLabel(item.arrival) + " local time.");
  if (plan.priority === "fit" && budget) reasons.push(item.withinBudget ? "Fits your survey budget." : "Above your survey budget.");
  const stops = item.flight.stops;
  reasons.push(stops ? stops + (stops === 1 ? " stop." : " stops.") : "Nonstop.");
  reasons.push(item.cost === lowest ? "Lowest total among these options." : money(item.cost - lowest) + " above the lowest total.");
  return reasons.join(" ");
}

export function BagsField({ query, value, onChange }) {
  return <Field label={"Additional checked bags · " + money(bagFee) + " per bag for the booking"}
    type="number" min="0" max={query.adults + query.children} value={value}
    onChange={event => onChange(Math.min(query.adults + query.children, Math.max(0, Math.round(Number(event.target.value) || 0))))} />;
}

export function CreateShortlist({ query, flights }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await customerRequest("/groups", { name, query, numbers: flights.map(flight => flight.number) });
      navigate("/customer/groups/" + result.id);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <Panel title="Share a group shortlist">
    <form onSubmit={submit} className="customer-planning">
      <Field label="Shortlist name" value={name} onChange={event => setName(event.target.value)} required maxLength={70} />
      <Primary disabled={busy || flights.length > 12}>Create shortlist</Primary>
      {flights.length > 12 && <p>Choose up to 12 flights for a group shortlist.</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  </Panel>;
}

export function GroupShortlists({ id }) {
  const path = "/groups" + (id ? "/" + id : "");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [vote, setVote] = useState({ number: "", budget: "", arrival: "" });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    customerRequest(path).then(result => {
      if (!active) return;
      setData(result);
      if (result.mine) setVote({ ...result.mine, budget: result.mine.budget ?? "", arrival: result.mine.arrival ?? "" });
    }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [path]);

  async function update(body) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const result = await customerRequest(path, body);
      if (result.removed) navigate("/customer/groups");
      else {
        setData(result);
        setStatus("Vote saved.");
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  const shareUrl = window.location.origin + "/customer/groups/" + id;
  return <Screen title={data?.name || "Group shortlists"} back={id ? "/customer/groups" : "/customer/account"}>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {!data && !error && <Empty>Loading shortlist…</Empty>}
    {data && !id && (data.groups.length ? <Panel>
      {data.groups.map(group => <Row key={group.id} label={group.name}
        detail={group.query.from + " → " + group.query.to} to={"/customer/groups/" + group.id} />)}
    </Panel> : <Empty to="/home" label="Search flights">Select flights in Compare Price to create a shortlist.</Empty>)}
    {data && id && <>
      <Panel title="Invite your group" className="customer-planning">
        <p className="customer-muted">Anyone with this link and a passenger account can vote. Use an address your group can reach.</p>
        <Field label="Share link" readOnly value={shareUrl} onFocus={event => event.target.select()} />
        {navigator.clipboard && <button className="customer-secondary" type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(shareUrl); setStatus("Link copied."); }
          catch { setStatus("Select the share link to copy it."); }
        }}>Copy link</button>}
      </Panel>
      <Panel title="Group results">
        <p className="customer-muted">{data.participants} {data.participants === 1 ? "vote" : "votes"}</p>
        {data.flights.map(({ flight, votes, available, budgetConflicts, arrivalConflicts }) =>
          <Row key={flight.number} label={flight.number + " · " + flight.carrier}
            detail={available ? [
              money(priceBreakdown(data.query, flight).total) + " booking total",
              clock(flight.departure) + " – " + clock(flight.arrival),
              votes + (votes === 1 ? " vote" : " votes"),
              data.participants > 0 && (budgetConflicts || arrivalConflicts
                ? budgetConflicts + " over budget · " + arrivalConflicts + " too late"
                : "Meets all submitted limits"),
            ].filter(Boolean).join(" · ") : "Currently unavailable · " + votes + " votes"} />)}
      </Panel>
      <Panel title="Vote and set your limits">
        <form className="customer-planning" onSubmit={event => {
          event.preventDefault();
          update({ ...vote, budget: vote.budget === "" ? null : Number(vote.budget) });
        }}>
          <label className="customer-field">Preferred flight
            <select required value={vote.number} onChange={event => setVote({ ...vote, number: event.target.value })}>
              <option value="">Choose a flight</option>
              {data.flights.map(({ flight, available }) => <option key={flight.number} value={flight.number}
                disabled={!available}>{flight.number} · {flight.carrier}{available ? "" : " (unavailable)"}</option>)}
            </select>
          </label>
          <Field label="Maximum total booking budget (RM, optional)" type="number" min="1" max="1000000"
            value={vote.budget} onChange={event => setVote({ ...vote, budget: event.target.value })} />
          <Field label={"Latest landing in " + data.query.to + " local time (optional)"} type="datetime-local"
            value={vote.arrival} onChange={event => setVote({ ...vote, arrival: event.target.value })} />
          <Primary disabled={busy}>Save vote</Primary>
        </form>
      </Panel>
      {data.owner && <button className="customer-secondary" type="button" disabled={busy}
        onClick={() => { if (window.confirm("Delete this shortlist for everyone?")) update({ remove: true }); }}>
        Delete shortlist
      </button>}
    </>}
  </Screen>;
}

