const form=document.querySelector("form"), status=document.querySelector("output");
const session=sessionStorage.practiceId??=crypto.randomUUID().replaceAll("-","");
let pending;
form.onsubmit=async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(!data.landmark.trim()) delete data.landmark;
  data.people=data.people ? Number(data.people) : null;
  const key=JSON.stringify(data);
  if(pending?.key!==key) pending={key,id:crypto.randomUUID()};
  form.querySelector("button").disabled=true;
  status.textContent="Sending…";
  try {
    const response=await fetch("/api/v1/reports",{method:"POST",headers:{"x-session-id":session,"content-type":"application/json"},
      body:JSON.stringify({...data,clientReportId:pending.id,channel:"app"})});
    if(!response.ok) throw Error();
    const {id}=await response.json();
    status.textContent="Practice report received. Receipt "+id;
    form.reset();
    pending=null;
  } catch {status.textContent="Receipt unconfirmed. Check the details and retry.";}
  finally {form.querySelector("button").disabled=false;}
};
