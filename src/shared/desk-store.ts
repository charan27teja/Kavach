import { randomUUID } from "node:crypto";
import { z } from "zod";
import { region, type Incident } from "./contracts.ts";
import { SqliteIncidents, decisionActor } from "./sqlite-incidents.ts";
import { candidates, compareReports, undoLink } from "./desk-matches.ts";
// @ts-expect-error Shared browser catalogue, as used by pehara.ts.
import { cities } from "../../public/command-cities.js";

const catalogue: {name:string;id:string;state:string}[] = cities;
const stateId = (s:string) => "state-" + s.toLowerCase().replace(/[^a-z]+/g,"-").replace(/-$/,"");
export const directory = catalogue.map(c=>({name:c.name,id:c.id,state:c.state,home:stateId(c.state)}));
export const states = [...new Set(directory.map(c=>c.home))];
export const national = "national";
export const validDesk = (desk:string) => desk === national || states.includes(desk) || directory.some(c=>c.id===desk);
const revision = z.int().positive();
const reason = z.string().trim().min(3).max(240).refine(s=>!/(?:\p{N}[\s()+.-]*){7}|@/u.test(s.normalize("NFKC")),"Keep contact details private");
const quantity = z.int().min(0).max(100);
const need = z.strictObject({boats:quantity,teams:quantity}).refine(n=>n.boats+n.teams>0);
const token = { id:z.uuid(),revision };
const pair = { parent:z.uuid(),witness:z.uuid(),revision,otherRevision:revision };
export const action = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("ask"),id:z.uuid(),need,reason,neededBy:z.iso.datetime({offset:true}),share:z.uuid().optional(),
    urgency:z.enum(["critical","urgent","standard"]).optional()}),
  z.strictObject({action:z.literal("decide"),...token,units:z.array(region).max(100),escalate:z.boolean(),reason}),
  z.strictObject({action:z.literal("move"),...token,status:z.enum(["en-route","arrived","returned"])}),
  z.strictObject({action:z.literal("join"),...pair}),
  z.strictObject({action:z.literal("separate"),...pair}),
]);
type Input = z.infer<typeof action>;
type Request = {
  exercise:true; id:string; revision:number; from:string; to:string; destination:string;
  neededBy:string; need:{boats:number;teams:number}; reason:string; units:string[];
  status:"asked"|"approved"|"declined"|"en-route"|"arrived"|"returned"; declineReason:string|null;
};
type Unit = {id:string; home:string; current:string; kind:"boats"|"teams"; booking:string|null};
export class DeskError extends Error {
  status:number;
  constructor(status:number,message:string) {super(message); this.status=status;}
}
function check(test:unknown,status=409,message="The request changed. Refresh and review it again."):asserts test {
  if (!test) throw new DeskError(status,message);
}
const permit = (ok:boolean) => check(ok,403,"This action belongs to another desk.");
const time = () => new Date().toISOString();
type Stored = {request:Request; parent:string|null; shared:string|null; urgency:string|null};
type RecordKind = "reading"|"forecast"|"warning";
type Signal = {kind:RecordKind;id:string;region:string;revision:number;at:string;source:string;data:object};

