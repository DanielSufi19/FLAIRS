import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { airports, clock, defaultFilters, filterPages, priceBounds } from "./data.js";
import { destinationCatalog, recommendDestinations } from "./recommendations.mjs";
import SearchDialog from "../customer/SearchDialog.jsx";
import { CustomerTabs } from "../customer/shared.jsx";
import { searchFlights } from "./search-results.js";
import "./flight-search.css";

const artwork = import.meta.glob("../assets/flight-search/*", { eager: true, import: "default", query: "?url" });
function asset(page, name, extension = "svg") {
  return artwork["../assets/flight-search/" + page + "-img" + name + "." + extension];
}

export function Icon({ page = "home", name, className }) {
  return <img src={asset(page, name)} alt="" className={className} />;
}

function Header({ page, title, onBack, onClear }) {
  return <header className="fs-header">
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

function Range({ label, min, max, value, onChange }) {
  const display = number => number + " h";
  const fill = ((value - min) / (max - min)) * 100;
  return <div className="fs-range">
    <div className="fs-range-heading">
      <span>{label}</span>
      <strong>{value === max ? "Any duration" : display(value)}</strong>
    </div>
    <input type="range" aria-label={label} aria-valuetext={display(value)} min={min} max={max} value={value}
      onChange={event => onChange(Number(event.target.value))} style={{ "--fill": fill + "%" }} />
    <div className="fs-range-scale" aria-hidden="true"><span>{display(min)}</span><span>{display(max)}</span></div>
  </div>;
}

const fareAmount = value => "RM " + value.toLocaleString("en-MY");

function FareEntry({ label, min, max, value, onChange }) {
  const [entry, setEntry] = useState(null);
  return <label className="fs-price-entry">
    <span>{label}</span>
    <span className="fs-price-input"><span aria-hidden="true">RM</span>
      <input type="number" inputMode="numeric" min={min} max={max} value={entry ?? value}
        onChange={event => setEntry(event.target.value)}
        onBlur={() => {
          if (entry !== null && entry.trim() && Number.isFinite(Number(entry))) {
            onChange(Math.min(max, Math.max(min, Math.round(Number(entry)))));
          }
          setEntry(null);
        }}
        onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
    </span>
  </label>;
}

function PriceRange({ minPrice, maxPrice, update }) {
  const { min, max } = priceBounds;
  const rail = useRef(null);
  const drag = useRef(null);
  const position = value => (value - min) / (max - min) * 100;
  const changeMinimum = value => update("minPrice", Math.min(value, maxPrice));
  const changeMaximum = value => update("maxPrice", Math.max(value, minPrice));

  function pointerValue(event) {
    const { left, width } = rail.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - left) / width));
    return Math.round(min + ratio * (max - min));
  }

  function moveHandle(event) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    const value = pointerValue(event);
    if (!current.handle && value !== minPrice) current.handle = value < minPrice ? "min" : "max";
    if (current.handle === "min") changeMinimum(value);
    if (current.handle === "max") changeMaximum(value);
  }

  return <div className="fs-fare">
    <div className={"fs-fare-slider fs-range" + (position(maxPrice) - position(minPrice) < 42 ? " fs-fare-close" : "")}
      style={{ "--minimum": position(minPrice) + "%", "--maximum": position(maxPrice) + "%" }}>
      <div className="fs-fare-values" aria-hidden="true">
        <span className="fs-fare-min">{fareAmount(minPrice)}</span>
        <span className="fs-fare-max">{fareAmount(maxPrice)}</span>
      </div>
      <div className="fs-fare-track" onPointerDown={event => {
        if (event.button !== 0 || drag.current) return;
        const value = pointerValue(event);
        const handle = minPrice === maxPrice ? null :
          Math.abs(value - minPrice) <= Math.abs(value - maxPrice) ? "min" : "max";
        drag.current = { pointer: event.pointerId, handle };
        event.currentTarget.setPointerCapture(event.pointerId);
        moveHandle(event);
      }} onPointerMove={moveHandle} onLostPointerCapture={() => { drag.current = null; }}>
        <div ref={rail} className="fs-fare-rail" aria-hidden="true" />
        <input type="range" aria-label="Minimum fare" aria-valuetext={fareAmount(minPrice)}
          min={min} max={max} value={minPrice} onChange={event => changeMinimum(Number(event.target.value))} />
        <input type="range" aria-label="Maximum fare" aria-valuetext={fareAmount(maxPrice)}
          min={min} max={max} value={maxPrice} onChange={event => changeMaximum(Number(event.target.value))} />
      </div>
    </div>
    <div className="fs-fare-entries">
      <FareEntry label="Minimum fare" min={min} max={maxPrice} value={minPrice} onChange={changeMinimum} />
      <FareEntry label="Maximum fare" min={minPrice} max={max} value={maxPrice} onChange={changeMaximum} />
    </div>
  </div>;
}

