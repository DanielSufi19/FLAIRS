import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { activities, budgets, destinationTypes } from "./options.mjs";
import "./survey.css";

function ChoiceGroup({ title, hint, options, selection, onChange, single = false }) {
  return <fieldset className="survey-group">
    <legend>{title}</legend>
    <p>{hint}</p>
    <div className="survey-choices">
      {Object.entries(options).map(([key, label]) => <label key={key}>
        <input type={single ? "radio" : "checkbox"} name={single ? "budget" : undefined}
          checked={selection.includes(key)} onChange={() => onChange(key)} />
        <span>{label}</span>
      </label>)}
    </div>
  </fieldset>;
}

function toggle(values, key) {
  return values.includes(key) ? values.filter(value => value !== key) : [...values, key];
}

export default function TravelSurvey({ editing = false }) {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState(!editing);
  const [useSearchHistory, setUseSearchHistory] = useState(true);
  const [useBookingHistory, setUseBookingHistory] = useState(true);
  const [destinations, setDestinations] = useState([]);
  const [interests, setInterests] = useState([]);
  const [budget, setBudget] = useState("flexible");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const controller = new AbortController();
    fetch("/api/travel-preferences", { signal: controller.signal })
      .then(response => {
        if (response.status === 401) window.location.replace("/");
        if (!response.ok) throw new Error("Could not load your preferences. Refresh to try again.");
        return response.json();
      })
      .then(saved => {
        if (controller.signal.aborted) return;
        setDestinations(saved.destinations || []);
        setInterests(saved.interests || []);
        setBudget(saved.budget || "flexible");
        setUseSearchHistory(saved.useSearchHistory !== false);
        setUseBookingHistory(saved.useBookingHistory !== false);
        setLoaded(true);
      })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [editing]);

  function selectDestination(key) {
    setError("");
    setDestinations(values => key === "anything"
      ? toggle(values.includes(key) ? [key] : [], key)
      : toggle(values.filter(value => value !== "anything"), key));
  }

  async function save(event) {
    event.preventDefault();
    if (!destinations.length) {
      setError("Choose at least one type of destination or select Open to anything.");
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/travel-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinations, interests, budget, useSearchHistory, useBookingHistory }),
      });
      if (response.status === 401) {
        window.location.replace("/");
        return;
      }
      if (!response.ok) {
        const result = await response.json();
        setError(result.message);
        return;
      }
      if (editing) { navigate("/customer/account", { replace: true }); return; }
      const shortlist = new URLSearchParams(window.location.search).get("shortlist");
      window.location.replace(shortlist && /^[a-f0-9]{32}$/.test(shortlist) ? "/customer/groups/" + shortlist : "/home");
    } catch {
      setError("Your preferences could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="flight-shell survey">
    <header className="survey-header">
      <div>
        {editing && <Link to="/customer/account">Back to Account</Link>}
        <h1>{editing ? "Edit travel preferences" : "Travel preferences"}</h1>
        <p>Tell us what you enjoy so we can suggest trips that suit you.</p>
      </div>
    </header>
    {!loaded && <div className="survey-form" role="status">{error || "Loading your preferences..."}</div>}
    {loaded && <form className="survey-form" onSubmit={save}>
      <ChoiceGroup title="Where do you like to go?" hint="Choose one or more."
        options={destinationTypes} selection={destinations} onChange={selectDestination} />
      <ChoiceGroup title="What do you enjoy doing?" hint="Choose any that fit. This is optional."
        options={activities} selection={interests} onChange={key => setInterests(values => toggle(values, key))} />
      <ChoiceGroup title="What’s your usual flight budget?" hint="Per person, one way."
        options={budgets} selection={[budget]} onChange={setBudget} single />
      <fieldset className="survey-group survey-history">
        <legend>Recommendation history</legend>
        <p>Choose what FLAIRS uses to tailor your recommendations.</p>
        <label><input type="checkbox" checked={useSearchHistory}
          onChange={event => setUseSearchHistory(event.target.checked)} />Use my flight search history</label>
        <label><input type="checkbox" checked={useBookingHistory}
          onChange={event => setUseBookingHistory(event.target.checked)} />Use my booking history</label>
      </fieldset>
      {error && <p className="survey-error" role="alert">{error}</p>}
      <button type="submit" className="fs-search" disabled={saving}>{saving ? "Saving…" : editing ? "Save preferences" : "Save and continue"}</button>
    </form>}
  </main>;
}