// The exercise database already has user_version=1. Keep the extension independently versioned.
export class DeskStore {
  incidents:SqliteIncidents;
  private validateRequest:(value:Request)=>void;
  constructor(incidents:SqliteIncidents,validateRequest:(value:Request)=>void=()=>{}) {
    this.incidents=incidents;
    this.validateRequest=validateRequest;
    incidents.transact(()=>{
      this.db.exec("CREATE TABLE IF NOT EXISTS desk_versions (version INTEGER PRIMARY KEY, applied TEXT NOT NULL)");
      const version = Number(this.db.prepare("SELECT max(version) AS v FROM desk_versions").get()?.v ?? 0);
      if (version>1) throw Error("Unknown coordination schema");
      if (!version) {
        this.db.exec(`
          CREATE TABLE desk_requests(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL,
            parent TEXT UNIQUE REFERENCES desk_requests(id), shared TEXT);
          CREATE TABLE desk_units(id TEXT PRIMARY KEY, home TEXT NOT NULL, current TEXT NOT NULL,
            kind TEXT NOT NULL CHECK(kind IN ('boats','teams')), booking TEXT REFERENCES desk_requests(id));
          CREATE TABLE desk_history(seq INTEGER PRIMARY KEY, request TEXT REFERENCES desk_requests(id),
            revision INTEGER NOT NULL, desk TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL,
            status TEXT NOT NULL, reason TEXT NOT NULL, UNIQUE(request,revision));
          CREATE TRIGGER desk_no_edit BEFORE UPDATE ON desk_history BEGIN SELECT RAISE(ABORT,'Append only'); END;
          CREATE TRIGGER desk_no_delete BEFORE DELETE ON desk_history BEGIN SELECT RAISE(ABORT,'Append only'); END;
          CREATE TABLE desk_signals(kind TEXT NOT NULL,id TEXT NOT NULL,region TEXT NOT NULL,revision INTEGER NOT NULL,
            at TEXT NOT NULL,source TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(kind,id,region,revision));
          CREATE INDEX desk_signal_lookup ON desk_signals(region,kind,at);
        `);
        const insert = this.db.prepare("INSERT INTO desk_units VALUES (?,?,?,?,NULL)");
        for(const home of [...states,national]) for(const kind of ["boats","teams"]) {
          for(let n=1;n<=(home===national?6:2);n++) insert.run(home+"-"+kind+"-"+n,home,home,kind);
        }
        this.db.prepare("INSERT INTO desk_versions VALUES (1,?)").run(time());
      }
      // Keep routing metadata outside the strict shared HelpRequest contract.
      this.db.exec("CREATE TABLE IF NOT EXISTS desk_urgency(request TEXT PRIMARY KEY REFERENCES desk_requests(id), urgency TEXT NOT NULL)");
      if(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='practice_requests'").get()) {
        this.db.exec(`INSERT OR IGNORE INTO desk_urgency
          SELECT r.id,json_extract(p.body,'$.urgency') FROM desk_requests r JOIN practice_requests p ON r.id=p.id
          WHERE json_extract(p.body,'$.reserve')=1`);
      }
    });
  }
  get db() {return this.incidents.db;}
  record(signal:Signal) {
    const {kind,id,region,revision,at,source,data} = signal;
    const body=JSON.stringify(data);
    const saved=this.db.prepare("INSERT OR IGNORE INTO desk_signals VALUES(?,?,?,?,?,?,?)")
      .run(kind,id,region,revision,at,source,body);
    if(!saved.changes) {
      const prior=this.db.prepare("SELECT * FROM desk_signals WHERE kind=? AND id=? AND region=? AND revision=?").get(kind,id,region,revision);
      check(prior?.body===body && prior.at===at && prior.source===source,409,"Conflicting signal revision.");
    }
  }
  private requests():Stored[] {
    return this.db.prepare(`SELECT r.*, u.urgency FROM desk_requests r
      LEFT JOIN desk_urgency u ON u.request=COALESCE(r.parent,r.id) ORDER BY r.rowid DESC`).all().map(row=>({
      request:JSON.parse(String(row.body)),parent:row.parent as string|null,shared:row.shared as string|null,
      urgency:row.urgency as string|null}));
  }
  private units() {return this.db.prepare("SELECT * FROM desk_units ORDER BY id").all() as Unit[];}
  private log(r:Request,desk:string,reason:string) {
    this.db.prepare("INSERT INTO desk_history(request,revision,desk,actor,at,status,reason) VALUES(?,?,?,?,?,?,?)")
      .run(r.id,r.revision,desk,decisionActor.getStore() ?? "exercise",time(),r.status,reason);
  }
  private insert(request:Request,parent:string|null,shared:string|null) {
    this.validateRequest(request);
    this.db.prepare("INSERT INTO desk_requests VALUES(?,?,?,?,?)")
      .run(request.id,request.revision,JSON.stringify(request),parent,shared);
    this.log(request,request.from,request.reason);
  }
  private reports() {
    // The resident app can attach a missing pin after delivery. Project it for
    // review without rewriting the submission or marking the pin as verified.
    type WithResident = Incident & {resident?:{withdrawnAt?:string;addedPoint?:Incident["report"]["point"]}};
    return this.incidents.list().map(e=>e.incident as WithResident)
      .filter(i=>!i.resident?.withdrawnAt)
      .map(i=>!i.report.point && i.resident?.addedPoint
        ? {...i,report:{...i.report,point:i.resident.addedPoint}} : i);
  }
  act(desk:string,input:Input) {
    const city=directory.find(c=>c.id===desk);
    if(input.action==="join" || input.action==="separate") {
      const {parent,witness,revision,otherRevision}=input;
      const items=this.reports().filter(i=>i.report.region===desk);
      const a=items.find(i=>i.id===parent), b=items.find(i=>i.id===witness);
      check(city && a && b,403,"Reports must belong to your city.");
      if(input.action==="join") {
        check(compareReports(a,b),409,"Review the original reports separately.");
        check(this.incidents.link(parent,revision,witness,otherRevision).ok);
      } else check(undoLink(this.incidents,parent,witness,revision,otherRevision));
      return;
    }
    this.incidents.transact(()=>{
      if(input.action==="ask") {
        check(city,403,"Only a city can start a request.");
        check(!this.db.prepare("SELECT 1 FROM desk_requests WHERE id=?").get(input.id));
        check(Date.parse(input.neededBy)>Date.now(),400,"Choose a future deadline.");
        if(input.share) permit(this.reports().some(i=>i.id===input.share && i.report.region===desk));
        this.insert({exercise:true,id:input.id,revision:1,from:desk,to:city.home,destination:desk,
          neededBy:input.neededBy,need:input.need,reason:input.reason,status:"asked",units:[],declineReason:null},null,input.share??null);
        if(input.urgency) this.db.prepare("INSERT INTO desk_urgency VALUES(?,?)").run(input.id,input.urgency);
        return;
      }
      const entry=this.requests().find(e=>e.request.id===input.id);
      check(entry && entry.request.to===desk,403,"Only the supplying desk can update this request.");
      const r=entry.request;
      check(r.revision===input.revision);
      let note:string;
      if(input.action==="decide") {
        check(r.status==="asked");
        const left={...r.need};
        const pool=this.units();
        for(const id of input.units) {
          const u=pool.find(unit=>unit.id===id);
          check(u && u.home===desk && u.current===desk && !u.booking && --left[u.kind]>=0,409,"Review the available units and requested quantities.");
          check(this.db.prepare("UPDATE desk_units SET booking=? WHERE id=? AND booking IS NULL").run(r.id,id).changes);
        }
        if(input.escalate) {
          check(desk!==national && left.boats+left.teams>0,400,"Only a state shortfall can go to national.");
          this.insert({...r,id:randomUUID(),revision:1,from:desk,to:national,need:left,reason:input.reason},r.id,null);
        }
        r.units=input.units;
        r.status=r.units.length?"approved":"declined";
        r.declineReason=r.units.length?null:input.reason;
        note=input.reason;
      } else {
        const previous={"en-route":"approved",arrived:"en-route",returned:"arrived"};
        check(previous[input.status]===r.status);
        r.status=input.status;
        note="Units "+r.status;
        if(r.status==="arrived") check(this.db.prepare("UPDATE desk_units SET current=? WHERE booking=?").run(r.destination,r.id).changes===r.units.length);
        if(r.status==="returned") check(this.db.prepare("UPDATE desk_units SET current=home,booking=NULL WHERE booking=?").run(r.id).changes===r.units.length);
      }
      r.revision++;
      this.validateRequest(r);
      check(this.db.prepare("UPDATE desk_requests SET revision=?,body=? WHERE id=? AND revision=?")
        .run(r.revision,JSON.stringify(r),r.id,input.revision).changes);
      this.log(r,desk,note);
    });
  }
  view(desk:string) {
    permit(validDesk(desk));
    const country=desk===national, state=states.includes(desk);
    const scope=directory.filter(c=>country || c.home===desk || c.id===desk);
    const allowed=new Set(scope.map(c=>c.id));
    const requests=this.requests().filter(({request:r})=>r.to===desk || r.from===desk || r.destination===desk);
    const requestIds=new Set(requests.map(e=>e.request.id));
    const units=this.units().filter(u=>u.home===desk || (u.booking && requestIds.has(u.booking)));
    const items=this.reports().filter(i=>allowed.has(i.report.region));
    const ids=new Set(items.map(i=>i.id));
    const links=this.incidents.links().filter(l=>ids.has(String(l.witness)));
    const witnesses=new Set(links.map(l=>l.witness));
    const shared=new Set(requests.map(e=>e.shared));
    const signals=this.db.prepare(`SELECT s.* FROM desk_signals s WHERE NOT EXISTS
      (SELECT 1 FROM desk_signals t WHERE s.kind=t.kind AND s.id=t.id AND s.region=t.region AND t.revision>s.revision)`).all()
      .filter(s=>allowed.has(String(s.region)) && (s.kind==="warning" || (!country && !state && s.kind==="forecast")))
      .map(({body,kind,id,region,revision,at,source})=>({kind:String(kind),id:String(id),region:String(region),
        revision:Number(revision),at:String(at),source:String(source),data:JSON.parse(String(body))}))
      .filter(s=>s.data.active!==false);
    const active=items.filter(i=>!witnesses.has(i.id) && i.status!=="rescued");
    const cityUnits=JSON.parse(String(this.db.prepare("SELECT snapshot FROM rescue WHERE id=1").get()?.snapshot??'{"units":[]}')).units as
      {id:string;name:string;point:unknown;paused:boolean;region:string}[];
    const busy=new Set(this.db.prepare("SELECT unit FROM reservations").all().map(u=>u.unit));
    if(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='practice_loans'").get()) {
      for(const loan of this.db.prepare("SELECT unit FROM practice_loans").all()) busy.add(loan.unit);
    }
    const totals=scope.map(c=>{
      const list=active.filter(i=>i.report.region===c.id);
      return {...c,open:list.length,waiting:list.reduce((s,i)=>s+(i.outstanding??0),0),unknown:list.filter(i=>i.outstanding===null).length,
        free:cityUnits.filter(u=>u.region===c.id && !u.paused && !busy.has(u.id)).length};
    });
    const history=this.db.prepare("SELECT request,revision,desk,at,status,reason FROM desk_history ORDER BY seq").all()
      .filter(e=>requestIds.has(String(e.request)));
    const positions=new Map(active.flatMap(i=>(i.runs ?? [i]).flatMap(r=>r.unitId && r.lastPosition ? [[r.unitId,r.lastPosition] as const] : [])));
    const cityOnly=country||state ? {} : {
      links, matches:candidates(items,links),
      crews:cityUnits.filter(u=>u.region===desk).map(({id,name,point})=>{
        const last=positions.get(id);
        return {id,name,point:last?.point??point,...(last?{reportedAt:last.at}:{})};
      }),
      reports:items.map(({id,report,revision,status,outstanding,verifiedPoint,receivedAt})=>({id,report,revision,status,outstanding,verifiedPoint,receivedAt}))
    };
    return {exercise:true,desk,totals,requests,history,units,signals,...cityOnly,
      shared:items.filter(i=>shared.has(i.id)).map(i=>({id:i.id,hazard:i.report.hazard,priority:i.report.priority,status:i.status,people:i.report.people}))};
  }
}
