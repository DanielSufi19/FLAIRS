import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { airports, clock, defaultFilters, filterPages, findDemoFlights, priceBounds } from "./data.js";
import { recommendDestinations } from "./recommendations.mjs";
import "./flight-search.css";

const artwork = import.meta.glob("../assets/flight-search/*", { eager: true, import: "default", query: "?url" });
function asset(page, name, extension = "svg") {
  return artwork["../assets/flight-search/" + page + "-img" + name + "." + extension];
}

function Icon({ page = "home", name, className }) {
  return <img src={asset(page, name)} alt="" className={className} />;
}

export function StatusBar({ page = "home" }) {
  return <div className="fs-status" aria-hidden="true">
    <b>9:41</b>
    <span><Icon page={page} name="CellularConnection" /><Icon page={page} name="Wifi" /><Icon page={page} name="Battery" /></span>
  </div>;
}

function Header({ page, title, onBack, onClear }) {
  return <header className="fs-header">
    <StatusBar page={page} />
    <div className="fs-titlebar" style={{ backgroundImage: "url(" + asset(page, "IPhoneXBarsNavigationNavigationBar1Action") + ")" }}>
      <button type="button" aria-label="Go back" onClick={onBack}><Icon page={page} name="PinLeft" /></button>
      <h1>{title}</h1>
      {onClear && <button className="fs-clear" type="button" onClick={onClear}>Clear</button>}
    </div>
  </header>;
}

function Apply({ onClick }) {
  return <div className="fs-apply"><button type="button" onClick={onClick}>Apply</button></div>;
}

function Range({ label, description, min, max, value, onChange }) {
  const fill = ((value - min) / (max - min)) * 100;
  return <label className="fs-range">
    <span>{label}</span>
    {description && <small>{description}</small>}
    <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))}
      style={{ "--fill": fill + "%" }} />
  </label>;
}

function PriceRange({ minPrice, maxPrice, onMinimum, onMaximum }) {
  const { min, max } = priceBounds;
  const position = value => ((value - min) / (max - min)) * 100 + "%";

  return <div className="fs-range fs-price-range">
    <span>RM {minPrice} - RM {maxPrice}</span>
    <div className="fs-price-sliders"
      style={{ "--minimum": position(minPrice), "--maximum": position(maxPrice) }}>
      <input type="range" className="fs-price-minimum" aria-label="Minimum price" aria-valuetext={"RM " + minPrice}
        min={min} max={max} value={minPrice} onChange={event => onMinimum(Math.min(Number(event.target.value), maxPrice))} />
      <input type="range" aria-label="Maximum price" aria-valuetext={"RM " + maxPrice}
        min={min} max={max} value={maxPrice} onChange={event => onMaximum(Math.max(Number(event.target.value), minPrice))} />
    </div>
  </div>;
}

function FilterScreen({ filters, setFilters, onOpen, onBack, onApply }) {
  function update(key, value) { setFilters({ ...filters, [key]: value }); }
  const times = (departure, arrival) => [
    ["Departure time", departure], ["Arrival time", arrival],
  ].map(([label, key]) => <Range key={key} label={label} description={"00:00 - " + clock(filters[key])}
    min={0} max={1439} value={filters[key]} onChange={value => update(key, value)} />);

  const summary = {
    carriers: filters.carriers.join(", "), airports: [filters.fromAirport, filters.toAirport].filter(Boolean).join(" Â· "),
    class: filters.cabin === defaultFilters.cabin ? "Economy/Premium" : filters.cabin,
    stopover: filters.stopover.join(", "), countries: filters.countries.join(", "), plane: filters.plane,
  };

  return <>
    <Header page="filter" title="Filter" onBack={onBack} onClear={() => setFilters(defaultFilters)} />
    <section className="fs-stops">
      <h2>Stops</h2>
      <div className="fs-chips">
        {[["", "Any"], ["0", "Nonstop"], ["1", "1 stop"], ["2", "2 stops"], ["3", "3+ stops"]].map(([key, label]) =>
          <button key={key} type="button" aria-pressed={filters.stops === key} onClick={() => update("stops", key)}>{label}</button>)}
      </div>
    </section>
    <section className="fs-panel"><h2>Duration</h2>
      <Range label="Max travel time" description={"Up to " + filters.duration + " hours"} min={1} max={36}
        value={filters.duration} onChange={value => update("duration", value)} />
      <Range label="Stopover" description={"Up to " + filters.stopoverHours + " hours"} min={2} max={25}
        value={filters.stopoverHours} onChange={value => update("stopoverHours", value)} />
    </section>
    <section className="fs-panel"><h2>Price</h2>
      <PriceRange minPrice={filters.minPrice} maxPrice={filters.maxPrice}
        onMinimum={value => update("minPrice", value)} onMaximum={value => update("maxPrice", value)} />
    </section>
    <section className="fs-panel"><h2>Bags</h2>
      <label className="fs-bags">
        <input type="checkbox" checked={filters.includeWithoutBags} onChange={e => update("includeWithoutBags", e.target.checked)} />
        <Icon page="filter" name="CheckboxCheckedDisable" />
        Include flights without checked baggage
      </label>
    </section>
    <section className="fs-panel"><h2>Departure time</h2>{times("departureBy", "arrivalBy")}</section>
    <section className="fs-panel"><h2>Return time</h2>{times("returnDepartureBy", "returnArrivalBy")}</section>
    <section className="fs-filter-links" aria-label="More filters">
      {Object.entries(filterPages).map(([name, page]) => <button type="button" key={name} onClick={() => onOpen(name)}>
        <strong>{page.title}</strong><small>{summary[name] || "Any"}</small>
      </button>)}
    </section>
    <Apply onClick={onApply} />
  </>;
}