function TimeLimits({ departure, arrival, filters, update }) {
  return <div className="fs-time-grid">
    {[["Depart by", departure], ["Arrive by", arrival]].map(([label, key]) =>
      <label key={key}>
        <span>{label}</span>
        <input type="time" value={filters[key] === 1439 ? "" : clock(filters[key])}
          onChange={event => {
            const time = event.target.value;
            const [hours, minutes] = time.split(":").map(Number);
            update(key, time ? hours * 60 + minutes : 1439);
          }} />
      </label>)}
  </div>;
}

function FilterScreen({ filters, setFilters, onOpen, onBack, onApply, trip }) {
  function update(key, value) { setFilters(previous => ({ ...previous, [key]: value })); }

  const summary = {
    carriers: filters.carriers.join(", "), airports: [filters.fromAirport, filters.toAirport].filter(Boolean).join(" Â· "),
    class: filters.cabin === defaultFilters.cabin ? "Economy/Premium" : filters.cabin,
    stopover: filters.stopover.join(", "), countries: filters.countries.join(", "), plane: filters.plane,
  };

  return <>
    <Header page="filter" title="Flight filters" onBack={onBack} onClear={() => setFilters(defaultFilters)} />
    <div className="fs-filter-content">
    <section className="fs-panel"><h2>Fare per person, one way</h2>
      <PriceRange minPrice={filters.minPrice} maxPrice={filters.maxPrice} update={update} />
    </section>
    <section className="fs-panel">
      <h2>Stops</h2>
      <div className="fs-chips">
        {[["", "Any"], ["0", "Nonstop"], ["1", "1 stop"], ["2", "2 stops"], ["3", "3+ stops"]].map(([key, label]) =>
          <button key={key} type="button" aria-pressed={filters.stops === key} onClick={() => update("stops", key)}>{label}</button>)}
      </div>
    </section>
    <section className="fs-panel"><h2>Duration</h2>
      <Range label="Maximum flight duration" min={1} max={36}
        value={filters.duration} onChange={value => update("duration", value)} />
      {filters.stops !== "0" && <Range label="Maximum stopover duration" min={2} max={25}
        value={filters.stopoverHours} onChange={value => update("stopoverHours", value)} />}
    </section>
    <section className="fs-panel"><h2>Flight times</h2>
      <p className="fs-filter-help">Local airport times. Leave blank for any time.</p>
      <h3>Outbound</h3>
      <TimeLimits departure="departureBy" arrival="arrivalBy" filters={filters} update={update} />
      {trip === "return" && <>
        <h3>Return</h3>
        <TimeLimits departure="returnDepartureBy" arrival="returnArrivalBy" filters={filters} update={update} />
      </>}
    </section>
    <section className="fs-panel"><h2>Checked baggage</h2>
      <label className="fs-bags">
        <input type="checkbox" checked={!filters.includeWithoutBags}
          onChange={event => update("includeWithoutBags", !event.target.checked)} />
        Only show fares with checked baggage included
      </label>
    </section>
    <section className="fs-panel fs-filter-links" aria-label="More filters">
      <h2>More filters</h2>
      {Object.entries(filterPages).map(([name, page]) => <button type="button" key={name} onClick={() => onOpen(name)}>
        <span><strong>{page.title}</strong><small>{summary[name] || "Any"}</small></span><span aria-hidden="true">&#8250;</span>
      </button>)}
    </section>
    </div>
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

function RecommendationCards({ day, onSelect }) {
  const [recommendations, setRecommendations] = useState(null);
  const destinations = recommendations?.destinations;

  useEffect(() => {
    const request = new AbortController();
    setRecommendations(null);
    async function load() {
      try {
        const response = await fetch("/api/recommendations?day=" + encodeURIComponent(day), { signal: request.signal });
        if (!response.ok) throw new Error("Could not load recommendations.");
        const result = await response.json();
        if (!request.signal.aborted) setRecommendations(result);
      } catch {
        if (!request.signal.aborted) setRecommendations({ destinations: recommendDestinations(null), source: "local" });
      }
    }
    load();
    return () => request.abort();
  }, [day]);

  return <section className="fs-recommendations">
    <h2>Recommendations</h2>
    <p className="fs-recommendation-note">Sample one-way fares from Kuala Lumpur{recommendations?.source === "openai" && " · AI-ranked for you"}</p>
    {!destinations ? <p className="fs-recommendation-note" role="status">Loading destinations…</p> : !destinations.length ? <p className="fs-recommendation-note">No sample destinations are available on this date.</p> :
      <div className="fs-cards">
        {destinations.map(({ code, name, fare, reason }) => <button type="button" key={code} onClick={() => onSelect(code)}>
          <img src={recommendationImages[code] ?? artwork["../assets/flight-search/recommendation-" + code + ".jpg"]} alt="" loading="lazy" decoding="async" />
          <span>
            <strong>{name}</strong>
            <small>{destinationCatalog.find(item => item.code === code)?.country}</small>
            <small>RM {fare.toLocaleString("en-MY")}</small>
            {reason && <small>{reason}</small>}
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

function DateField({ label, value, onClick, icon }) {
  const caption = value ? new Intl.DateTimeFormat("en-MY", { weekday: "short", month: "short", day: "numeric" })
    .format(new Date(value + "T12:00:00")) : "Choose date";
  return <button type="button" aria-label={label} onClick={onClick}
    className={"fs-field fs-date" + (icon ? " fs-depart" : "")}>
    {icon && <Icon name="Event24Px" />}
    <span><small>{label === "Return date" ? "Return" : label}</small><strong>{caption}</strong></span>
  </button>;
}

function AirportField({ label, code, onClick }) {
  return <button type="button" className={"fs-field fs-airport fs-" + label.toLowerCase()} onClick={onClick}>
    <small>{label}</small><strong>{airports[code][0]}</strong><b>{code}</b>
  </button>;
}

function HomeScreen({ query, setQuery, onFilter, onSearch, error }) {
  const [dialog, setDialog] = useState("");
  return <>
    <Link to="/customer/profile" className="fs-avatar" aria-label="My profile">
      <Icon name="Mask" />
      <img src={asset("home", "WhereIsPykh3VfugHp3RoUnsplash1", "png")} alt="" />
    </Link>
    <form className="fs-search-form" onSubmit={event => { event.preventDefault(); onSearch(); }}>
      <div className="fs-toolbar">
        <button type="button" className="fs-trip" aria-label="Flight type" onClick={() => setDialog("trip")}>
          <Icon name="Icswap" /><span>{query.trip === "return" ? "Return" : "One way"}</span>
        </button>
        <div className="fs-traveler-control">
          <button type="button" className="fs-travelers" aria-label={[
            "Passengers and bags",
            query.adults + (query.adults === 1 ? " adult" : " adults"),
            query.children + (query.children === 1 ? " child" : " children"),
            (query.infants || 0) + (query.infants === 1 ? " infant" : " infants"),
            query.bags + (query.bags === 1 ? " bag" : " bags"),
          ].join(", ")} onClick={() => setDialog("travelers")}>
            <span><Icon name="Peoples" />{query.adults}</span>
            <span><Icon name="Childfriendly" />{query.children + (query.infants || 0)}</span>
            <span><Icon name="BagFill" />{query.bags}</span>
          </button>
        </div>
        <button type="button" className="fs-funnel" aria-label="Open search filters" onClick={onFilter}>
          <span aria-hidden="true" />
        </button>
      </div>
      <div className="fs-route">
        <AirportField label="From" code={query.from} onClick={() => setDialog("from")} />
        <AirportField label="To" code={query.to} onClick={() => setDialog("to")} />
        <button type="button" className="fs-swap" aria-label="Swap airports"
          onClick={() => setQuery({ ...query, from: query.to, to: query.from })}>
          <Icon name="Inverse" /><Icon name="SwapHoriz24Px" />
        </button>
      </div>
      <div className="fs-dates" data-one-way={query.trip === "one-way"}>
        <DateField label="Depart" value={query.depart} icon onClick={() => setDialog("dates")} />
        {query.trip === "return" && <DateField label="Return date" value={query.returnDate} onClick={() => setDialog("dates")} />}
      </div>
      <button type="submit" className="fs-search">Search</button>
      {error && <p className="fs-error" role="alert">{error}</p>}
    </form>
    <RecommendationCards day={query.depart} onSelect={code => setQuery({ ...query, trip: "one-way", from: "KUL", to: code })} />
    <CustomerTabs />
    {dialog && <SearchDialog kind={dialog} query={query} onClose={() => setDialog("")}
      onSave={value => { setQuery(value); setDialog(""); }} />}
  </>;
}

function readSearchSetting(key) {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}

export default function FlightSearch() {
  const { pathname, state, search: urlSearch } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(() => {
    const stored = readSearchSetting("flairs.home-search");
    const initial = stored?.depart >= futureDate(0) && airports[stored.from] && airports[stored.to] ? stored :
      { trip: "return", from: "KUL", to: "PVG", depart: futureDate(7), returnDate: futureDate(11), adults: 1, children: 0, infants: 0, bags: 0 };
    const destination = new URLSearchParams(urlSearch).get("destination");
    return Object.hasOwn(airports, destination) && destination !== "KUL" ?
      { ...initial, trip: "one-way", from: "KUL", to: destination } : initial;
  });
  const [applied, setApplied] = useState(() => ({ ...defaultFilters, ...readSearchSetting("flairs.flight-filters") }));
  const [draft, setDraft] = useState(applied);
  useEffect(() => { sessionStorage.setItem("flairs.home-search", JSON.stringify(query)); }, [query]);
  useEffect(() => { sessionStorage.setItem("flairs.flight-filters", JSON.stringify(applied)); }, [applied]);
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

  async function search(filters = applied) {
    if (query.from === query.to) {
      setError("Choose different departure and arrival airports.");
      return;
    }
    setError("");
    try {
      const result = await searchFlights(query, filters);
      navigate("/customer/results", { state: { search: result } });
    } catch (error) {
      setError(error.message || "Flight search is temporarily unavailable.");
      if (filtersOpen) navigate(root, { replace:true });
    }
  }

  return <main className={"flight-shell " + (filtersOpen ? "fs-filter-view" : "fs-home-view")}>
    {childPage && filtersOpen ? <SelectionScreen key={section} section={section} filters={draft}
      onBack={() => closePage(filterPath, state?.fromFilter)}
      onApply={values => { setDraft({ ...draft, ...values }); closePage(filterPath, state?.fromFilter); }} /> :
      filtersOpen ? <FilterScreen filters={draft} setFilters={setDraft} trip={query.trip}
        onOpen={name => navigate(filterPath + "/" + name, { state: { fromFilter: true } })}
        onBack={() => { setDraft(applied); closePage(state?.returnToResults ? "/customer/results" : root, state?.fromHome || state?.returnToResults); }}
        onApply={() => { setApplied(draft); if (state?.returnToResults && query.from !== query.to) search(draft); else closePage(root, state?.fromHome); }} /> :
        <HomeScreen query={query} setQuery={value => { setQuery(value); setError(""); }}
          error={error} onSearch={search}
          onFilter={() => { setDraft(applied); navigate(filterPath, { state: { fromHome: true } }); }} />}
  </main>;
}

