import { useState } from "react";
import { activities, budgets, destinationTypes } from "./options.mjs";
import { StatusBar } from "../flight-search/FlightSearch.jsx";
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

export default function TravelSurvey() {
  const [destinations, setDestinations] = useState([]);
  const [interests, setInterests] = useState([]);
  const [budget, setBudget] = useState("flexible");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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
        body: JSON.stringify({ destinations, interests, budget }),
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
      window.location.replace("/home");
    } catch {
      setError("Your preferences could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="flight-shell survey">
    <header className="survey-header">
      <StatusBar />
      <div>
        <h1>Travel preferences</h1>
        <p>Tell us what you enjoy so we can suggest trips that suit you.</p>
      </div>
    </header>
    <form className="survey-form" onSubmit={save}>
      <ChoiceGroup title="Where do you like to go?" hint="Choose one or more."
        options={destinationTypes} selection={destinations} onChange={selectDestination} />
      <ChoiceGroup title="What do you enjoy doing?" hint="Choose any that fit. This is optional."
        options={activities} selection={interests} onChange={key => setInterests(values => toggle(values, key))} />
      <ChoiceGroup title="What’s your usual flight budget?" hint="Per person, one way."
        options={budgets} selection={[budget]} onChange={setBudget} single />
      {error && <p className="survey-error" role="alert">{error}</p>}
      <button type="submit" className="fs-search" disabled={saving}>{saving ? "Saving…" : "Save and continue"}</button>
    </form>
  </main>;
}