function SelectionScreen({ section, filters, onBack, onApply }) {
  const page = filterPages[section];
  const [choices, setChoices] = useState(() => Object.fromEntries(page.groups.map(({ key }) => [key, filters[key]])));
  const okIcon = section === "carriers" ? "Property1CheckboxesProperty2Ok" : "ControlsCheckboxesOk";
  const isClass = section === "class";
  function select(group, value) {
    let selected = value;
    if (group.multiple) {
      selected = !value ? [] : choices[group.key].includes(value)
        ? choices[group.key].filter(item => item !== value) : [...choices[group.key], value];
    }
    const next = { ...choices, [group.key]: selected };
    if (page.instant) onApply(next);
    else setChoices(next);
  }

  return <>
    <Header page={section} title={page.title} onBack={onBack} onClear={page.instant ? undefined : () => {
      setChoices(Object.fromEntries(page.groups.map(({ key }) => [key, defaultFilters[key]])));
    }} />
    <div className={"fs-selection fs-" + section}>
      {page.groups.map(group => {
        const options = group.common === false ? group.options : [[ "", page.any || "Any" ], ...group.options];
        return <section key={group.key} className="fs-options" aria-label={group.title || page.title}>
          {group.title && <h2>{group.title}</h2>}
          {options.map(entry => {
            const [value, detail] = Array.isArray(entry) ? entry : [entry, ""];
            const active = group.multiple ? (value ? choices[group.key].includes(value) : !choices[group.key].length) : choices[group.key] === value;
            return <button type="button" key={value} className={"fs-option" + (detail && value && section !== "airports" ? " fs-subtitle" : "")}
              aria-pressed={active} onClick={() => select(group, value)}>
              <span>{section === "airports" || !value ? [value, detail].filter(Boolean).join(" ") : value}
                {detail && value && section !== "airports" && <small>{detail}</small>}</span>
              {isClass ? active && <Icon page="class" name="Path1" /> :
                <Icon page={section} name={active ? okIcon : "Property1CheckboxesProperty2Empty"} />}
            </button>;
          })}
        </section>;
      })}
    </div>
    {!page.instant && <Apply onClick={() => onApply(choices)} />}
  </>;
}

const recommendationImages = {
  JFK: asset("home", "DanielKoponyasR7Ua71VhNh8Unsplash", "png"),
  HND: asset("home", "ChrisFowler78XvFtNtcBwUnsplash", "png"),
  LHR: asset("home", "HugoSousa1Z7QdZqT2QqUnsplash1", "png"),
  LGK: artwork["../assets/flight-search/recommendation-LGK.jpg"],
  PEN: artwork["../assets/flight-search/recommendation-PEN.jpg"],
  BKI: artwork["../assets/flight-search/recommendation-BKI.jpg"],
};

