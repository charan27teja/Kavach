const form=document.querySelector("form"), status=document.querySelector("output");
const session=sessionStorage.practiceId??=crypto.randomUUID().replaceAll("-","");
let pending, outbox, retrying=false, updateQueue=()=>{};
async function retry() {
  if (!outbox || retrying || !navigator.onLine) return;
  retrying=true;
  try {
    for (const row of await outbox.pending()) {
      if (!row.payload.quick || row.failed) continue;
      const receipt=await outbox.deliver(row.payload,true);
      if (receipt===null) break;
      status.textContent=receipt ? "Practice report received. Receipt "+receipt.id : "Review this report in Resident home · My reports.";
    }
  } catch { status.textContent="Check saved reports in Resident home · My reports."; }
  finally {retrying=false;void updateQueue();}
}
if(location.pathname==="/quick") {
  navigator.serviceWorker?.register("/mobile-shell.js",{scope:"/quick"}).catch(()=>{});
  outbox=await import("./resident-client.js");
  window.addEventListener("online",retry);
  window.addEventListener("pageshow",retry);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden) void retry();});
  const queue=document.createElement("p");
  queue.setAttribute("role","status");
  form.before(queue);
  async function showQueue() {
    try {
      const rows=(await outbox.pending()).filter(row=>row.payload.quick);
      const failed=rows.filter(row=>row.failed).length;
      queue.hidden=!rows.length;
      queue.textContent=rows.length+" unconfirmed on this device"+(failed?" · "+failed+" need review in My reports":" · Retries when online");
    } catch {queue.hidden=false;queue.textContent="Cannot read this device’s saved reports.";}
  }
  updateQueue=showQueue;
  void showQueue();
  setInterval(()=>{if(!document.hidden) void retry();},6000);
  void retry();
  const {cities}=await import("./command-cities.js");
  const query=new URLSearchParams(location.search);
  const city=query.get("city")||localStorage.residentCity;
  form.elements.region.replaceChildren(...cities.map(c=>new Option(c.name,c.id,c.id===city,c.id===city)));
  for(const option of form.elements.hazard.options) {
    option.defaultSelected=option.value===query.get("hazard");
  }
}
form.onsubmit=async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(!data.landmark.trim()) delete data.landmark;
  data.people=data.people ? Number(data.people) : null;
  const key=JSON.stringify(data);
  if(!data.details.trim()) {status.textContent="Enter a description.";return;}
  if(pending?.key!==key) pending={key,id:crypto.randomUUID()};
  form.querySelector("button").disabled=true;
  status.textContent="Sending…";
  try {
    if (outbox) {
      const input={...data,clientReportId:pending.id,channel:"app"};
      const receipt=await outbox.deliver({report:input,quick:true});
      status.textContent=receipt ? "Practice report received. Receipt "+receipt.id
        : "Saved on this device. Reopen Resident home · My reports to check delivery.";
      form.reset();
      pending=null;
      return;
    }
    const response=await fetch("/api/v1/reports",{method:"POST",headers:{"x-session-id":session,"content-type":"application/json"},
      body:JSON.stringify({...data,clientReportId:pending.id,channel:"app"})});
    if(!response.ok) throw Error();
    const {id}=await response.json();
    status.textContent="Practice report received. Receipt "+id;
    form.reset();
    pending=null;
  } catch {status.textContent="Receipt unconfirmed. Check the details and retry.";}
  finally {form.querySelector("button").disabled=false;void updateQueue();}
};
