import { useSearchParams } from "react-router-dom";
import { budgets, destinationTypes } from "../travel-preferences/options.mjs";
import { Panel, Row, money } from "../customer/shared.jsx";
import { OperatorScreen, OperationStatus, useOperatorData } from "./shared.jsx";

const base="/operator/manager";
const periods={weekly:"Weekly",monthly:"Monthly",yearly:"Yearly"};
const palette=["#356ee6","#915fe8","#f59a35","#0e9b81"];

function exportReport(period,report){
  const rows=[["Period",period],["Total revenue (MYR)",report.revenue],["Total bookings",report.bookings],
    ["Occupancy (%)",report.occupancy],...Object.entries(report.cabinSales).map(([cabin,count])=>[cabin+" passengers",count])];
  const uri=URL.createObjectURL(new Blob([rows.map(row=>row.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const anchor=document.createElement("a");
  anchor.href=uri;anchor.download="flairs-"+period+"-report.csv";anchor.click();
  setTimeout(()=>URL.revokeObjectURL(uri),1000);
}

function Bars({ data, labels = {} }) {
  const entries=Object.entries(data).sort((a,b)=>b[1]-a[1]);
  const total=entries.reduce((sum,[,value])=>sum+value,0);
  if(!total)return <p className="customer-muted">No data to show yet.</p>;
  return <ul className="operator-chart">
    {entries.map(([key,value],index)=><li key={key}>
      <span>{labels[key]||key}</span><strong>{value} · {Math.round(100*value/total)}%</strong>
      <div aria-hidden="true"><i style={{width:100*value/total+"%",background:palette[index%palette.length]}}/></div>
    </li>)}
  </ul>;
}

export function Manager({ view, reportType }) {
  const [params,setParams]=useSearchParams();
  const selected=params.get("period");
  const period=Object.hasOwn(periods,selected)?selected:"monthly";
  const {data,error}=useOperatorData("/manager/analytics");
  const trends=view==="trends";
  const summary=data?.summary[period];
  const title=trends?"Preference Trends":reportType==="revenue"?"Revenue summary":reportType==="bookings"?"Booking summary":"Report & Analytics";
  const link=(type)=>base+"/reports/"+type+"?period="+period;
  return <OperatorScreen title={title} role="manager" current={trends?"trends":"reports"}
    back={reportType?base+"?period="+period:undefined}>
    {!data&&<OperationStatus error={error}/>}
    {data&&<div className="customer-chips" aria-label="Report period">
      {Object.entries(periods).map(([key,label])=><button key={key} type="button" aria-pressed={period===key} onClick={()=>setParams({period:key},{replace:true})}>{label}</button>)}
    </div>}
    {data&&trends&&<>
      <Panel title="Seat class preference"><Bars data={summary.cabinSales}/></Panel>
      <Panel title="Preferred departure time"><Bars data={data.departureTimes}/><p className="customer-muted">All confirmed bookings</p></Panel>
      <Panel title="Destination preferences"><Bars data={data.destinationTypes} labels={destinationTypes}/><p className="customer-muted">All survey responses · Share of selections</p></Panel>
      <Panel title="Flight budgets"><Bars data={data.budgets} labels={budgets}/><p className="customer-muted">All survey responses</p></Panel>
    </>}
    {summary&&!trends&&!reportType&&<>
      <div className="operator-metrics">
        <Panel><b>{money(summary.revenue)}</b><span>Total revenue</span></Panel>
        <Panel><b>{summary.bookings}</b><span>Total bookings</span></Panel>
        <Panel><b>{summary.occupancy}%</b><span>Average occupancy on booked flights</span></Panel>
      </div>
      <button className="customer-secondary operator-export" type="button" onClick={()=>exportReport(period,summary)}>Export CSV</button>
      <Panel title="Quick report">
        <Row label={periods[period]+" revenue summary"} detail="View report" to={link("revenue")}/>
        <Row label={periods[period]+" booking summary"} detail="View report" to={link("bookings")}/>
      </Panel>
    </>}
    {summary&&reportType&&<>
      <Panel title={periods[period]+" "+(reportType==="revenue"?"revenue":"bookings")}>
        {reportType==="revenue"?<Row label="Total demo revenue" detail={money(summary.revenue)}/>:
          <><Row label="Confirmed bookings" detail={String(summary.bookings)}/><Row label="Average occupancy" detail={summary.occupancy+"%"}/></>}
        <p className="customer-muted">Based on confirmed demo bookings recorded in this period.</p>
      </Panel>
      {reportType==="bookings"&&<Panel title="Travelers by cabin"><Bars data={summary.cabinSales}/></Panel>}
      <button className="customer-secondary operator-export" type="button" onClick={()=>exportReport(period,summary)}>Export CSV</button>
    </>}
  </OperatorScreen>;
}