const photoCredits = {
  LGK: "Anton Zelenov",
  PEN: "Daniel Berthold",
  BKI: "sussexbirder",
};

function RecommendationCards({ onSelect }) {
  const [destinations, setDestinations] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/recommendations", { signal: request.signal });
        if (!response.ok) throw new Error("Could not load recommendations.");
        const result = await response.json();
        if (!request.signal.aborted) setDestinations(result.destinations);
      } catch {
        if (!request.signal.aborted) setDestinations(recommendDestinations(null));
      }
    }
    load();
    return () => request.abort();
  }, []);

  return <section className="fs-recommendations">
    <h2>Recommendations</h2>
    <p className="fs-recommendation-note">Sample one-way fares from Kuala Lumpur</p>
    {destinations === null ? <p className="fs-recommendation-note" role="status">Loading destinations…</p> :
      <div className="fs-cards">
        {destinations.map(({ code, name, fare, reason }) => <button type="button" key={code} onClick={() => onSelect(code)}>
          <img src={recommendationImages[code]} alt="" decoding="async" />
          <span>
            <strong>{name}</strong>
            <small>RM {fare.toLocaleString("en-MY")}</small>
            {reason && <small>{reason}</small>}
            {photoCredits[code] && <small>Photo: {photoCredits[code]}</small>}
          </span>
        </button>)}
      </div>}
  </section>;
}

function futureDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function DateField({ label, value, min, onChange, icon }) {
  const caption = value ? new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" })
    .format(new Date(value + "T12:00:00")) : "Choose date";
  return <label className={"fs-field fs-date" + (icon ? " fs-depart" : "")}>
    {icon && <Icon name="Event24Px" />}
    <span><small>{label === "Return date" ? "Return" : label}</small><strong>{caption}</strong></span>
    <input type="date" aria-label={label} min={min} value={value} onChange={event => onChange(event.target.value)} required />
  </label>;
}

function AirportField({ label, code, onChange }) {
  return <label className={"fs-field fs-airport fs-" + label.toLowerCase()}>
    <small>{label}</small><strong>{airports[code][0]}</strong><b>{code}</b>
    <select aria-label={label} value={code} onChange={event => onChange(event.target.value)}>
      {Object.entries(airports).map(([key, [city]]) => <option key={key} value={key}>{city} ({key})</option>)}
    </select>
  </label>;
}

