import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import TravelSurvey from "./travel-preferences/TravelSurvey.jsx";
import Operator from "./operator/Operator.jsx";
import Customer from "./customer/Customer.jsx";
import FlightSearch from "./flight-search/FlightSearch.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/travel-preferences" element={<TravelSurvey />} />
        <Route path="/home/*" element={<FlightSearch />} />
        <Route path="/operator/*" element={<Operator />} />
        <Route path="/customer/*" element={<Customer />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
