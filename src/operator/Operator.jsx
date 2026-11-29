import { useLocation } from "react-router-dom";
import { Empty } from "../customer/shared.jsx";
import { Manager } from "./Manager.jsx";
import { BookingLookup, InventoryEditor, InventoryList, ScheduleEditor, ScheduleList } from "./Staff.jsx";
import { OperatorScreen, OperationStatus, useOperatorData } from "./shared.jsx";
import "./operator.css";

export default function Operator() {
  const {pathname}=useLocation();
  const [, ,role, page, key, mode]=pathname.split("/");
  const {data,error}=useOperatorData("");
  if(!data)return <OperatorScreen title="FLAIRS" role={role}><OperationStatus error={error}/></OperatorScreen>;
  if(data.role!==role) {
    window.location.replace("/operator/"+data.role);
    return null;
  }
  if(role==="manager"){
    if(!page||page==="trends"||page==="reports"&&["revenue","bookings"].includes(key))
      return <Manager view={page} reportType={page==="reports"?key:undefined}/>;
  }
  if(role==="staff"){
    if(!page)return <ScheduleList/>;
    if(page==="add-flight")return <ScheduleEditor key={pathname} review={key==="review"}/>;
    if(page==="schedule"&&key)return <ScheduleEditor key={pathname} number={decodeURIComponent(key)} review={mode==="review"}/>;
    if(page==="inventory")return key?<InventoryEditor key={pathname} number={decodeURIComponent(key)} review={mode==="review"}/>:<InventoryList/>;
    if(page==="bookings")return <BookingLookup/>;
  }
  return <OperatorScreen title="Page unavailable" role={role} back={"/operator/"+role}><Empty>This page could not be found.</Empty></OperatorScreen>;
}