function HomeScreen({ query, setQuery, onFilter, onSearch, results, error }) {
  const [showTravelers, setShowTravelers] = useState(false);
  const update = (key, value) => setQuery({ ...query, [key]: value });
  return <>
    <StatusBar />
    <div className="fs-avatar" aria-hidden="true">
      <Icon name="Mask" />
      <img src={asset("home", "WhereIsPykh3VfugHp3RoUnsplash1", "png")} alt="" />
    </div>
    <form className="fs-search-form" onSubmit={event => { event.preventDefault(); onSearch(); }}>
      <div className="fs-toolbar">
        <label className="fs-trip"><Icon name="Icswap" /><span>{query.trip === "return" ? "Return" : "One way"}</span>
          <select aria-label="Trip type" value={query.trip} onChange={event => update("trip", event.target.value)}>
            <option value="return">Return</option><option value="one-way">One way</option>
          </select>
        </label>
        <div className="fs-traveler-control">
          <button type="button" className="fs-travelers" aria-label="Passengers and bags" aria-expanded={showTravelers}
            onClick={() => setShowTravelers(!showTravelers)}>
            <span><Icon name="Peoples" />{query.adults}</span>
            <span><Icon name="Childfriendly" />{query.children}</span>
            <span><Icon name="BagFill" />{query.bags}</span>
          </button>
          {showTravelers && <div className="fs-traveler-panel">
            {[["Adults", "adults", 1], ["Children", "children", 0], ["Bags", "bags", 0]].map(([label, key, min]) =>
              <label key={key}>{label}
                <select aria-label={label} value={query[key]} onChange={event => update(key, Number(event.target.value))}>
                  {Array.from({ length: 10 - min }, (_, index) => index + min).map(value => <option key={value}>{value}</option>)}
                </select>
              </label>)}
          </div>}
        </div>
        <button type="button" className="fs-funnel" aria-label="Open search filters" onClick={onFilter}>
          <span aria-hidden="true" />
        </button>
      </div>
      <div className="fs-route">
        <AirportField label="From" code={query.from} onChange={value => update("from", value)} />
        <AirportField label="To" code={query.to} onChange={value => update("to", value)} />
        <button type="button" className="fs-swap" aria-label="Swap airports"
          onClick={() => setQuery({ ...query, from: query.to, to: query.from })}>
          <Icon name="Inverse" /><Icon name="SwapHoriz24Px" />
        </button>
      </div>
      <div className="fs-dates" data-one-way={query.trip === "one-way"}>
        <DateField label="Depart" value={query.depart} min={futureDate(0)} icon
          onChange={value => setQuery({ ...query, depart: value, returnDate: query.returnDate < value ? value : query.returnDate })} />
        {query.trip === "return" && <DateField label="Return date" value={query.returnDate} min={query.depart} onChange={value => update("returnDate", value)} />}
      </div>
      <button type="submit" className="fs-search">Search</button>
      {error && <p className="fs-error" role="alert">{error}</p>}
    </form>
    {results && <section className="fs-results" aria-live="polite">
      <h2>Sample flights</h2>
      <small>{results.query.from} â†’ {results.query.to} Â· {results.query.depart}{results.query.trip === "return" ? " â€“ " + results.query.returnDate : ""}</small>
      {!results.flights.length && <p>No sample flights match. Try changing your route or filters.</p>}
      {results.flights.map(flight => <article key={flight.number}>
        <strong>{flight.carrier}</strong><b>RM {flight.price}</b>
        <span>{flight.from} {clock(flight.departure)} â†’ {flight.to} {clock(flight.arrival)}</span><small>{flight.stops ? flight.stops + (flight.stops === 1 ? " stop" : " stops") : "Nonstop"} Â· {flight.cabin}</small>
      </article>)}
    </section>}
    <RecommendationCards onSelect={code => setQuery({ ...query, trip: "one-way", from: "KUL", to: code })} />
    <div className="fs-tabs" aria-hidden="true">
      <Icon name="Bar" className="fs-tab-background" />
      {["Search24Px", "ExploreBlack48Dp", "Luggage24Px", "PermIdentity24Px"].map(name => <Icon key={name} name={name} />)}
      <span className="fs-home-indicator" />
    </div>
  </>;
}

export default function FlightSearch() {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(() => ({
    trip: "return", from: "KUL", to: "PVG", depart: futureDate(7), returnDate: futureDate(11), adults: 2, children: 0, bags: 0,
  }));
  const [applied, setApplied] = useState(defaultFilters);
  const [draft, setDraft] = useState(defaultFilters);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const parts = pathname.split("/").filter(Boolean);
  const root = "/" + parts[0];
  const filterPath = root + "/filters";
  const section = parts[1] === "filters" ? parts[2] : undefined;
  const filtersOpen = parts[1] === "filters";
  const childPage = Object.hasOwn(filterPages, section);

  function closePage(target, openedFromApp) {
    if (openedFromApp) navigate(-1);
    else navigate(target, { replace: true });
  }

  function search() {
    if (query.from === query.to) {
      setError("Choose different departure and arrival airports.");
      setResults(null);
      return;
    }
    setError("");
    setResults({ query, flights: findDemoFlights(query, applied) });
  }

  return <main className={"flight-shell " + (filtersOpen ? "fs-filter-view" : "fs-home-view")}>
    {childPage && filtersOpen ? <SelectionScreen key={section} section={section} filters={draft}
      onBack={() => closePage(filterPath, state?.fromFilter)}
      onApply={values => { setDraft({ ...draft, ...values }); closePage(filterPath, state?.fromFilter); }} /> :
      filtersOpen ? <FilterScreen filters={draft} setFilters={setDraft}
        onOpen={name => navigate(filterPath + "/" + name, { state: { fromFilter: true } })}
        onBack={() => { setDraft(applied); closePage(root, state?.fromHome); }}
        onApply={() => { setApplied(draft); setResults(null); closePage(root, state?.fromHome); }} /> :
        <HomeScreen query={query} setQuery={value => { setQuery(value); setError(""); setResults(null); }}
          results={results} error={error} onSearch={search}
          onFilter={() => { setDraft(applied); navigate(filterPath, { state: { fromHome: true } }); }} />}
  </main>;
}

