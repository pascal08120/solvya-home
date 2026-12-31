class SolvyaHomePanel extends HTMLElement {
  static VERSION = "0.24.1";
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.clock48=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",hourCycle:"h23"});
    this.angle = 35;
    this.cfg = null;
    this.loading = false;
    this.night = false;
    this.period = "day";
    this.graphScale = "full";
    this.summaryCurveVisible={solar:true,battery:true,grid:true,house:true};
    this.compareEnergySource="gaz";
    this.gridPositiveExport = null;
    this.batPositiveCharge = null;
    this.historyData = [];
    this.historyError = "";
    this.historyBusy = false;
    this.section = "nexus";
    this.energyView = "day";
    this.evHistory = null;
    this.evHistoryBusy = false;
    this.evHistoryMessage = "Historique de recharge non chargé.";
    this.evHistorySource = null;
    this.applianceHistory = null;
    this.applianceCycles = {};
    this.applianceMonthRecords = [];
    this.applianceMonthBusy = false;
    this.applianceMonthLoaded = null;
    this.applianceMonthMessage = "Choisis un mois pour analyser les cycles conservés par Home Assistant.";
    this.applianceMonth = this.parisToday().slice(0,7);
    this.applianceCycleMessage = "Ouvre Appareils pour calculer les derniers cycles.";
    this.applianceHistoryBusy = false;
    this.applianceHistoryMessage = "Ouvre Appareils pour charger les courbes des dernières 24 heures.";
    this.edfData=null;this.edfMessage="CSV EDF à charger";
    this.pv2026Stats=null;this.pv2026Busy=false;this.pv2026Message="Historique solaire à récupérer.";
    this.dailyEdf2026=new Map();this.dailySolar2026=new Map();
    this.edfSource2026=new Map();
    this.tempoSplit2026=new Map();
    this.dailyCosts2026=new Map();
    this.dailyCostsMessage="Coûts journaliers externes non importés.";
    this.solarSavings2026=new Map();
    this.solarSavingsMessage="En attente de flux solaires vérifiés.";
    this.tempoArchive2026=new Map();
    this.tempoPending2026=new Map();
    this.tempoArchiveMessage="Archive Tempo : chargement en cours.";
    this.tempoArchiveLoadDay=null;
    this.tempoArchiveBusy=false;
    this.tempoSplitMessage="Répartition Tempo 2026 non chargée.";
    this.deyeMonthly2026=new Map();this.deyeMonthlyStatus="Historique mensuel Deye non chargé.";
    const parts2026=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const datePart=x=>parts2026.find(p=>p.type===x)?.value;
    const parisToday=datePart("year")+"-"+datePart("month")+"-"+datePart("day");
    this.dailyDate2026=parisToday.startsWith("2026-")?parisToday:"2026-12-31";
    this.dailySolarStatus="Production journalière non importée.";
    this.dailyCostStatus="Coût historique non renseigné.";
  }
  connectedCallback(){
    if(!this.timer55)this.timer55=setInterval(()=>{if(this.cfg&&this._hass){this.renderPlan52();this.storage24();this.update61();this.render65();if(this.section==="nexus")this.render63();if(this.section==="savings"){this.readArchive48();this.render69(this.parisToday());}if(this.section==="night")this.read62();}},60000);
  }
  disconnectedCallback(){
    this.resize61?.disconnect();this.host61=null;
    clearTimeout(this.timer48);
    clearTimeout(this.timer62);
    clearInterval(this.timer55);this.timer55=null;
  }
  set hass(hass) {
    this._hass = hass;
    if (!this.cfg && !this.loading) {
      this.loading = true;
      hass.callWS({type:"solvya_home/config"}).then((config)=>{
        this.cfg = config;
        this.render();
        this.read73();
        this.loadHistory();
        this.loadEdf2026();
        this.loadDailySolar2026();
        this.loadTempoSplit2026();
        this.loadDailyCosts2026();
        this.loadSolarSavings2026();
        this.loadTempoArchive2026();
        this.loadDeyeMonthly2026();
        this.loadPv2026Stats();
      }).catch((error)=>{
        this.loading = false;
        this.shadowRoot.textContent = "Configuration Solvya indisponible : " + error;
      });
    } else if (this.cfg) {
      this.render();
    }
  }
  entity(key) { return this._hass?.states?.[this.cfg?.[key]]; }
  number(key) {
    const entity = this.entity(key);
    if (!entity || !Number.isFinite(Number(entity.state)) ||
        ["unknown","unavailable",""].includes(entity.state)) return null;
    return Number(entity.state);
  }
  watts(key) {
    const value = this.number(key);
    const unit = this.entity(key)?.attributes?.unit_of_measurement;
    return value === null ? null : unit === "kW" ? value * 1000 : unit === "W" ? value : null;
  }
  // Multi-source totals are only valid when ALL configured entities use power
  // units and have valid readings. A partial sum can be dangerously misleading.
  idsFor(key) {
    const extras={solar:"solar_sources",battery:"battery_sources",soc:"battery_levels"};
    const ids=[this.cfg?.[key],...(this.cfg?.[extras[key]]||[])].filter(Boolean);
    return [...new Set(ids)];
  }
  selectedStatus(key) {
    const ids=this.idsFor(key);
    const expected=key==="soc"?"%":"W ou kW";
    const wrong=[],missing=[];
    for(const id of ids){
      const state=this._hass?.states?.[id];
      if(!state||["unknown","unavailable",""].includes(state.state)||!Number.isFinite(Number(state.state))) {
        missing.push(id);continue;
      }
      const unit=state.attributes?.unit_of_measurement;
      if(key==="soc"?unit!=="%":unit!=="W"&&unit!=="kW")wrong.push(id);
    }
    return {ids,wrong,missing,expected};
  }
  grouped(key) {
    const status=this.selectedStatus(key);
    if(!status.ids.length||status.wrong.length||status.missing.length)return null;
    return status.ids.reduce((sum,id)=>{
      const state=this._hass.states[id];
      return sum+Number(state.state)*(state.attributes.unit_of_measurement==="kW"?1000:1);
    },0);
  }
  power(key) {
    // The Linky meter measures net grid exchange, not total house load.
    if(key==="house"&&this.cfg?.house&&this.cfg.house===this.cfg?.grid)return null;
    if(key==="solar"||key==="battery")return this.grouped(key);
    return this.watts(key);
  }
  tempoStatus(){
    const states=this._hass?.states||{};
    const hcIds=[
      "binary_sensor.rte_tempo_heures_creuses",
      "binary_sensor.tempo_heures_creuses",
      "binary_sensor.tempo_heures_creuses_2"
    ];
    const id=hcIds.find(key=>states[key]&&["on","off"].includes(states[key].state));
    const hc=id?states[id].state==="on":null;
    const colorIds=[
      "sensor.tempo_couleur_du_jour",
      "sensor.tempo_couleur_jour",
      "sensor.rte_tempo_couleur_actuelle",
      "sensor.rte_tempo_couleur_du_jour"
    ];
    const colorId=colorIds.find(key=>{
      const v=states[key]?.state;
      return v&&!["unavailable","unknown",""].includes(v);
    });
    const color=colorId?states[colorId].state:null;
    return {hc,id,color,colorId};
  }
  batteryCharging(){
    // Zendure HA: output_pack_power = battery charge; pack_input_power =
    // battery discharge. Charging source (PV or AC grid) is not identified here.
    let charge=0,discharge=0;
    const devices=[];
    for(const device of this.zendureControllers()){
      const base="sensor."+device.prefix;
      const c=this.observed(base+"_output_pack_power","W");
      const d=this.observed(base+"_pack_input_power","W");
      devices.push({name:device.name,charge:c,discharge:d,home:this.observed(base+"_output_home_power","W")});
      if(c!==null)charge+=c;
      if(d!==null)discharge+=d;
    }
    const chargeAvailable=devices.filter(x=>x.charge!==null).length;
    const dischargeAvailable=devices.filter(x=>x.discharge!==null).length;
    return {charge:chargeAvailable===devices.length?charge:null,
      discharge:dischargeAvailable===devices.length?discharge:null,
      home:devices.every(x=>x.home!==null)?devices.reduce((sum,x)=>sum+x.home,0):null,
      chargeAvailable,dischargeAvailable,devices};
  }
  renderCharging(){
    const status=this.shadowRoot?.getElementById("charging-status");
    const detail=this.shadowRoot?.getElementById("charging-detail");
    const tempo=this.shadowRoot?.getElementById("tempo-status");
    if(!status||!detail||!tempo)return;
    const data=this.batteryCharging();
    const t=this.tempoStatus();
    const partial=data.chargeAvailable!==data.devices.length;
    const power=partial?null:data.charge;
    const active=power!==null&&power>=10;
    status.textContent=power===null?"Mesures de recharge incomplètes":active?
      "Batteries en charge · "+this.fmt(power,"W"):"Batteries non chargées";
    status.style.color=active?"#6ee7b7":"";
    detail.textContent=partial?
      "Mesures disponibles sur "+data.chargeAvailable+" / 5 contrôleurs.":
      "Charge : "+this.fmt(data.charge,"W")+" · Décharge : "+this.fmt(data.discharge,"W")+
      " · Sortie maison "+this.fmt(data.home,"W")+". Origine solaire ou réseau non déterminée.";
    tempo.textContent="Tempo : "+(t.hc===null?"HC/HP non disponible":
      t.hc?"Heures creuses (HC)":"Heures pleines (HP)")+
      (t.color?" · Couleur du jour : "+t.color:" · Couleur non renseignée");
    const rows=this.shadowRoot.getElementById("charging-by-device");
    if(!rows)return;
    rows.replaceChildren();
    for(const d of data.devices){
      const p=document.createElement("p");p.className="controller-row";
      const label=document.createElement("span");label.textContent=d.name;
      const value=document.createElement("b");
      value.textContent="Charge : "+this.fmt(d.charge,"W")+
        " · Décharge : "+this.fmt(d.discharge,"W")+" · Maison "+this.fmt(d.home,"W");
      p.append(label,value);rows.append(p);
    }
  }
  houseBalance(){
    const solar=this.power("solar"),grid=this.power("grid");
    if(solar===null||grid===null||solar<0)return null;
    let discharge=0,charge=0;
    const controllers=[];
    for(const device of this.zendureControllers()){
      const prefix="sensor."+device.prefix;
      const d=this.observed(prefix+"_pack_input_power","W");
      const c=this.observed(prefix+"_output_pack_power","W");
      if(d===null||c===null||d<0||c<0)return null;
      discharge+=d;charge+=c;
      controllers.push({name:device.name,discharge:d,charge:c});
    }
    const positiveExport=this.gridPositiveExport===null
      ?Boolean(this.cfg?.grid_positive_export):this.gridPositiveExport;
    const signedGrid=positiveExport?-grid:grid;
    const total=solar+discharge-charge+signedGrid;
    return {solar,grid,signedGrid,discharge,charge,total,controllers};
  }
  houseEstimate(){
    const balance=this.houseBalance();
    if(!balance||balance.total<0||!Number.isFinite(balance.total))return null;
    return balance.total;
  }
  renderHouseBalance(){
    const note=this.shadowRoot?.getElementById("house-balance");
    if(!note)return;
    const b=this.houseBalance();
    if(!b||!Number.isFinite(b.total)||b.total<0){
      note.textContent="Bilan maison indisponible : une ou plusieurs mesures de puissance solaire, réseau ou batterie manquent.";
      return;
    }
    const f=n=>Math.round(n).toLocaleString("fr-FR");
    note.textContent="Bilan provisoire (non validé) : solaire "+f(b.solar)+" W + Zendure sortie supposée "+
      f(b.discharge)+" W − Zendure charge supposée "+f(b.charge)+
      " W + réseau signé "+f(b.signedGrid)+" W = ≈ "+f(b.total)+
      " W. Sens Zendure et couverture du Shelly solaire encore à valider.";
  }
  socValue() {
    const status=this.selectedStatus("soc");
    if(!status.ids.length||status.wrong.length||status.missing.length)return null;
    const values=status.ids.map(id=>Number(this._hass.states[id].state));
    if(values.some(v=>v<0||v>100))return null;
    return values.reduce((a,b)=>a+b,0)/values.length;
  }
  evPaused() {
    // Charger telemetry is unavailable: do not infer a paused recharge or a measured 0 W.
    const status=this.selectedStatus("ev");
    return status.ids.length>0&&status.missing.length>0&&!status.wrong.length;
  }
  value(key) {
    if(key==="ev"&&this.evPaused())return "Borne hors ligne";
    if(key==="house"&&this.cfg?.house&&this.cfg.house===this.cfg?.grid){
      const estimate=this.houseEstimate();
      return estimate===null?"—":"≈ "+Math.round(estimate).toLocaleString("fr-FR")+" W";
    }
    if(key==="soc"){
      // Same 14-pack capacity-weighted SOC as the energy cockpit.
      // A missing controller-level SOC must not change this total.
      const energy=this.storageEnergy();
      if(!energy.complete||energy.accounted<=0)return "—";
      return (100*energy.stored/energy.accounted)
        .toLocaleString("fr-FR",{maximumFractionDigits:1})+" %";
    }
    const val=this.power(key);
    return val===null||(["solar","ev","water"].includes(key)&&val<0)?"—":Math.round(val).toLocaleString("fr-FR")+" W";
  }
  issue(key){
    if(key==="ev"&&this.evPaused())return "";
    const status=this.selectedStatus(key);
    if(!status.ids.length)return "Capteur non configuré.";
    if(status.wrong.length){
      const units=status.wrong.map(id=>{
        const state=this._hass?.states?.[id];
        return (state?.attributes?.unit_of_measurement||"sans unité")+" ("+id+")";
      });
      return "⚠ Unité incorrecte : "+units.join(", ")+". Attendu : "+status.expected+".";
    }
    if(status.missing.length)return "Mesure indisponible : "+status.missing.join(", ")+".";
    if(key==="house"&&this.cfg?.house&&this.cfg.house===this.cfg?.grid)
      return this.houseEstimate()===null
        ?"Estimation indisponible : vérifier les 5 couples charge/décharge Zendure, le solaire, le solde Enedis et les signes."
        :"≈ Estimation calculée = solaire + décharges Zendure − charges Zendure + solde Enedis signé. À valider : sens des capteurs et circuits mesurés.";
    if(key==="soc"&&this.socValue()===null)return "Pourcentage hors de la plage 0–100 %.";
    if(key!=="soc"&&this.power(key)===null)return "Mesure indisponible.";
    if(["solar","ev","water"].includes(key)&&this.power(key)<0)
      return "⚠ Puissance négative : vérifier le sens et le capteur sélectionné.";
    return "";
  }
  historyDefinitions(){
    const choices=[
      {key:"solar",id:this.cfg?.solar||(this.cfg?.solar_sources||[])[0],color:"#facc15",label:"Solaire"},
      {key:"house",id:this.cfg?.house,color:"#38bdf8",label:"Maison"},
      {key:"battery",id:this.cfg?.battery||(this.cfg?.battery_sources||[])[0],color:"#34d399",label:"Zendure (capteur)"},
      {key:"grid",id:this.cfg?.grid,color:"#a78bfa",label:"Réseau"}
    ];
    return choices.filter(d=>{
      if(d.key==="house"&&d.id===this.cfg?.grid)return false;
      const state=this._hass?.states?.[d.id];
      return d.id&&state&&["W","kW"].includes(state.attributes?.unit_of_measurement);
    });
  }
  async loadHistory(){
    if(!this.cfg||!this._hass||this.historyBusy)return;
    const defs=this.historyDefinitions();
    this.historySeries=[];
    this.historyBusy=true;
    this.historyError="";
    this.drawHistory();
    if(!defs.length){
      this.historyBusy=false;
      this.historyError="Aucun historique : sélectionnez au moins un capteur de puissance W ou kW.";
      this.drawHistory();return;
    }
    const end=new Date(),start=new Date(end);
    const days={day:1,week:7,month:30,year:365}[this.period]||1;
    start.setDate(start.getDate()-days);
    try{
      const ids=[...new Set(defs.map(d=>d.id))];
      let response={};
      if(days<=7){
        // HA's history WS endpoint is a streamed/subscription API. callWS can
        // return an empty acknowledgement, not its compressed historical data.
        // The REST history endpoint returns the fully formed historical states.
        if(!this._hass.callApi)throw new Error("api_history_missing");
        const filter=encodeURIComponent(ids.join(","));
        const from=encodeURIComponent(start.toISOString());
        const until=encodeURIComponent(end.toISOString());
        response=await this._hass.callApi("GET",
          "history/period/"+from+"?filter_entity_id="+filter+
          "&end_time="+until+"&minimal_response=0&no_attributes=1&significant_changes_only=0");
      } else {
        response=await this._hass.callWS({
          type:"recorder/statistics_during_period",
          start_time:start.toISOString(),end_time:end.toISOString(),
          statistic_ids:ids,period:days===30?"day":"month",types:["mean"]
        });
      }
      this.historySeries=defs.map(d=>{
        const entries=days<=7?
          this.extractHistoryEntries(response,d.id):
          (Array.isArray(response?.[d.id])?response[d.id]:[]);
        const unit=this._hass.states[d.id]?.attributes?.unit_of_measurement;
        const points=entries.map(p=>{
          const raw=days<=7?(p.state??p.s):p.mean;
          const time=days<=7?(p.last_changed??p.last_updated??p.lc??p.lu):p.start;
          // Statistics timestamps are milliseconds; compact history timestamps
          // are seconds. Full REST history timestamps are ISO strings.
          const t=typeof time==="number"?(time>1e11?time:time*1000):Date.parse(time);
          const val=raw===null||raw===undefined||raw===""?NaN:Number(raw);
          return {t,y:unit==="kW"?val*1000:val};
        }).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.t>=start.getTime()&&p.t<=end.getTime())
          .sort((a,b)=>a.t-b.t);
        return {...d,points};
      }).filter(d=>d.points.length>0);
      if(!this.historySeries.length)
        this.historyError=days>7?"Aucune statistique longue durée : vérifier state_class: measurement et Recorder pour les capteurs W.":"Aucun état historique : vérifier l’historique natif et la configuration Recorder de ces capteurs.";
      else this.historyError=this.historySeries.map(d=>d.label+" : "+d.points.length+" points").join(" · ");
    }catch(error){
      this.historySeries=[];
      this.historyError="Erreur de lecture historique ("+(error?.message||"inconnue")+"). Vérifier Recorder et l’accès à l’historique.";
    }finally{
      this.historyBusy=false;
      this.drawHistory();
    }
  }
  extractHistoryEntries(response,id){
    if(Array.isArray(response)){
      if(response.length&&Array.isArray(response[0])){
        const group=response.find(group=>group.some(item=>item?.entity_id===id));
        return group||[];
      }
      return response.filter(item=>item?.entity_id===id);
    }
    // The compressed WS stream wraps state arrays in {states: {[id]: []}}.
    const source=response?.states||response;
    return Array.isArray(source?.[id])?source[id]:[];
  }
  graphPoints(points,t0,t1){
    // Min/max envelope for each horizontal pixel bucket; retains local spikes
    // while limiting a 13,000-state trace to ~1,200 SVG vertices.
    if(points.length<=1400)return points;
    const bins=new Map();
    for(const p of points){
      const bin=Math.max(0,Math.min(580,Math.floor((p.t-t0)/Math.max(1,t1-t0)*580)));
      if(!bins.has(bin))bins.set(bin,{first:p,last:p,min:p,max:p});
      const b=bins.get(bin);
      b.last=p;
      if(p.y<b.min.y)b.min=p;
      if(p.y>b.max.y)b.max=p;
    }
    const result=[];
    for(const b of bins.values()){
      const candidates=[b.first,b.min,b.max,b.last].sort((a,c)=>a.t-c.t);
      for(const p of candidates)if(result[result.length-1]!==p)result.push(p);
    }
    return result;
  }
  drawHistory(){
    const root=this.shadowRoot;
    const graph=root.getElementById("historygraph");
    if(!graph)return;
    const notice=root.getElementById("historynotice");
    if(notice)notice.textContent=this.historyBusy?"Chargement des données Home Assistant…":
      this.historyError||"Courbes des puissances enregistrées (W). Aucun chiffre simulé.";
    graph.replaceChildren();
    const NS="http://www.w3.org/2000/svg";
    const series=(this.historySeries||[]).filter(d=>this.summaryCurveVisible[d.key]!==false);
    const add=(tag,attrs,textContent)=>{
      const e=document.createElementNS(NS,tag);
      for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
      if(textContent!==undefined)e.textContent=textContent;
      graph.append(e);return e;
    };
    const L=58,R=15,T=30,B=32,W=655,H=200;
    if(!series.length){
      // A clearly labelled empty axis is preferable to the previous black box.
      for(let i=0;i<5;i++){
        const y=T+i*(H-T-B)/4;
        add("line",{x1:L,x2:W-R,y1:y,y2:y,stroke:"currentColor",opacity:".12"});
      }
      add("text",{x:W/2,y:100,"text-anchor":"middle",fill:"#93a7b5","font-size":13},
        this.historyBusy?"Chargement…":"Aucune courbe disponible pour la période");
      this.drawNexusGraph();
      return;
    }
    const points=series.flatMap(x=>x.points);
    // Full scale preserves all real events. Optional centered scale clips only
    // the VIEW to percentiles; data and event counts are never removed.
    let min=Math.min(0,...points.map(p=>p.y));
    let max=Math.max(1,...points.map(p=>p.y));
    if(this.graphScale==="centered"&&points.length>=30){
      const ordered=points.map(p=>p.y).sort((a,b)=>a-b);
      const q=p=>ordered[Math.floor(p*(ordered.length-1))];
      const low=q(.02),high=q(.98);
      if(high>low){min=Math.min(0,low);max=Math.max(1,high);}
    }
    const offscreen=this.graphScale==="centered"?
      points.filter(p=>p.y<min||p.y>max).length:0;
    if(notice&&this.graphScale==="centered")
      notice.textContent=(this.historyError||"Historique")+
        " · Échelle centrée (2–98 %) : "+offscreen+
        " mesures au-delà de l’échelle, conservées dans les données. Vue complète pour les voir.";
    const t0=Math.min(...points.map(p=>p.t));
    const t1=Math.max(...points.map(p=>p.t));
    const xFor=time=>L+(time-t0)/Math.max(1,t1-t0)*(W-L-R);
    const yFor=value=>T+(max-value)/Math.max(1,max-min)*(H-T-B);
    for(let i=0;i<5;i++){
      const v=min+(max-min)*i/4;
      const y=yFor(v);
      add("line",{x1:L,x2:W-R,y1:y,y2:y,stroke:"currentColor",opacity:".16"});
      add("text",{x:4,y:y+4,fill:"#9aa9b6","font-size":11},
        Math.abs(v)>=1000?(v/1000).toFixed(1)+" kW":Math.round(v)+" W");
    }
    // Make the signed grid exchange zero line easy to locate.
    if(min<0&&max>0)add("line",{x1:L,x2:W-R,y1:yFor(0),y2:yFor(0),stroke:"#f8fafc",opacity:".42","stroke-dasharray":"4 5"});
    for(let i=0;i<5;i++){
      const t=t0+(t1-t0)*i/4;
      const date=new Date(t);
      const label=(this.period==="day"||this.period==="week")?
        date.toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"})+" "+
        date.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):
        date.toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"});
      add("text",{x:L+i*(W-L-R)/4,y:H-7,"text-anchor":"middle",fill:"#9aa9b6","font-size":10},label);
    }
    series.forEach((d,i)=>{
      if(d.points.length>=2){
        add("polyline",{
          points:this.graphPoints(d.points,Math.min(...points.map(p=>p.t)),
            Math.max(...points.map(p=>p.t))).map(p=>
            xFor(p.t).toFixed(2)+","+Math.max(T,Math.min(H-B,yFor(p.y))).toFixed(2)).join(" "),
          fill:"none",stroke:d.color,"stroke-width":2.5,"stroke-linejoin":"round",
          "stroke-linecap":"round"
        });
      }else{
        const p=d.points[0];
        add("circle",{cx:xFor(p.t),cy:yFor(p.y),r:3,fill:d.color});
      }
      add("text",{x:L+i*140,y:16,fill:d.color,"font-size":12},"● "+d.label);
      const samples=d.points,step=Math.max(1,Math.ceil(samples.length/40));
      for(let j=0;j<samples.length;j+=step){
        const p=samples[j],point=add("circle",{
          cx:xFor(p.t),cy:Math.max(T,Math.min(H-B,yFor(p.y))),r:3.2,
          fill:d.color,opacity:".14",stroke:d.color,"stroke-width":1});
        const title=document.createElementNS(NS,"title");
        title.textContent=d.label+" · "+new Date(p.t).toLocaleString("fr-FR")+
          " · "+p.y.toLocaleString("fr-FR",{maximumFractionDigits:1})+" W";
        point.append(title);
      }
    });
    this.drawNexusGraph();
  }
  render() {
    const root = this.shadowRoot;
    if (!root.querySelector("main")) {
      root.innerHTML = `<style>
        :host{display:block;color:var(--primary-text-color);background:var(--primary-background-color);min-height:100vh;font-family:system-ui}
        main{max-width:1500px;margin:auto;padding:18px 22px}
        header{display:flex;align-items:center;gap:12px;border-bottom:1px solid #ffffff0f;padding-bottom:12px}
        h1{font-size:28px;letter-spacing:2px;margin:0;color:#7fe58e}
        small,.note{opacity:.75}
        .hero{border-radius:22px;background:radial-gradient(ellipse at 48% 12%,#356b75,#173b50 52%,#102334);color:white;margin-top:18px;padding:14px;box-shadow:0 12px 40px #0002;overflow:hidden}
        .scene-wrap{position:relative;overflow:hidden;isolation:isolate;border-radius:17px;margin-top:12px;background:#102334 url("/local/solvya-v06-scene.jpg?v=062") center center / cover no-repeat;min-height:320px}
        .scene-wrap .scene-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .5s ease}
        .scene-wrap.has-photo .scene-photo{opacity:0}
        .scene-wrap.has-photo #mesh{display:none}
        .scene-wrap.has-photo > svg{opacity:0;pointer-events:none}
        .scene-wrap > svg{display:block;width:100%;height:auto;max-height:none;aspect-ratio:16/9}
        .scene-wrap:after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#07182733 0%,transparent 35%,#07182755 100%);z-index:1}
        .scene-overlay{position:absolute;inset:0;z-index:2;pointer-events:none;display:none}
        .scene-wrap.has-photo .scene-overlay{display:block}
        .scene-flow{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
        .scene-flow path{fill:none;stroke-width:3;stroke-linecap:round;stroke-dasharray:3 10;animation:travel 1.4s linear infinite;opacity:.92;filter:drop-shadow(0 0 4px currentColor)}
        .scene-tag{position:absolute;background:#031625d9;color:#fff;border:1px solid #67e5a099;border-radius:12px;padding:7px 12px;min-width:105px;backdrop-filter:blur(8px);box-shadow:0 6px 20px #0007;font-size:12px}
        .scene-tag strong{display:block;font-size:clamp(12px,1.4vw,18px);margin-top:3px}
        .scene-tag span{opacity:.9;font-size:clamp(9px,1vw,12px)}
        .tag-solar{top:12%;left:55%;transform:translateX(-50%)}
        .tag-grid{top:10%;right:2%}
        .tag-battery{top:40%;left:2%}
        .tag-house{top:46%;left:55%}
        .tag-ev{top:66%;right:2%}
        .scene-caption{position:absolute;bottom:2%;left:2%;font-size:11px;padding:5px 8px;background:#061725a8;border-radius:6px;color:#e3faf0}
        .dashboard-highlights{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:14px}
        @media(min-width:950px){
          #home-section{display:grid;grid-template-columns:minmax(205px,245px) minmax(0,1fr);column-gap:13px;align-items:start}
          #home-section .hero{grid-column:2;grid-row:1}
          #home-section>.tiles{grid-column:1;grid-row:1;display:flex;flex-direction:column;gap:8px;margin-top:18px}
          #home-section>.tiles .tile{padding:10px 12px;min-height:0}
          #home-section>.tiles .val{font-size:21px;margin-top:3px}
          /* Each full-width panel gets its own row. Never use a broad
             section.tile selector here: it used to force Recharge and
             Diagnostic into the same row as the history, causing overlap. */
          #home-section>.charging-panel{grid-column:1 / -1;grid-row:2;min-width:0}
          #home-section>#house-balance{grid-column:1 / -1;grid-row:3;min-width:0;margin:8px 0}
          #home-section>.v7-sections{grid-column:1 / -1;grid-row:4;min-width:0}
          #home-section>.sensor-diagnostics{grid-column:1 / -1;grid-row:5;min-width:0}
          #home-section>.data-disclaimer{grid-column:1 / -1;grid-row:6;min-width:0}
          #home-section{row-gap:14px}
          #home-section .scene-wrap{min-height:400px}
        }
        .photo-warning{font-size:12px;border:1px solid #f59e0b66;padding:10px 12px;border-radius:10px;background:#1a2934;color:#ffdaa0;margin-top:10px}

        .dashboard-highlights .tile{margin:0;border-color:#1b5b67}
        .charging-panel{margin-top:13px;border-color:#1b5b67}
        .charging-panel details{font-size:12px;cursor:pointer}
        .charging-panel .controller-row{flex-wrap:wrap}
        .section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:14px 0}
        @media(max-width:680px){main{padding:10px}h1{font-size:21px}.hero{padding:9px}.scene-tag{min-width:0;padding:4px 6px;border-radius:8px}.tag-grid{top:5%}.tag-battery{left:1%}.tag-ev{bottom:2%;top:auto}.scene-caption{display:none}.scene-wrap{min-height:220px}}

        svg{width:100%;height:auto;max-height:390px}
        #night-section{container-type:inline-size;color:#e5f7ff;margin:14px 0}
        #night-section .head62{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
        #night-section h2{margin:0 auto 0 0;font-size:23px}
        #night-section h3{margin:0 0 14px;font-size:16px}
        #night-section input,#night-section button{background:#102d45;border:1px solid #337089;border-radius:10px;color:#dcf6ff;padding:10px;max-width:100%;box-sizing:border-box;color-scheme:dark;font:inherit}
        #night-section .night62-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}
        #night-section .night62-grid.two{grid-template-columns:repeat(2,minmax(0,1fr))}
        #night-section .night62-grid article,#night-section .night62-box{padding:18px;border-radius:16px;background:linear-gradient(125deg,#102f48,#08192b);border:1px solid #2e5469;overflow-wrap:anywhere}
        #night-section .night62-box{margin:14px 0}
        #night-section .night62-grid article{display:grid;gap:9px;border-top:2px solid #6be4db}
        #night-section strong{font-size:clamp(20px,2.4vw,31px);color:#72f1cf}
        #night-section article:last-child strong{color:#ffd27f}
        #night-section small,#night-section p,#night-section span{font-size:13px;color:#bad7eb;line-height:1.55}
        #night-section .night62-scroll{overflow:auto}
        #night-section .night62-chart{display:flex;min-width:305px;gap:6px}
        #night-section .night62-chart>div{flex:1;display:grid;justify-items:center;gap:8px;font-size:13px;min-width:0}
        #night-section i{display:block;width:100%;border-radius:8px;background:#1a3b54;overflow:hidden;height:9px}
        #night-section .night62-chart i{display:flex;height:130px;max-width:50px;align-items:flex-end}
        #night-section em{display:block;width:100%;height:100%;background:linear-gradient(165deg,#88ffcf,#20c9cc 50%,#1b75cb);border-radius:6px}
        #night-section .night62-line,#night-section .night62-list{display:grid;width:100%;grid-template-columns:1.2fr 1fr auto;align-items:center;gap:14px;text-align:left;margin:8px 0;font-size:14px}
        #night-section .night62-list:hover{border-color:#64e5c7}
        @container(max-width:780px){#night-section .night62-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#night-section .night62-grid article,#night-section .night62-box{padding:12px}#night-section .night62-line,#night-section .night62-list{gap:6px;font-size:12px}}
        @container(max-width:380px){#night-section .night62-grid.two{grid-template-columns:1fr}#night-section .night62-chart{min-width:280px;font-size:11px}}
        #sv61 svg{max-height:none;width:100%;height:auto}
        @media(max-width:620px){#storage-section>.tile{padding:5px!important}#sv61{margin:0 auto}}
        .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:15px}
        .tile{background:var(--card-background-color);padding:16px;border:1px solid #8884;border-radius:14px}
        .val{font-size:24px;font-weight:700;margin-top:8px}
        .controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
        button{cursor:pointer;background:#ffffff20;border:1px solid #9ab;color:white;border-radius:9px;padding:8px 12px}
        input{accent-color:#34d399}select{border-radius:8px;padding:8px;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid #8886}
        .flow{stroke-dasharray:6 9;animation:travel 1.4s linear infinite}
        .reverse{animation-direction:reverse}
        @keyframes travel{to{stroke-dashoffset:-30}}
        @media(prefers-reduced-motion:reduce){.flow{animation:none}}
        .note{font-size:12px;margin-top:12px}
        [hidden]{display:none!important}
        .tabs{display:flex;gap:8px;margin:18px 0 0;flex-wrap:wrap}
        .tabs button{border:1px solid #8886;border-radius:12px;padding:12px 18px;font:inherit;background:var(--card-background-color);color:var(--primary-text-color);cursor:pointer}
        .tabs button.selected{border-color:#10b981;box-shadow:inset 0 -3px #10b981}
        /* Page-specific accents are decorative and never imply energy flow. */
        .tabs #tab-nexus{--page-accent:#22d3ee}
        .tabs #tab-storage{--page-accent:#22c55e}
        .tabs #tab-vehicle{--page-accent:#fb7185}
        .tabs #tab-insights{--page-accent:#60a5fa}
        .tabs button{transition:border-color .22s,box-shadow .22s,background .22s}
        .tabs button.selected{border-color:var(--page-accent,#10b981);box-shadow:inset 0 -3px var(--page-accent,#10b981),0 0 14px #ffffff0b}
        .tabs button:hover{border-color:var(--page-accent,#34d399)}
        #nexus-section{--solvya-page-accent:#22d3ee}
        #home-section{--solvya-page-accent:#fbbf24}
        #storage-section{--solvya-page-accent:#22c55e}
        #vehicle-section{--solvya-page-accent:#fb7185}
        #appliances-section{--solvya-page-accent:#a78bfa}
        #insights-section{--solvya-page-accent:#60a5fa}
        #nexus-section h2,#home-section h2,#storage-section h2,#vehicle-section h2,#appliances-section h2,#insights-section h2{color:var(--solvya-page-accent)}
        @media(prefers-reduced-motion:reduce){.tabs button{transition:none!important}}
        .storage-summary,.storage-controllers,.storage-packs{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
        .storage-summary{margin:14px 0}
        .storage-card{border:1px solid #8884;border-radius:14px;padding:16px;background:var(--card-background-color);min-width:0}
        .storage-card h4{margin:0 0 8px;font-size:15px}
        .storage-card p{margin:5px 0;font-size:13px}
        .storage-card strong{font-size:20px}
        .storage-label{font-size:12px;opacity:.72}
        .battery-gauge{height:9px;background:#8883;border-radius:9px;margin:10px 0;overflow:hidden}
        .battery-gauge span{display:block;height:100%;background:#10b981}
        .offline{border-color:#e5a84c}
        .storage-muted{opacity:.7}
        /* V0.11.5: independent premium layout for the Insights tab only. */
        #insights-section .insights-shell{display:flex;flex-direction:column;gap:18px;margin-top:16px}
        #insights-section .insights-title{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;border:1px solid #10b98155;background:linear-gradient(115deg,#112b28,#202629 80%);padding:19px 22px;border-radius:16px}
        #insights-section .insights-title h2{margin:0 0 7px;font-size:23px}
        #insights-section .insights-title p{margin:0;font-size:13px;color:var(--secondary-text-color)}
        #insights-section .read-only-pill{border-radius:100px;border:1px solid #10b98188;color:#a7f3d0;background:#10b9811b;padding:7px 12px;font-size:12px;font-weight:650}
        #insights-section .insights-overview{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
        #insights-section .overview-card{background:linear-gradient(120deg,#15322e,#1b2527);border:1px solid #10b98166;border-radius:14px;padding:17px 18px;min-width:0}
        #insights-section .overview-card.overview-tempo-blue{background:linear-gradient(120deg,#07335b,#0d2136);border-color:#168dea}
        #insights-section .overview-card.overview-tempo-white{background:linear-gradient(120deg,#48505a,#232830);border-color:#d6dbe2}
        #insights-section .overview-card.overview-tempo-red{background:linear-gradient(120deg,#682023,#30191d);border-color:#f87171}
        #insights-section .overview-label{font-size:12px;color:#cbd5e1;display:flex;align-items:center;gap:8px}
        #insights-section .overview-label ha-icon{--mdc-icon-size:20px}
        #insights-section .overview-value{font-size:26px;font-weight:750;margin:11px 0 5px;line-height:1.15;overflow-wrap:anywhere}
        #insights-section .overview-detail{font-size:11px;color:#cbd5e1;line-height:1.5}
        #insights-section .insights-sections{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
        #insights-section .insight-category{border:1px solid #10b98140;border-radius:17px;background:#1a2223;padding:17px;min-width:0}
        #insights-section .insight-category h3{margin:0 0 16px;font-size:18px;display:flex;align-items:center;gap:10px}
        #insights-section .insight-category h3 ha-icon{color:#34d399;--mdc-icon-size:25px}
        #insights-section .insight-category-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
        #insights-section .insight-card{min-height:110px;padding:14px}
        #insights-section .insight-value{font-size:19px}
        #insights-section .insight-note{font-size:11px}
        #insights-section .insight-head{font-size:12px}
        #insights-section .insight-diagnostics{border:1px solid #64748b55;border-radius:15px;background:#1c2226;padding:14px 18px}
        #insights-section .insight-diagnostics summary{display:flex;align-items:center;gap:9px;cursor:pointer;font-weight:650;list-style:none}
        #insights-section .insight-diagnostics summary::-webkit-details-marker{display:none}
        #insights-section .insight-diagnostics summary ha-icon:last-child{margin-left:auto}
        #insights-section .insight-diagnostics[open] .insight-category-grid{margin-top:15px;grid-template-columns:repeat(3,minmax(0,1fr))}
        #insights-section .insights-footnote{font-size:12px;line-height:1.5;color:var(--secondary-text-color);margin:0}
        @media(max-width:1000px){#insights-section .insights-overview{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:720px){#insights-section .insights-sections{grid-template-columns:minmax(0,1fr)}#insights-section .insight-diagnostics[open] .insight-category-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:480px){#insights-section .insights-overview{grid-template-columns:repeat(2,minmax(0,1fr))}#insights-section .overview-card{padding:12px}#insights-section .overview-value{font-size:22px}#insights-section .insight-category-grid,#insights-section .insight-diagnostics[open] .insight-category-grid{grid-template-columns:minmax(0,1fr)}}
        .insight-card{border:1px solid #8884;border-radius:15px;padding:17px;background:var(--card-background-color);min-width:0}
        .insight-head{display:flex;align-items:center;gap:10px;font-weight:650;margin-bottom:12px}
        .insight-head ha-icon{--mdc-icon-size:26px;color:var(--primary-color,#10b981)}
        .insight-value{font-size:23px;font-weight:700;line-height:1.35;overflow-wrap:anywhere}
        .insight-note{font-size:12px;line-height:1.55;color:var(--secondary-text-color);margin:10px 0 0}
        .insight-alert{border-color:#e5a84c80}
        .insight-alert .insight-head ha-icon{color:#e5a84c}
        .insight-card.tempo-blue{border:1px solid #148dfb;background:linear-gradient(145deg,#082d50,#102332 80%);box-shadow:inset 4px 0 #20b3ff}
        .insight-card.tempo-red{border:1px solid #ef4444;background:linear-gradient(145deg,#591818,#2a161a 80%);box-shadow:inset 4px 0 #f87171}
        .insight-card.tempo-white{border:1px solid #d5dce5;background:linear-gradient(145deg,#454a54,#24282e 85%);box-shadow:inset 4px 0 #fff}
        .insight-card.tempo-unknown{border-style:dashed}
        .insight-card.tempo-blue .insight-head ha-icon{color:#38bdf8}
        .insight-card.tempo-red .insight-head ha-icon{color:#fca5a5}
        .insight-card.tempo-white .insight-head ha-icon{color:#fff}
        .appliance-grid{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
        .appliance-card{transition:border-color .15s,background .15s}
        .appliance-card.appliance-active{border-color:#10b98177}
        .appliance-head{display:flex;align-items:center;gap:12px}
        .appliance-icon{display:grid;place-items:center;flex:none;width:56px;height:56px;border-radius:15px;
          color:var(--secondary-text-color);background:var(--secondary-background-color,#8882)}
        .appliance-card.appliance-active .appliance-icon{background:#10b98122;color:#34d399}
        .appliance-icon ha-icon{--mdc-icon-size:33px;width:33px;height:33px}
        .appliance-heading h4{margin:0 0 5px}
        .appliance-status{font-size:12px;color:var(--secondary-text-color)}
        .appliance-active .appliance-status{color:#10b981}
        .appliance-power{font-size:30px;font-weight:700;letter-spacing:-.6px;margin-top:18px}
        .appliance-energy{font-size:13px;font-weight:650;margin-top:8px;color:var(--primary-color,#10b981)}
        .appliance-details{font-size:12px;margin-top:15px;color:var(--secondary-text-color);overflow-wrap:anywhere}
        .appliance-details summary{cursor:pointer}
        .appliance-details p{margin:7px 0}
        /* V0.13: appliances and read-only graphs */
        #appliances-section .appliance-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        #appliances-section .appliance-card{background:linear-gradient(140deg,#122b2b,#1a2429);border-color:#19a98765;transition:transform .25s,border-color .25s,box-shadow .25s}
        #appliances-section .appliance-card:hover{transform:translateY(-3px);border-color:#2dd4bf;box-shadow:0 10px 24px #0005}
        #appliances-section .appliance-power{color:#a7f3d0}
        #appliances-section .appliance-cumulative{font-size:12px;color:#cbd5e1;margin-top:8px;line-height:1.55}
        #appliances-section .appliance-safety{font-size:12px;color:#fbbf24;margin-top:7px}
        #appliances-section .appliance-chart-head{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
        #appliances-section .appliance-chart-head h3{margin:0;font-size:19px}
        #appliances-section .appliance-chart-note{font-size:12px;color:#b9c9cd;line-height:1.6}
        #appliances-section .appliance-chart{display:block;width:100%;height:auto;max-height:none;min-height:180px;border-radius:12px;background:linear-gradient(180deg,#0d2329,#111d24);border:1px solid #2dd4bf33}
        #appliances-section .appliance-chart-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;margin:9px 0;color:#d9e7ea}
        #appliances-section .appliance-chart-legend span{display:inline-flex;align-items:center;gap:6px}
        #appliances-section .appliance-chart-legend i{width:9px;height:9px;border-radius:50%;display:inline-block}
        #appliances-section .appliance-trace{fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
        #appliances-section .appliance-individual-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}
        #appliances-section .appliance-mini-card{border:1px solid #2dd4bf40;background:linear-gradient(140deg,#12262c,#19232a);border-radius:14px;padding:13px;min-width:0}
        #appliances-section .appliance-mini-head{display:flex;align-items:center;justify-content:space-between;gap:7px;flex-wrap:wrap;margin-bottom:8px}
        #appliances-section .appliance-mini-head strong{font-size:14px}
        #appliances-section .appliance-mini-head span{font-size:12px;color:#cbd5e1}
        #appliances-section .appliance-mini-chart{display:block;width:100%;height:auto;max-height:none;min-height:110px;border-radius:9px;background:#0d222b}
        #appliances-section .appliance-mini-foot{font-size:11px;color:#b9c9cd;margin:7px 0 0}
        @media(max-width:950px){#appliances-section .appliance-individual-grid{grid-template-columns:minmax(0,1fr)}}
        @media(max-width:850px){#appliances-section .appliance-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:540px){#appliances-section .appliance-grid{grid-template-columns:minmax(0,1fr)}}
        @media(prefers-reduced-motion:reduce){#appliances-section .appliance-card{transition:none!important}}


        .v7-sections{display:grid;grid-template-columns:minmax(0,2fr) minmax(250px,1fr);gap:13px;margin-top:16px}
        .v7-sections .tile{margin:0!important;min-width:0}
        .v7-sections svg{display:block}
        #historygraph{background:linear-gradient(180deg,#0d2530,#151f29);border:1px solid #2dd4bf36;border-radius:12px;max-height:300px!important;filter:drop-shadow(0 3px 14px #00000025)}
        #historygraph polyline{filter:drop-shadow(0 0 2px currentColor);transition:opacity .25s ease}
        #historygraph circle{filter:drop-shadow(0 0 4px currentColor)}
        @media(prefers-reduced-motion:reduce){#historygraph polyline{transition:none!important}}
        .v7-diagnostic{margin:15px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
        .v7-diagnostic article{padding:12px;border:1px solid #8884;border-radius:12px;background:var(--card-background-color)}
        .v7-diagnostic article strong{display:block;margin-bottom:6px}
        .v7-diagnostic article small{display:block;overflow-wrap:anywhere;line-height:1.55}
        .v7-diagnostic .problem{border-color:#e5a84c80}
        .v7-diagnostic .ok{border-color:#34d39966}
        .controller-row{padding:10px 0;border-bottom:1px solid #8883;display:flex;align-items:center;justify-content:space-between;gap:12px}
        .controller-row span{font-size:13px}.controller-row b{font-size:13px}
        .controller-row:last-child{border-bottom:0}
        @media(max-width:900px){.v7-sections{grid-template-columns:minmax(0,1fr)}}

        /* V0.11.5: approved visual mockup, scoped entirely to Energy Intelligence */
        #insights-section .insights-shell{gap:15px;max-width:none}
        #insights-section .insights-title{order:1;border:0;background:transparent;padding:0 6px}
        #insights-section .insights-title h2{font-size:24px}
        #insights-section .insights-overview{order:0}
        #insights-section #insights-grid{order:2}
        #insights-section .insights-footnote{order:3}
        #insights-section .insights-hero-grid{display:grid;grid-template-columns:minmax(0,0.94fr) minmax(0,2.06fr);gap:14px}
        #insights-section .insights-bottom-grid{display:grid;grid-template-columns:minmax(0,1.38fr) minmax(0,1.38fr) minmax(0,.82fr);gap:14px;margin-top:14px}
        #insights-section .insight-category{border-color:#28ba9270;background:linear-gradient(145deg,#192928,#192224 85%);border-radius:16px;padding:18px;min-width:0}
        #insights-section .insight-category h3{margin:0 0 4px;font-size:21px}
        #insights-section .insight-intro{font-size:12px;color:#c5d6d3;margin:0 0 15px;line-height:1.55}
        #insights-section .insight-tempo .insight-category-grid{grid-template-columns:minmax(0,1fr)}
        #insights-section .insight-tempo .insight-card{min-height:0;padding:12px 14px}
        #insights-section .insight-tempo .insight-value{font-size:17px}
        #insights-section .insight-tempo .insight-note{display:none}
        #insights-section .insight-storage{display:flex;flex-direction:column}
        #insights-section .insight-storage-content{display:grid;grid-template-columns:minmax(180px,.73fr) minmax(0,1.7fr);gap:16px;flex:1}
        #insights-section .insight-gauge-area{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;border-right:1px solid #ffffff24;padding:8px 13px 8px 0}
        #insights-section .insight-gauge{--gauge-progress:0deg;position:relative;width:min(100%,235px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;flex:none}
        #insights-section .insight-gauge::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 225deg,#17d8ab 0deg,#19d8ab var(--gauge-progress),#455454 var(--gauge-progress) 270deg,transparent 270deg);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 19px),#000 calc(100% - 18px));mask:radial-gradient(farthest-side,transparent calc(100% - 19px),#000 calc(100% - 18px));pointer-events:none}
        #insights-section .insight-gauge-middle{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding-top:5px;text-align:center}
        #insights-section .insight-gauge-middle span{font-size:14px;color:#d9ece7}
        #insights-section .insight-gauge-middle strong{font-size:clamp(28px,3vw,44px);line-height:1.1;font-weight:800}
        #insights-section .insight-gauge-middle small{font-size:13px;color:#bfd6cf}
        #insights-section .insight-gauge-energy{text-align:center;font-size:12px;color:#bfd6cf;margin:3px 0 0}
        #insights-section .insight-storage-details{display:flex;flex-direction:column;gap:13px;min-width:0}
        #insights-section .insight-storage-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        #insights-section .insight-storage-metrics .insight-card{min-height:0;background:linear-gradient(125deg,#103f31,#11292a);border-color:#28c5a36d}
        #insights-section .insight-storage-metrics .insight-value{font-size:18px}
        #insights-section .insight-storage-metrics .insight-note{display:none}
        #insights-section .insight-controllers-box{border:1px solid #829c9666;border-radius:13px;padding:12px;background:#141e20}
        #insights-section .insight-controllers-box h4{font-size:12px;margin:0 0 9px}
        #insights-section .insight-controllers-row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}
        #insights-section .insight-controller-pill{border-radius:9px;padding:9px 5px;text-align:center;background:#243439;border:1px solid #68827c55;min-width:0}
        #insights-section .insight-controller-pill strong{font-size:12px;display:block;margin-bottom:7px}
        #insights-section .insight-controller-pill span{display:block;color:#a7f3d0;font-weight:700;font-size:15px}
        #insights-section .insight-controller-pill.offline span{color:#fbbf24}
        #insights-section .insight-forecast .insight-category-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        #insights-section .insight-forecast .insight-analysis-grid{margin-top:11px}
        #insights-section .insight-forecast .insight-card{min-height:0}
        #insights-section .insight-monitor .insight-category-grid{grid-template-columns:minmax(0,1fr)}
        #insights-section .insight-monitor .insight-card{background:linear-gradient(135deg,#164434,#132b28);border-color:#32d39c80;min-height:185px;display:flex;flex-direction:column;justify-content:center}
        #insights-section .insight-monitor .insight-value{font-size:21px}
        #insights-section .insight-house-image{overflow:hidden;border:1px solid #34d39966;border-radius:12px;aspect-ratio:16/9;background:#122d31 url('/local/solvya-v06-scene.jpg?v=062') center/cover no-repeat}
        #insights-section .insight-house-image img{width:100%;height:100%;object-fit:cover;display:block}
        #insights-section .insight-house-caption{font-size:11px;color:#bce9dd;margin:10px 0 0}
        #insights-section .insight-finance{margin-top:14px}
        #insights-section .insight-finance .insight-category-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        #insights-section .insight-finance .insight-card{min-height:145px;background:linear-gradient(130deg,#14312e,#1b2527);border-color:#10b98177}
        #insights-section .insight-finance .insight-card.insight-alert{border-color:#e5a84c80}
        #insights-section .insight-finance .insight-value{font-size:21px}
        #insights-section .insight-meters{margin-top:14px}
        #insights-section .insight-meters .insight-category-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        #insights-section .insight-meters .insight-card{min-height:120px;background:linear-gradient(130deg,#143731,#1b2527);border-color:#10b98177}
        #insights-section .insight-diagnostics{margin-top:14px}
        #insights-section .insight-diagnostics[open] .insight-category-grid{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
        @media(max-width:1250px){#insights-section .insights-bottom-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#insights-section .insight-monitor{grid-column:1/-1}}
        @media(max-width:1000px){#insights-section .insights-hero-grid{grid-template-columns:minmax(0,1fr)}#insights-section .insight-storage-content{grid-template-columns:minmax(180px,.65fr) minmax(0,1.6fr)}}
        @media(max-width:680px){#insights-section .insight-finance .insight-category-grid{grid-template-columns:minmax(0,1fr)}#insights-section .insight-meters .insight-category-grid{grid-template-columns:minmax(0,1fr)}#insights-section .insights-bottom-grid{grid-template-columns:minmax(0,1fr)}#insights-section .insight-monitor{grid-column:auto}#insights-section .insight-storage-content{grid-template-columns:minmax(0,1fr)}#insights-section .insight-gauge-area{border-right:0;border-bottom:1px solid #ffffff24;padding:0 0 13px}#insights-section .insight-gauge{width:200px}#insights-section .insight-controllers-row{grid-template-columns:repeat(3,minmax(0,1fr))}}
        @media(max-width:480px){#insights-section .insight-forecast .insight-category-grid{grid-template-columns:minmax(0,1fr)}#insights-section .insight-storage-metrics{grid-template-columns:minmax(0,1fr)}}

        /* V0.12.1 : animations discrètes, visuelles uniquement, sans action HEMS.
           La structure du DOM est conservée pendant les mises à jour des capteurs. */
        #insights-section .insight-category,
        #insights-section .insight-card,
        #insights-section .overview-card,
        #insights-section .insight-controller-pill{
          transition:transform .28s ease, box-shadow .28s ease, border-color .28s ease;
        }
        #insights-section .insight-category:hover{
          border-color:#34d399a3;box-shadow:0 10px 27px #00000028,0 0 15px #10b98112;
        }
        #insights-section .insight-card:hover,
        #insights-section .overview-card:hover{
          transform:translateY(-3px);
          border-color:#34d399bb;
          box-shadow:0 9px 22px #0005,0 0 18px #10b98125;
        }
        #insights-section .insight-controller-pill:hover{
          transform:translateY(-2px);border-color:#5eead4b3;
        }
        #insights-section .insight-gauge::after{
          content:"";position:absolute;inset:5px;border-radius:50%;
          border:1px solid #2dd4bf40;pointer-events:none;
          box-shadow:0 0 18px #14b8a635, inset 0 0 12px #14b8a61b;
          animation:solvya-gauge-breathe 5s ease-in-out infinite;
        }
        #insights-section .insight-meters .insight-card,
        #insights-section .insight-finance .insight-card{
          position:relative;overflow:hidden;
        }
        #insights-section .insight-meters .insight-card::after,
        #insights-section .insight-finance .insight-card::after{
          content:"";position:absolute;left:0;right:0;bottom:0;height:2px;
          background:linear-gradient(90deg,transparent,#2dd4bf83,transparent);
          background-size:200% 100%;opacity:.45;pointer-events:none;
          animation:solvya-sweep 9s linear infinite;
        }
        #insights-section .insight-card.insight-alert::after{background:linear-gradient(90deg,transparent,#fbbf2470,transparent);background-size:200% 100%}
        #insights-section .insight-photo-tag{transition:box-shadow .3s ease}
        @keyframes solvya-gauge-breathe{
          0%,100%{opacity:.52;box-shadow:0 0 11px #14b8a625,inset 0 0 9px #14b8a615}
          50%{opacity:.9;box-shadow:0 0 24px #14b8a649,inset 0 0 18px #14b8a62b}
        }
        @keyframes solvya-sweep{from{background-position:100% 0}to{background-position:-100% 0}}
        @media(hover:none){
          #insights-section .insight-card:hover,
          #insights-section .overview-card:hover,
          #insights-section .insight-controller-pill:hover{transform:none}
        }
        @media(prefers-reduced-motion:reduce){
          #insights-section *,#insights-section *::before,#insights-section *::after{
            animation:none!important;transition:none!important;
          }
        }

        /* Nexus V0.14 - modern single-screen cockpit; all controls read-only. */
        #nexus-section{margin-top:16px;color:#e5fff7}
        #nexus-section .nexus-layout{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(270px,.87fr);gap:14px}
        #nexus-section .nexus-main,#nexus-section .nexus-side{display:flex;flex-direction:column;gap:12px;min-width:0}
        #nexus-section .nx-panel,#vehicle-section .nx-panel{border:1px solid #21b7a36b;background:linear-gradient(145deg,#10292e,#101e2b);border-radius:16px;padding:15px;min-width:0;box-shadow:0 10px 24px #00000030}
        #nexus-section .nx-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
        #nexus-section .nx-heading h2{margin:0;color:#e5fff7;font-size:21px}
        #nexus-section .nx-subtitle{color:#a7d2cb;font-size:12px}
        #nexus-section .nx-photo{background:#102334 url('/local/solvya-v06-scene.jpg?v=062') center/cover no-repeat;min-height:290px;aspect-ratio:16/9;position:relative;border-radius:12px;overflow:hidden;border:1px solid #56f1ce6b}
        #nexus-section .nx-photo::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,transparent 30%,#061a2fba 100%)}
        #nexus-section .nx-photo-label{position:absolute;z-index:1;right:12px;top:15px;display:grid;gap:8px;max-width:45%;pointer-events:none}
        #nexus-section .nx-photo-label span{background:#061a2fe3;border:1px solid #34d39978;border-radius:9px;padding:7px 10px;display:block;font-size:12px;color:#d7fefa;backdrop-filter:blur(6px)}
        #nexus-section .nx-photo-label b{color:#72fbc9}
        #nexus-section .nx-climate-panel{border-color:#6fa8e277;background:linear-gradient(145deg,#173344,#101f2e)}
        #nexus-section .nx-climate-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
        #nexus-section .nx-climate-card{background:#102a38;border:1px solid #5d8a9a80;border-radius:12px;padding:12px;min-width:0}
        #nexus-section .nx-climate-card.indoor{border-color:#fbad5f88}
        #nexus-section .nx-climate-card.outdoor{border-color:#60bafa88}
        #nexus-section .nx-climate-card span{display:block;color:#b9d1df;font-size:11px;font-weight:650}
        #nexus-section .nx-climate-card strong{display:block;color:#f8e3c2;font-size:clamp(20px,2.1vw,28px);margin:7px 0;font-variant-numeric:tabular-nums}
        #nexus-section .nx-climate-card.outdoor strong{color:#ade4ff}
        #nexus-section .nx-climate-card small{font-size:11px;color:#a8cbd8}
        #nexus-section .nx-climate-card b{color:#eafaff}
        #nexus-section .nx-climate-note{font-size:11px;margin:9px 0 0}
        @media(max-width:450px){#nexus-section .nx-climate-grid{grid-template-columns:minmax(0,1fr)}}
        #nexus-section .nx-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
        #nexus-section .nx-premium-expand{border:1px solid #2dd4bf40;border-radius:12px;background:#0e2634;padding:10px 12px}
        #nexus-section .nx-premium-expand summary{list-style:none;cursor:pointer;font-size:13px;font-weight:650;color:#b9e8e5;padding:6px;outline-offset:3px}
        #nexus-section .nx-premium-expand summary::-webkit-details-marker{display:none}
        #nexus-section .nx-premium-expand summary::after{content:"＋";float:right;color:#5eead4}
        #nexus-section .nx-premium-expand[open] summary::after{content:"−"}
        #nexus-section .nx-premium-expand[open] > .nx-panel:first-of-type{margin-top:12px}
        #nexus-section .nx-premium-expand .nx-pv3{margin-top:10px}
        #nexus-section .nx-pv3{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid #facc1550;background:#142b30;border-radius:12px;padding:12px 15px}
        #nexus-section .nx-pv3 strong{font-size:clamp(17px,2vw,24px);color:#fde68a}
        #nexus-section .nx-pv3 small{display:block;color:#abcacb;font-size:11px;margin-top:3px}
        #home-section .nx-pv3-home{border:1px solid #facc1550;border-radius:12px;background:#172b30;padding:14px 18px;margin:12px 0}
        #home-section .nx-pv3-home strong{font-size:22px;color:#fde68a;display:block;margin:6px 0}
        /* V0.15 keeps the established neon-card-and-SVG design. */
        #nexus-section .nx-metrics-context{margin-top:9px;display:flex;flex-wrap:wrap;gap:7px}
        #nexus-section .nx-metrics-context span{font-size:11px;border:1px solid #2dd4bf40;background:#08282d;border-radius:20px;padding:5px 9px;color:#b9ebe2}
        #nexus-section .nx-details-fold{border-top:1px solid #2dd4bf35;padding-top:10px;margin-top:12px}
        #nexus-section .nx-details-fold summary{cursor:pointer;font-size:12px;color:#bceee4}
        #nexus-section .nx-details-fold p{font-size:11px;color:#a6c8c8;line-height:1.55}
        #nexus-section .nx-kpi{padding:12px 10px;background:#102e36;border:1px solid #2dd4bf50;border-radius:12px;min-width:0}
        #nexus-section .nx-kpi span{display:block;color:#a6cfce;font-size:11px}
        #nexus-section .nx-kpi strong{display:block;font-size:clamp(16px,1.7vw,23px);color:#e5fff7;margin-top:8px;overflow-wrap:anywhere}
        #nexus-section .nx-kpi.solar{border-color:#facc1580}#nexus-section .nx-kpi.grid{border-color:#38bdf880}#nexus-section .nx-kpi.export{border-color:#34d39980}
        /* 0.16.2: saturated but readable domain colors, compact secondary content. */
        #nexus-section .nx-kpi.solar{background:linear-gradient(125deg,#45351a,#172935 85%);border-color:#fbbf24a6}
        #nexus-section .nx-kpi.solar strong{color:#ffe28c}
        #nexus-section .nx-kpi.grid{background:linear-gradient(125deg,#12385e,#142935 85%);border-color:#60a5faa6}
        #nexus-section .nx-kpi.grid strong{color:#a7d2ff}
        #nexus-section .nx-kpi.export{background:linear-gradient(125deg,#104e50,#152b32 85%);border-color:#22d3eea6}
        #nexus-section .nx-kpi.export strong{color:#7cebed}
        #nexus-section .nx-kpi.vehicle{background:linear-gradient(125deg,#4f253c,#162735 85%);border-color:#fb7185a6}
        #nexus-section .nx-kpi.vehicle strong{color:#ffb5c3}
        #nexus-section .nexus-side>.nx-panel:nth-child(1){border-color:#22c55e88;background:linear-gradient(145deg,#12362e,#101e2b)}
        #nexus-section .nexus-side>.nx-panel:nth-child(2){border-color:#fb718588;background:linear-gradient(145deg,#342334,#101e2b)}
        #nexus-section .nx-side-fold{border:1px solid #536a7c77;border-radius:12px;background:#102633;padding:8px 11px}
        #nexus-section .nx-side-fold summary{color:#d5e7ee;cursor:pointer;font-size:13px;font-weight:650;padding:7px;list-style:none}
        #nexus-section .nx-side-fold summary::-webkit-details-marker{display:none}
        #nexus-section .nx-side-fold summary::after{content:"＋";float:right;color:#9eb7c0}
        #nexus-section .nx-side-fold[open] summary::after{content:"−"}
        #nexus-section .nx-side-fold>.nx-panel{margin-top:7px}
        #nexus-section .nx-fold-title{display:none}
        #nexus-section .nx-side-fold:has(#nx-open-appliances){border-color:#a78bfa70}
        #nexus-section .nx-side-fold:has(#nx-open-tempo){border-color:#60a5fa70}
        #nexus-section .nx-premium-expand:nth-of-type(1){border-color:#fbbf2480}
        #nexus-section .nx-premium-expand:nth-of-type(2){border-color:#60a5fa80}
        @media(max-width:680px){#nexus-section .nx-side-fold{padding:7px}}
        /* SOLVYA Premium Color: activity glows, not implied power routing. */
        #nexus-section .nx-kpi{position:relative;overflow:hidden;--nx-glow:#a78bfa}
        #nexus-section .nx-kpi.solar{--nx-glow:#fbbf24}
        #nexus-section .nx-kpi.grid{--nx-glow:#60a5fa}
        #nexus-section .nx-kpi.export{--nx-glow:#22d3ee}
        #nexus-section .nx-kpi.vehicle{--nx-glow:#fb7185;border-color:#fb718577}
        #nexus-section .nx-kpi[data-active="true"]{box-shadow:inset 3px 0 var(--nx-glow),0 0 15px #1a556744}
        #nexus-section .nx-kpi[data-active="true"]::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 30%,#ffffff13 50%,transparent 70%);transform:translateX(-115%);animation:nx-glow-pass 5s ease-in-out infinite}
        #nexus-section .nx-activity{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#afd1dc}
        #nexus-section .nx-activity i{width:8px;height:8px;border-radius:50%;background:#607888;display:inline-block}
        #nexus-section .nx-activity[data-active="true"] i{background:#22c55e;box-shadow:0 0 12px #22c55e;animation:nx-pulse 2s ease-in-out infinite}
        #nexus-section .nx-motion-battery{padding:9px 12px;background:#102e36;border:1px solid #22c55e44;border-radius:12px}
        #nexus-section .nx-activity .nx-motion-arrow{display:none;color:#22c55e;font-size:16px}
        #nexus-section .nx-activity[data-direction="charge"] .nx-motion-arrow,#nexus-section .nx-activity[data-direction="discharge"] .nx-motion-arrow{display:inline}
        #nexus-section .nx-activity[data-direction="charge"] .nx-motion-arrow{animation:nx-arrow 1s ease-in-out infinite alternate}
        #nexus-section .nx-activity[data-direction="discharge"] .nx-motion-arrow{transform:rotate(180deg)}
        @keyframes nx-glow-pass{0%,55%{transform:translateX(-115%)}90%,100%{transform:translateX(115%)}}
        @keyframes nx-pulse{50%{opacity:.5;box-shadow:0 0 3px #22c55e}}
        @keyframes nx-arrow{to{translate:5px 0}}
        @media(prefers-reduced-motion:reduce){#nexus-section .nx-kpi::after,#nexus-section .nx-activity i,#nexus-section .nx-motion-arrow{animation:none!important}}
        #nexus-section .nx-traces{width:100%;height:auto;max-height:300px;display:block;border:1px solid #2dd4bf36;border-radius:12px;background:linear-gradient(#071c29,#102a2e)}
        #nexus-section .nx-side h3{margin:0 0 11px;font-size:17px}
        #nexus-section .nx-soc{display:flex;align-items:center;gap:13px}
        #nexus-section .nx-soc-ring{width:114px;height:114px;border-radius:50%;display:grid;place-items:center;flex:none;position:relative;background:conic-gradient(#2bf4b2 var(--nx-percent,0%),#2a4b4c 0)}
        #nexus-section .nx-soc-ring::before{content:"";position:absolute;inset:13px;background:#102329;border-radius:50%}
        #nexus-section .nx-soc-ring strong{position:relative;font-size:22px}
        /* 0.16.1: luminous storage status derived only from valid power readings. */
        #nexus-section .nx-soc-ring{transition:box-shadow .45s,filter .45s}
        #nexus-section .nx-soc-ring[data-flow="charge"]{box-shadow:0 0 0 3px #fbbf2430,0 0 24px #fbbf2447;animation:solvya-ring-breathe 3s ease-in-out infinite}
        #nexus-section .nx-soc-ring[data-flow="discharge"]{box-shadow:0 0 0 3px #22c55e30,0 0 24px #22c55e47;animation:solvya-ring-breathe 3s ease-in-out infinite}
        #nexus-section .nx-soc-ring[data-flow="unknown"]{box-shadow:none;animation:none}
        #nexus-section .nx-motion-battery[data-direction="charge"]{border-color:#fbbf2477;background:linear-gradient(90deg,#40301844,#102e36)}
        #nexus-section .nx-motion-battery[data-direction="charge"] i{background:#fbbf24;box-shadow:0 0 12px #fbbf24}
        #nexus-section .nx-motion-battery[data-direction="charge"] .nx-motion-arrow{color:#fbbf24}
        #nexus-section .nx-motion-battery[data-direction="discharge"]{border-color:#22c55e88;background:linear-gradient(90deg,#16422c66,#102e36)}
        @keyframes solvya-ring-breathe{50%{filter:brightness(1.13);transform:scale(1.015)}}
        @media(prefers-reduced-motion:reduce){#nexus-section .nx-soc-ring{animation:none!important;transition:none!important}}
        #nexus-section .nx-soc-list{flex:1;min-width:0}
        #nexus-section .nx-soc-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0;font-size:12px;color:#d9fdf1}
        #nexus-section .nx-soc-row .nx-meter{height:5px;border-radius:5px;background:#315353;overflow:hidden;width:70px}
        #nexus-section .nx-soc-row .nx-meter i{display:block;height:100%;background:#34d399}
        #nexus-section .nx-vehicle-title{display:flex;gap:10px;align-items:center;color:#e5fff7}
        #nexus-section .nx-vehicle-title ha-icon{color:#38bdf8}
        #nexus-section .nx-vehicle-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:13px}
        #nexus-section .nx-vehicle-grid>div{border:1px solid #35cbb75a;border-radius:10px;padding:10px;background:#0b2833}
        #nexus-section .nx-vehicle-grid span{font-size:11px;display:block;color:#add2d4}
        #nexus-section .nx-vehicle-grid strong{font-size:18px;display:block;margin-top:4px}
        #nexus-section .nx-appliance-mini{display:flex;flex-direction:column;gap:8px}
        #nexus-section .nx-appliance-mini>div{display:flex;gap:10px;align-items:center;justify-content:space-between;border-bottom:1px solid #397f7655;padding:6px 0;font-size:12px}
        #nexus-section .nx-appliance-mini>div:last-child{border-bottom:0}
        #nexus-section .nx-appliance-mini b{font-size:14px}
        #nexus-section .nx-tempo{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        #nexus-section .nx-tempo>div{padding:10px;background:#0b2833;border-radius:10px}
        #nexus-section .nx-tempo span{font-size:11px;display:block;color:#a8c9d6}
        #nexus-section .nx-tempo strong{font-size:19px;display:block;margin-top:5px}
        #nexus-section .nx-muted{font-size:11px;line-height:1.55;color:#aecac9}
        #nexus-section .nx-button{font-size:12px;border:1px solid #34d3998c;background:#0c5045;color:#dbfff4}
        #vehicle-section .nx-vehicle-layout{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin-top:14px}
        #vehicle-section .nx-readout{font-size:clamp(22px,3vw,36px);color:#6eefd2;font-weight:800;margin:8px 0}
        #vehicle-section .nx-recharge-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:14px}
        #vehicle-section .nx-recharge-card{padding:14px;border:1px solid #34d39955;border-radius:12px;background:#0b2833}
        #vehicle-section .nx-recharge-card span{display:block;color:#a8d1d2;font-size:12px}
        #vehicle-section .nx-recharge-card strong{display:block;font-size:23px;margin-top:8px;color:#c5fff0}
        #vehicle-section #nx-ev-chart{width:100%;height:auto;max-height:300px;display:block;border:1px solid #2dd4bf40;background:linear-gradient(#0b1c2a,#112b32);border-radius:11px}
        #vehicle-section .nx-ev-chart-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        #vehicle-section .nx-ev-chart-heading h3{margin:0;font-size:19px}
        @media(max-width:680px){#vehicle-section .nx-recharge-grid{grid-template-columns:minmax(0,1fr)}}
        @media(max-width:520px){#nexus-section .nx-edf-kpis{grid-template-columns:minmax(0,1fr)!important}}
        #vehicle-section .nx-photo-ev{background:#101a23 url('/local/solvya-e208-recharge.webp?v=0143') center/cover no-repeat;aspect-ratio:16/9;border:1px solid #2dd4bf70;border-radius:13px}
        #nexus-section .nx-vehicle-image{width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;object-position:50% 72%;display:block;background:#0b1c28;border-radius:10px;margin:10px 0;border:1px solid #34d39965}
        #nexus-section .nx-vehicle-image[hidden]{display:none!important}
        @media(hover:hover){#nexus-section .nx-kpi:hover,#nexus-section .nx-panel:hover{border-color:#5eead4ac;box-shadow:0 8px 25px #0005,0 0 15px #10b98119}}
        @media(max-width:1030px){#nexus-section .nexus-layout{grid-template-columns:minmax(0,1fr)}}
        @media(max-width:680px){#nexus-section .nx-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#vehicle-section .nx-vehicle-layout{grid-template-columns:minmax(0,1fr)}#nexus-section .nx-photo{min-height:200px}#nexus-section .nx-photo-label{max-width:54%}}
        @media(prefers-reduced-motion:reduce){#nexus-section *,#nexus-section *::before,#nexus-section *::after{animation:none!important;transition:none!important}}
        #insights-section .insight-house-image{position:relative}
        #insights-section .insight-photo-tag{position:absolute;background:#031625dc;color:#fff;border:1px solid #67e5a099;border-radius:8px;padding:4px 7px;font-size:10px;display:flex;flex-direction:column;gap:2px;box-shadow:0 3px 12px #0008;pointer-events:none}
        #insights-section .insight-photo-tag strong{font-size:12px}
        #insights-section .insight-tag-solar{top:12%;left:44%}
        #insights-section .insight-tag-grid{top:6%;right:2%}
        #insights-section .insight-tag-battery{top:50%;left:2%}
        #insights-section .insight-tag-ev{bottom:4%;right:2%}
        @media(max-width:480px){#insights-section .insight-photo-tag{font-size:8px;padding:3px 4px}#insights-section .insight-photo-tag strong{font-size:10px}}

        /* SOLVYA 0.16.3 Unified Design: a single accessible design system.
           Scope visual styling only; no effects on measurements or automations. */
        :host{
          --sv-bg:#0b1825;--sv-panel:#112737;--sv-border:#355166;
          --sv-text:#e9f4fb;--sv-muted:#a9c2d1;--sv-radius:15px;
          --sv-sun:#fbbf24;--sv-grid:#60a5fa;--sv-export:#22d3ee;
          --sv-battery:#22c55e;--sv-vehicle:#fb7185;--sv-devices:#a78bfa;
        }
        main{color:var(--sv-text)}
        .tabs{gap:7px;align-items:center}
        .tabs button{border-radius:11px;padding:10px 13px;font-size:13px;font-weight:650}
        .tabs button.selected{background:#173041;box-shadow:inset 0 -3px var(--page-accent,#22d3ee)}
        #nexus-section .nx-panel,#vehicle-section .nx-panel,
        #storage-section>.tile,#appliances-section>.tile,
        #insights-section .insight-category,#home-section .tile{
          background:linear-gradient(145deg,#112a36,#101f2e);
          border:1px solid var(--sv-border);
          border-radius:var(--sv-radius);
          box-shadow:0 6px 17px #00000022;
        }
        #nexus-section .nx-panel{padding:15px}
        #storage-section>.tile,#appliances-section>.tile{padding:17px}
        #vehicle-section .nx-panel{border-color:#fb71854f}
        #storage-section>.tile{border-color:#22c55e55}
        #appliances-section>.tile{border-color:#a78bfa55}
        #insights-section .insight-category{padding:15px}
        #insights-section .insight-tempo{border-color:#60a5fa75}
        #insights-section .insight-storage{border-color:#22c55e70}
        #insights-section .insight-finance{border-color:#a78bfa66}
        #insights-section .insight-meters{border-color:#22d3ee66}
        #nexus-section .nx-kpi,#vehicle-section .nx-recharge-card,
        #insights-section .overview-card,#insights-section .insight-card,
        #storage-section .storage-card,#appliances-section .storage-card{
          border-radius:12px;transition:border-color .22s,box-shadow .22s;
        }
        #nexus-section .nx-kpi strong,#insights-section .overview-value{
          font-variant-numeric:tabular-nums;letter-spacing:-.3px
        }
        .sv-fold{margin-top:12px;border:1px solid #45647780;border-radius:12px;background:#102633;padding:10px 12px}
        .sv-fold>summary{cursor:pointer;list-style:none;color:#cce5f3;font-weight:700;font-size:13px;padding:6px;outline-offset:3px}
        .sv-fold>summary::-webkit-details-marker{display:none}
        .sv-fold>summary::after{content:"＋";float:right;color:#7ce6df;font-size:16px}
        .sv-fold[open]>summary::after{content:"−"}
        .sv-fold[open]>*:not(summary){margin-top:12px}
        #insights-section .sv-fold{border-color:#60a5fa67}
        #storage-section .sv-fold{border-color:#22c55e67}
        #vehicle-section .sv-fold{border-color:#fb718567}
        #appliances-section .sv-fold{border-color:#a78bfa67}
        #home-section .sv-fold{border-color:#fbbf2467}
        #insights-section .sv-fold>.insight-category,
        #storage-section .sv-fold>.storage-controllers,
        #storage-section .sv-fold>.storage-packs{margin-top:12px}
        #insights-section .insights-shell{gap:12px}
        #insights-section .insights-overview{gap:10px}
        #insights-section .insights-title p,
        #insights-section .insight-intro{font-size:12px;line-height:1.45;color:var(--sv-muted)}
        #insights-section .insight-card{min-height:0}
        #vehicle-section .nx-photo-ev{border-color:#fb718588}
        #vehicle-section .nx-readout{color:#ffb5c3}
        #nexus-section .nx-vehicle-image{border-color:#fb718588}
        #nexus-section .nx-motion-battery{border-color:#22c55e77}
        #nexus-section .nexus-side>.nx-panel:nth-child(1){border-color:#22c55e88}
        #nexus-section .nexus-side>.nx-panel:nth-child(2){border-color:#fb718588}
        #insights-section .insight-meters .insight-category-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        #insights-section .insight-finance .insight-category-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        @media(max-width:750px){
          #insights-section .insight-meters .insight-category-grid,
          #insights-section .insight-finance .insight-category-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        }
        @media(max-width:520px){
          #insights-section .insight-meters .insight-category-grid,
          #insights-section .insight-finance .insight-category-grid{grid-template-columns:minmax(0,1fr)}
          .tabs button{padding:10px 11px;font-size:12px}
        }
        @media(prefers-reduced-motion:reduce){
          #nexus-section .nx-kpi,#vehicle-section .nx-recharge-card,
          #insights-section .overview-card,#insights-section .insight-card,
          #storage-section .storage-card,#appliances-section .storage-card{transition:none!important}
        }

        /* Daily 2026: same unified palette and no invented observations. */
        #daily-section{--solvya-page-accent:#fbbf24}
        .tabs #tab-daily{--page-accent:#fbbf24}
        .sv-section-subnav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 8px;padding:8px;border:1px solid #45647770;border-radius:12px;background:#102634}
        .sv-section-subnav button{font:inherit;font-size:12px;padding:8px 14px;border:1px solid #476879;border-radius:9px;color:#bed6e4;background:#142e3e}
        .sv-section-subnav button.selected{background:#25475b;border-color:#fbbf24;color:#ffe5a0;box-shadow:inset 0 -2px #fbbf24}
        #sv-equipment-subnav button.selected{border-color:#fb7185;color:#ffc1cd;box-shadow:inset 0 -2px #fb7185}
        .sv-daily-shell{display:flex;flex-direction:column;gap:15px;margin-top:16px}
        .sv-daily-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        .sv-daily-heading h2{color:#ffdc79;font-size:23px;margin:0}
        .sv-daily-heading h3{color:#ffdc79;font-size:19px;margin:0}
        .sv-daily-heading p,.sv-daily-note{color:#b6cdd9;font-size:12px;line-height:1.55;margin:5px 0}
        .sv-daily-heading label{font-size:12px;color:#c5dbe8;display:flex;flex-direction:column;gap:6px}
        .sv-daily-heading input{background:#122c3d;color:#eff8ff;border:1px solid #5b7d92;border-radius:9px;padding:9px}
        .sv-daily-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
        .sv-daily-card{background:linear-gradient(140deg,#183342,#101f2e);border:1px solid #4d7186;border-radius:14px;padding:16px;min-width:0}
        .sv-daily-card span{display:block;color:#cadce7;font-size:12px;font-weight:650}
        .sv-daily-card strong{display:block;font-size:clamp(20px,2.4vw,27px);margin:10px 0;color:#eafaff;overflow-wrap:anywhere}
        .sv-daily-card small{display:block;color:#afc5d1;font-size:11px;line-height:1.45}
        .sv-daily-card.edf{border-color:#60a5faa0}.sv-daily-card.edf strong{color:#a7d2ff}
        .sv-daily-card.solar{border-color:#fbbf24a0}.sv-daily-card.solar strong{color:#ffe28c}
        .sv-daily-card.isypower{border-color:#22d3eea0}.sv-daily-card.isypower strong{color:#a7eff4}
        .sv-daily-card.cost{border-color:#a78bfaa0}.sv-daily-card.cost strong{color:#d6c6ff}
        .sv-daily-chart-panel{background:linear-gradient(145deg,#172b36,#101f2d);border:1px solid #fbbf2470;border-radius:15px;padding:16px}
        .sv-annual-reference{margin-top:16px;background:#1a302f;border:1px solid #fbbf245a;border-radius:12px;padding:12px}
        .sv-annual-reference>div:first-child{display:flex;justify-content:space-between;gap:12px;color:#ffe4a0;font-size:13px;font-weight:650}
        .sv-reference-track{height:13px;background:#433c32;border-radius:20px;overflow:hidden;margin:10px 0}
        .sv-reference-track span{display:block;width:100%;height:100%;background:linear-gradient(90deg,#fbbf24,#f59e0b);border-radius:20px}
        .sv-annual-reference small{color:#b6cdd9;font-size:10px}
        .sv-tempo-lines{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}
        .sv-tempo-line{background:#122c3d;border:1px solid #456477;border-radius:10px;padding:10px}
        .sv-tempo-line strong{display:block;color:#d9ecf7;font-size:13px;margin:6px 0}
        .sv-tempo-line small{color:#b4cad7;font-size:10px}
        @media(max-width:700px){.sv-tempo-lines{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .sv-finance-legend{display:flex;flex-wrap:wrap;gap:14px;color:#c5dbe8;font-size:12px;margin-top:12px}
        .sv-tempo-legend span{display:inline-flex;align-items:center;gap:5px;color:#c5dbe8!important}
        .sv-tempo-legend span::before{content:"";height:9px;width:9px;border-radius:3px;background:var(--legend);display:inline-block}
        .sv-finance-chart{display:grid;grid-template-columns:repeat(31,minmax(0,1fr));gap:4px;align-items:end;min-height:170px;margin-top:12px;overflow-x:auto;padding-bottom:5px}
        .sv-finance-col{min-width:0;display:flex;flex-direction:column;justify-content:end;align-items:center;gap:4px}
        .sv-finance-track{height:130px;width:100%;display:flex;justify-content:center;align-items:flex-end;gap:2px;border-bottom:1px solid #456477}
        .sv-finance-bar{width:44%;max-width:13px;border-radius:4px 4px 0 0}
        .sv-finance-bar.edf{background:linear-gradient(#93c5fd,#2563eb)}
        .sv-finance-stack{width:44%;max-width:16px;display:flex;flex-direction:column-reverse;align-items:stretch;justify-content:flex-start;align-self:flex-end}
        .sv-finance-piece{width:100%;min-height:0}
        .sv-finance-piece:first-child{border-radius:0 0 2px 2px}
        .sv-finance-piece:last-child{border-radius:3px 3px 0 0}
        .sv-finance-piece.subscription{background:#223e54}
        .sv-finance-piece.unknown{background:#a78bfa}
        .sv-finance-col.selected .sv-finance-stack{outline:1px solid #22d3ee88;outline-offset:1px}
        .sv-finance-col.selected .sv-finance-track{box-shadow:inset 0 -2px #22d3ee}
        .sv-finance-col small{font-size:9px;color:#a6bbc9}
        @media(max-width:700px){.sv-finance-chart{grid-template-columns:repeat(31,minmax(12px,1fr))}}
        .sv-day-chart{display:grid;grid-template-columns:repeat(31,minmax(0,1fr));gap:4px;align-items:end;min-height:145px;margin-top:12px;overflow-x:auto;padding-bottom:5px}
        .sv-day-col{min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:end;gap:4px}
        .sv-day-col strong{font-size:9px;color:#c5dbe8;white-space:nowrap;line-height:1}
        .sv-day-track{width:100%;height:100px;border-bottom:1px solid #456477;display:flex;align-items:flex-end;justify-content:center}
        .sv-day-bar{width:75%;max-width:18px;border-radius:4px 4px 0 0;background:linear-gradient(#ffe69d,#e6a32e)}
        .sv-day-col.selected .sv-day-bar{background:linear-gradient(#6fffea,#22c5ba);box-shadow:0 0 8px #22c5ba88}
        .sv-day-col small{font-size:9px;color:#9eb8c7}
        @media(max-width:700px){.sv-day-chart{grid-template-columns:repeat(31,minmax(12px,1fr))}}
        .sv-annual-chart{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;margin-top:18px}
        .sv-annual-month{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
        .sv-annual-track{display:flex;align-items:end;justify-content:center;height:150px;width:100%;border-bottom:1px solid #456477}
        .sv-annual-bar{width:65%;max-width:38px;border-radius:6px 6px 0 0;background:linear-gradient(#ffdc79,#e9a323);min-height:0}
        .sv-annual-month small{font-size:10px;color:#b5cbd6}
        .sv-annual-month span{font-size:10px;color:#f5dc9a;white-space:nowrap}
        @media(max-width:850px){.sv-daily-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:490px){.sv-daily-grid{grid-template-columns:minmax(0,1fr)}.sv-annual-chart{gap:2px}.sv-annual-month span{font-size:9px}}

        /* SOLVYA HOME · Futuristic Energy Edition.
           Decoration only: no synthetic sparklines, values or invented history. */
        #daily-section{color:#eaf8ff}
        #daily-section .sv-future-energy{position:relative;isolation:isolate;gap:15px}
        #daily-section .sv-future-hero{position:relative;height:95px;overflow:hidden;border:1px solid #1fc6f65c;
          border-radius:17px;background:
          radial-gradient(ellipse at 68% 120%,#00d9ff37,transparent 37%),
          radial-gradient(ellipse at 94% 75%,#1d7de538,transparent 28%),
          linear-gradient(110deg,#061522,#071725 48%,#082b37 100%);
          box-shadow:inset 0 1px #baf7ff36,0 12px 30px #0005}
        #daily-section .sv-future-hero::before{content:"";position:absolute;inset:0;opacity:.22;
          background-image:linear-gradient(90deg,transparent 95%,#5ff6ff2e 97%),linear-gradient(0deg,transparent 95%,#5ff6ff1f 97%);
          background-size:32px 32px;transform:perspective(170px) rotateX(44deg) scale(1.3);transform-origin:bottom}
        #daily-section .sv-future-logo{position:absolute;z-index:2;top:24px;left:25px;font-size:clamp(16px,2.4vw,27px);
          letter-spacing:.22em;font-weight:800;color:#e3fcff;text-shadow:0 0 20px #58e6ff80}
        #daily-section .sv-future-logo em{font-style:normal;color:#37e8f4;text-shadow:0 0 17px #01d5f8}
        #daily-section .sv-future-horizon{position:absolute;right:-6%;top:5px;width:62%;height:100px;border-top:2px solid #37eafa;
          border-radius:50%;transform:rotate(-5deg);filter:drop-shadow(0 0 8px #08dbff)}
        #daily-section .sv-future-orbit{position:absolute;right:9%;bottom:-75px;width:330px;height:135px;border:1px solid #15ecff90;
          border-radius:50%;box-shadow:0 0 18px #00d9ff30,inset 0 0 30px #00d9ff1a}
        #daily-section .sv-future-house{position:absolute;right:12%;top:5px;font-size:75px;line-height:1;color:#55eefa;
          opacity:.52;text-shadow:0 0 19px #1ceaff}
        #daily-section .sv-daily-heading h2{color:#eafaff;font-size:clamp(21px,2.5vw,29px);letter-spacing:.015em;text-shadow:0 0 18px #1ddcff26}
        #daily-section .sv-daily-heading h3{color:#edfaff;font-size:clamp(17px,1.9vw,21px)}
        #daily-section .sv-daily-heading input{border-color:#39bfd78e;background:#091f30;
          box-shadow:inset 0 1px #a5f3fc15,0 0 16px #0abefa17}
        #daily-section .sv-daily-grid{gap:13px}
        #daily-section .sv-daily-card{position:relative;overflow:hidden;isolation:isolate;border-radius:16px;
          min-height:103px;padding:17px 18px;background:
          radial-gradient(circle at 100% 0%,var(--sv-neon-soft,#16c7ed20),transparent 58%),
          linear-gradient(145deg,#122d40f5,#0a1a2cee);
          border:1px solid var(--sv-neon-border,#2fb9d8a0);
          box-shadow:inset 0 1px #ddfdff1e,0 12px 28px #0005,0 0 15px var(--sv-neon-shadow,#06b6d413);
          transition:transform .18s ease,box-shadow .18s ease}
        #daily-section .sv-daily-card::after{content:"";position:absolute;right:-18px;bottom:-38px;width:140px;height:85px;
          border:1px solid var(--sv-neon-border,#38bdf8);border-radius:50%;
          transform:rotate(-18deg);opacity:.2;box-shadow:0 0 17px var(--sv-neon-shadow,#22d3ee)}
        #daily-section .sv-daily-card strong{position:relative;z-index:1;font-size:clamp(23px,2.65vw,31px);
          margin:11px 0 9px;letter-spacing:.015em;text-shadow:0 0 15px var(--sv-neon-shadow,#38bdf850)}
        #daily-section .sv-daily-card span{color:#d9ecf7;font-size:12px}
        #daily-section .sv-daily-card small{position:relative;z-index:1;color:#a8c9da}
        #daily-section .sv-daily-card.edf{--sv-neon-border:#4ccaf5a8;--sv-neon-soft:#08c6ef29;--sv-neon-shadow:#2bbdfc50}
        #daily-section .sv-daily-card.edf strong{color:#85dfff}
        #daily-section .sv-daily-card.solar{--sv-neon-border:#ffd16ca8;--sv-neon-soft:#eaae3529;--sv-neon-shadow:#ffc24756}
        #daily-section .sv-daily-card.solar strong{color:#ffe28c}
        #daily-section .sv-daily-card.isypower{--sv-neon-border:#22ead4aa;--sv-neon-soft:#0ce1bd20;--sv-neon-shadow:#00e5da4d}
        #daily-section .sv-daily-card.isypower strong{color:#9df7f0}
        #daily-section .sv-daily-card.cost{--sv-neon-border:#a990fdba;--sv-neon-soft:#9b5bfc24;--sv-neon-shadow:#b18aff59}
        #daily-section .sv-daily-card.cost strong{color:#ddc5ff}
        #daily-section .sv-daily-grid[data-energy-period="day"]:nth-of-type(3) .sv-daily-card:last-child,
        #daily-section .sv-daily-grid[data-energy-period="day"] .sv-daily-card:has(#sv-day-all-in){
          --sv-neon-border:#3ff3e1bd;--sv-neon-soft:#0ce9d32f;--sv-neon-shadow:#00dfcf73}
        #daily-section .sv-daily-card:has(#sv-day-all-in) strong{color:#a6fff4;font-size:clamp(25px,2.9vw,36px)}
        #daily-section .sv-daily-chart-panel{position:relative;isolation:isolate;overflow:hidden;padding:18px 20px;
          border-radius:18px;border:1px solid #48c8e9a1;
          background:
          radial-gradient(ellipse at 97% 98%,#075d7d30,transparent 40%),
          linear-gradient(130deg,#102b3cfa,#091b2bfa 82%);
          box-shadow:inset 0 1px #c9fcff22,0 0 19px #07c5f21a,0 14px 30px #0006}
        #daily-section .sv-daily-chart-panel::before{content:"";position:absolute;pointer-events:none;right:0;bottom:0;
          width:35%;height:55%;opacity:.13;background:
          repeating-linear-gradient(130deg,transparent 0 17px,#1eefff 18px 19px,transparent 20px 34px);
          mask-image:linear-gradient(90deg,transparent,#000)}
        #daily-section .sv-tempo-legend{gap:10px 15px}
        #daily-section .sv-tempo-legend span{font-size:11px;white-space:nowrap}
        #daily-section .sv-tempo-legend span::before{box-shadow:0 0 7px var(--legend);border-radius:50%}
        #daily-section .sv-finance-chart{margin-top:20px;min-height:188px;gap:5px}
        #daily-section .sv-finance-track{height:142px;position:relative;
          background:repeating-linear-gradient(to top,#9af7ff13 0 1px,transparent 1px 35px);
          border-color:#4bcdea6a}
        #daily-section .sv-finance-bar.edf{background:linear-gradient(#b2f3ff 0%,#36c1ff 39%,#2466ed 100%);
          box-shadow:0 0 10px #24c7ffa0,inset 1px 0 #f0ffff7b}
        #daily-section .sv-finance-bar{border-radius:5px 5px 1px 1px}
        #daily-section .sv-finance-piece{box-shadow:inset 1px 0 #f4ffff56,0 0 5px #17c5ff3d}
        #daily-section .sv-finance-col.selected .sv-finance-track{box-shadow:inset 0 -2px #4bfdec,0 5px 13px #22fcee3b}
        #daily-section .sv-finance-col small{color:#a9d8e6;font-size:10px}
        #daily-section .sv-day-chart{min-height:158px;gap:5px;margin-top:19px}
        #daily-section .sv-day-track{height:106px;border-color:#37c7dca8;
          background:linear-gradient(0deg,#07eadd0b,transparent 70%)}
        #daily-section .sv-day-bar{background:linear-gradient(#9ffff4,#1de0c9 46%,#087e9d);
          box-shadow:0 0 12px #00ffe37c,inset 1px 0 #f4ffff70}
        #daily-section .sv-day-col.selected .sv-day-bar{box-shadow:0 0 18px #00fff0,0 0 6px #bfffff}
        #daily-section .sv-day-col strong{color:#e1fbff;font-size:10px}
        #daily-section .sv-fold{border:1px solid #26d8f8a0;border-radius:12px;box-shadow:inset 0 -2px #01def122,0 0 12px #06c0ee1f}
        #daily-section .sv-annual-bar{box-shadow:0 0 10px #ffd36b6b,inset 1px 0 #fff8cc6b}
        #daily-section .sv-annual-track{border-color:#31c4df70}
        #daily-section .sv-daily-note{color:#aac9d8}
        @media(hover:hover){
          #daily-section .sv-daily-card:hover{transform:translateY(-2px);box-shadow:inset 0 1px #e1ffff3a,0 16px 31px #0007,0 0 24px var(--sv-neon-shadow,#0ff4ef50)}
          #daily-section .sv-daily-chart-panel:hover{border-color:#6fe8ffaa}
        }
        @media(max-width:700px){
          #daily-section .sv-future-hero{height:74px}
          #daily-section .sv-future-logo{left:15px;top:21px;letter-spacing:.11em}
          #daily-section .sv-future-house{right:7%;font-size:56px}
          #daily-section .sv-daily-chart-panel{padding:14px 11px}
          #daily-section .sv-finance-chart{grid-template-columns:repeat(31,minmax(12px,1fr))}
        }
        @media(prefers-reduced-motion:reduce){#daily-section .sv-daily-card{transition:none}}

        /* SOLVYA HOME V0.18.6 – same banner and palette across all pages.
           All effects CSS-only: never imply unmeasured energy flow or forecast. */
        :host{
          --sv-glass:#0d2435f2;--sv-text:#e5faff;--sv-line:#29c8ef91;
          --sv-glow:#08dbf93d;--sv-muted:#a9cddd;
          color:var(--sv-text);
          background:radial-gradient(ellipse at 75% 0%,#062f46 0%,transparent 40%),
                     radial-gradient(ellipse at 0% 50%,#081d35 0%,transparent 47%),
                     #050e19;
        }
        main{position:relative;max-width:1600px;padding:20px 24px 38px}
        .sv-global-hero{position:relative;isolation:isolate;min-height:106px;display:flex;align-items:center;
          overflow:hidden;gap:19px;border:1px solid #24c8f76a;border-radius:20px;
          padding:18px 24px;background:
          radial-gradient(ellipse at 65% 125%,#05d3e839,transparent 39%),
          radial-gradient(ellipse at 92% 10%,#0775b52a,transparent 48%),
          linear-gradient(110deg,#061522,#071e30 50%,#062334);
          box-shadow:inset 0 1px #b8fdff28,0 13px 34px #0008,0 0 26px #00d9ff16}
        .sv-global-hero:before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.22;
          background-image:linear-gradient(90deg,transparent 96%,#50d9f72c 98%),
          linear-gradient(0deg,transparent 96%,#42d7ed2a 98%);
          background-size:27px 27px;transform:perspective(220px) rotateX(39deg) scale(1.3);
          transform-origin:bottom}
        .sv-global-horizon{position:absolute;z-index:-1;right:5%;top:5px;width:62%;height:100px;
          border-top:2px solid #5aeaff;border-radius:50%;transform:rotate(-4deg);
          filter:drop-shadow(0 0 8px #00f1ff)}
        .sv-global-house{position:absolute;right:12%;top:5px;color:#36e4f5;opacity:.5;
          font-size:86px;text-shadow:0 0 18px #3cf3fc;line-height:1}
        .sv-brand-mark{position:relative;z-index:1;display:grid;place-items:center;
          width:53px;height:53px;min-width:53px;border-radius:15px;
          color:#d5ffff;font-size:36px;line-height:1;background:#0b3145bb;
          border:1px solid #48eafd9a;box-shadow:0 0 19px #14e4fc5a,inset 0 0 14px #08cee524}
        .sv-brand-type{position:relative;z-index:1}
        .sv-global-hero h1{color:#f3fdff;font-weight:800;font-size:clamp(23px,3vw,34px);
          letter-spacing:.2em;text-shadow:0 0 15px #10cde970}
        .sv-global-hero h1 em{font-style:normal;color:#37f2f1}
        .sv-global-hero small{display:block;color:#a8d7e5;opacity:1;font-size:12px;letter-spacing:.025em;margin-top:8px}
        .tabs{gap:10px;margin:17px 0 0;padding:6px;border:1px solid #25c9ec4d;border-radius:15px;
          background:linear-gradient(120deg,#0b2233eb,#0a1a2bfc);
          box-shadow:0 6px 19px #0006;align-items:center}
        .tabs button{padding:11px 17px;border-radius:10px;color:#cbeaf6;background:#10293ae9;
          border:1px solid #2ba4c06b;font-weight:700;letter-spacing:.015em}
        .tabs button:hover{background:#163d4b;border-color:#44edffa8}
        .tabs button.selected{background:linear-gradient(120deg,#123b50,#0d3045);color:#eaffff;
          border-color:var(--page-accent,#22d3ee);box-shadow:inset 0 -3px var(--page-accent,#22d3ee),
          0 0 16px #00e9ff25}
        #sv-energy-subnav,#sv-equipment-subnav{border-color:#28bdd383;box-shadow:0 0 14px #00cee91c}
        #nexus-section{--sv-page:#30eff3;--sv-page-glow:#00f7f444}
        #home-section{--sv-page:#ffce70;--sv-page-glow:#ffc44a30}
        #daily-section{--sv-page:#36eaff;--sv-page-glow:#1bdfff44}
        #storage-section{--sv-page:#5df0a9;--sv-page-glow:#19eca83e}
        #vehicle-section{--sv-page:#ff8dac;--sv-page-glow:#ff5a9c35}
        #appliances-section{--sv-page:#c2a2ff;--sv-page-glow:#af84ff38}
        #insights-section{--sv-page:#9dd5ff;--sv-page-glow:#65b5ff36}
        #nexus-section h2,#storage-section h2,#home-section h2,
        #vehicle-section h2,#appliances-section h2,#insights-section h2{
          color:#ecfbff;text-shadow:0 0 16px var(--sv-page-glow)}
        /* Existing hero photos are untouched. Only frames and live-value tags change. */
        #nexus-section .nx-photo,#nexus-section .nx-scene,
        #vehicle-section .nx-vehicle-image,#home-section .scene-wrap{
          border:1px solid #52dbf69b;border-radius:17px;box-shadow:0 0 18px #16c9f51f,0 12px 30px #0006}
        #nexus-section .nx-panel,#vehicle-section .nx-panel,
        #home-section .tile,#storage-section .storage-card,
        #appliances-section .tile,#insights-section .insight-card{
          position:relative;border-radius:17px;
          background:radial-gradient(ellipse at 95% 0%,var(--sv-page-glow),transparent 58%),
                     linear-gradient(135deg,#102b3cf5,#081a2bf5);
          border:1px solid var(--sv-page,#28bfe1a0);
          box-shadow:inset 0 1px #c4ffff19,0 11px 29px #0006,0 0 16px var(--sv-page-glow)}
        #nexus-section .nexus-side>.nx-panel:nth-child(1){
          border-color:#36e8a5ba;background:linear-gradient(135deg,#0e3432,#09232b);
          box-shadow:inset 0 1px #c4ffff1c,0 0 19px #20f4a52c}
        #nexus-section .nexus-side>.nx-panel:nth-child(2){
          border-color:#ff8ab2aa;background:linear-gradient(135deg,#302137,#0c2333);
          box-shadow:inset 0 1px #ffffff18,0 0 19px #fd6ba12c}
        #nexus-section .nx-kpi,#nexus-section .nx-recharge-card,
        #vehicle-section .nx-recharge-card,#nexus-section .nx-climate-card,
        #insights-section .insight-category-grid>*,#home-section .v7-sections .tile{
          border-radius:14px;border:1px solid var(--sv-page,#3ed5eb9a);
          background:linear-gradient(135deg,#14364a,#0c2232);
          box-shadow:inset 0 1px #f4ffff16,0 0 13px var(--sv-page-glow)}
        #nexus-section .nx-kpi strong,#nexus-section .nx-readout,
        #vehicle-section .nx-readout,#home-section .val,
        #storage-section .storage-card strong,#insights-section .insight-value{
          text-shadow:0 0 13px var(--sv-page-glow)}
        #storage-section .storage-summary,#storage-section .storage-controllers,
        #storage-section .storage-packs{gap:14px}
        #storage-section .storage-card{padding:18px}
        #storage-section .storage-card strong{color:#c6ffdd}
        #vehicle-section .nx-panel{border-color:#f87ca599;box-shadow:0 0 17px #fe79a51d,0 11px 25px #0006}
        #appliances-section .appliance-chart-head,
        #insights-section .insights-title{border-bottom:1px solid #34cfea3e;padding-bottom:10px}
        #insights-section .insight-panel,#insights-section .insight-tempo,
        #insights-section .insight-storage,#insights-section .insight-monitor,
        #insights-section .insight-finance,#insights-section .insight-meters,
        #appliances-section .appliance-chart-panel{
          border:1px solid var(--sv-page,#7eaaff9b);border-radius:16px;
          background:radial-gradient(ellipse at top right,var(--sv-page-glow),transparent 64%),
          linear-gradient(135deg,#10293a,#081d30);
          box-shadow:inset 0 1px #d5faff1c,0 0 19px var(--sv-page-glow),0 12px 24px #0005}
        #nexus-section .nx-button,#vehicle-section .nx-button,
        #home-section button,#storage-section button,#appliances-section button,
        #insights-section button,#daily-section button{
          border:1px solid #40d2ea9c;border-radius:10px;color:#e0ffff;
          background:linear-gradient(145deg,#134052,#0c2b42);box-shadow:inset 0 1px #e1ffff15,0 0 11px #0ae4f91a}
        #nexus-section .nx-button:hover,#vehicle-section .nx-button:hover,
        #home-section button:hover,#storage-section button:hover,
        #appliances-section button:hover,#insights-section button:hover,
        #daily-section button:hover{border-color:#7efaff;box-shadow:0 0 17px #0af0f94a}
        #nexus-section details,#home-section details,#storage-section details,
        #vehicle-section details,#appliances-section details,#insights-section details{
          accent-color:var(--sv-page);color:#e1f7ff}
        @media(hover:hover){
          #nexus-section .nx-panel:hover,#storage-section .storage-card:hover,
          #vehicle-section .nx-panel:hover{border-color:#a1faff;box-shadow:0 0 25px var(--sv-page-glow),0 13px 28px #0007}
        }
        @media(max-width:700px){
          main{padding:10px}
          .sv-global-hero{min-height:79px;padding:11px;gap:10px}
          .sv-global-hero h1{font-size:19px;letter-spacing:.1em}
          .sv-global-hero small{font-size:10px}
          .sv-brand-mark{width:37px;height:37px;min-width:37px;font-size:25px;border-radius:10px}
          .sv-global-house{font-size:55px;right:4%}
          .tabs{padding:5px;gap:5px}
          .tabs button{flex:1 1 auto;padding:10px 8px;font-size:12px}
        }
        @media(prefers-reduced-motion:reduce){
          .tabs button,#nexus-section .nx-panel,#storage-section .storage-card{transition:none!important}
        }

        /* Reference-style cinematic banner shared by all five main pages and subviews.
           Optional user asset: /config/www/solvya/solvya-header-neon.webp
           The fallback retains a legible navy/cyan header when not installed. */
        .sv-global-hero{
          min-height:110px;
          border:1px solid #2ddcff77;
          border-radius:17px;
          background-image:
            linear-gradient(90deg,#031322 0%,#041828ee 29%,#05223926 53%,#061d2908 100%),
            url("/local/solvya/solvya-header-neon.webp?v=0186"),
            radial-gradient(ellipse at 68% 80%,#0776a35c,transparent 58%),
            linear-gradient(100deg,#041321,#061c2d);
          background-repeat:no-repeat,no-repeat,no-repeat,no-repeat;
          background-size:100% 100%,69% 100%,100% 100%,100% 100%;
          background-position:center,right center,center,center;
          box-shadow:inset 0 1px #bdfaff35,0 16px 31px #0009,0 0 23px #00e9ff24;
        }
        .sv-global-hero::before{opacity:.07}
        .sv-global-hero .sv-global-house,.sv-global-hero .sv-global-horizon{display:none}
        .sv-global-hero .sv-brand-mark{width:43px;min-width:43px;height:43px;border-radius:12px;font-size:28px}
        .sv-global-hero h1{font-size:clamp(23px,2.9vw,34px);letter-spacing:.24em;white-space:nowrap}
        .sv-global-hero small{color:#c3deeb}
        /* Align all sections with the example: navy glass + cyan perimeter,
           gold production, lavender fixed/energy costs, teal battery, pink EV. */
        #nexus-section,#daily-section,#home-section,#storage-section,
        #vehicle-section,#appliances-section,#insights-section{
          --sv-frame:#31c8e4a6;
          --sv-frame-glow:#03caff29;
          --sv-card-bg:#0d2435;
        }
        #nexus-section .nx-panel,#vehicle-section .nx-panel,
        #home-section .tile,#storage-section .storage-card,
        #appliances-section .tile,#insights-section .insight-card{
          border-color:var(--sv-frame);
          background:
            radial-gradient(ellipse at 90% 115%,var(--sv-page-glow),transparent 50%),
            linear-gradient(120deg,#0f3040f5,#0a1d30fa);
          box-shadow:inset 0 1px #b9f5ff24,0 12px 27px #0008,0 0 13px var(--sv-frame-glow);
        }
        /* Preserve category distinctions on the photograph-adjacent panels */
        #nexus-section .nexus-side>.nx-panel:nth-child(1){border-color:#28e4b7a3}
        #nexus-section .nexus-side>.nx-panel:nth-child(2){border-color:#e985bfa3}
        .tabs,.sv-section-subnav{background:linear-gradient(120deg,#071d2c,#0a2b3c)!important;border-color:#27b9db8a!important}
        .tabs button.selected{border-color:#2af4f5;box-shadow:inset 0 -3px #23e6f4,0 0 13px #18e5ff45}
        #daily-section .sv-future-hero{display:none}
        #daily-section .sv-daily-shell{margin-top:11px}
        #daily-section .sv-daily-card,#daily-section .sv-daily-chart-panel{
          border-width:1px;box-shadow:inset 0 1px #ffffff25,0 12px 28px #0008,0 0 16px var(--sv-neon-shadow,#0ac5f535)}
        /* Keep measured chart bars untouched: no fabricated neon trace. */
        @media(max-width:720px){
          .sv-global-hero{min-height:88px;padding:12px;background-size:100% 100%,76% 100%,100% 100%,100% 100%}
          .sv-global-hero .sv-brand-mark{width:36px;min-width:36px;height:36px;font-size:23px}
          .sv-global-hero h1{font-size:clamp(17px,4vw,25px);letter-spacing:.1em}
          .sv-global-hero small{font-size:10px;max-width:230px}
        }

        /* SOLVYA HOME V0.18.7 – uniform midnight-blue floor on every view.
           Exact reference image optional at /config/www/solvya/solvya-fond-bleu-nuit.webp.
           No fluorescent trail, strip or glowing border in the wallpaper. */
        :host{
          background-color:#020915!important;
          background-image:
            linear-gradient(180deg,rgba(0,4,12,.06),rgba(0,8,24,.10)),
            url("/local/solvya/solvya-fond-bleu-nuit.webp?v=0187"),
            radial-gradient(ellipse at 58% 67%,#053056 0%,#031a33 35%,#020915 74%)!important;
          background-size:cover,cover,cover!important;
          background-position:center center,center center,center center!important;
          background-repeat:no-repeat!important;
          background-attachment:fixed!important;
          color:#e4f2fc;
        }
        main{background:transparent!important;min-height:100vh}
        .sv-global-hero{
          border-color:#173b547d!important;
          background-image:
            linear-gradient(95deg,rgba(3,14,30,.76),rgba(5,24,44,.53)),
            url("/local/solvya/solvya-fond-bleu-nuit.webp?v=0187"),
            linear-gradient(105deg,#020b19,#072845)!important;
          background-size:cover!important;background-position:center 35%!important;
          box-shadow:inset 0 1px #a4d5ef16,0 13px 30px #0006!important;
        }
        .sv-global-hero::before{display:none!important}
        .sv-global-horizon,.sv-global-house{display:none!important}
        .sv-global-hero .sv-brand-mark{
          border-color:#2b739777!important;background:#071e32a6!important;
          box-shadow:inset 0 0 14px #129ac619!important;
        }
        .sv-global-hero h1{color:#e8f5ff;text-shadow:0 0 12px #1675ad38}
        .sv-global-hero h1 em{color:#7edce9}
        /* Maintain category colors in real measurement widgets; calm outer framing. */
        .tabs,.sv-section-subnav{
          border-color:#295b7377!important;
          background:linear-gradient(120deg,#06182aee,#092238e9)!important;
          box-shadow:0 5px 16px #0006!important;
        }
        .tabs button.selected{border-color:#47bdcfaa;box-shadow:inset 0 -3px #56bfd4a8!important}
        #nexus-section .nx-panel,#vehicle-section .nx-panel,
        #home-section .tile,#storage-section .storage-card,
        #appliances-section .tile,#insights-section .insight-card{
          border-color:#285b788a;
          background:linear-gradient(135deg,#102a40ec,#081929ec);
          box-shadow:inset 0 1px #ddf6ff14,0 10px 24px #0006;
        }
        #daily-section .sv-daily-card,
        #daily-section .sv-daily-chart-panel{
          background:linear-gradient(138deg,#0b263bec,#08192beb)!important;
          box-shadow:inset 0 1px #d2eaff14,0 12px 25px #0005!important;
        }
        #daily-section .sv-future-hero{display:none!important}
        #nexus-section .nexus-side>.nx-panel:nth-child(1){border-color:#25866d92}
        #nexus-section .nexus-side>.nx-panel:nth-child(2){border-color:#9a577e92}
        @media(max-width:700px){
          :host{background-attachment:scroll!important}
          .sv-global-hero{min-height:80px}
        }

        /* A calm and compact solar savings section, with a single real-data chart. */
        #insights-section .sv-solar-head{font-size:13px;font-weight:700;color:#e0f9ff;margin:17px 0 9px}
        #insights-section .insight-finance .insight-category-grid.sv-solar-compact{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        #insights-section .sv-solar-compact .insight-card{min-height:96px;padding:12px 14px;border:1px solid #347a9288;border-radius:12px}
        #insights-section .sv-solar-compact .insight-value{font-size:clamp(17px,2.1vw,23px);line-height:1.2}
        #insights-section .sv-solar-compact .insight-note{font-size:10px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        #insights-section [data-insights-group="solar-potential"] .insight-card{border-color:#b993527e}
        #insights-section .sv-solar-chart-card{margin-top:14px;padding:15px 16px;border:1px solid #2d98b59a;border-radius:14px;background:linear-gradient(130deg,#0d263b,#09192a)}
        #insights-section .sv-solar-chart-header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
        #insights-section .sv-solar-chart-header strong{font-size:14px;color:#dcf7ff}
        #insights-section .sv-solar-chart-header small,#insights-section .sv-solar-chart-note{font-size:11px;color:#a8cbd8}
        #insights-section .sv-solar-chart{min-height:176px;margin-top:16px;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));align-items:end;gap:7px;border-bottom:1px solid #38bbd174;background:repeating-linear-gradient(to top,transparent 0,transparent 36px,#8bd2ef12 37px,#8bd2ef12 38px)}
        #insights-section .sv-solar-month{height:176px;display:flex;flex-direction:column;align-items:center;justify-content:end;min-width:0;gap:4px}
        #insights-section .sv-solar-month-value{font-size:10px;color:#fce6b2;white-space:nowrap}
        #insights-section .sv-solar-month-track{height:120px;width:100%;display:flex;align-items:end;justify-content:center}
        #insights-section .sv-solar-month-bar{width:65%;min-width:8px;max-width:36px;border-radius:5px 5px 0 0;background:linear-gradient(#ffe69b,#f5b740 55%,#a96926);box-shadow:0 0 10px #ffc44b45}
        #insights-section .sv-solar-month-label{font-size:10px;color:#aaccdb;padding:3px 0}
        #insights-section .sv-solar-month.missing .sv-solar-month-value{color:#738fa3}
        #insights-section .sv-solar-month.missing .sv-solar-month-bar{display:none}
        #insights-section .sv-solar-chart-note{margin-top:11px}
        #insights-section .sv-solar-verified{margin-top:14px;border:1px solid #2f9f9680;border-radius:11px;padding:0 12px 12px;background:#09282a6b}
        #insights-section .sv-solar-verified summary{cursor:pointer;padding:12px 2px;font-size:13px;font-weight:700;color:#aff2e4}
        @media(max-width:850px){#insights-section .insight-finance .insight-category-grid.sv-solar-compact{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:550px){#insights-section .insight-finance .insight-category-grid.sv-solar-compact{grid-template-columns:1fr}#insights-section .sv-solar-chart{gap:2px}#insights-section .sv-solar-month-value{font-size:8px}}

        #insights-section .sv-solar-balance-card{padding:14px 16px;margin-top:12px;
          border:1px solid #2e9db18d;border-radius:13px;
          background:linear-gradient(115deg,#0b2538eb,#091c2dec)}
        #insights-section .sv-solar-balance-head{display:flex;justify-content:space-between;
          gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
        #insights-section .sv-solar-balance-head strong{font-size:13px;color:#dcf7ff}
        #insights-section .sv-solar-balance-head small,#insights-section .sv-solar-balance-note{
          font-size:11px;color:#abc8d6}
        #insights-section .sv-solar-balance-rows{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}
        #insights-section .sv-solar-balance-row-head{display:flex;align-items:center;
          gap:6px;justify-content:space-between;font-size:11px;margin-bottom:8px;color:#e3f5fa}
        #insights-section .sv-solar-balance-row-head strong{font-size:12px}
        #insights-section .sv-solar-balance-track{width:100%;height:8px;
          background:#062232;border-radius:6px;overflow:hidden}
        #insights-section .sv-solar-balance-fill{height:100%;border-radius:6px}
        #insights-section .sv-solar-balance-fill.solar{background:linear-gradient(90deg,#bd7b24,#ffca61)}
        #insights-section .sv-solar-balance-fill.export{background:linear-gradient(90deg,#165c9b,#48c4ff)}
        #insights-section .sv-solar-balance-fill.difference{background:linear-gradient(90deg,#168475,#57e6bf)}
        @media(max-width:720px){#insights-section .sv-solar-balance-rows{grid-template-columns:minmax(0,1fr)}}

        /* Simple solar cockpit: three summary KPIs, one chart, optional details. */
        #insights-section .sv-solar-overview .insight-card{
          min-height:102px;display:flex;flex-direction:column;justify-content:center;
          background:linear-gradient(130deg,#0d3042ed,#092335f2);
          border:1px solid #279eb3a1}
        #insights-section .sv-solar-overview .insight-card:nth-child(3){
          border-color:#c49d529d;background:linear-gradient(130deg,#2c2d30e9,#102534f2)}
        #insights-section .sv-solar-overview .insight-note{
          -webkit-line-clamp:1;max-height:1.55em;color:#a3c8d8}
        #insights-section .sv-solar-overview .insight-value{
          font-size:clamp(23px,2.5vw,30px);color:#e8faff}
        #insights-section .sv-solar-more{margin-top:13px;border:1px solid #2d829b9a;
          border-radius:12px;padding:0 12px 12px;background:#08233377}
        #insights-section .sv-solar-more:not([open]){padding-bottom:0}
        #insights-section .sv-solar-more summary{cursor:pointer;min-height:44px;
          display:flex;align-items:center;color:#c4eaf3;font-size:13px;font-weight:650;
          padding:12px 3px}
        #insights-section .sv-solar-more summary:hover{color:#f3fbff}
        #insights-section .sv-solar-more .sv-solar-compact{margin-top:10px}
        #insights-section .insight-savings>.insight-intro{max-width:950px}

        /* Mobile-first clean up of the existing solar cockpit only. */
        #insights-section .sv-solar-chart .sv-solar-month{
          padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;
          text-align:center;appearance:none;-webkit-appearance:none;outline-offset:3px;border-radius:4px}
        #insights-section .sv-solar-chart .sv-solar-month:focus-visible{
          outline:2px solid #45d6ec}
        #insights-section .sv-solar-chart .sv-solar-month.selected .sv-solar-month-bar{
          background:linear-gradient(#fff4c4,#ffd17c 48%,#de9337);box-shadow:0 0 15px #ffd87899}
        #insights-section .sv-solar-chart .sv-solar-month:disabled{cursor:default}
        #insights-section .sv-solar-chart-selected{font-size:12px;color:#c5e5f0;
          padding:10px 0 0;margin:0;min-height:16px}
        #insights-section .sv-solar-verified summary span{color:#8fbdc3;font-weight:400;font-size:12px}
        #insights-section .sv-solar-verified [data-insights-group][hidden]{display:none!important}
        #insights-section .sv-solar-explain{display:none}
        #insights-section .sv-solar-compact .insight-card.sv-solar-card-expanded .insight-note{
          -webkit-line-clamp:unset;max-height:none;overflow:visible;display:block}
        @media(max-width:600px){
          #insights-section .insight-savings{padding:10px 12px}
          #insights-section .insight-savings h3{font-size:19px;margin-bottom:8px}
          #insights-section .insight-savings>.insight-intro{font-size:12px;margin:6px 0 12px}
          #insights-section .sv-solar-compact .insight-card{
            min-height:0;padding:12px 13px;border-radius:11px}
          #insights-section .sv-solar-compact .insight-value{
            font-size:clamp(20px,5vw,25px);margin:7px 0 0}
          #insights-section .sv-solar-compact .insight-note{
            display:none!important}
          #insights-section .sv-solar-compact .insight-card.sv-solar-card-expanded .insight-note{
            display:block!important;font-size:12px;line-height:1.55;margin-top:8px}
          #insights-section .sv-solar-explain{display:inline-flex;
            margin-top:9px;padding:4px 0;border:0;background:transparent;color:#94dce6;
            font-size:11px;font-weight:600;cursor:pointer}
          #insights-section .sv-solar-chart-card{margin-top:11px;padding:12px 10px}
          #insights-section .sv-solar-chart-header{gap:4px}
          #insights-section .sv-solar-chart-header strong{font-size:15px}
          #insights-section .sv-solar-chart-header small{font-size:10px}
          #insights-section .sv-solar-chart{min-height:157px;margin-top:8px;gap:2px}
          #insights-section .sv-solar-month{height:157px}
          #insights-section .sv-solar-month-track{height:119px}
          #insights-section .sv-solar-month-value{visibility:hidden;font-size:0}
          #insights-section .sv-solar-month-label{font-size:10px}
          #insights-section .sv-solar-chart-note{font-size:10px;line-height:1.45;margin:8px 0 0}
          #insights-section .sv-solar-more,
          #insights-section .sv-solar-verified{margin-top:10px;padding-left:9px;padding-right:9px}
          #insights-section .sv-solar-verified summary{font-size:12px;gap:4px}
          #insights-section .sv-solar-verified summary span{font-size:10px}
          #insights-section .sv-solar-verified>.insight-intro{font-size:12px;line-height:1.45;margin-top:4px}
        }

        /* SOLVYA HOME · single-page global summary (read-only). */
        #nexus-section .sv-summary{display:flex;flex-direction:column;gap:15px;margin-bottom:16px}
        #nexus-section .sv-summary-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
        #nexus-section .sv-summary-head h2{color:#eafaff;font-size:clamp(23px,3vw,31px);margin:0}
        #nexus-section .sv-summary-head p,#nexus-section .sv-summary-readonly{font-size:12px;color:#a8cbd8;margin:5px 0 0}
        #nexus-section .sv-summary-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
        #nexus-section .sv-summary-card{min-height:110px;display:flex;flex-direction:column;justify-content:center;
          padding:15px 13px;border:1px solid var(--sv-summary-accent,#30bedc);border-radius:14px;
          background:radial-gradient(ellipse at 100% 0%,var(--sv-summary-glow,#27bdea21),transparent 65%),
          linear-gradient(140deg,#102b3ced,#0a1c2ef0);
          box-shadow:inset 0 1px #e0ffff19,0 6px 20px #0005}
        #nexus-section .sv-summary-card span{font-size:13px;font-weight:700;color:#e1f4fa}
        #nexus-section .sv-summary-card strong{font-size:clamp(19px,2.1vw,28px);margin:11px 0 6px;
          color:var(--sv-summary-value,#eaffff);overflow-wrap:anywhere;line-height:1.15}
        #nexus-section .sv-summary-card small{font-size:10px;color:#9ebfca;line-height:1.35}
        #nexus-section .sv-summary-card.production{--sv-summary-accent:#d5a142a1;--sv-summary-value:#ffd985;--sv-summary-glow:#fab83a23}
        #nexus-section .sv-summary-card.consumption{--sv-summary-accent:#449df0a1;--sv-summary-value:#b3dcff;--sv-summary-glow:#3198ff23}
        #nexus-section .sv-summary-card.injection{--sv-summary-accent:#32cfc6a1;--sv-summary-value:#a4f5ef;--sv-summary-glow:#1bdaca23}
        #nexus-section .sv-summary-card.storage{--sv-summary-accent:#4ed8a7a1;--sv-summary-value:#a5ffd4;--sv-summary-glow:#30eda823}
        #nexus-section .sv-summary-card.cost{--sv-summary-accent:#aa83efa1;--sv-summary-value:#e0c3ff;--sv-summary-glow:#aa73f823}
        #nexus-section .sv-summary-graph-panel{border:1px solid #35b8dc8f;border-radius:16px;
          padding:16px;background:linear-gradient(115deg,#0d2739ee,#071a2ced);
          box-shadow:0 9px 23px #0006}
        #nexus-section .sv-summary-graph-title{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
        #nexus-section .sv-summary-graph-title h3{margin:0;font-size:16px;color:#edfaff}
        #nexus-section .sv-summary-graph-title small,#nexus-section .sv-summary-caveat{font-size:11px;color:#a1c4d2}
        #nexus-section .sv-summary-history{margin-top:12px}
        #nexus-section .sv-summary-history-svg{display:block;width:100%;height:auto;max-height:270px;border:1px solid #2fb5cd4c;
          border-radius:11px;background:linear-gradient(#0b2031,#102c3b)}
        #nexus-section .sv-summary-caveat{margin:10px 0 0;line-height:1.5}
        #nexus-section .sv-summary-details{border:1px solid #2c96af6f;border-radius:14px;
          background:#0b2836a6;padding:10px 14px}
        #nexus-section .sv-summary-details summary{cursor:pointer;min-height:35px;display:flex;align-items:center;
          font-size:13px;font-weight:700;color:#c3edf2}
        #nexus-section .sv-summary-details[open] .nexus-layout{margin-top:14px}
        @media(max-width:1100px){#nexus-section .sv-summary-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
        @media(max-width:680px){
          #nexus-section .sv-summary{gap:10px}
          #nexus-section .sv-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
          #nexus-section .sv-summary-card{padding:11px;min-height:92px}
          #nexus-section .sv-summary-card strong{font-size:21px}
          #nexus-section .sv-summary-card.cost{grid-column:span 2}
          #nexus-section .sv-summary-graph-panel{padding:11px}
          #nexus-section .sv-summary-graph-title small{font-size:10px}
        }

        /* SOLVYA HOME V0.20.0: six topic tabs, consistent navy palette,
           measured monthly summaries and mobile-first navigation. */
        .tabs{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px!important}
        .tabs button{min-width:0!important;white-space:normal!important;text-align:center;
          font-size:clamp(11px,1.15vw,14px);padding:11px 6px!important}
        .tabs #tab-production{--page-accent:#e8bc5c}
        .tabs #tab-consumption{--page-accent:#65b5fa}
        .tabs #tab-storage{--page-accent:#63e2ac}
        .tabs #tab-finances{--page-accent:#bda0ff}
        .tabs #tab-insights{--page-accent:#81d1f6}
        .tabs button.selected{border-color:var(--page-accent,#39ddec)!important;
          box-shadow:inset 0 -3px var(--page-accent,#39ddec),0 0 15px #00d9f721!important}
        #nexus-section .sv-summary-period-label{font-size:12px;color:#c0e0ed;
          display:flex;align-items:center;gap:7px}
        #nexus-section #sv-summary-period{background:#102e41;border:1px solid #45c2dba1;
          color:#e4faff;padding:7px 10px;border-radius:10px;font-size:12px}
        #nexus-section .sv-summary-legend{font-size:11px;color:#a8d7e3;margin:10px 0 3px}
        .sv-focus-page{margin-top:16px;display:flex;flex-direction:column;gap:14px;color:#e5faff}
        .sv-focus-page[hidden]{display:none!important}
        .sv-focus-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}
        .sv-focus-head h2{color:#ebf9ff;font-size:clamp(23px,2.7vw,29px);margin:0}
        .sv-focus-head p{margin:4px 0 0;font-size:12px;color:#a6cddc}
        .sv-focus-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
        .sv-focus-card{display:flex;flex-direction:column;justify-content:center;min-height:110px;
          border:1px solid var(--focus-color,#34c2d9a8);border-radius:15px;
          background:radial-gradient(ellipse at 95% 0%,var(--focus-glow,#24c7e224),transparent 58%),
          linear-gradient(140deg,#102b3ced,#0a1e2ee9);padding:16px;
          box-shadow:inset 0 1px #e2ffff1b,0 12px 25px #0005}
        .sv-focus-card.solar{--focus-color:#d6aa54a6;--focus-glow:#f5b94124;--focus-value:#ffdc88}
        .sv-focus-card.blue{--focus-color:#4dacefa9;--focus-glow:#3aa5e924;--focus-value:#b8e4ff}
        .sv-focus-card.teal{--focus-color:#48d6c6a9;--focus-glow:#2fe9d024;--focus-value:#a6f7ed}
        .sv-focus-card span{font-size:12px;font-weight:650;color:#d9f2fa}
        .sv-focus-card strong{font-size:clamp(24px,2.6vw,32px);line-height:1.15;
          color:var(--focus-value,#eafaff);margin:13px 0 8px;overflow-wrap:anywhere}
        .sv-focus-card small{font-size:11px;color:#a3c6d3;line-height:1.4}
        .sv-focus-panel{border:1px solid #39b0cb88;border-radius:16px;
          background:linear-gradient(130deg,#102b3ae9,#081c2be9);
          padding:18px 19px;box-shadow:0 12px 25px #0006}
        .sv-focus-panel h3{margin:0;color:#eafaff;font-size:17px}
        .sv-focus-bars{height:194px;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));
          align-items:end;gap:10px;margin-top:14px;border-bottom:1px solid #47b6c778;
          background:repeating-linear-gradient(to top,transparent 0,transparent 40px,#74d5eb14 41px,#74d5eb14 42px)}
        .sv-focus-month{height:194px;min-width:0;display:flex;flex-direction:column;
          justify-content:end;align-items:center;gap:5px;text-align:center}
        .sv-focus-month-value{font-size:10px;white-space:nowrap;color:#cfeaf2}
        .sv-focus-month-track{height:132px;width:100%;display:flex;align-items:end;justify-content:center}
        .sv-focus-month-bar{width:65%;max-width:45px;min-width:8px;
          border-radius:4px 4px 0 0}
        .sv-focus-month-bar.solar{background:linear-gradient(#ffe69d,#efa82b 78%,#a56b20);
          box-shadow:0 0 13px #fbbf243b}
        .sv-focus-month-bar.blue{background:linear-gradient(#a7ecff,#39a8ec 78%,#1d659a);
          box-shadow:0 0 13px #38bdf83b}
        .sv-focus-month small{font-size:11px;color:#accdd8;margin-bottom:3px}
        .sv-focus-note{font-size:12px;line-height:1.6;color:#a6c7d7;margin:4px 0}
        .sv-focus-actions{display:flex;gap:10px;flex-wrap:wrap}
        .sv-focus-button{align-self:flex-start;border:1px solid #43b9d1a1;
          background:linear-gradient(135deg,#123c4e,#0b293d);color:#e0ffff;
          font-size:13px;font-weight:650;padding:11px 14px;border-radius:11px;cursor:pointer}
        .sv-focus-button:hover,.sv-focus-button:focus-visible{
          border-color:#81e7f2;box-shadow:0 0 15px #3ecce63b}
        @media(max-width:950px){
          .tabs{grid-template-columns:repeat(3,minmax(0,1fr))!important}
          .sv-focus-bars{gap:4px}
          .sv-focus-month-value{font-size:9px}
        }
        @media(max-width:650px){
          main{padding:10px}
          .tabs{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}
          .tabs button{font-size:11px!important;padding:10px 3px!important}
          .sv-focus-grid{grid-template-columns:1fr}
          .sv-focus-card{min-height:75px;padding:12px 15px}
          .sv-focus-card strong{font-size:23px;margin:6px 0 4px}
          .sv-focus-panel{padding:12px 8px}
          .sv-focus-bars{gap:2px;height:176px}
          .sv-focus-month{height:176px}
          .sv-focus-month-track{height:128px}
          .sv-focus-month-value{font-size:8px}
          .sv-focus-month small{font-size:9px}
        }

        /* Recognizable energy icons shared by all pages; no external assets. */
        .tabs button{display:flex;align-items:center;justify-content:center;gap:8px}
        .tabs button ha-icon{--mdc-icon-size:19px;width:19px;height:19px;flex-shrink:0;
          color:var(--page-accent,#61ddea);filter:drop-shadow(0 0 6px #4cd5ef33)}
        .tabs button span{min-width:0}
        #nexus-section .sv-summary-card .sv-kpi-label,
        .sv-focus-card .sv-kpi-label,.sv-daily-card .sv-kpi-label{
          display:flex;align-items:center;gap:9px;min-width:0;line-height:1.3}
        #nexus-section .sv-summary-card .sv-kpi-label ha-icon,
        .sv-focus-card .sv-kpi-label ha-icon,.sv-daily-card .sv-kpi-label ha-icon{
          --mdc-icon-size:25px;flex:0 0 25px;width:25px;height:25px;
          color:var(--sv-summary-value,var(--focus-value,#b5e9f5));
          filter:drop-shadow(0 0 7px currentColor)}
        #nexus-section .sv-summary-card .sv-kpi-label>span,
        .sv-focus-card .sv-kpi-label>span,.sv-daily-card .sv-kpi-label>span{
          font-size:12px;font-weight:650;line-height:1.4;min-width:0;color:#e3f5fc}
        .sv-daily-card.edf .sv-kpi-label ha-icon{color:#8ed2ff}
        .sv-daily-card.solar .sv-kpi-label ha-icon{color:#ffd27b}
        .sv-daily-card.isypower .sv-kpi-label ha-icon{color:#6ee7de}
        .sv-daily-card.cost .sv-kpi-label ha-icon{color:#d1b3ff}
        .sv-focus-head h2 ha-icon{--mdc-icon-size:26px;vertical-align:-5px;
          color:#d5b66d;margin-right:5px}
        #consumption-section .sv-focus-head h2 ha-icon{color:#8ed2ff}
        @media(max-width:650px){
          .tabs button{gap:5px!important}
          .tabs button ha-icon{--mdc-icon-size:17px;width:17px;height:17px}
          .sv-focus-card .sv-kpi-label ha-icon,
          #nexus-section .sv-summary-card .sv-kpi-label ha-icon,
          .sv-daily-card .sv-kpi-label ha-icon{
            --mdc-icon-size:22px;width:22px;height:22px;flex-basis:22px}
        }

        #appliances-section .sv-appliance-cycles-intro{font-size:12px;line-height:1.55;
          color:#bad5e0;margin:10px 0}
        #appliances-section #sv-refresh-cycles{margin-bottom:13px}
        #appliances-section .sv-appliance-cycle{margin-top:13px;padding:12px 13px;
          border:1px solid #489fba88;border-radius:12px;
          background:linear-gradient(120deg,#0e2b3a,#0b2433)}
        #appliances-section .sv-appliance-cycle>strong{display:block;color:#d9f6fc;font-size:12px}
        #appliances-section .sv-appliance-cycle-price{font-size:24px;
          color:#9eead6;font-weight:800;margin:8px 0 5px}
        #appliances-section .sv-appliance-cycle small{display:block;line-height:1.5;
          color:#a9c7d7;font-size:11px}

        /* V0.20.5 · Tempo color is a visual status, not merely a label.
           Strong enough for a white day against the navy glass interface. */
        #insights-section .insight-tempo .insight-card.sv-tempo-status{
          border-radius:15px;min-height:110px;padding:14px 16px;
          display:flex;flex-direction:column;justify-content:center;gap:7px;
          box-shadow:inset 0 1px #ffffff57,0 7px 21px #0005;
          transition:box-shadow .16s ease}
        #insights-section .insight-tempo .insight-card.sv-tempo-status .insight-head{
          display:flex;gap:9px;align-items:center;font-size:13px;font-weight:750}
        #insights-section .insight-tempo .insight-card.sv-tempo-status .insight-head ha-icon{
          --mdc-icon-size:24px;width:24px;height:24px}
        #insights-section .insight-tempo .insight-card.sv-tempo-status .insight-value{
          font-size:clamp(20px,2.1vw,27px);font-weight:850;line-height:1.22;
          letter-spacing:.015em;text-shadow:none!important;overflow-wrap:anywhere}
        #insights-section .insight-tempo .insight-card.sv-tempo-status .insight-note{
          display:block;font-size:11px;line-height:1.4;margin:0;opacity:.82}
        #insights-section .insight-tempo .insight-card.sv-tempo-today{
          border-width:2px;box-shadow:inset 0 1px #ffffff66,0 0 19px var(--sv-tempo-halo,#34d3ed29),0 8px 20px #0005}
        #insights-section .insight-tempo .insight-card.sv-tempo-tomorrow{
          min-height:91px}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-white{
          --sv-tempo-halo:#e8f4ff4c;
          background:linear-gradient(125deg,#f8fbff,#dbe7f3)!important;
          border-color:#eff9ff!important;color:#12283c!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-white .insight-head,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-white .insight-head span,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-white .insight-value,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-white .insight-note{
          color:#10273d!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-white .insight-head ha-icon{
          color:#28465e!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-blue{
          --sv-tempo-halo:#159dff67;
          background:linear-gradient(125deg,#0b62b0,#08325c)!important;
          border-color:#40b9ff!important;color:#f4fbff!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-red{
          --sv-tempo-halo:#f15b6a61;
          background:linear-gradient(125deg,#b92d3f,#591423)!important;
          border-color:#ff7f87!important;color:#fff4f5!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-blue .insight-head,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-blue .insight-value,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-blue .insight-note,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-red .insight-head,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-red .insight-value,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-red .insight-note{
          color:#fff!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-blue .insight-head ha-icon,
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-red .insight-head ha-icon{
          color:#fff!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-status.tempo-unknown{
          background:linear-gradient(135deg,#22394d,#10273b)!important;border-style:dashed!important;
          border-color:#93a6b8!important;color:#e4edf5!important}
        /* Related tariff cards keep navy glass but echo the same day's accent. */
        #insights-section .insight-tempo .insight-card.sv-tempo-rates{
          border-radius:12px;padding:12px 14px;min-height:0;
          background:linear-gradient(135deg,#102b3f,#0b1c2f)!important;
          box-shadow:inset 4px 0 var(--sv-rate-accent,#65aecf),0 4px 14px #0003!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-rates.tempo-white{--sv-rate-accent:#edf5fd;border-color:#96b0c5!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-rates.tempo-blue{--sv-rate-accent:#28acff;border-color:#2181c6!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-rates.tempo-red{--sv-rate-accent:#f45d71;border-color:#d94f5e!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-rates .insight-head,
        #insights-section .insight-tempo .insight-card.sv-tempo-rates .insight-value{
          color:#e7f7ff!important}
        #insights-section .insight-tempo .insight-card.sv-tempo-rates .insight-value{
          font-size:clamp(13px,1.3vw,16px)!important;line-height:1.4}
        @media(max-width:600px){
          #insights-section .insight-tempo .insight-card.sv-tempo-status{min-height:92px;padding:12px 13px}
          #insights-section .insight-tempo .insight-card.sv-tempo-status .insight-value{font-size:21px}
          #insights-section .insight-tempo .insight-card.sv-tempo-status .insight-note{font-size:10px}
        }

        /* V0.20.6 · A single Tempo announcement, below the three KPI overview cards. */
        #insights-section .insights-overview{grid-template-columns:repeat(3,minmax(0,1fr))}
        #insights-section .insight-tempo .sv-tempo-status .insight-value{
          text-transform:uppercase;letter-spacing:.035em}
        @media(max-width:720px){
          #insights-section .insights-overview{grid-template-columns:repeat(2,minmax(0,1fr))}
          #insights-section .insights-overview .overview-card:last-child:nth-child(odd){
            grid-column:span 2}
        }

        /* Monthly wash/dryer history: compact, stable on PC and iPhone. */
        #appliances-section .sv-cycle-history{
          margin:17px 0;padding:16px;border:1px solid #2bbacb85;border-radius:16px;
          background:linear-gradient(140deg,#102d3aef,#0a1e2eee);
          box-shadow:inset 0 1px #e6ffff17,0 6px 21px #0005}
        #appliances-section .sv-cycle-history-head{display:flex;justify-content:space-between;
          align-items:center;gap:15px;flex-wrap:wrap}
        #appliances-section .sv-cycle-history-head h3{margin:0;color:#e8faff;font-size:17px}
        #appliances-section .sv-cycle-history-head p,
        #appliances-section .sv-cycle-month-legal{font-size:11px;line-height:1.55;color:#a6c8d3}
        #appliances-section .sv-cycle-month-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        #appliances-section .sv-cycle-month-controls label{font-size:12px;color:#c1e8f3}
        #appliances-section .sv-cycle-month-controls input{border:1px solid #36b9d1;border-radius:9px;
          background:#0b2839;color:#ecfaff;color-scheme:dark;font:inherit;font-size:12px;padding:9px}
        #appliances-section .sv-cycle-month-controls button{border:1px solid #39cbe2;border-radius:9px;
          background:#174559;color:#e7faff;font-size:12px;padding:9px 13px;cursor:pointer}
        #appliances-section .sv-cycle-month-status{font-size:11px;color:#aed3dd;margin:12px 0;line-height:1.5}
        #appliances-section .sv-cycle-month-totals{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        #appliances-section .sv-cycle-month-total{border:1px solid #3aa4bd8c;border-radius:12px;
          padding:12px;background:#102e3ce8;display:flex;flex-direction:column;gap:6px;min-width:0}
        #appliances-section .sv-cycle-month-total strong{font-size:13px;color:#e7faff}
        #appliances-section .sv-cycle-month-total b{font-size:24px;color:#87e8d0}
        #appliances-section .sv-cycle-month-total small{font-size:11px;color:#a2cad6;line-height:1.4}
        #appliances-section .sv-cycle-month-list{display:flex;flex-direction:column;gap:7px;margin-top:12px}
        #appliances-section .sv-cycle-month-row{display:grid;grid-template-columns:1.1fr 1.15fr .7fr .8fr;
          gap:12px;align-items:center;border-bottom:1px solid #73bed02b;padding:9px 7px;font-size:12px}
        #appliances-section .sv-cycle-month-row>strong{color:#dcf7fe}
        #appliances-section .sv-cycle-month-row>small{font-size:11px;color:#b1d1dc;line-height:1.4}
        #appliances-section .sv-cycle-month-price{font-weight:750;color:#a1eace;text-align:right}
        #appliances-section .sv-cycle-month-row[data-machine="dryer"]>strong{color:#ffd48d}
        @media(max-width:680px){
          #appliances-section .sv-cycle-history{padding:12px}
          #appliances-section .sv-cycle-month-totals{grid-template-columns:1fr}
          #appliances-section .sv-cycle-month-row{grid-template-columns:1fr 1fr;gap:5px 8px;padding:12px 4px}
          #appliances-section .sv-cycle-month-price{text-align:left}
        }

        /* Simple monthly comparison without implying that missing costs are zero. */
        #appliances-section .sv-cycle-cost-compare{margin:14px 0 3px;padding:12px 14px;
          border:1px solid #45bfd08c;border-radius:12px;background:#0a2335dc}
        #appliances-section .sv-cycle-cost-compare h4{margin:0 0 12px;color:#e3f7fc;font-size:13px}
        #appliances-section .sv-cycle-cost-bars{display:flex;flex-direction:column;gap:12px}
        #appliances-section .sv-cycle-cost-bar-row{display:flex;flex-direction:column;gap:6px}
        #appliances-section .sv-cycle-cost-bar-head{display:flex;align-items:center;
          justify-content:space-between;gap:10px;font-size:12px;color:#d9f3fb}
        #appliances-section .sv-cycle-cost-bar-head span{font-weight:750;color:#c5eaf2}
        #appliances-section .sv-cycle-cost-bar-track{height:13px;border-radius:8px;
          overflow:hidden;background:#33516566;border:1px solid #6fa7bc47}
        #appliances-section .sv-cycle-cost-bar-fill{height:100%;border-radius:8px;
          transition:width .2s ease}
        #appliances-section .sv-cycle-cost-bar-fill.washer{
          background:linear-gradient(90deg,#1b9edb,#82d7ff)}
        #appliances-section .sv-cycle-cost-bar-fill.dryer{
          background:linear-gradient(90deg,#bc791a,#ffd68e)}
        #appliances-section .sv-cycle-cost-compare .sv-cycle-month-legal{margin:11px 0 0}
        /* V0.20.25: comparison chart, headers, delta status, incomplete month. */
        #heating-section .sv-gas-comparison-chart{width:100%;height:auto;max-height:300px;display:block;
          border:1px solid #33586d;border-radius:10px;background:#0b2231;margin:10px 0}
        #heating-section .sv-gas-comparison-legend{display:flex;flex-wrap:wrap;gap:14px;
          font-size:12px;margin:6px 0 14px}
        #heating-section .sv-gas-comparison-summary{font-size:13px;font-weight:650;color:#d4edf9}
        #heating-section .sv-gas-year-header{color:#eaf7ff;font-weight:700;
          border-bottom:1px solid #70a3ba;background:#17364a}
        #heating-section .sv-gas-year-partial{background:#e8a04715}
        #heating-section .sv-gas-delta-down{color:#5ce4ad;font-weight:700}
        #heating-section .sv-gas-delta-up{color:#ffb16d;font-weight:700}
        #heating-section .sv-gas-delta-partial{color:#e8bd80;font-weight:700}
        /* V0.20.24: monthly gas cost graph and evidence-based 2025/2026 comparison. */
        #heating-section .sv-gas-annual-costs{margin:13px 0;padding:14px;border:1px solid #406a80;
          border-radius:13px;background:#0d2638}
        #heating-section .sv-gas-annual-costs[hidden]{display:none}
        #heating-section .sv-gas-annual-costs h4{margin:0 0 8px;font-size:16px}
        #heating-section .sv-gas-annual-costs svg{display:block;width:100%;height:auto;max-height:300px}
        #heating-section .sv-gas-year-compare{margin-top:12px;padding:12px;border:1px solid #48697f;
          border-radius:10px}
        #heating-section .sv-gas-year-compare summary{cursor:pointer;color:#a8e8f9}
        #heating-section .sv-gas-year-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
          gap:10px;border-bottom:1px solid #ffffff20;padding:9px 3px;font-size:12px;color:#d0e9f4}
        @media(max-width:600px){#heating-section .sv-gas-year-row{gap:4px;font-size:11px}}
        /* V0.20.23: annual winter/summer comparison and visual future-date shading. */
        #heating-section .sv-gas-kpis:has(.sv-gas-kpi:nth-child(4)){grid-template-columns:repeat(4,minmax(0,1fr))}
        #heating-section .sv-gas-kpi:nth-child(4){border-top:3px solid #bba2ff}
        @media(max-width:1100px){
          #heating-section .sv-gas-kpis:has(.sv-gas-kpi:nth-child(4)){grid-template-columns:repeat(2,minmax(0,1fr))}
        }
        @media(max-width:600px){
          #heating-section .sv-gas-kpis:has(.sv-gas-kpi:nth-child(4)){grid-template-columns:1fr}
        }
        /* V0.20.21: never hide a calculable gas-only cost due to unverified daily coverage. */
        #heating-section .sv-gas-kpi small{line-height:1.55}
        /* V0.20.20: compact gas overview, measured bar chart, period selector. */
        #heating-section .sv-gas-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
        #heating-section .sv-gas-controls{display:flex;align-items:center;gap:12px;margin:12px 0;
          justify-content:flex-end;color:#cbe3ee;font-size:13px}
        #heating-section #sv-gas-period{max-width:100%;background:#102e41;border:1px solid #45c2dba1;
          color:#e4faff;padding:10px;border-radius:10px;font-size:13px}
        #heating-section .sv-gas-chart-box{background:#0b2231;padding:13px 10px;
          border:1px solid #345469;border-radius:13px;margin:12px 0}
        #heating-section .sv-gas-chart-box svg{width:100%;height:auto;max-height:300px;display:block}
        #heating-section .sv-gas-chart-legend{display:flex;gap:16px;flex-wrap:wrap;font-size:12px}
        #heating-section .sv-gas-chart-legend span:first-child{color:#f2b157}
        #heating-section .sv-gas-chart-legend span:last-child{color:#bba2ff}
        #heating-section .sv-gas-cost-details{padding:10px 12px;border:1px solid #3e6479;
          border-radius:11px;margin:10px 0}
        #heating-section .sv-gas-cost-details summary{cursor:pointer;color:#a8e8f9;font-size:13px}
        @media(max-width:800px){#heating-section .sv-gas-kpis{grid-template-columns:1fr}}
        /* V0.20.19: prorated subscription on actual GRDF coverage, no full-month overcount. */
        #heating-section .sv-gas-tariff-row:last-child{border-top:3px solid #5ae1b8}
        /* V0.20.18: transparent EDF gas tariff and monthly cost breakdown. */
        #heating-section .sv-gas-tariff{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
          gap:9px;margin:12px 0}
        #heating-section .sv-gas-tariff-row{display:flex;flex-direction:column;gap:6px;min-width:0;
          padding:12px 14px;border:1px solid #47758a;border-radius:11px;background:#10293b}
        #heating-section .sv-gas-tariff-row>span{font-size:12px;color:#c0dbe8;line-height:1.45}
        #heating-section .sv-gas-tariff-row>strong{font-size:clamp(16px,1.7vw,22px);
          color:#f2fbff;overflow-wrap:anywhere}
        #heating-section .sv-gas-tariff-row:last-child{border-top:3px solid #f3bb6c}
        @media(max-width:600px){#heating-section .sv-gas-tariff{grid-template-columns:1fr}}
        /* V0.20.17: Gazpar2MQTT read-only daily, monthly and partial yearly summaries. */
        #heating-section .sv-gas-panel{background:linear-gradient(145deg,#102b3b,#0b2031);
          border:1px solid #47758a;border-radius:15px;padding:17px}
        #heating-section .sv-gas-head{display:flex;align-items:center;justify-content:space-between;
          flex-wrap:wrap;gap:12px}
        #heating-section .sv-gas-head h3{margin:0;color:#eafaff;font-size:18px}
        #heating-section .sv-gas-head ha-icon{color:#ffb65c;vertical-align:middle}
        #heating-section .sv-gas-readonly{font-size:12px;color:#afd1e0}
        #heating-section .sv-gas-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
          gap:10px;margin:15px 0}
        #heating-section .sv-gas-kpi{padding:14px;min-width:0;border-radius:12px;
          border:1px solid #3e6479;background:#10293b;display:flex;flex-direction:column;gap:7px}
        #heating-section .sv-gas-kpi:nth-child(1){border-top:3px solid #ffbd68}
        #heating-section .sv-gas-kpi:nth-child(2){border-top:3px solid #5ae1b8}
        #heating-section .sv-gas-kpi:nth-child(3){border-top:3px solid #69bafa}
        #heating-section .sv-gas-kpi:nth-child(4){border-top:3px solid #b5a2ff}
        #heating-section .sv-gas-kpi span{font-size:13px;font-weight:650;color:#d2e8f4}
        #heating-section .sv-gas-kpi strong{font-size:clamp(20px,2.1vw,27px);color:#f3fcff;overflow-wrap:anywhere}
        #heating-section .sv-gas-kpi small{font-size:12px;line-height:1.55;color:#b9d5e0}
        #heating-section .sv-gas-details{border:1px solid #3e6479;border-radius:10px;padding:12px}
        #heating-section .sv-gas-details summary{cursor:pointer;color:#a8e8f9}
        #heating-section .sv-gas-daily{margin-top:12px;display:grid;gap:4px}
        #heating-section .sv-gas-daily-row{display:grid;grid-template-columns:.6fr 1.6fr 1.3fr .7fr;
          gap:12px;padding:10px 6px;border-bottom:1px solid #ffffff20;
          align-items:center;font-size:13px;color:#cde6ef}
        #heating-section .sv-gas-daily-row strong:last-child{text-align:right;color:#9be9c7}
        @media(max-width:950px){#heating-section .sv-gas-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:600px){
          #heating-section .sv-gas-kpis{grid-template-columns:1fr}
          #heating-section .sv-gas-daily-row{grid-template-columns:1fr 1fr;gap:5px;font-size:12px}
        }
        /* V0.20.16: measured points vs bounded last-known-value step segments. */
        #heating-section .sv-heating-legend{flex-wrap:wrap;row-gap:7px}
        #heating-section .sv-heating-held-key{color:#bfd0df;font-size:12px}
        /* V0.20.15: accessible period selector and compact temperature chart. */
        #heating-section .sv-heating-controls{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
        #heating-section .sv-heating-controls label{font-size:13px;color:#c0e0ed}
        #heating-section #sv-heating-period{background:#102e41;border:1px solid #45c2dba1;
          color:#e4faff;padding:9px 10px;border-radius:10px;font-size:13px}
        #heating-section #sv-heating-chart{min-height:145px;max-height:310px}
        #heating-section .sv-heating-legend span:nth-child(3){color:#ffda9d}
        /* V0.20.14: Ariston read-only historical graph, clear gap indicator. */
        #heating-section .sv-heating-gap{padding:12px 15px;border:1px solid #47758a;
          background:#112b3c;color:#c5eaf7;border-radius:12px;font-size:14px;font-weight:650}
        #heating-section .sv-heating-gap[data-gap="above"]{border-color:#b98636;color:#ffe0a6}
        #heating-section .sv-heating-gap[data-gap="below"]{border-color:#548ec3;color:#b8dfff}
        #heating-section .sv-heating-gap[data-gap="equal"]{border-color:#3b9875;color:#a6eecb}
        #heating-section .sv-heating-chart-panel{padding:16px;border:1px solid #426b80;
          border-radius:15px;background:linear-gradient(145deg,#102b3b,#0b2031)}
        #heating-section .sv-heating-chart-head{display:flex;justify-content:space-between;
          align-items:center;gap:12px;flex-wrap:wrap}
        #heating-section .sv-heating-chart-head h3{margin:0;font-size:17px}
        #heating-section .sv-heating-legend{display:flex;gap:18px;font-size:13px;
          color:#d5eff9;margin:12px 0}
        #heating-section .sv-heating-legend span:first-child{color:#67c6ff}
        #heating-section .sv-heating-legend span:last-child{color:#62dfad}
        #heating-section #sv-heating-chart{display:block;width:100%;height:auto;
          min-height:160px;background:#0b2231;border-radius:11px}
        @media(max-width:650px){#heating-section .sv-heating-chart-panel{padding:10px}}
        /* V0.20.13: unified reading scale across Production, Consumption, Storage, Finances. */
        #production-section .sv-focus-card,
        #consumption-section .sv-focus-card,
        #storage-section .tile,
        #daily-section .sv-daily-card,
        #daily-section .sv-daily-shell{
          border-radius:14px;box-shadow:inset 0 1px #e6ffff12,0 6px 18px #0003}
        #production-section .sv-focus-card small,
        #consumption-section .sv-focus-card small,
        #production-section .sv-focus-note,
        #consumption-section .sv-focus-note,
        #storage-section .note,
        #daily-section .sv-daily-card small,
        #daily-section .note{
          font-size:clamp(12px,1vw,14px);line-height:1.55;color:#bbd7e3;opacity:1}
        #production-section .sv-focus-card span,
        #consumption-section .sv-focus-card span,
        #daily-section .sv-daily-card .sv-kpi-label{
          font-size:clamp(13px,1.05vw,15px);line-height:1.45}
        #production-section .sv-focus-head p,
        #consumption-section .sv-focus-head p,
        #daily-section .sv-daily-heading p{
          font-size:clamp(13px,1vw,15px);line-height:1.5;color:#b9dbe9}
        #storage-section .storage-summary,
        #storage-section .storage-card{
          color:#e7f7ff}
        #storage-section .storage-card small,
        #storage-section .storage-muted{
          font-size:clamp(12px,1vw,14px);line-height:1.5}
        #storage-section .sv-fold summary,
        #daily-section .sv-fold summary{font-size:clamp(13px,1.05vw,15px)}
        #production-section .sv-focus-panel,
        #consumption-section .sv-focus-panel{
          border-color:#426b80;box-shadow:0 6px 18px #0003}
        #production-section .sv-focus-month-value,
        #consumption-section .sv-focus-month-value{font-size:clamp(10px,1vw,12px)}
        #production-section .sv-focus-month small,
        #consumption-section .sv-focus-month small{font-size:11px}
        /* Heating: live HA states only, strictly read-only; missing values stay missing. */
        #heating-section .sv-heating-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
        #heating-section .sv-heating-status{border:1px solid #47758a;background:#10293b;
          padding:12px 15px;border-radius:12px;color:#c5eaf7;font-size:14px;font-weight:650}
        #heating-section .sv-heating-status[data-status="online"]{color:#8eebc5;border-color:#3a9073}
        #heating-section .sv-heating-status[data-status="offline"]{color:#ffd39e;border-color:#b98636}
        #heating-section .sv-heating-info{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        #heating-section .sv-heating-line{border:1px solid #41647a;border-radius:12px;
          background:#10293a;padding:13px 15px;display:flex;justify-content:space-between;gap:12px;
          font-size:14px;color:#bddaea}
        #heating-section .sv-heating-line strong{color:#f3fbff;overflow-wrap:anywhere;text-align:right}
        #heating-section .sv-heating-details{padding:10px 15px;border:1px solid #45677e;border-radius:12px}
        #heating-section .sv-heating-entity{display:flex;justify-content:space-between;gap:14px;
          padding:10px 2px;border-bottom:1px solid #ffffff18;font-size:12px}
        #heating-section .sv-heating-entity code{overflow-wrap:anywhere;color:#b7d7e7}
        @media(max-width:950px){#heating-section .sv-heating-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:650px){
          #heating-section .sv-heating-grid,#heating-section .sv-heating-info{grid-template-columns:1fr}
          #heating-section .sv-heating-line{padding:11px 12px}
        }
        /* V0.20.12: distinguish measured and estimated power while keeping all readings intact. */
        #appliances-section .sv-appliance-quality{display:inline-flex;align-items:center;width:max-content;max-width:100%;
          margin:7px 0 4px;padding:4px 9px;border-radius:20px;font-size:12px;font-weight:700;
          letter-spacing:.01em;line-height:1.35;white-space:normal}
        #appliances-section .sv-appliance-quality.measured{color:#9ff4cf;border:1px solid #3da47c;
          background:#174837}
        #appliances-section .sv-appliance-quality.estimated{color:#ffe0a6;border:1px solid #b98636;
          background:#49391e}
        #appliances-section .sv-appliance-quality.unknown{color:#cedce4;border:1px solid #718a99;
          background:#253a47}
        #appliances-section .appliance-cumulative,
        #appliances-section .appliance-status,
        #appliances-section .appliance-details,
        #appliances-section .sv-appliance-cycle small,
        #appliances-section .sv-cycle-month-total small,
        #appliances-section .sv-cycle-month-status,
        #appliances-section .sv-cycle-month-row,
        #appliances-section .sv-cycle-month-legal,
        #appliances-section .sv-appliance-kpi>small,
        #appliances-section .note{font-size:clamp(12px,1vw,14px);line-height:1.55}
        #appliances-section .sv-cycle-month-row>small{font-size:12px}
        #appliances-section .sv-appliance-cycle small{display:block;color:#b7d5e0}
        /* V0.20.10: clear three-metric summary, accessible collapsed detail by default. */
        #appliances-section .sv-appliance-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
          gap:12px;padding:0;border:0;background:transparent}
        #appliances-section .sv-appliance-kpi{min-width:0;padding:16px;border:1px solid #3c667e;
          border-radius:13px;background:linear-gradient(145deg,#102d40,#0b2031);
          display:flex;flex-direction:column;gap:7px;box-shadow:inset 0 1px #ffffff12}
        #appliances-section .sv-appliance-kpi>span{font-size:13px;font-weight:650;color:#c7e4f2}
        #appliances-section .sv-appliance-kpi>strong{font-size:clamp(20px,2.2vw,29px);line-height:1.15;
          font-weight:750;color:#ecfcff;overflow-wrap:anywhere}
        #appliances-section .sv-appliance-kpi>small{font-size:12px;color:#accbd9;line-height:1.5}
        #appliances-section .sv-cycle-list-fold,#appliances-section .sv-appliance-graphs-fold{margin-top:12px}
        #appliances-section .sv-cycle-list-fold>summary,#appliances-section .sv-appliance-graphs-fold>summary{
          cursor:pointer;color:#a8e8f9;padding:12px;font-size:13px;font-weight:650;
          border:1px solid #42677d;border-radius:10px;background:#10293b}
        #appliances-section .sv-cycle-list-fold>summary:focus-visible,
        #appliances-section .sv-appliance-graphs-fold>summary:focus-visible{outline:2px solid #71cefa;outline-offset:3px}
        #appliances-section .sv-appliance-kpi:nth-child(1){border-top:3px solid #3fb9f2}
        #appliances-section .sv-appliance-kpi:nth-child(2){border-top:3px solid #42d4a0}
        #appliances-section .sv-appliance-kpi:nth-child(3){border-top:3px solid #f2af51}
        #appliances-section .appliance-active{animation:sv-appliance-glow 3.2s ease-in-out infinite alternate}
        @keyframes sv-appliance-glow{from{box-shadow:0 0 0 #23cba000}to{box-shadow:0 0 14px #23cba02b}}
        @media(prefers-reduced-motion:reduce){#appliances-section .appliance-active{animation:none}}
        @media(max-width:680px){
          #appliances-section .sv-appliance-overview{grid-template-columns:1fr;gap:9px}
          #appliances-section .sv-appliance-kpi{padding:12px}
          #appliances-section .sv-appliance-kpi>strong{font-size:23px}
        }
        /* Appliance page: calmer cards, device-specific accents, accessible collapsible history. */
        #appliances-section .appliance-card{background:linear-gradient(145deg,#102b3b,#0d2132);border:1px solid #35566a;box-shadow:none}
        #appliances-section .appliance-laundry_plug{border-top:3px solid #3fb9f2}
        #appliances-section .appliance-dryer_plug{border-top:3px solid #f2af51}
        #appliances-section .appliance-coffee_plug{border-top:3px solid #42d4a0}
        #appliances-section .appliance-laundry_plug .appliance-icon{color:#65cafa;background:#1a658044}
        #appliances-section .appliance-dryer_plug .appliance-icon{color:#ffc071;background:#a3642a33}
        #appliances-section .appliance-coffee_plug .appliance-icon{color:#67e7b5;background:#2c886133}
        #appliances-section .sv-appliance-overview{margin:16px 0 8px;padding:13px 15px;border:1px solid #38657b;
          background:#102a3b;border-radius:12px;color:#dcf7ff;font-size:13px;line-height:1.55}
        #appliances-section .sv-appliance-history-detail{margin:15px 0;border-top:1px solid #45708355}
        #appliances-section .sv-appliance-history-detail>summary{cursor:pointer;padding:13px 4px;color:#a8e8f9;
          font-weight:650;font-size:13px}
        #appliances-section .sv-appliance-history-detail>summary:focus-visible{outline:2px solid #71cefa;outline-offset:3px}
        @media(max-width:680px){#appliances-section .sv-appliance-overview{font-size:12px}}
        /* V0.20.29 · Selected cyan/gold neon-line banner. All text is live HTML. */
        .sv-global-hero{
          min-height:129px!important;display:flex!important;align-items:center!important;
          padding:12px 22px!important;gap:17px!important;
          border:1px solid #2c698185!important;border-radius:17px!important;
          background-image:radial-gradient(ellipse at 82% 110%,#0a749c22,transparent 58%),
            linear-gradient(105deg,#021325 0%,#051b2e 59%,#062435 100%)!important;
          box-shadow:inset 0 1px #b4ebff22,0 11px 25px #0006!important}
        .sv-global-hero .sv-global-horizon,.sv-global-hero .sv-global-house{display:none!important}
        .sv-global-hero .sv-brand-mark.sv-neon-home-mark{
          z-index:2;display:grid;place-items:center;flex:0 0 58px!important;
          width:58px!important;min-width:58px!important;height:58px!important;
          padding:8px;border-radius:12px!important;background:#082a40aa!important;
          border:1px solid #1fcbeaab!important;
          box-shadow:0 0 10px #0bd6e826,inset 0 0 15px #1598b52b!important}
        .sv-neon-home-mark svg{width:100%;height:100%;overflow:visible;
          filter:drop-shadow(0 0 3px #4cdfff88)}
        .sv-global-hero .sv-brand-type{position:relative;z-index:2;
          flex:1 1 370px;min-width:210px}
        .sv-global-hero h1{font-size:clamp(23px,2.4vw,32px)!important;
          font-weight:700!important;letter-spacing:.18em!important;white-space:nowrap!important;
          color:#f0fbff!important;text-shadow:0 0 8px #2ce3fa55!important}
        .sv-global-hero h1 em{color:#8cecf4!important}
        .sv-global-hero .sv-brand-type small{
          font-size:12px!important;letter-spacing:.03em!important;
          color:#bedce9!important;margin-top:8px!important;white-space:nowrap}
        .sv-hero-version{display:block;color:#62c5de;font-size:10px;
          letter-spacing:.05em;margin-top:4px}
        .sv-global-hero .sv-hero-neon-scene{position:relative;z-index:1;pointer-events:none;
          flex:0 1 630px;width:min(51%,630px);height:124px;min-width:0}
        .sv-hero-neon-scene svg{width:100%;height:100%;display:block}
        @media(max-width:980px){
          .sv-global-hero{gap:9px!important;padding:12px 14px!important}
          .sv-global-hero .sv-hero-neon-scene{flex:0 1 370px;height:104px}
          .sv-global-hero h1{letter-spacing:.09em!important}
        }
        @media(max-width:640px){
          .sv-global-hero{min-height:91px!important;padding:9px!important;gap:8px!important}
          .sv-global-hero .sv-brand-mark.sv-neon-home-mark{
            flex-basis:32px!important;width:32px!important;min-width:32px!important;
            height:32px!important;padding:4px!important;border-radius:8px!important}
          .sv-global-hero .sv-brand-type{flex:1 1 auto;min-width:0}
          .sv-global-hero .sv-brand-type h1{
            font-size:clamp(15px,4.2vw,22px)!important;letter-spacing:.03em!important}
          .sv-global-hero .sv-brand-type small{
            font-size:9px!important;letter-spacing:0!important;
            white-space:normal!important;margin-top:4px!important}
          .sv-hero-version{font-size:9px;margin-top:3px}
          .sv-global-hero .sv-hero-neon-scene{flex:0 0 108px;width:108px;height:76px;
            overflow:hidden}
          .sv-hero-neon-scene svg{width:245px;max-width:none;transform:translateX(-70px)}
        }
        /* V0.20.30: subtle animated electricity along the solar/house/storage/grid diagram.
           Decorative energy visualization, NOT live measured flow or direction. */
        .sv-electricity-stream{fill:none;stroke-linecap:round;
          filter:drop-shadow(0 0 3px currentColor);
          animation:sv-electricity-dash 2.8s linear infinite}
        .sv-electricity-stream-solar{color:#fbe3aa}
        .sv-electricity-stream-grid{color:#83fbe5;animation-duration:3.2s}
        .sv-electricity-stream-roof{color:#ffe0a2;animation-duration:2.4s}
        @keyframes sv-electricity-dash{to{stroke-dashoffset:-120}}
        .sv-electricity-pulse{opacity:0;filter:drop-shadow(0 0 4px #fff3ac);
          transform-box:view-box;transform-origin:center}
        .sv-electricity-pulse-solar{animation:sv-electricity-move-solar 3s ease-in-out infinite}
        .sv-electricity-pulse-grid{animation:sv-electricity-move-grid 3.2s ease-in-out infinite}
        .sv-electricity-pulse-roof{animation:sv-electricity-move-roof 2.4s ease-in-out infinite}
        .sv-electricity-pulse-delay{animation-delay:-1.5s}
        @keyframes sv-electricity-move-solar{
          0%{opacity:0;transform:translateX(0)}
          12%{opacity:1}85%{opacity:1}
          100%{opacity:0;transform:translateX(60px)}}
        @keyframes sv-electricity-move-grid{
          0%{opacity:0;transform:translateX(0)}
          12%{opacity:1}85%{opacity:1}
          100%{opacity:0;transform:translateX(54px)}}
        @keyframes sv-electricity-move-roof{
          0%{opacity:0;transform:translateY(0)}
          12%{opacity:.9}85%{opacity:.9}
          100%{opacity:0;transform:translateY(42px)}}
        @media(prefers-reduced-motion:reduce){
          .sv-hero-neon-scene *{animation:none!important}
          .sv-electricity-pulse{opacity:0!important}
        }
        /* V0.20.31: source-artwork scene from the user's selected exact banner. */
        .sv-global-hero .sv-hero-reference-scene{position:relative;overflow:hidden;
          width:min(51%,630px);height:124px;flex:0 1 630px;min-width:0}
        .sv-hero-exact-art{position:absolute;inset:0;background-image:url("data:image/webp;base64,UklGRsINAABXRUJQVlA4ILYNAADwUwCdASo6AmgAPyWIuVguKCwvJzMrGeAkiU3ap+t2t/PCRa07wULbx1MfKj6XwNsGvp3wpBytGlFl0QIPHeFn9JrwmqCTWuYBKXsKTOpVrKaiMlYO565Zn0bEA8nV2SXF/BlSvcPokmdSr2lJqUVE9JLg1FP6Usqja9u67fDAj1sg71l35xzkK5WFCfDuM39GQXVawcaNK05riNeqsR2+BQKKkw898B80v6w3+kQGrQdNnqa0CTP1p/2VBJ04qVU154M1hclyGW2oUe38C0JOLpmzNJnxACO4mmJ8LAQBsZ4LMM8BOv7KZqPKZ6cj2e6A9ahZdozbOck2wKcJDasz3NB5UEwfTZa78Wwqe/Y8vKzHIGkKJEp7OwZVRJobMT91hakelF7tasypWDt/TQrRX7Yc3/5izxrnpRk6Aej1GJxR2T3QJGEH2UaoP6J0QsmpW4ysymDrMrO5DL3Jrxe9sNuBjtyHkyqMfKk1SugPddbPKHfXbGBdZ98xeSUOmx5EIW7L19i9glPAc+/burQifLfr/2lXmYBheeM5Wf7RFgotbpZXaCXgLhe8Zw25MJX9VIN6pwMh6GmkX6ONS13HJo1wFgtmfhPYcUtF8VW6v86dEzRTGA9djTJsbZQbODPNKM/sSn1AiUlx3149xsdFVnjsQZOm1I7A+SBA06d6SbxWZ0OEnX/Q0MuDXdMejZcSAkObqbt4d00Kti8f9ooM72DHWzluk3UMc/xiKMzup3OmiPr3z1Mmf6c9bcuR4d2aPDScBeXO9uTAxXfAkZwP2CE3i81npnP2jDPtA7jmyJoXmjOo9Jek8R6OSheAm6LzTBY53CS+UkCPxCJNRx/yXkYC6SGN1bDzpuQ4BKsV+6VarxuPiGmk5CSZN40PmW7vHPC8WVo0AAD+sj/MTNpjIl6ep84os0VvhDcIP8154i7F9Rvo1w+/7s944I+/2KXMj4xAaNzjksSJCJ7zWTcuUgFU3siKvbfGNPYaYYIN2hNwFYV+tjrl+M41Q7LUN9xElEsJzZjtsJ3uuVG4j7TnSOqvaGHhYagaLDG9Xh0TprL16XpwIrbW7vpxmILolyVDbxJVUnMVgdN3l8of68NUeeWbwnh4m8cr2/FCNLgLPU2LOEfIADgVOAb2YBxAtxxuKCrYaPUxKsnUgAl24HCPWQWBZxvQaDyBCucqS/jkVtRpquV0BHTErWEWGDF1TYbR/02l7SM2KDNMjYrRPHNg0kOzmu9srxF5Nh84vEVzLTthJoNZYBLxhgzwhqv6GtQL+T2ifE7AM3X2svm9KrPVAoLIoRCvPznyH6zmoTGGwbvTg1vAMpaXrHK1tm/r8o3CPH1f0zlFH9m/KeX9sRMS3zwdT5122x9vwKXuBzb055GfeGVMsqlSEeY5fJNXK/ByDJbf6eThEHgApRX0x8EVPembKWRmdnP7AsyFm18t2Ekh/FknEzppJLgAABSS1dK7yKbsRE2RX2ICxRRk+yJi+aePRioELhtKT9HimMoZ4qVOlHQtD10ykBLJA1whX1OFSGknrFIeIj8vds1D65fEouM5VuVuIVynD7qtxbyMw5ZPgvyFdPVuJMnK+MsgHSVN0onXSr4kuwduIgsTQfJYtLAFXDdteAkvY1TN8ESibJJs9kWoNhUvaZty6TPFmtzT8Oau69quwUBlO9745JhcnIS3pgRYbffLUkQnowFbOq+iIxAiSTvhcarGvZVUQtNjMyAy91/ryPYF8qGnBZ7dvuHsuIvW+B6DlnSXtJXXSYLAgkG4AJx0DkHI/q+FxuTziYwMq4n1+GGysrETlGFkbpVvPK1EGvtC6RBzwjQjMGxZ6eKvZcs6rCYqnsEq8nnC1515/Xj2Ogk4dwtgQJ+q87pyhWtTNZqmBUAozhLgen0eX/sbI5+AFtMTm9TbZ6bwMJHhei89Vb0mocIl2hgj4fhIfWlcPWzBOFCFGKAiUo4uDBHcB1wqDuVLbv4e0sPQtt/KDWK/bqe2IWuPQEuk0quekLB/s5aBIhKv0p1TNNgauXeuiUrAkK70iaypBX8UJuKW+7d2hhjOEnYaOeAaJK3jTzg+6dnS0ZrLVvUeq/PNb554nuhfNwBdLsfdUTedyKdvhrBrArT/age5Ix6xXwKta0RCY3Uw+ZpY8BmSnn/AjCgUaoR6R9m9RM63aH8SBK4iqO5mkyGEBjszQwePONHjIoVo9eeCBGQBZ0EimMvqnavQpGiullN+zUWte0aq9s88+VwHzWaPrtPt+ZUaf6uOeumB9/m70zNZ5bv0fEocy0jHPt6KTbNMdZS70IolocWWRpyY7DXmm84CpTehC0U6GJdtfn//N9IH1gmNk3wN4sdeOUIIqQXLZekqgnXefzcs1vURCUkBU6KqvbYEMdt++jOu2Ao7q3x+W01sdwXQnWadWdhFAIJk0t3qQfOarHsZ3uatYsHlqQwhP6nVdOLs7voWdhSiuRZzBPP/yeS/WkDeUK7eh22diORkOnz+8qon3vTocRlsddnOVaTbTV3fVNeU2asJjvv0QlgH2hSyaaJ9MsG7GEatU6kGsiJh2YAqG4xyhuZoGcp2dI6Cfd9MIl8sahi37FIdMS9wQ8qOYSdJnAnkQ44c0YpYuoh+Lq4Dj6iJ6lIdSlDkAR6C8KYbUQr0iHczINXu/DjcFdPzngSBFrivwuh/v2+yHKIclt3XcZ9I15zJ52jdjLOM24ZtWv3vW8rjrNqcJZD1OGJPwirXeL+ee+gyp8h9PYFyhMiv2V7YSJw1wioaol8Sl8govDk9UEADF+2prWlUS7vP2zZMd6FyZ3551PmCl6eEjIiwdvQmk9MM2UcnYN34S4oG2pv923OwFWaXjJp/BRkN6TZCm5QztgZMQlaZaKKavxfnnMUYjDNqNpZtO0pImz1Q4o4QfRZGR6Hm2MrZlSWVa/KnOAcrfY9xNwhFUVfsUng2fKtW2qySxjdrSKrkHjo1rEva80ohNTZ8q37BicDTD6qZtGYB/erq1AhtgE+xPZPkq+nBNWWiupZnTb1Y2nOtlsaQ8cP8Jo01W4BFRev4pNM/NoZygOCEvukKV0vKP/8oD7/95DejIbbcxTBp3yfgI5O6JC9SElG52QiSSE0sLylFYSW7wWdZCf3UzdTUNLKoEpOFc8DP3CrestEyonaSR7CYx/16xGTVYnSvG8P5rJ7FSH7ev+8vcEiQQeiaa2hoI2EYau5FVhwrmUAGPcsjDYt4tqyDJNYKDy7Wj3wQfWx4xRJA0xrtu6S8sM8978bITuv4HO9ztaiYwh1rTf9Zdg+H4Jb8ttlWlhnw4xHD9Xi2RVAi9Dzg74lEaMt6bGVfEQkRWSZNpujIbBB4siRTGni8nVsHUEu7dAgzR5dBm0AB0an0p4Q6qUz20L37UNyqfNWqfvrjgs8kbhGcCmwIwX+eJ4vItYJpTxRIBq3hUTQknWSeE2uVaPWdWc7apdvIw69ckRsO+gd0QDAyepTZBVvpHfUdElIePxxFoLj+vDjoPWQwT9h5V7zdbpFEwhZaWkl6nV1rPEADRwVd21CwuSWvgQN6N35Ed6ssFvEt5k4+h1zxPittZC/NA5zF4IuFWhb8n25RVXGTfsnAa2ms2vQfaoOiKzVXTziiIQhNEoEQBjkk/xTjYFJmq4lfdvOmgNUkANmeVqTw2tmkM7xZJ7GVpL+jBSBPwJCMasGW5hQOOwmspwdP19XOIaf9RObY5GXCkFtPuD8KrXmvy4xrwtT60k4KkS4vd0bXGAgcwXF6bIsosRdB0xG9ZoeKvTnGA8FMS+VvlGt/aRVchWxerqz8xHCiuU8UT4L+gaRgCdkyc/3QMQT0lKr0EjXS8pMf1gUx4ovNnhea1UsKhYeW2BknyW/1uBzjJ/peVp5Z62CMJmu1jw8vCRdIGuh5lkVKdcqaTKw5bAAncbYVXKxSdWW6oOn3Wx+qVisjBWL9jqHE1XcDJKdBQ2We8v/yLcJY0MLUbWUYBwLPDY0UI4qbblJFwa87PCHid9q+Y8AjfL+U2IjnQwt7GXE5GspuxjQEjblyuv6CPcejyLGFQshBWynDPlAy2IvKZVkRcg64uTvjL8ubnL8gFhtNzoy5jSwaT7qHOGnOJM/+2h4suKT1yJxBAiw9LTk5L9cRB3jMyssk3rxRO/e1tYFtHhDR84/uCcOARGe9hFvyCh0n0tZ2ld+mAxQ3nmdv8dP00CCbPr75fJP56IvwWhPOj8yOqXjkTdqnDy660lmCnGmAQzV0NYixAR6HYsibD5iAgpOe61MfOpJM8f4aekj6rAdaVQYDXW8fQ+HP6aSuFRBB7OnEPFgI3V/NNh7ML9FVJqee1Lli0SWcyYKfIjQdSjdJpMKBUq542PJjg+DeZ4KMHp/Od7kLGSb8nU2zsAz0h662Z0I8YbOI6fkY+HBC9KhlsXmp/lPqOo2U/3BrShpkHf/SA9iB3yyYq2/Ec4rSKlt3450iCKOWsEPVg4HMPALp3EkE3i4Yn9GCOJ+he/1F01x1JgUOF6/ktxAvunwVgHIEeQEiFBhaSUBNlM/ebXGOgLkKZPPQLGYc7le9tvoxe8ELLe6SMLwH8DadFXTQ/vmsG4p/CrDverVymMjNZ90nY5bxq8CNIw1ZGnj+yQ9VBKQAToZcZNVDlIWiWjyk2pxcBOamFc/mL0e/9oUCr1Gbyt0YAAA=");
          background-size:100% 100%;background-repeat:no-repeat;background-position:center}
        .sv-reference-energy-overlay{position:absolute;inset:0;width:100%;height:100%;
          pointer-events:none;filter:drop-shadow(0 0 3px #ffe4a0aa)}
        .sv-reference-energy-pulse{animation:sv-reference-flow 3.1s linear infinite}
        .sv-reference-energy-pulse.mint{animation-duration:2.7s}
        @keyframes sv-reference-flow{to{stroke-dashoffset:-112}}
        @media(max-width:980px){
          .sv-global-hero .sv-hero-reference-scene{height:104px;flex-basis:370px}
        }
        @media(max-width:640px){
          .sv-global-hero .sv-hero-reference-scene{width:108px;flex:0 0 108px;height:76px}
          .sv-hero-exact-art,.sv-reference-energy-overlay{
            width:245px!important;height:76px!important;max-width:none;transform:translateX(-70px)}
        }
        @media(prefers-reduced-motion:reduce){.sv-reference-energy-pulse{animation:none}}
        /* V0.20.32: extend the selected neon scene to start at the E in HOME.
           Keep the branded text readable and retain the existing light pulses. */
        .sv-global-hero{position:relative!important;min-height:130px!important;isolation:isolate}
        .sv-global-hero .sv-brand-type{position:relative;z-index:3;flex:0 0 auto!important;
          max-width:42%;min-width:0!important}
        .sv-global-hero .sv-hero-reference-scene{
          position:absolute!important;z-index:1;right:9px;top:50%;
          transform:translateY(-50%);flex:none!important;
          width:66%!important;height:124px!important;max-width:none!important;
          overflow:hidden!important}
        .sv-global-hero .sv-hero-reference-scene .sv-hero-exact-art{
          background-size:100% 100%!important;
          -webkit-mask-image:linear-gradient(to bottom,transparent 0%,black 8%,black 92%,transparent 100%);
          mask-image:linear-gradient(to bottom,transparent 0%,black 8%,black 92%,transparent 100%);
        }
        @media(max-width:980px){
          .sv-global-hero .sv-brand-type{max-width:49%}
          .sv-global-hero .sv-hero-reference-scene{width:60%!important;height:104px!important}
        }
        @media(max-width:640px){
          .sv-global-hero{min-height:96px!important}
          .sv-global-hero .sv-brand-type{max-width:calc(100% - 112px)}
          .sv-global-hero .sv-hero-reference-scene{
            right:5px!important;width:108px!important;height:76px!important;
            top:50%!important;transform:translateY(-50%)!important}
          .sv-global-hero .sv-hero-reference-scene .sv-hero-exact-art{
            width:245px!important;height:76px!important;transform:translateX(-70px)}
        }
        /* V0.20.34: crop the baked-in top/bottom light frame from the neon image
           without affecting the SVG energy pulses or changing live measurements. */
        .sv-global-hero .sv-hero-reference-scene .sv-hero-exact-art{
          background-size:100% 125%!important;
          background-position:center center!important;
          -webkit-mask-image:linear-gradient(to bottom,transparent 0%,black 14%,black 86%,transparent 100%)!important;
          mask-image:linear-gradient(to bottom,transparent 0%,black 14%,black 86%,transparent 100%)!important;
        }
        /* V0.20.35: blend the illustration toward the E in HOME without a left
           rectangular crop. Fade the decorative lower ground line, preserving
           the house, battery, meter, pylon and independent electricity overlay. */
        .sv-global-hero .sv-hero-reference-scene .sv-hero-exact-art{
          background-size:100% 125%!important;
          background-position:center center!important;
          -webkit-mask-image:
            linear-gradient(to right,transparent 0%,rgba(0,0,0,.2) 12%,#000 34%,#000 100%),
            linear-gradient(to bottom,transparent 0%,#000 13%,#000 72%,rgba(0,0,0,.65) 85%,transparent 100%)!important;
          mask-image:
            linear-gradient(to right,transparent 0%,rgba(0,0,0,.2) 12%,#000 34%,#000 100%),
            linear-gradient(to bottom,transparent 0%,#000 13%,#000 72%,rgba(0,0,0,.65) 85%,transparent 100%)!important;
          -webkit-mask-composite:source-in!important;
          mask-composite:intersect!important;
        }
        @media(max-width:640px){
          .sv-global-hero .sv-hero-reference-scene .sv-hero-exact-art{
            -webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 13%,#000 77%,transparent 100%)!important;
            mask-image:linear-gradient(to bottom,transparent 0%,#000 13%,#000 77%,transparent 100%)!important;
          }
        }
        /* V0.20.33: compact real-time read-only telemetry below the selected header. */
        .sv-hero-live-strip{display:flex;flex-wrap:wrap;align-items:center;gap:8px;
          margin:8px 0 0;padding:0 2px;color:#c9e8f4;font-size:12px}
        .sv-hero-live-item{display:flex;align-items:center;gap:8px;min-height:32px;
          padding:6px 12px;border:1px solid #29576c88;border-radius:10px;
          background:#081d2dd9;white-space:nowrap;line-height:1.2}
        .sv-hero-live-item strong{font-size:12px;color:#ebf9fc;font-weight:700}
        .sv-hero-live-item.solar{--sv-live-color:#f5c66f}
        .sv-hero-live-item.battery{--sv-live-color:#73e5b3}
        .sv-hero-live-item.grid{--sv-live-color:#8bcbfa}
        .sv-hero-live-dot{width:7px;height:7px;border-radius:50%;
          flex:0 0 7px;background:#627b85;box-shadow:none}
        .sv-hero-live-item[data-state="active"] .sv-hero-live-dot,
        .sv-hero-live-item[data-state="discharge"] .sv-hero-live-dot{
          background:var(--sv-live-color);box-shadow:0 0 8px var(--sv-live-color)}
        .sv-hero-live-note{font-size:10px;color:#87abbc;line-height:1.4;margin-left:auto}
        @media(max-width:720px){
          .sv-hero-live-strip{gap:5px}
          .sv-hero-live-item{padding:7px 8px;gap:5px;flex:1 1 43%;justify-content:center}
          .sv-hero-live-item strong{font-size:11px}
          .sv-hero-live-note{width:100%;margin-left:0;text-align:center}
        }
        /* V0.20.36 · six energy improvements without changing HEMS controls. */
        #nexus-section .sv-six-panel{background:#0b2435;border:1px solid #32627e;border-radius:14px;padding:13px;margin:12px 0}
        .sv-six-panel h3{margin:0 0 11px;color:#edfbff;font-size:16px}
        .sv-six-panel h3 small{font-weight:400;font-size:11px;color:#a6c8d6}
        .sv-six-annual-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:10px 0}
        .sv-six-annual-grid article{background:#0a1e2f;border:1px solid #38647b;border-top:3px solid #5cc6d7;
          border-radius:11px;padding:12px;display:flex;flex-direction:column;gap:7px;min-width:0}
        .sv-six-annual-grid article:nth-child(1){border-top-color:#f5c376}
        .sv-six-annual-grid article:nth-child(2){border-top-color:#6ebaff}
        .sv-six-annual-grid article:nth-child(3){border-top-color:#b9a2ff}
        .sv-six-annual-grid article:nth-child(4){border-top-color:#6fdfb5}
        .sv-six-annual-grid span{color:#c6e5f1;font-size:12px}
        .sv-six-annual-grid strong{color:#ecfbff;font-size:clamp(16px,1.5vw,21px);line-height:1.25;overflow-wrap:anywhere}
        .sv-six-annual-grid small{color:#95b9c9;font-size:11px;line-height:1.4}
        .sv-six-tempo-details{border:1px solid #3a6176;border-radius:10px;padding:10px;margin:12px 0}
        .sv-six-tempo-details summary{cursor:pointer;color:#a7e4f2;font-size:12px;font-weight:650}
        .sv-six-tempo-details p{margin:8px 0;font-size:12px;color:#cadfea;line-height:1.5}
        .sv-six-flow{display:flex;align-items:center;justify-content:space-around;gap:4px;
          border:1px solid #2e5670;border-radius:12px;padding:12px 7px;overflow:hidden}
        .sv-six-flow>div{flex:0 1 125px;min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;text-align:center}
        .sv-six-flow ha-icon{color:#68dce9;--mdc-icon-size:24px}
        .sv-six-flow strong{font-size:12px;color:#e3f7fd}
        .sv-six-flow span,.sv-six-flow small{font-size:10px;color:#b5d5e1}
        .sv-six-flow-link{flex:1 1 15px;min-width:7px;height:3px;border-radius:3px;background:#42697a;opacity:.38}
        .sv-six-flow-link[data-active="true"]{opacity:1;background:repeating-linear-gradient(90deg,#61e2ec 0 8px,transparent 9px 18px);background-size:36px 3px;animation:sv-six-animate 1.8s linear infinite;box-shadow:0 0 7px #20def650}
        .sv-six-flow-link[data-direction="reverse"][data-active="true"]{animation-direction:reverse}
        .sv-six-flow-link[data-direction="unknown"][data-active="true"]{background:repeating-linear-gradient(90deg,#8abcfa 0 8px,transparent 9px 18px);background-size:36px 3px;animation:none}
        @keyframes sv-six-animate{to{background-position:36px 0}}
        .sv-six-note{font-size:11px;color:#a8c6d3;line-height:1.5}
        .sv-six-advice{border:1px solid #41667c;border-radius:13px;margin:12px 0;padding:14px;background:#10293b}
        .sv-six-advice h3{margin:0 0 10px;font-size:16px;color:#eafaff}
        .sv-six-advice p{margin:7px 0;padding:10px;background:#081d2c;border-left:3px solid #4acbd4;border-radius:6px;color:#d9ecf7;font-size:12px;line-height:1.5}
        .sv-six-advice small{display:block;color:#9ebac9;font-size:11px;margin-top:8px}
        @media(max-width:980px){.sv-six-annual-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:600px){
          .sv-six-panel{padding:10px!important}
          .sv-six-annual-grid article{padding:9px}
          .sv-six-annual-grid strong{font-size:16px}
          .sv-six-flow{padding:8px 2px;gap:2px}
          .sv-six-flow ha-icon{--mdc-icon-size:18px}
          .sv-six-flow strong{font-size:10px}
          .sv-six-flow span,.sv-six-flow small{font-size:9px}
          .sv-six-flow-link{min-width:4px}
        }
        @media(prefers-reduced-motion:reduce){.sv-six-flow-link[data-active="true"]{animation:none}}
        /* V0.20.37 · tariff diagnosis: missing versus unclassified energy, no fabricated totals. */
        .sv-six-tempo-details .sv-six-tempo-check{font-size:11px;color:#a8e3f0;
          border-left:2px solid #529caf;padding:5px 9px;margin:6px 0;
          background:#09283a;border-radius:4px;line-height:1.55;overflow-wrap:anywhere}
        /* V0.20.38: tiny unknown Tempo energy is visibly excluded from provisional cost.
           Past-day archives remain strict and unchanged. */
        /* V0.20.39: dynamic Tempo unknown-energy diagnostic aligns with 5 Wh
           provisional tolerance and strict 1 Wh archival threshold. */
        /* V0.20.40: simplified financial overview and measured-only activity display. */
        /* V0.20.41: 2025/2026 GRDF comparison, selectable history curves. */
        /* V0.20.42: expose locally saved pending Tempo days without inflating the bill. */
        /* V0.20.43: read-only daily reference/Tempo archive reconciliation. */
        /* V0.20.44: show pending local kWh in daily tile with explicit Shelly label. */
        /* V0.20.45: recover duplicate-pasted CSV days without double-counting;
           keep visible warning for inconsistent history. */
        .sv-local-compare{border:1px solid #396b80;background:#0b2435;
          border-radius:13px;padding:13px;margin:12px 0}
        .sv-local-compare-head{display:flex;align-items:center;justify-content:space-between;
          flex-wrap:wrap;gap:8px;margin-bottom:12px}
        .sv-local-compare-head h3{margin:0;color:#e5faff;font-size:16px}
        #sv-local-compare-status{font-size:11px;color:#afd1e0;border:1px solid #3b657a;
          padding:5px 9px;border-radius:20px}
        #sv-local-compare-status[data-status="ok"]{color:#8df2c6;border-color:#427f6c}
        #sv-local-compare-status[data-status="warning"]{color:#ffcf80;border-color:#b98743}
        .sv-local-compare-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
        .sv-local-compare-cards article{background:#0b1c2a;border:1px solid #356479;
          border-top:2px solid #70c4df;border-radius:10px;padding:12px;min-width:0;
          display:flex;flex-direction:column;gap:7px}
        .sv-local-compare-cards article:nth-child(2){border-top-color:#6ce3b9}
        .sv-local-compare-cards article:nth-child(3){border-top-color:#f6cb80}
        .sv-local-compare-cards span{font-size:12px;color:#c5e1ee}
        .sv-local-compare-cards strong{font-size:clamp(17px,2vw,24px);color:#eafaff}
        .sv-local-compare-cards small{font-size:11px;color:#9ebccb;line-height:1.55}
        .sv-local-compare-note{font-size:11px;color:#b1ccdb;line-height:1.6;margin:11px 2px 0}
        @media(max-width:670px){.sv-local-compare{padding:10px}
          .sv-local-compare-cards{grid-template-columns:1fr}
          .sv-local-compare-cards article{padding:10px;gap:4px}
          .sv-local-compare-cards strong{font-size:19px}}

        .sv-graph-filters{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0 6px}
        .sv-graph-filters button{background:#102e41;border:1px solid #47778b;border-radius:9px;
          color:#c9e8f4;min-height:34px;padding:7px 12px;cursor:pointer;font-size:12px}
        .sv-graph-filters button[aria-pressed="true"]{border-color:#45c6df;background:#173d53;
          color:#fff;box-shadow:0 0 10px #27b4d824}
        .sv-graph-filters button[aria-pressed="false"]{opacity:.5}
        .sv-graph-filters button[data-available="false"]{border-style:dashed}
        .sv-graph-filters-note{font-size:11px;color:#99c1d1;line-height:1.55}
        .sv-compare-energy{border:1px solid #34657b;border-radius:12px;padding:13px;
          background:linear-gradient(130deg,#081f30,#0c2838);margin:13px 0}
        .sv-compare-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
        .sv-compare-head strong{font-size:15px;color:#eafaff}
        .sv-compare-head label{font-size:12px;color:#a6cbd9;display:flex;align-items:center;gap:9px}
        .sv-compare-head select{background:#103344;color:#eafaff;border:1px solid #4d94aa;
          border-radius:9px;padding:7px 10px;font-size:12px}
        #sv-compare-explanation{font-size:12px;color:#b5d5e5;line-height:1.6}
        #sv-compare-chart svg{display:block;width:100%;height:auto;max-height:300px;
          background:#091e2e;border:1px solid #33596d;border-radius:9px}
        .sv-compare-legend{display:flex;gap:15px;flex-wrap:wrap;font-size:12px;margin:8px 0}
        .sv-compare-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
          gap:6px;align-items:center;padding:8px 7px;border-bottom:1px solid #2e5364;
          color:#d5ecf6;font-size:11px}
        .sv-compare-row-head{background:#173a4b;font-weight:700}
        .sv-compare-row span:not(:first-child),.sv-compare-row strong:not(:first-child){text-align:right}
        .sv-compare-less{color:#69e0a7;font-weight:700}
        .sv-compare-more{color:#ffbc74;font-weight:700}
        .sv-compare-partial{color:#dda45e;font-weight:700}
        .sv-compare-empty{padding:14px;border:1px dashed #416980;border-radius:9px;
          color:#bcd8e4;font-size:12px}
        @media(max-width:600px){
          .sv-graph-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
          .sv-graph-filters button{padding:7px;font-size:11px}
          .sv-compare-energy{padding:9px}
          .sv-compare-row{font-size:10px;padding:7px 3px;gap:3px}
        }
        .sv-six-panel-title,.sv-six-flow-head{display:flex;align-items:center;
          flex-wrap:wrap;justify-content:space-between;gap:8px;margin-bottom:12px}
        .sv-six-panel-title h3{margin:0!important;font-size:17px!important;color:#edfaff}
        .sv-six-readonly,.sv-six-flow-head small{color:#8fb9cc;font-size:11px}
        .sv-six-day-card{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
          gap:9px;margin:12px 0 7px}
        .sv-six-day-card>div{display:flex;flex-direction:column;gap:7px;min-width:0;
          padding:12px;border:1px solid #39627a;border-top:2px solid #77cde7;
          border-radius:11px;background:#081d2e}
        .sv-six-day-card>div:nth-child(2){border-top-color:#a6bad1}
        .sv-six-day-card>div.sv-six-day-total{border-top-color:#79ebbd;background:#0d2b37}
        .sv-six-day-card small{font-size:11px;color:#a8c9d8;line-height:1.35}
        .sv-six-day-card strong{font-size:clamp(17px,2vw,24px);color:#eafaff;
          line-height:1.15;overflow-wrap:anywhere}
        .sv-six-day-total strong{color:#9df2c9}
        .sv-six-day-note{font-size:11px;color:#b1cedb;line-height:1.5;margin:6px 0 12px}
        .sv-six-annual-fold{border:1px solid #35617a;border-radius:10px;
          padding:10px 12px;margin:11px 0}
        .sv-six-annual-fold summary{cursor:pointer;color:#c1e9fa;font-size:12px;
          font-weight:650;line-height:1.5}
        .sv-six-annual-fold[open] summary{margin-bottom:10px}
        .sv-six-flow-head{margin:13px 0 8px}
        .sv-six-flow-head strong{font-size:13px;color:#dbf8fc}
        .sv-six-flow.sv-six-measured{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
          gap:10px;border:none;padding:0;overflow:visible}
        .sv-six-flow.sv-six-measured>.sv-six-flow-source{display:flex;flex-direction:column;
          justify-content:center;align-items:center;min-width:0;min-height:110px;
          gap:7px;flex:none;border:1px solid #38657b;border-radius:12px;
          background:linear-gradient(180deg,#0d3040,#081e2f);padding:11px}
        .sv-six-measured>.sv-six-flow-source:nth-child(1){border-top:2px solid #f4c778}
        .sv-six-measured>.sv-six-flow-source:nth-child(2){border-top:2px solid #72ddb1}
        .sv-six-measured>.sv-six-flow-source:nth-child(3){border-top:2px solid #82bfff}
        .sv-six-measured .sv-six-flow-link{width:85%;max-width:160px;min-height:4px;
          flex:none!important;margin:3px 0 0;border-radius:8px;background:#477388}
        .sv-six-measured .sv-six-flow-link[data-active="true"]{
          opacity:1;animation:sv-six-breathe 2.4s ease-in-out infinite;
          background:linear-gradient(90deg,transparent 0%,#66e5e9 30%,#66e5e9 70%,transparent 100%);
          box-shadow:0 0 7px #65e5e955}
        .sv-six-measured .sv-six-flow-link[data-direction="unsigned"][data-active="true"]{
          animation:sv-six-breathe 2.4s ease-in-out infinite;
          background:linear-gradient(90deg,transparent,#87bdff,transparent)}
        @keyframes sv-six-breathe{0%,100%{opacity:.42}50%{opacity:1}}
        @media(max-width:600px){
          .sv-six-day-card{gap:6px}
          .sv-six-day-card>div{padding:9px}
          .sv-six-day-card small{font-size:10px}
          .sv-six-day-card strong{font-size:15px}
          .sv-six-flow.sv-six-measured{gap:6px}
          .sv-six-flow.sv-six-measured>.sv-six-flow-source{min-height:99px;padding:7px 4px;gap:5px}
          .sv-six-flow.sv-six-measured strong{font-size:10px}
          .sv-six-flow.sv-six-measured span{font-size:10px}
        }
        @media(prefers-reduced-motion:reduce){
          .sv-six-measured .sv-six-flow-link[data-active="true"]{animation:none}
        }
        #sv-archive48 .profit51{margin:14px 0 20px}
        #sv-archive48 .eff51{display:flex;flex-wrap:wrap;gap:12px;font-size:13px}
        #sv-archive48 .eff51 select{background:#102839;color:white;border:1px solid #5997ad;border-radius:8px;padding:7px}
        #sv-archive48 .gain51{color:#64efad!important}
        #sv-archive48 .loss51{color:#ff8495!important}
        #sv-archive48 .flat51{color:#c3d6e5!important}
        #sv-archive48 .profit51 .split50{margin:14px 0 18px;gap:24px}
        #sv-archive48 .plot51{max-height:225px;overflow:auto}
        #sv-archive48 .bar51,#sv-archive48 .color51{display:grid;grid-template-columns:52px minmax(0,1fr) 88px;gap:6px;align-items:center;font-size:13px;min-height:32px;border-bottom:1px solid #30526a}
        #sv-archive48 .color51{grid-template-columns:1fr 1fr 1fr;min-height:40px}
        #sv-archive48 .bar51 b,#sv-archive48 .color51 b{text-align:right}
        #sv-archive48 .bar51 span{color:#d8e6f4}
        #sv-archive48 .bar51 div{height:20px;position:relative;background:linear-gradient(90deg,transparent 49.5%,#7895a5 50%,transparent 50.5%)}
        #sv-archive48 .bar51 i{position:absolute;top:5px;height:10px;border-radius:5px;background:currentColor}
        #sv-archive48 .wrap50{font-variant-numeric:tabular-nums;container-type:inline-size}
        #sv-archive48 .cards50,#sv-archive48 .split50{display:grid;gap:12px;grid-template-columns:repeat(4,minmax(0,1fr))}
        #sv-archive48 .split50{grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}
        #sv-archive48 .tile50,#sv-archive48 .cards50>div{min-width:0;background:linear-gradient(145deg,#102f47,#071b30);border:1px solid #2a5975;border-radius:15px;padding:14px}
        #sv-archive48 .cards50 b{display:block;color:#9bead9;font-size:clamp(16px,2.1cqw,23px)}
        #sv-archive48 .wrap50 p,#sv-archive48 .wrap50 small{color:#bbd4e5;font-size:12px;line-height:1.55}
        #sv-archive48 .head50{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
        #sv-archive48 .head50 h3{font-size:16px}
        #sv-archive48 button{background:#102a40;color:#effaff;border:1px solid #40607e;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}
        #sv-archive48 button[disabled]{opacity:.35}
        #sv-archive48 button[aria-pressed=true],#sv-archive48 button:hover{background:#21526b;outline:1px solid #63d9fa;outline-offset:-1px}
        #sv-archive48 .calendar50{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;text-align:center;margin-top:12px}
        #sv-archive48 .date50{padding:3px 0;border-top:3px solid #526379;min-width:0}
        #sv-archive48 .date50.B{border-top-color:#409dff}
        #sv-archive48 .date50.W{border-top-color:#fff}
        #sv-archive48 .date50.R{border-top-color:#ff526b}
        #sv-archive48 .date50 small{display:block;font-size:10px}
        #sv-archive48 .date50 .good{color:#5ff3ba}
        #sv-archive48 .date50 .mid{color:#ffc86b}
        #sv-archive48 .date50 .low{color:#ff899b}
        #sv-archive48 .scroll50{overflow-x:auto}
        #sv-archive48 .bars50{display:flex;background:repeating-linear-gradient(0deg,#407e9c40 0 1px,transparent 1px 25%);margin:12px 0}
        #sv-archive48 .column50{flex:1;min-width:0;border:0;background:transparent;padding:4px 1px;font-size:10px}
        #sv-archive48 .column50 span{display:flex;justify-content:center;align-items:end;gap:2px;height:176px;color:#90aab9;margin-bottom:8px}
        #sv-archive48 .column50 i{width:34%;max-width:16px;border-radius:4px 4px 0 0}
        #sv-archive48 .sun50{background:linear-gradient(#ffeb9e,#ffb638)}
        #sv-archive48 .bat50{background:linear-gradient(#7df3db,#18ab9e)}
        #sv-archive48 .selection50{padding:10px;border-left:3px solid #6be4da;background:#0a2939}
        @container(max-width:760px){#sv-archive48 .split50{grid-template-columns:minmax(0,1fr)}#sv-archive48 .cards50{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @container(max-width:380px){#sv-archive48 .calendar50{gap:3px}#sv-archive48 .tile50{padding:8px}#sv-archive48 .date50 small{font-size:9px}}
        #sv-archive48{color:#daf2ff;font-size:14px;line-height:1.55;overflow-wrap:anywhere}
        #sv-archive48 h3{margin:0;color:#9bead9}
        #sv-archive48 summary{cursor:pointer;color:#a6eaff}
        #sv-diag50{font-size:13px;overflow-wrap:anywhere;line-height:1.55;color:#c7e4f6}
        #sv-diag50 summary{cursor:pointer;padding:9px;color:#90e2fb}
        #sv-diag50 .archive-text{white-space:pre-line}
        #sv-diag50 .review-scroll{overflow:auto;max-height:300px}
        #sv-diag50 table{width:100%;text-align:right}
        #sv-diag50 th,#sv-diag50 td{padding:6px;border-bottom:1px solid #305670}
        #sv-archive48[hidden],#sv-balance26[hidden]{display:none!important}
        #sv-balance26{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        #sv-balance26 p,#sv-balance26 small{color:#bfd8ec;font-size:13px;line-height:1.55}
        #sv-balance26 h3{margin:16px 0 6px;color:#effaff;font-size:18px}
        #sv-balance26 h3:first-child{margin-top:0}
        #sv-balance26 .b26-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        #sv-balance26 article{display:grid;align-content:start;gap:10px;padding:18px;min-height:110px;box-sizing:border-box;background:linear-gradient(125deg,#113049,#081d32);border:1px solid #326080;border-radius:14px;color:#eefaff;font-size:14px}
        #sv-balance26 strong{color:var(--ink);font-size:clamp(21px,2.4vw,32px)}
        #sv-balance26 .b26-row{display:grid;grid-template-columns:55px 85px 1fr 85px 64px;gap:10px;align-items:center;text-align:right;font-size:13px;color:#c5def1;border-bottom:1px solid #80dbff21;padding:7px 0}
        #sv-balance26 .b26-row span:first-child{text-align:left}
        #sv-balance26 .b26-row>:nth-child(2){color:#ffdb76}
        #sv-balance26 .b26-row>:nth-child(4){color:#8bd7ff}
        #sv-balance26 i{display:block;height:6px;border-radius:6px;margin:3px 0}
        #sv-balance26 .review-scroll{overflow:auto;max-height:300px}
        #sv-balance26 table{width:100%;font-size:13px;border-collapse:collapse;color:#d4edff}
        #sv-balance26 th,#sv-balance26 td{text-align:right;padding:8px;border-bottom:1px solid #335571}
        #sv-balance26 th{position:sticky;top:0;background:#123453}
        #sv-balance26 .estimate47,#sv-balance26 .live47{color:#ffdc89;padding:12px;border-radius:12px;background:#ffbc2410}
        #sv-balance26 .live47{color:#87f0dc;background:#13e6d310}
        #sv-balance26 summary{cursor:pointer;color:#a6eaff;padding:14px 0;font-size:14px}
        @media(max-width:850px){#sv-balance26 .b26-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
          #sv-balance26 .b26-row{grid-template-columns:32px 48px 1fr 48px 42px;gap:4px;font-size:11px}
          #sv-balance26 article{padding:10px;font-size:13px}#sv-balance26 small{font-size:12px}}
        @media(max-width:370px){#sv-balance26 .b26-cards{grid-template-columns:1fr}}
        #red53[hidden]{display:none!important}
        #red53{width:100%;margin:12px 0;padding:16px;border:1px solid #ff8394;color:white;font:inherit;font-weight:650;cursor:pointer;text-align:left;background:linear-gradient(110deg,#962435,#51152f);border-radius:15px;line-height:1.55}
        #plan52 .track58 details{border-top:1px solid #335267;padding:9px 0}
        #plan52 .legend57{display:flex;flex-wrap:wrap;gap:8px 20px;font-size:13px;margin:12px 0}
        #plan52 .grid56 button b:last-of-type{border-top:1px solid #41627a;padding-top:7px}
        #plan52 .grid56 button{overflow-wrap:anywhere}
        #plan52 .view56{border-top:1px solid #39627a;margin:16px 0;padding-top:6px}
        #plan52 .grid56{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        #plan52 .grid56 button{display:grid;text-align:left;background:#10293d;border:1px solid #395771;border-top:3px solid var(--ink);border-radius:12px;padding:13px;gap:6px;color:var(--ink);font:inherit}
        #plan52 .grid56 button[aria-pressed=true]{outline:2px solid var(--ink);background:#17394b}
        #plan52 .grid56 strong{color:inherit}
        #plan52 .grid56 .tempo52{justify-self:start}
        @container(max-width:650px){#plan52 .grid56{grid-template-columns:1fr}#plan52 .grid56 button,#plan52 .grid56 article{grid-template-columns:1fr 1fr;align-items:center}}
        #plan52 .red53{border:1px solid #a95066;padding:13px;border-radius:12px;background:linear-gradient(120deg,#401f36,#0c253e);margin:14px 0}
        #plan52 .red53 h4{margin:0 0 8px;color:#ffb6bc;font-size:16px}
        #plan52 .red53 .row52:last-child{background:transparent;color:inherit}
        #plan52 .red53 .picked53{background:#1b5666!important;color:#a6ffea!important}
        #plan52 .red53 p{font-size:13px;color:#e5e9f2}
        #plan52{background:linear-gradient(125deg,#0d2b42,#07172c);border:1px solid #33778e;border-radius:20px;box-sizing:border-box;padding:clamp(12px,2vw,24px);color:#eaf7ff;font-size:14px;line-height:1.55;container-type:inline-size}
        #plan52 .top52,#plan52 .facts52{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        #plan52 h3{margin:0;font-size:clamp(18px,2vw,24px);color:white}
        #plan52 .note52,#plan52 small,#plan52 span,#plan52 details p{font-size:13px;color:#bfd7e8}
        #plan52 .tempo52,#plan52 button{background:#1b4563;padding:7px 14px;border:1px solid #75bada;color:white;border-radius:12px}
        #plan52 .Bleu{background:#194e9a}#plan52 .Rouge{background:#982d44;border-color:#ff728e}#plan52 .Blanc{background:#eef6ff;color:#102537}
        #plan52 .facts52{margin-top:16px;justify-content:flex-start;column-gap:24px}
        #plan52 .facts52 b{color:#fff}
        #plan52 .alert52{padding:12px;border-left:3px solid #ffd767;background:#ffdd7010;color:#ffe599}
        #plan52 .metrics52,#plan52 form{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}
        #plan52 article{background:#123149;border:1px solid #2c5e78;border-radius:12px;padding:12px;display:grid;gap:4px;overflow-wrap:anywhere}
        #plan52 strong{font-size:clamp(18px,2.1vw,25px);color:#83f4d0}
        #plan52 article:nth-child(2) strong{color:#ffdc81}
        #plan52 .row52{display:grid;grid-template-columns:1.1fr 1fr 1fr 1fr;text-align:right;gap:8px;align-items:center;padding:9px 5px;border-bottom:1px solid #39627a}
        #plan52 .row52>:first-child{text-align:left}
        #plan52 .row52:last-child{background:#4af2c211;color:#82f9d4}
        #plan52 summary,#plan52 button{color:#9fe2ff;cursor:pointer;font-weight:600}
        #plan52 input,#plan52 select{display:block;width:100%;box-sizing:border-box;background:#071e32;border:1px solid #4983a0;color:white;border-radius:8px;padding:9px;font-size:16px}
        #plan52 input::placeholder{color:#9fc6db}
        #plan52 label{display:flex;flex-direction:column;justify-content:space-between;gap:5px;font-size:13px}
        @container(max-width:780px){#plan52 .metrics52,#plan52 form{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @container(max-width:540px){#plan52 .row52,#plan52 .row52 span{font-size:11px;gap:4px;overflow-wrap:anywhere}#plan52 article{padding:9px}#plan52 .facts52{gap:7px 12px}}
        main.simple63:has(#more63:not([open])) .sv-hero-live-strip{display:none!important}
        #simple63{padding:6px 0 18px;font-variant-numeric:tabular-nums}
        #simple63 h2{margin:0 0 14px;font-size:21px;color:#effaff}
        #simple63 .cards63{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}
        #simple63 article,#simple63 .tempo63{background:linear-gradient(125deg,#102f45,#081b30);border:1px solid #2a5269;border-radius:18px;padding:clamp(16px,2vw,30px)}
        #simple63 article{background:radial-gradient(ellipse at 100% 0%,color-mix(in srgb,var(--ink) 13%,transparent),transparent 75%),#0b2136}
        #simple63 article div{display:flex;align-items:center;gap:10px;font-size:16px;font-weight:600;color:#f1fbff}
        #simple63 ha-icon{color:var(--ink);--mdc-icon-size:24px}
        #simple63 article strong{display:block;color:var(--ink);font-size:clamp(28px,3vw,46px);margin:18px 0 10px;line-height:1.2}
        #simple63 small{color:#b4cfe0;font-size:13px;line-height:1.5}
        #simple63 .tempo63{margin-top:14px;display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;gap:14px}
        #simple63 .tempo63 h2{margin:0 0 4px}
        #simple63 .day63{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:16px;border-radius:12px;background:#06182b;font-size:15px}
        #simple63 .day63 b{border-radius:8px;padding:7px 14px;font-size:17px}
        #more63>summary{cursor:pointer;color:#afcfe2;padding:12px 0;font-weight:500}
        @media(max-width:850px){
          #simple63 .cards63{grid-template-columns:1fr;gap:8px}
          #simple63 article{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 8px;padding:14px}
          #simple63 article strong{grid-area:1/2/3/3;margin:0;font-size:clamp(21px,5vw,29px)}
          #simple63 article div{font-size:14px;gap:5px}
          #simple63 small{font-size:12px}
          #simple63 .tempo63{grid-template-columns:1fr 1fr;gap:8px;padding:12px}
          #simple63 .tempo63>div:first-child{grid-column:span 2;display:flex;justify-content:space-between;align-items:center}
          #simple63 .day63{flex-direction:column;padding:10px}
          #simple63 .day63 b{font-size:15px;padding:6px 10px}
        }
        @media(max-width:400px){#simple63 article strong{grid-area:1/2;font-size:20px}#simple63 article small{grid-column:span 2}}
        #simple63 .cards63{align-items:start}
        #simple63 article.off64{display:block;--ink:#6ef0c2}
        #simple63 .off64 .line64{display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:6px;flex-wrap:wrap;font-size:14px;font-weight:500}
        #simple63 .off64 b{color:var(--ink);white-space:nowrap}
        #simple63 .off64 .sun64 b,#simple63 .off64 .sun64 ha-icon{color:#ffd375}
        #simple63 .off64 .cost64{border-top:1px solid #396073;padding-top:12px}
        #simple63 .off64 .ring64{display:grid;place-items:center;border-radius:50%;width:64px;height:64px;background:conic-gradient(#31e8d2 var(--pc),#294758 0)}
        #simple63 .ring64 span{display:grid;place-items:center;width:54px;height:54px;background:#10293e;border-radius:50%;font-weight:bold}
        #simple63 .off64 strong{font-size:clamp(23px,2.1vw,36px);margin:0 0 4px}
        #simple63 .off64 small{display:block;overflow-wrap:anywhere}
        #simple63 .off64 .line64 ha-icon{--mdc-icon-size:18px;margin-right:5px}
        #simple63 .off64 .diag64{margin-top:8px;font-size:12px}
        @media(min-width:851px){#simple63 .cards63{grid-template-columns:1fr 1.3fr 1fr}}
        #next65[hidden],#year65[hidden]{display:none!important}
        #year65,#date65{background:#102e43;color:#fff;color-scheme:dark;padding:9px;border-radius:9px;border:1px solid #407e93}
        #next65 .grid65{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
        #next65 article{background:#102c40;padding:16px;border-radius:14px}
        #next65 strong{display:block;color:#81f1dc;font-size:24px;margin:9px 0}
        #next65 table{width:100%;text-align:right;font-size:clamp(11px,2vw,15px)}
        #next65 td,#next65 th{padding:9px 2px;border-bottom:1px solid #25465b}
        #next65 p{overflow-wrap:anywhere;color:#b9cede;font-size:13px}
        #sv-balance26 .estimate66 summary{cursor:pointer;line-height:1.55}
        #sv-balance26 .estimate66 strong{color:#70edcd;font-size:19px}
        #sv-balance26 .estimate66 .review-scroll{overflow:auto}
        #sv-balance26 .estimate66 table{min-width:570px;width:100%;text-align:right}
        #sv-balance26 .estimate66 td,#sv-balance26 .estimate66 th{padding:7px;border-bottom:1px solid #264759}
        #sv-reference67[hidden],#sv-monthly-source[hidden]{display:none!important}
        #night-section .cycle68 summary{cursor:pointer;color:#abddff}
        #night-section .cycle68 .row68{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:5px 0;padding:10px;background:#102e41;border:1px solid #305065;color:#e3f2ff;cursor:pointer}
        #night-section .cycle68 strong{font-variant-numeric:tabular-nums}
        #night-section .cycle68 .win68{color:#71efcf}
        #night-section .cycle68 .loss68{color:#ff96a1}
        .box24{border:1px solid #32627a;background:linear-gradient(115deg,#112f44,#091c2f);padding:14px;border-radius:14px;margin:12px 0;color:#e3f7ff;line-height:1.55;font-size:14px}
        .box24 summary{cursor:pointer;color:#89edda;font-weight:600}
        .box24 h3{margin:0 0 12px}
        .box24 small{font-size:13px;color:#c1deed;opacity:1}
        .grid24{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:9px;margin:12px 0}
        .grid24>div,.grid24>label{padding:10px;border-radius:10px;background:#071c30;min-width:0}
        .grid24 b{display:block;color:#78edce;font-size:19px;margin-top:5px}
        #report241 select,#report241 input{box-sizing:border-box;display:block;font:inherit;font-size:16px;width:100%;min-width:0;margin-top:5px;color:#edffff;background:#12334d;border:1px solid #477991;border-radius:8px;padding:8px;color-scheme:dark}
        #report241 .grid24{grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr))}
        #report241 #export241{background:#09695e;color:white;font-weight:600;white-space:normal}
        #report241 #export241:disabled{opacity:.5;cursor:default}
        .box24 input{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:16px;background:#122e43;color:white;border:1px solid #477991;padding:8px;border-radius:7px}
        .bar24{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px;margin:6px 0}
        .bar24 button,.box24>button,#notice24{font-size:14px;cursor:pointer;background:#0d2b40;color:#aff2fe;border:1px solid #396579;padding:10px;border-radius:10px}
        #notice24{width:100%;text-align:left;color:#ffda8b;border-color:#97672a;margin:8px 0;white-space:normal}
        .chart24:not(:empty){display:flex;height:145px;background:linear-gradient(transparent 49.5%,#7092a5 50%,transparent 50.5%);gap:2px}
        .chart24 button{position:relative;min-width:0;flex:1;background:none;border:none;padding:0;cursor:pointer}
        .chart24 button:is(:hover,:focus){background:#ffffff18}
        .chart24 i{position:absolute;left:8%;width:84%;border-radius:3px}
        main.wall24 .sv-global-hero,main.wall24 #more63{display:none!important}
        main.wall24 #simple63 strong{font-size:clamp(22px,3vw,48px)}
        main.wall24 #annual75 b{font-size:clamp(19px,2.4vw,36px)}
        #scene-wrap:not(.has-photo){background-image:none!important;min-height:0!important}
        #scene-wrap:not(.has-photo)>svg{aspect-ratio:640/390;touch-action:pan-y}
        #scene-wrap .flow{filter:drop-shadow(0 0 3px #4bdccb);stroke-width:3}
        @media(max-width:600px){.grid24{grid-template-columns:repeat(2,minmax(0,1fr))}.bar24 button{font-size:13px}.box24{padding:11px}.box24 b{overflow-wrap:anywhere}}
        #savings-section[hidden]{display:none!important}
        #savings-section h2{color:#effaff;font-size:21px}
        #savings-section #cycles69{cursor:pointer;color:#e3fcff;background:#10344a;border:1px solid #38859b;padding:10px 14px;border-radius:10px}
        #annual75{color:#e6f4ff;font-variant-numeric:tabular-nums}
        #annual75 article{background:radial-gradient(ellipse at 100% 0%,color-mix(in srgb,var(--t74) 12%,transparent),transparent 80%),#0b2136}
        #annual75 ha-icon{color:var(--t74);--mdc-icon-size:18px;margin-right:6px}
        #annual75 #open75{display:block;margin:6px 0 0 auto;color:#94e7ff;padding:11px 2px;background:transparent;border:none;cursor:pointer;font-size:14px}
        #annual75 #open75:hover{text-decoration:underline}
        #metrics74{margin:12px 0;color:#e6f4ff;font-variant-numeric:tabular-nums}
        :is(#metrics74,#annual75) .top74{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
        :is(#metrics74,#annual75) article{padding:clamp(10px,1.3vw,20px);background:linear-gradient(120deg,#102b41,#0b1c31);border-radius:14px;border:1px solid #33586d;border-top:2px solid var(--t74);font-size:clamp(13px,1vw,17px);font-weight:600}
        :is(#metrics74,#annual75) b{display:block;color:var(--t74);font-size:clamp(18px,2vw,30px);margin:8px 0;overflow-wrap:anywhere}
        :is(#metrics74,#annual75) small,:is(#metrics74,#annual75) p{font-size:13px;font-weight:400;line-height:1.55;color:#bbd7e8}
        :is(#metrics74,#annual75) details{background:#0b2236;border:1px solid #345469;border-radius:12px;margin:10px 0;padding:12px}
        :is(#metrics74,#annual75) summary{cursor:pointer;color:#a6e8f4;font-size:14px}
        :is(#metrics74,#annual75) .cost74{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin:12px 0;font-size:14px}
        :is(#metrics74,#annual75) i{grid-column:1/-1;height:7px;border-radius:5px}
        #history73 details{margin:12px 0}
        #history73 details summary{font-size:14px;padding:8px 0}
        #history73 .month74 td{background:#0a1c30}
        #history73 .month74 i{height:7px;margin:5px 0 0;background:linear-gradient(90deg,#287bb3,#67d3ff)}
        #history73 .month74 td:nth-child(2) i{background:#8294b7}
        #history73 .month74 td:nth-child(4) i{background:linear-gradient(90deg,#0d918a,#70fbd5)}
        #history73 .month74 tr:hover td{background:#163854}
        @media(max-width:780px){:is(#metrics74,#annual75) .top74{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}}
        #gain69{border:1px solid #33586d;background:linear-gradient(115deg,#102d43,#0a2035);border-radius:16px;margin:0 0 8px;padding:0 20px;color:#e9f8ff}
        #gain69>summary{display:grid;grid-template-columns:1fr auto auto;gap:6px 16px;align-items:center;padding:16px 0;cursor:pointer;font-size:16px;font-weight:600;list-style:none}
        #gain69>summary::-webkit-details-marker{display:none}
        #gain69>summary::after{content:"+";grid-area:1/3/3/4;color:#9bd3e8;font-size:22px}
        #gain69[open]>summary::after{content:"−"}
        #gain69 ha-icon,#gain69 strong{color:var(--tone69)}
        #gain69 strong{grid-area:1/2/3/3;font-size:clamp(22px,2.1vw,32px);font-variant-numeric:tabular-nums}
        #gain69 small,#gain69 p{font-size:13px;font-weight:400;line-height:1.55;color:#b8d4e4}
        #gain69 small{grid-area:2/1/3/2}
        #gain69 p{margin:0 0 10px}
        #gain69 .items70{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}
        #gain69 .items70 div{padding:12px;background:#061b30;border-radius:12px;color:#c5ddec;font-size:13px}
        #gain69 .items70 b{display:block;font-size:19px;margin-top:6px;color:#88e8ce}
        #gain69 .items70 .debit70{color:#ffa0ad}
        #gain69 .season70{color:#ffdc89}
        #gain69>summary{grid-template-areas:"annual annual toggle" "cycles amount toggle" "note amount toggle";grid-template-columns:minmax(0,1fr) auto auto}
        #gain69>summary::after{grid-area:toggle}
        #gain69 .annual72{grid-area:annual;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 18px;padding:4px 0 16px;margin-bottom:8px;border-bottom:1px solid #477184}
        #gain69 .annual72>span:first-child{font-size:clamp(17px,1.6vw,22px);color:#fff3cb}
        #gain69 .basis72{display:block;color:#c5ddec;font-size:14px;line-height:1.55;font-weight:400;margin-top:5px}
        #gain69 .scenario71{font-size:clamp(16px,1.5vw,21px);color:var(--annual72,#ffda79);font-weight:750;line-height:1.3;font-variant-numeric:tabular-nums}
        #gain69 .cycleTitle72{grid-area:cycles}
        #gain69 .value69{grid-area:amount;font-size:19px}
        #gain69 .note69{grid-area:note}
        #gain69 .controls71{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:16px;margin:12px 0}
        #gain69 label{display:grid;min-width:0;gap:8px;font-size:14px}
        #gain69 input{min-width:0;width:100%;margin:0;accent-color:#ffc85d}
        #gain69 .row71{display:grid;grid-template-columns:5em 1fr 5.5em;align-items:center;margin:10px 0;font-size:14px;font-variant-numeric:tabular-nums}
        #gain69 .row71 span{background:linear-gradient(to right,transparent 49.6%,#6790a4 49.6% 50.4%,transparent 50.4%)}
        #gain69 .row71 i{display:block;height:10px;border-radius:4px}
        #gain69 .row71 b{text-align:right}
        #gain69 p,#gain69 small,#gain69 .items70 div,#gain69 details summary{font-size:14px;line-height:1.55}
        #gain69 details{margin:14px 0}
        #gain69 details summary{cursor:pointer;color:#a8e8fd;margin-bottom:8px}
        #nexus-section .sv-summary-grid .sv-summary-card:is(.production,.consumption,.cost){display:none}
        #nexus-section .sv-summary .sv-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        #history73{border:1px solid #366379;border-radius:15px;background:#0b2136;color:#edfaff;padding:0 clamp(10px,2vw,20px);margin:10px 0;font-size:14px}
        #history73 summary{padding:15px 0;color:#83ebd2;cursor:pointer;font-weight:650}
        #history73 table{width:100%;border-collapse:collapse;font-size:clamp(11px,2.4vw,15px);font-variant-numeric:tabular-nums}
        #history73 td,#history73 th{text-align:right;border-bottom:1px solid #305063;padding:7px 2px}
        #history73 :is(td,th):first-child{text-align:left}
        #history73 i{display:block;height:4px;margin:4px 0 0 auto;background:#65cff9;border-radius:4px}
        #history73 table:first-of-type i{background:#ffcf68}
        #history73 p{line-height:1.55;color:#bed9ec}
        #history73 h3{margin:18px 0 8px;font-size:16px}
        #gain69 button{margin-bottom:16px}
        @media(max-width:680px){
          #gain69{padding:0 14px}
          #gain69>summary{grid-template-columns:1fr auto;gap:5px;font-size:14px}
          #gain69 strong{grid-area:2/1}
          #gain69 small{grid-area:3/1/4/3}
          #gain69>summary{grid-template-areas:"annual toggle" "cycles cycles" "amount amount" "note note";grid-template-columns:minmax(0,1fr) auto}
          #gain69>summary::after{grid-area:toggle;align-self:start}
        }
      </style>
      <main>
        <header class="sv-global-hero">
          <div class="sv-brand-mark sv-neon-home-mark" aria-hidden="true">
            <svg viewBox="0 0 48 48" focusable="false">
              <path d="M7 25 24 10 41 25 M12 23V40H36V23" fill="none" stroke="#62e9ff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
              <g fill="#f3d683"><rect x="17" y="26" width="6" height="6" rx=".5"/><rect x="25" y="26" width="6" height="6" rx=".5"/><rect x="17" y="34" width="6" height="6" rx=".5"/><rect x="25" y="34" width="6" height="6" rx=".5"/></g>
            </svg>
          </div>
          <div class="sv-brand-type"><h1>SOLVYA <em>HOME</em></h1>
            <small>Votre énergie · Votre autonomie</small>
            <span class="sv-hero-version">V${SolvyaHomePanel.VERSION} Neon Glass</span>
          </div>
          <div class="sv-hero-neon-scene sv-hero-reference-scene" aria-hidden="true">
            <div class="sv-hero-exact-art"></div>
            <svg class="sv-reference-energy-overlay" viewBox="0 0 570 104" focusable="false" aria-hidden="true">
              <path class="sv-reference-energy-pulse gold" d="M288 84H344" fill="none" stroke="#ffe19e" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="9 47"/>
              <path class="sv-reference-energy-pulse mint" d="M379 84H430" fill="none" stroke="#4bffe3" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="9 42"/>
              <path class="sv-reference-energy-pulse gold" d="M467 84H519" fill="none" stroke="#ffdc90" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="9 43"/>
            </svg>
          </div>
        </header>
        <div class="sv-hero-live-strip" aria-label="Puissances instantanées mesurées" role="status">
          <div class="sv-hero-live-item solar"><span class="sv-hero-live-dot"></span>
            <span>☀ Solaire</span><strong id="sv-hero-live-solar">—</strong>
          </div>
          <div class="sv-hero-live-item battery"><span class="sv-hero-live-dot"></span>
            <span>▣ Zendure</span><strong id="sv-hero-live-battery">—</strong>
          </div>
          <div class="sv-hero-live-item grid"><span class="sv-hero-live-dot"></span>
            <span>⚡ Réseau signé</span><strong id="sv-hero-live-grid">—</strong>
          </div>
          <small class="sv-hero-live-note">Mesures Home Assistant · lecture seule · sens réseau non confirmé</small>
        </div>
        <nav class="tabs" aria-label="Rubriques Solvya">
          <button id="tab-nexus" class="selected" type="button"><ha-icon icon="mdi:view-dashboard-outline" aria-hidden="true"></ha-icon><span>Synthèse</span></button>
          <button id="tab-production" type="button"><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon><span>Production</span></button>
          <button id="tab-consumption" type="button"><ha-icon icon="mdi:meter-electric" aria-hidden="true"></ha-icon><span>Consommation</span></button>
          <button id="tab-storage" type="button"><ha-icon icon="mdi:battery-high" aria-hidden="true"></ha-icon><span>Stockage</span></button>
          <button id="tab-finances" type="button"><ha-icon icon="mdi:currency-eur" aria-hidden="true"></ha-icon><span>Finances</span></button>
          <button id="tab-insights" type="button"><ha-icon icon="mdi:brain" aria-hidden="true"></ha-icon><span>Intelligence</span></button>
        </nav>
        <nav id="sv-storage-subnav" class="sv-section-subnav" hidden aria-label="Vues stockage">
          <button type="button" id="sv-storage-main">Stockage Zendure</button>
          <button type="button" id="sv-storage-night">Recharges nocturnes</button>
        </nav>
        <nav id="sv-energy-subnav" class="sv-section-subnav" hidden aria-label="Vues énergie">
          <select id="year65" aria-label="Année du bilan" hidden></select>
          <button type="button" id="sv-energy-day">Jour</button>
          <button type="button" id="sv-energy-month">Mois</button>
          <button type="button" id="sv-energy-year">Année 2026</button>
          <button type="button" id="sv-energy-savings">Économies</button>
          <button type="button" id="sv-energy-flows">Flux & graphiques</button>
        </nav>
        <nav id="sv-equipment-subnav" class="sv-section-subnav" hidden aria-label="Vues équipements">
          <button type="button" id="sv-equipment-car">Peugeot e-208 & borne</button>
          <button type="button" id="sv-equipment-appliances">Appareils</button>
          <button type="button" id="sv-equipment-heating">Chauffage & confort</button>
        </nav>
        <section id="savings-section" hidden>
          <h2>Économies · solaire et batteries</h2>
          <details class="box24" id="report241">
            <summary>Rapport graphique PDF · énergie et économies</summary>
            <div class="grid24">
              <label>Période<select id="range241">
                <option value="7">7 derniers jours</option><option value="30" selected>30 derniers jours</option>
                <option value="month">Du 1er du mois à hier</option><option value="year">Du 1er janvier à hier</option>
                <option value="lastmonth">Mois précédent</option><option value="lastyear">Année précédente</option><option value="custom">Dates personnalisées</option></select></label>
              <label>Du<input type="date" id="from241"></label><label>Au inclus<input id="to241" type="date"></label>
            </div>
            <p id="info241" aria-live="polite"></p>
            <button type="button" id="export241" disabled>Télécharger le rapport graphique</button>
            <p><small>Journées terminées, jusqu’à 366 jours. Graphiques quotidiens jusqu’à 31 jours, mensuels au-delà. Seules les mesures disponibles sont cumulées.</small></p>
          </details>
          <section id="metrics74" aria-label="Économies et prévision">
            <div class="top74"></div><div class="compare74"></div>
          </section>
          <details id="gain69">
            <summary>
              <span class="annual72"><span><span class="title72">Estimation annuelle</span><span class="basis72">Lecture du profil Deye…</span></span><span class="scenario71" aria-live="polite">—</span></span>
              <span class="cycleTitle72"><ha-icon icon="mdi:battery-clock-outline"></ha-icon> <span class="label69">Solaire et batteries · Bilan annuel</span></span>
              <strong class="value69">—</strong><small class="note69">Lecture des données…</small>
              </summary>
            <div class="items70"></div>
            <div class="chart71"></div>
            <details><summary>Régler la simulation annuelle</summary>
              <div class="controls71">
                <label>Production consommée directement <output class="share71"></output><input type="range" min="0" max="100" value="50" id="share71"></label>
                <label>Prix moyen évité en €/kWh <output class="price71"></output><input type="range" min="0" max="1" step="0.0001" value="0.1654" id="price71"></label>
                <label>Solde batteries en €/an <output class="battery71"></output><input type="range" min="-500" max="500" step="5" value="0" id="battery71"></label>
              </div>
              <p class="calc71"></p>
              <p>Hypothèses temporaires. Par défaut, 50 % du solaire est utilisé directement au tarif de référence bleu HP de 0,1654 €/kWh. Le solde des batteries est supposé nul. Pour le modifier, déduire les recharges EDF des achats évités par la décharge. Hors abonnement, revente, usure et variation de stock.</p>
            </details>
            <details><summary>Méthode et projection par saison</summary>
            <p class="season70"></p>
            <p class="math69"></p><p class="limit69"></p></details>
            <button type="button" class="nx-button" id="cycles69">Voir les cycles de recharge</button>
          </details>
          <section class="box24" id="invest24">
            <h3>Rentabilité de l’installation</h3>
            <label>Base de calcul <select id="roiMode24"><option value="fixed">Production 2026 · prix fixe</option><option value="installed">Puissance actuelle sur douze mois</option><option value="future">Projet sur douze mois</option></select></label>
            <div class="grid24">
              <label>Panneaux et pose (€)<input id="pvCost24" type="number" min="0" max="10000000" step="0.01" inputmode="decimal"></label>
              <label>Stockage (€)<input id="batCost24" type="number" min="0" max="10000000" step="0.01" inputmode="decimal"></label>
              <label>Durée (années)<input id="years24" type="number" min="1" max="40" value="20"></label>
            </div>
            <p class="result24"></p><div class="chart24"></div><p class="value24"></p>
            <small>Prix nets après aides, sans double compte de la pose. Inclure le coût total du projet pour le scénario futur. Hypothèses constantes, hors financement, revente, vieillissement et remplacement. Coûts enregistrés dans ce navigateur si autorisé.</small>
          </section>
          <div class="bar24"><button type="button" id="report24">Bilan annuel et rentabilité · PDF</button></div>
          <details id="history73" hidden>
            <summary><span class="title73">Historique EDF et scénarios solaires</span> · Comparer les puissances</summary>
            <label><input id="tempo73" type="checkbox" checked> Utiliser les prix Tempo HP par mois pour les scénarios</label>
            <div class="body73"></div>
          </details>
        </section>
        <section id="nexus-section">
          <div id="simple63"></div>
          <button type="button" id="notice24" aria-live="polite" hidden></button>
          <section id="annual75" aria-label="Bilan annuel">
            <div class="top74"></div>
            <button type="button" id="open75">Détails et réglages dans Finances →</button>
          </section>
          <div class="bar24"><button id="mode24" type="button">Mode mural</button><button type="button" id="view24">Maison 3D</button><button type="button" id="alerts24" title="Notifications locales avec le tableau de bord ouvert">Alertes locales</button></div>
          <details id="more63"><summary>Tableau de bord détaillé</summary>
          <button type="button" id="red53" hidden></button>
          <div class="sv-summary">
            <div class="sv-summary-head">
              <div><h2>Synthèse globale</h2><p>L'essentiel de la maison · aujourd'hui</p></div>
              <span class="sv-summary-readonly">Mesures Home Assistant · lecture seule</span>
            </div>
            <div class="sv-summary-grid">
              <article class="sv-summary-card production"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon><span>Production</span></span><strong id="sv-global-production">—</strong><small>Production solaire suivie</small></article>
              <article class="sv-summary-card consumption"><span class="sv-kpi-label"><ha-icon icon="mdi:meter-electric" aria-hidden="true"></ha-icon><span>Consommation réseau</span></span><strong id="sv-global-consumption">—</strong><small>Achats EDF uniquement · pas toute la maison</small></article>
              <article class="sv-summary-card injection"><span class="sv-kpi-label"><ha-icon icon="mdi:transmission-tower-export" aria-hidden="true"></ha-icon><span>Injection</span></span><strong id="sv-global-injection">—</strong><small>Énergie renvoyée à Enedis</small></article>
              <article class="sv-summary-card storage"><span class="sv-kpi-label"><ha-icon icon="mdi:battery-high" aria-hidden="true"></ha-icon><span>Stockage</span></span><strong id="sv-global-storage">—</strong><small id="sv-global-storage-note">Niveau des batteries Zendure</small></article>
              <article class="sv-summary-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:currency-eur" aria-hidden="true"></ha-icon><span>Coût du jour</span></span><strong id="sv-global-cost">—</strong><small id="sv-global-cost-note">Énergie Tempo + part d'abonnement si calcul disponible</small></article>
            </div>
            <section class="sv-six-panel">
              <div class="sv-six-panel-title">
                <h3>Ma maison · aperçu énergétique</h3>
                <span class="sv-six-readonly">Mesures disponibles · lecture seule</span>
              </div>
              <div class="sv-six-day-card" aria-label="Décomposition du coût EDF Tempo du jour">
                <div><small>Électricité Tempo</small><strong id="sv-six-day-electric">—</strong></div>
                <div><small>Abonnement du jour</small><strong id="sv-six-day-subscription">—</strong></div>
                <div class="sv-six-day-total"><small>Total estimé TTC</small><strong id="sv-six-day-total">—</strong></div>
              </div>
              <p id="sv-six-day-note" class="sv-six-day-note">Montant estimatif · source et couverture indiquées lorsque disponibles.</p>
              <details class="sv-six-annual-fold">
                <summary>Bilan annuel 2026 · production solaire, achats EDF et gaz</summary>
                <div id="sv-six-annual-grid" class="sv-six-annual-grid"></div>
                <p class="sv-six-note">Sources et périodes différentes : données présentées séparément, sans calcul de consommation totale ou d'économies garanties.</p>
              </details>
              <details class="sv-six-tempo-details"><summary>Diagnostic technique EDF Tempo · tarifs et compteurs</summary><div id="sv-six-tempo-diagnostic"></div></details>
              <section class="sv-compare-energy" aria-label="Comparer les années 2025 et 2026">
                <div class="sv-compare-head"><strong>Comparaison 2025 / 2026</strong>
                  <label>Énergie <select id="sv-compare-source">
                    <option value="gaz">Gaz GRDF</option>
                    <option value="edf">Achats EDF</option>
                    <option value="pv">Production solaire Deye</option>
                  </select></label>
                </div>
                <p id="sv-compare-explanation">Seuls les relevés réellement disponibles sont utilisés.</p>
                <div id="sv-compare-chart"></div>
                <div id="sv-compare-rows"></div>
              </section>
              <div class="sv-six-flow-head"><strong>Activité électrique instantanée</strong><small>Indicateurs indépendants · aucune liaison énergétique déduite</small></div>
              <div class="sv-six-flow sv-six-measured" aria-label="Puissances indépendantes mesurées">
                <div class="sv-six-flow-source"><ha-icon icon="mdi:solar-power"></ha-icon><strong>Solaire</strong><span id="sv-six-flow-solar">—</span><i class="sv-six-flow-link" id="sv-six-flow-solar-link" aria-hidden="true"></i></div>
                <div class="sv-six-flow-source"><ha-icon icon="mdi:battery-high"></ha-icon><strong>Zendure</strong><span id="sv-six-flow-battery">—</span><i class="sv-six-flow-link" id="sv-six-flow-battery-link" aria-hidden="true"></i></div>
                <div class="sv-six-flow-source"><ha-icon icon="mdi:transmission-tower"></ha-icon><strong>Réseau signé</strong><span id="sv-six-flow-grid">—</span><i class="sv-six-flow-link" id="sv-six-flow-grid-link" aria-hidden="true"></i></div>
              </div>
              <p class="sv-six-note">Les traits lumineux signalent seulement l'activité de chaque mesure. Ni le sens import/injection ni la consommation totale de la maison ne sont déduits de ce schéma.</p>
            </section>
            <section class="sv-summary-graph-panel">
              <div class="sv-summary-graph-title">
                <h3>Énergie · dernières 24 heures</h3>
                <label class="sv-summary-period-label">Période
                  <select id="sv-summary-period" aria-label="Période du graphique de synthèse">
                    <option value="day">24 h</option><option value="week">7 jours</option>
                    <option value="month">30 jours</option><option value="year">12 mois</option>
                  </select>
                </label>
              </div>
              <div class="sv-graph-filters" role="group" aria-label="Choisir les courbes">
                <button type="button" data-curve="solar" aria-pressed="true">☀ Solaire</button>
                <button type="button" data-curve="battery" aria-pressed="true">▣ Zendure</button>
                <button type="button" data-curve="grid" aria-pressed="true">⚡ Réseau</button>
                <button type="button" data-curve="house" aria-pressed="true">⌂ Maison (si capteur)</button>
              </div>
              <p class="sv-graph-filters-note">Choisir les courbes pour mieux distinguer les pics. Survolez les points de mesure pour connaître l'heure et la puissance.</p>
              <div id="sv-summary-history" class="sv-summary-history">
                <p>Graphique des mesures en cours de chargement.</p>
              </div>
              <p class="sv-summary-caveat">Le compteur réseau mesure seulement les achats et injections EDF. La consommation totale de la maison n'est pas calculée sans mesure fiable de tous les flux.</p>
            </section>
          </div>
          <details class="sv-summary-details">
            <summary>Voir la maison, les équipements et les bilans détaillés</summary>
          <div class="nexus-layout">
            <div class="nexus-main">
              <div class="nx-panel">
                <div class="nx-heading"><h2>⚡ SOLVYA HOME NEXUS</h2><span class="nx-subtitle">Vue centrale · lecture seule</span></div>
                <p class="nx-subtitle">Maison photovoltaïque · Zendure · Enedis · Peugeot e-208</p>
                <div class="nx-photo" role="img" aria-label="Photo d'origine de la maison avec panneaux photovoltaïques, Peugeot e-208 bleue et borne de recharge">
                  <div class="nx-photo-label"><span>☀ Solaire total <b data-nexus="solar-power">—</b></span><span>⚡ Réseau signé <b data-nexus="grid-power">—</b></span><span>▣ Stockage <b data-nexus="storage-power">—</b></span><span>🚙 Borne e-208 <b data-nexus="ev-power">—</b></span></div>
                </div>
                <p class="nx-muted">Photo conservée · Flux non vérifiés : aucune circulation simulée.</p>
              </div>
              <div class="nx-kpis" aria-label="Compteurs journaliers">
                <div class="nx-kpi solar"><span>☀ Solaire principal aujourd'hui</span><strong data-nexus="solar-day">—</strong></div>
                <div class="nx-kpi grid"><span>⚡ Achats EDF</span><strong data-nexus="grid-day">—</strong></div>
                <div class="nx-kpi export"><span>↗ Injection Enedis</span><strong data-nexus="export-day">—</strong></div>
                <div class="nx-kpi vehicle"><span>🚙 Recharge VE du jour</span><strong data-nexus="ev-day">—</strong></div>
              </div>
              <div class="nx-motion-battery nx-activity" id="nx-motion-battery"><i></i><span class="nx-motion-arrow" aria-hidden="true">➜</span><span id="nx-motion-battery-status">Batteries : état non confirmé</span></div>
              <details class="nx-premium-expand">
                <summary>☀ Voir les détails des panneaux et du micro-onduleur</summary>
              <div class="nx-pv3" aria-label="Canal PV3 du micro-onduleur iSyPower">
                <div><b>☀ Micro-onduleur iSyPower · PV3</b><small>1 panneau de 500 Wc · mesure séparée du Shelly solaire</small></div>
                <strong data-isypower-pv3>—</strong>
              </div>
              <div class="nx-pv3" aria-label="Production solaire instantanée totale">
                <div><b>☀ Production totale instantanée</b><small data-solar-breakdown>Calcul à confirmer</small></div>
                <strong data-solar-combined>—</strong>
              </div>
              </details>
              <details class="nx-premium-expand">
                <summary>📈 Graphiques et bilans annuels 2026 · EDF + solaire</summary>
              <div class="nx-panel">
                <div class="nx-heading"><h2>Production, consommation et échanges</h2><button class="nx-button" type="button" id="nx-open-energy">Détails & historique</button></div>
                <p class="nx-muted" id="nx-graph-status">Courbes réelles issues de Home Assistant, jamais simulées.</p>
                <svg id="nx-historygraph" class="nx-traces" viewBox="0 0 655 200" role="img" aria-label="Historique énergétique des puissances"></svg>
                <div class="nx-metrics-context" aria-label="Informations sur les mesures">
                  <span>☀ Solaire : puissance mesurée</span><span>▣ Zendure : courbe du capteur configuré</span><span>⚡ Réseau : mesure signée</span>
                </div>
                <details class="nx-details-fold"><summary>Comprendre les mesures du graphique</summary>
                  <p>Les courbes gardent exactement leur style et leurs échelles actuelles. La puissance mesurée par un capteur Zendure sur le réseau AC n'est pas forcément identique à la puissance de charge des batteries. Une valeur « — » signifie qu'une mesure ne permet pas un calcul fiable.</p>
                </details>
              </div>
            <section class="nx-panel" aria-label="Historique EDF 2026">
              <div class="nx-heading"><h3>⚡ Soutirage EDF · 2026</h3><button class="nx-button" type="button" id="nx-reload-edf">Actualiser EDF</button></div>
              <p class="nx-muted" id="nx-edf-status">Fichier EDF non chargé.</p>
              <div class="nx-edf-kpis" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0">
                <div class="nx-recharge-card" style="padding:14px;min-width:0;border:1px solid #2dd4bf80;background:#0e3039;border-radius:12px"><span style="display:block;font-size:12px">EDF mesuré</span><strong id="nx-edf-total" style="display:block;font-size:clamp(17px,2vw,24px);color:#72ead6;margin-top:8px">—</strong></div>
                <div class="nx-recharge-card" style="padding:14px;min-width:0;border:1px solid #2dd4bf70;background:#0e3039;border-radius:12px"><span style="display:block;font-size:12px">Jours mesurés</span><strong id="nx-edf-days" style="display:block;font-size:clamp(17px,2vw,24px);color:#72ead6;margin-top:8px">—</strong></div>
                <div class="nx-recharge-card" style="padding:14px;min-width:0;border:1px solid #f59e0b66;background:#0e3039;border-radius:12px"><span style="display:block;font-size:12px">Jours absents</span><strong id="nx-edf-missing" style="display:block;font-size:clamp(17px,2vw,24px);color:#fbbf24;margin-top:8px">—</strong></div>
              </div>
              <div id="nx-edf-months" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(60px,1fr));gap:7px;margin:12px 0"></div>
              <p class="nx-muted">Soutirage EDF mesuré seulement, pas la consommation totale de la maison. * = mois incomplet ; les jours absents ne sont pas remplacés par zéro.</p>
              <section class="nx-panel" aria-label="Production solaire annuelle déclarée 2026" style="border-color:#fbbf2477;margin-top:13px;background:linear-gradient(120deg,#302b1d,#112736)">
                <div class="nx-heading">
                  <h3 style="color:#ffe08c">☀ Production solaire 2026 · relevés des applications</h3>
                  <span class="nx-subtitle">Référence manuelle confirmée · non synchronisée</span>
                </div>
                <div class="nx-edf-kpis" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0">
                  <div class="nx-recharge-card" style="border:1px solid #fbbf2488;border-radius:12px;padding:12px;background:#42331b66">
                    <span style="display:block;color:#ffdf92;font-size:12px">Deye / SolarMan</span>
                    <strong style="display:block;color:#ffdc79;font-size:clamp(17px,2vw,24px)">≈ 4 500 kWh</strong>
                    <small style="display:block;color:#e3cda5">Une seule source, deux applications</small>
                  </div>
                  <div class="nx-recharge-card" style="border:1px solid #22d3ee88;border-radius:12px;padding:12px;background:#17445055">
                    <span style="display:block;color:#9be5ee;font-size:12px">iSyPower · 500 Wc</span>
                    <strong style="display:block;color:#a6f1f0;font-size:clamp(17px,2vw,24px)">26,64 kWh</strong>
                    <small style="display:block;color:#b9dbe1">Relevé de l'application</small>
                  </div>
                  <div class="nx-recharge-card" style="border:1px solid #22c55e88;border-radius:12px;padding:12px;background:#1f432966">
                    <span style="display:block;color:#b1f1b8;font-size:12px">Somme indicative</span>
                    <strong style="display:block;color:#c5f8c9;font-size:clamp(17px,2vw,24px)">≈ 4 526,64 kWh</strong>
                    <small style="display:block;color:#b7d9be">Sous réserve de périmètres distincts</small>
                  </div>
                </div>
                <p class="nx-muted">Valeurs 2026 déclarées par le propriétaire, arrondies pour Deye. Elles ne proviennent pas de Recorder et ne fournissent pas de répartition mensuelle. Ne pas les additionner aux index Deye/Home Assistant. La production totale reste indicative jusqu'à vérification du périmètre iSyPower.</p>
              </section>
              <details class="nx-details-fold" style="margin-top:12px">
                <summary>☀ Production solaire 2026 · ouvrir le bilan par onduleur</summary>
                <p class="nx-muted">Historique mensuel réel lorsqu'il existe dans Recorder. Chaque source reste séparée pour éviter les doubles comptages.</p>
                <div class="nx-heading" style="margin:10px 0">
                  <span class="nx-muted" id="nx-pv-2026-status">Recherche des statistiques…</span>
                  <button class="nx-button" type="button" id="nx-pv-2026-refresh">Actualiser solaire</button>
                </div>
                <div id="nx-pv-2026-results" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px"></div>
                <details class="nx-details-fold" style="margin-top:12px">
                  <summary>Index cumulés des onduleurs (non annuels)</summary>
                  <div id="nx-solar-year-indexes" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:8px;margin-top:10px"></div>
                </details>
              </details>
            </section>
              </details>
            </div>
            <div class="nexus-side nx-side">
              <section class="nx-panel">
                <h3>▣ Batteries Zendure · 14 packs</h3>
                <div class="nx-soc"><div class="nx-soc-ring" id="nx-soc-ring"><strong data-nexus="soc">—</strong></div><div class="nx-soc-list" id="nx-controller-list"></div></div>
                <p class="nx-muted" data-nexus="storage-detail">Capacité nominale DC, selon disponibilité des mesures.</p>
                <div class="nx-metrics-context"><span data-nexus="battery-charge-summary">Charge des batteries : —</span><span data-nexus="battery-discharge-summary">Décharge des batteries : —</span></div>
              </section>
              <section class="nx-panel">
                <div class="nx-vehicle-title"><ha-icon icon="mdi:car-electric"></ha-icon><h3 style="margin:0">Peugeot e-208 · borne</h3></div>
                <img class="nx-vehicle-image" src="/local/solvya-e208-recharge.webp?v=0143" alt="Peugeot e-208 dernière version, visuel fourni par le propriétaire" loading="lazy">
                <p class="nx-muted" data-nexus="ev-meter-status">⏸ Suivi Shelly en attente</p>
                <div class="nx-vehicle-grid"><div><span>Recharge instantanée</span><strong data-nexus="ev-power">—</strong></div><div><span>Batterie véhicule</span><strong data-nexus="ev-soc">—</strong></div></div>
                <p class="nx-muted" data-nexus="ev-status">État de charge disponible selon les capteurs de la borne.</p>
                <button class="nx-button" type="button" id="nx-open-vehicle">Ouvrir le suivi e-208</button>
              </section>
              <section class="nx-panel nx-climate-panel">
                <h3>🌡️ Confort de la maison</h3>
                <div class="nx-climate-grid">
                  <div class="nx-climate-card indoor">
                    <span>🏠 Intérieur · Shelly</span>
                    <strong data-climate="indoor-temp">—</strong>
                    <small>Humidité : <b data-climate="indoor-humidity">—</b></small>
                  </div>
                  <div class="nx-climate-card outdoor">
                    <span>🌳 Extérieur · Maison Villers</span>
                    <strong data-climate="outdoor-temp">—</strong>
                    <small>Humidité : <b data-climate="outdoor-humidity">—</b></small>
                  </div>
                </div>
                <p class="nx-muted nx-climate-note" data-climate="status">Mesures disponibles selon les capteurs Home Assistant.</p>
              </section>
              <details class="nx-side-fold">
                <summary>♧ Appareils · consommation</summary>
              <section class="nx-panel">
                <h3 class="nx-fold-title">♧ Appareils · consommation</h3>
                <div class="nx-appliance-mini" id="nx-appliance-summary"></div>
                <button class="nx-button" type="button" id="nx-open-appliances">Courbes des appareils</button>
              </section>
              </details>
              <details class="nx-side-fold">
                <summary>◷ EDF Tempo · tarifs</summary>
              <section class="nx-panel">
                <h3>◷ EDF Tempo · tarifs</h3>
                <div class="nx-tempo"><div><span>Aujourd'hui</span><strong data-nexus="tempo-today">—</strong></div><div><span>Demain</span><strong data-nexus="tempo-tomorrow">—</strong></div></div>
                <p class="nx-muted" data-nexus="tempo-price">Prix Tempo lus sur Home Assistant.</p>
                <button class="nx-button" type="button" id="nx-open-tempo">Détails Tempo & économies</button>
              </section>
              </details>
            </div>
          </div>
          </details>
          </details>
        </section>
        
        <section id="production-section" class="sv-focus-page" hidden>
          <div class="sv-focus-head"><h2><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon> Production</h2><p>Panneaux solaires · aujourd'hui et historique 2026</p></div>
          <div class="sv-focus-grid">
            <article class="sv-focus-card solar"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon><span>Production · aujourd’hui</span></span><strong id="sv-focus-solar-day">—</strong><small>Compteur Shelly solaire, périmètre à confirmer</small></article>
            <article class="sv-focus-card teal"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-power-variant" aria-hidden="true"></ha-icon><span>iSyPower · aujourd’hui</span></span><strong id="sv-focus-isy-day">—</strong><small id="sv-focus-isy-day-source">Capteur de production journalière Home Assistant</small></article>
            <article class="sv-focus-card solar"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-panel-large" aria-hidden="true"></ha-icon><span>Production Deye · 2026</span></span><strong id="sv-focus-deye-year">—</strong><small id="sv-focus-deye-coverage">Historique mensuel Deye</small></article>
            <article class="sv-focus-card teal"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-power-variant" aria-hidden="true"></ha-icon><span>Production iSyPower · 2026</span></span><strong id="sv-focus-isy-year">—</strong><small>26,64 kWh déclarés · non synchronisés</small></article>
          </div>
          <section class="sv-focus-panel">
            <h3>Production Deye par mois · 2026</h3>
            <div class="sv-focus-bars" id="sv-focus-production-chart" role="img" aria-label="Production Deye 2026 par mois"></div>
            <p class="sv-focus-note" id="sv-focus-production-note">Chargement de l'historique Deye…</p>
          </section>
          <p class="sv-focus-note">SolarMan et Deye correspondent à la même production : ils ne sont pas additionnés. iSyPower reste distinct tant que les périmètres électriques ne sont pas confirmés.</p>
          <button class="sv-focus-button" type="button" id="sv-focus-production-details">Voir les détails jour / mois / année</button>
        </section>
        <section id="consumption-section" class="sv-focus-page" hidden>
          <div class="sv-focus-head"><h2><ha-icon icon="mdi:meter-electric" aria-hidden="true"></ha-icon> Consommation</h2><p>Achats EDF, injection réseau et usages de la maison</p></div>
          <div class="sv-focus-grid">
            <article class="sv-focus-card blue"><span class="sv-kpi-label"><ha-icon icon="mdi:meter-electric" aria-hidden="true"></ha-icon><span>Consommation réseau · aujourd’hui</span></span><strong id="sv-focus-consumption-day">—</strong><small>Électricité achetée à EDF uniquement</small></article>
            <article class="sv-focus-card blue"><span class="sv-kpi-label"><ha-icon icon="mdi:meter-electric-outline" aria-hidden="true"></ha-icon><span>Consommation réseau · 2026</span></span><strong id="sv-focus-consumption-year">—</strong><small id="sv-focus-consumption-coverage">Journées EDF documentées seulement</small></article>
            <article class="sv-focus-card teal"><span class="sv-kpi-label"><ha-icon icon="mdi:transmission-tower-export" aria-hidden="true"></ha-icon><span>Injection réseau · aujourd’hui</span></span><strong id="sv-focus-injection-day">—</strong><small>Électricité renvoyée vers Enedis</small></article>
          </div>
          <section class="sv-focus-panel">
            <h3>Consommation réseau EDF par mois · 2026</h3>
            <div class="sv-focus-bars" id="sv-focus-consumption-chart" role="img" aria-label="Consommation réseau EDF 2026 par mois"></div>
            <p class="sv-focus-note" id="sv-focus-consumption-note">Chargement de l'historique EDF…</p>
          </section>
          <p class="sv-focus-note">La consommation totale de la maison n'est pas déduite des seuls achats EDF : les panneaux et batteries peuvent alimenter la maison sans achat réseau.</p>
          <div class="sv-focus-actions">
            <button class="sv-focus-button" type="button" id="sv-focus-consumption-details">Voir les relevés EDF</button>
            <button class="sv-focus-button" type="button" id="sv-focus-car">Peugeot e-208</button>
            <button class="sv-focus-button" type="button" id="sv-focus-appliances">Appareils</button>
          </div>
        </section>
        <section id="next65" class="sv-daily-chart-panel" hidden>
          <input type="date" id="date65" aria-label="Jour du bilan">
          <button type="button" class="nx-button" id="today65">Aujourd’hui</button>
          <button type="button" class="nx-button" id="refresh65">Actualiser les données</button>
          <div id="body65"></div>
        </section>
        <section id="daily-section" hidden>
          <div class="sv-daily-shell sv-future-energy">
            <div class="sv-future-hero" aria-hidden="true">
              <span class="sv-future-logo">S O L V Y A <em>H O M E</em></span>
              <span class="sv-future-horizon"></span>
              <span class="sv-future-orbit"></span>
              <span class="sv-future-house">⌂</span>
            </div>
            <div class="sv-daily-heading">
              <div><h2 id="sv-energy-view-title">📅 Bilan énergétique · 2026</h2>
                <p>Journée civile de 00 h 00 inclus à 00 h 00 le lendemain exclu · fuseau Europe/Paris.</p></div>
              <label>Choisir une journée
                <input id="sv-daily-date" type="date" min="2026-01-01" max="2026-12-31" value="2026-12-12"/>
                <button class="nx-button" type="button" id="sv-daily-today">Aujourd'hui</button>
              </label>
            </div>
            <div class="sv-daily-grid" data-energy-period="day">
              <article class="sv-daily-card edf"><span class="sv-kpi-label"><ha-icon icon="mdi:meter-electric" aria-hidden="true"></ha-icon><span>Consommation réseau EDF</span></span><strong id="sv-day-edf">—</strong><small id="sv-day-edf-source">Relevé journalier EDF</small></article>
              <article class="sv-daily-card solar"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-panel-large" aria-hidden="true"></ha-icon><span id="sv-day-deye-label">Production Deye</span></span><strong id="sv-day-deye">—</strong><small id="sv-day-deye-source">Historique journalier à importer</small></article>
              <article class="sv-daily-card isypower"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-power-variant" aria-hidden="true"></ha-icon><span>Production iSyPower</span></span><strong id="sv-day-isy">—</strong><small id="sv-day-isy-source">Historique journalier à importer</small></article>
              <article class="sv-daily-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:currency-eur" aria-hidden="true"></ha-icon><span>Coût énergie Tempo</span></span><strong id="sv-day-cost">—</strong><small id="sv-day-cost-source">Tarifs historiques ou coût réel requis</small></article>
            </div>
            <div class="sv-daily-grid" data-energy-period="day" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">
              <article class="sv-daily-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:calendar-clock" aria-hidden="true"></ha-icon><span>Abonnement du jour</span></span><strong id="sv-day-subscription">—</strong><small>19,70 € / nombre de jours du mois</small></article>
              <article class="sv-daily-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:cash-check" aria-hidden="true"></ha-icon><span>Coût total du jour</span></span><strong id="sv-day-all-in">—</strong><small id="sv-day-all-in-note">Calcul soumis aux données énergie</small></article>
            </div>
            <p class="sv-daily-note" data-energy-period="day" id="sv-day-status">Choisis une date pour afficher les mesures disponibles.</p>
            <section class="sv-local-compare" data-energy-period="day" aria-label="Comparaison locale Linky et compteurs Tempo">
              <div class="sv-local-compare-head"><h3>Contrôle local · Linky / Shelly Tempo</h3>
                <span id="sv-local-compare-status">Comparaison en attente de relevés…</span></div>
              <div class="sv-local-compare-cards">
                <article><span>Relevé de référence importé</span><strong id="sv-local-ref">—</strong><small id="sv-local-ref-source">Source du fichier CSV</small></article>
                <article><span>Archive des compteurs Tempo</span><strong id="sv-local-archive">—</strong><small id="sv-local-archive-source">Six tarifs et éventuels kWh non classés</small></article>
                <article><span>Écart Shelly − référence</span><strong id="sv-local-delta">—</strong><small id="sv-local-delta-source">Comparaison uniquement si deux journées complètes disponibles</small></article>
              </div>
              <p id="sv-local-compare-note" class="sv-local-compare-note">Le calcul ne reconstitue pas les données manquantes.</p>
            </section>
            <section class="sv-daily-chart-panel" data-energy-period="month" aria-label="Résumé énergétique du mois">
              <div class="sv-daily-heading"><div><h3>📊 Résumé du mois · EDF, solaire et dépenses</h3>
                <p id="sv-month-summary-title">Relevés disponibles et abonnement fixe, sans remplacer les jours absents par zéro.</p></div></div>
              <div class="sv-daily-grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">
                <article class="sv-daily-card edf"><span class="sv-kpi-label"><ha-icon icon="mdi:meter-electric" aria-hidden="true"></ha-icon><span>Consommation réseau · mois</span></span><strong id="sv-month-edf">—</strong><small id="sv-month-edf-days">—</small></article>
                <article class="sv-daily-card solar"><span class="sv-kpi-label"><ha-icon icon="mdi:solar-panel-large" aria-hidden="true"></ha-icon><span>Production Deye · mois</span></span><strong id="sv-month-deye">—</strong><small id="sv-month-deye-days">—</small></article>
                <article class="sv-daily-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:currency-eur" aria-hidden="true"></ha-icon><span>Coût Tempo · mois</span></span><strong id="sv-month-energy-cost">—</strong><small id="sv-month-cost-days">—</small></article>
                <article class="sv-daily-card edf"><span class="sv-kpi-label"><ha-icon icon="mdi:meter-electric-outline" aria-hidden="true"></ha-icon><span>Consommation sans coût connu</span></span><strong id="sv-month-unpriced-kwh">—</strong><small id="sv-month-unpriced-days">Journées mesurées dont le tarif n'est pas archivé</small></article>
                <article class="sv-daily-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:calendar-clock" aria-hidden="true"></ha-icon><span>Abonnement · mois écoulé</span></span><strong id="sv-month-subscription">—</strong><small id="sv-month-subscription-days">19,70 € / nombre de jours du mois</small></article>
              </div>
              <p class="sv-daily-note" id="sv-cost-import-status">Historique des coûts Tempo externes : chargement…</p>
              <div class="sv-daily-grid" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr));margin-top:10px">
                <article class="sv-daily-card cost"><span class="sv-kpi-label"><ha-icon icon="mdi:cash-check" aria-hidden="true"></ha-icon><span>Coût total · mois</span></span><strong id="sv-month-total">—</strong><small id="sv-month-total-note">Total partiel lorsque des jours sont absents</small></article>
              </div>
            </section>
            <details class="sv-fold" data-energy-period="day month" id="sv-tempo-breakdown">
              <summary>⚡ Détail du coût EDF Tempo · bleu, blanc, rouge, HC/HP</summary>
              <p class="sv-daily-note" id="sv-tempo-source">Les index tarifaires du jour sont nécessaires.</p>
              <p class="sv-daily-note" id="sv-tempo-archive-status">Archive permanente Tempo : vérification…</p>
              <div id="sv-tempo-lines" class="sv-tempo-lines"></div>
              <p class="sv-daily-note">Les six tarifs Tempo calculent l'énergie seule. L'abonnement de 19,70 €/mois est ajouté séparément au total journalier et au résumé mensuel. Tempo change de couleur à 6 h ; les index tarifaires par couleur évitent les erreurs sur la tranche 00 h–06 h.</p>
            </details>
            <section class="sv-daily-chart-panel" data-energy-period="day month" aria-label="Achats EDF et coûts Tempo par jour">
              <div class="sv-daily-heading">
                <div><h3>⚡ Achats EDF et coût Tempo · jour par jour</h3>
                  <p>Achats réseau en bleu ; coût TTC ventilé par Tempo et abonnement journalier. Les coûts manquants restent inconnus.</p></div>
                <span class="sv-daily-note" id="sv-edf-chart-caption">Chargement des relevés…</span>
              </div>
              <div class="sv-finance-legend sv-tempo-legend" aria-label="Légende du graphique">
                <span style="--legend:#60a5fa">Achats EDF (kWh)</span>
                <span style="--legend:#b7d4e5">Bleu HC</span><span style="--legend:#148dc8">Bleu HP</span>
                <span style="--legend:#f4b4bb">Blanc HC</span><span style="--legend:#d45a6a">Blanc HP</span>
                <span style="--legend:#f59e0b">Rouge HC</span><span style="--legend:#ec4636">Rouge HP</span>
                <span style="--legend:#223e54">Abonnement</span>
                <span style="--legend:#a78bfa">Coût importé non ventilé</span>
              </div>
              <div id="sv-edf-chart" class="sv-finance-chart" aria-label="Achats EDF et coût Tempo quotidiens pour le mois sélectionné"></div>
              <p class="sv-daily-note" id="sv-edf-chart-notice">Les barres grises d'abonnement ne supposent aucune consommation. Les autres couleurs exigent les index Tempo du jour.</p>
              <p class="sv-daily-note" id="sv-temp-graph-note">Température extérieure historique : non disponible dans les exports ; le relevé instantané reste sur Maison · Nexus.</p>
            </section>
            <section class="sv-daily-chart-panel" data-energy-period="day month">
              <div class="sv-daily-heading">
                <div><h3>☀ Production Deye jour par jour</h3><p>Chaque barre représente les kWh du jour, de minuit à minuit (date SolarMan).</p></div>
                <span class="sv-daily-note" id="sv-day-chart-caption">Chargement du relevé quotidien…</span>
              </div>
              <div id="sv-day-chart" class="sv-day-chart" aria-label="Production Deye quotidienne pour le mois sélectionné"></div>
            </section>
            <section class="sv-daily-chart-panel" data-energy-period="year">
              <div class="sv-daily-heading"><div><h3>☀ Production solaire · bilan 2026</h3><p id="sv-annual-note">Chargement des relevés Deye…</p></div>
              <button type="button" id="sv-daily-refresh">Actualiser les données</button></div>
              <div id="sv-reference67" class="sv-annual-reference" hidden aria-label="Référence annuelle déclarée">
                <div><span>2026 · Deye / SolarMan</span><strong>≈ 4 500 kWh</strong></div>
                <div class="sv-reference-track"><span></span></div>
                <small>Barre de référence annuelle déclarée, pas de répartition mensuelle mesurée</small>
              </div>
              <div id="sv-annual-chart" class="sv-annual-chart" aria-label="Production solaire mensuelle 2026"></div>
              <p class="sv-daily-note" id="sv-monthly-source"></p>
            </section>
            <section id="sv-archive48" class="sv-daily-chart-panel" data-energy-period="day month year" aria-label="Couverture des flux archivés"></section>
            <section id="sv-balance26" class="sv-daily-chart-panel" data-energy-period="year" hidden aria-label="Coûts, économies et autonomie"></section>
            <section class="sv-daily-chart-panel" data-energy-period="year" aria-label="Historique EDF annuel 2026">
              <div class="sv-daily-heading"><div><h3>⚡ Consommation réseau · 2026</h3>
                <p id="sv-year-edf-coverage">Soutirage EDF documenté, sans reconstituer les journées manquantes.</p></div></div>
              <div id="sv-year-edf-chart" class="sv-annual-chart" aria-label="Achats réseau EDF mois par mois"></div>
              <p class="sv-daily-note">Seuls les relevés EDF présents dans le fichier sont représentés ; ce n'est pas la consommation totale de la maison.</p>
            </section>
            <details id="sv-diag50" class="sv-fold">
              <summary>⚙ Diagnostics et méthodes de calcul</summary>
              <div data-slot="gaps"></div><div data-slot="review"></div><div data-slot="sources"></div>
            <details class="sv-fold">
              <summary>Sources des données et coût de l'électricité</summary>
              <p class="sv-daily-note">EDF : /config/www/solvya/edf_2026_quotidien.csv. Production Deye : production_2026_quotidien.csv et production_2026_mensuelle.csv. Pour calculer les coûts Tempo, placer tempo_2026_repartition.csv dans le même dossier avec les six consommations (bleu HC/HP, blanc HC/HP, rouge HC/HP) de chaque journée civile, issues des index Tempo ou de la courbe Linky reclassée. Les cellules vides sont inconnues, pas des zéros. Les tarifs historiques EDF d'août 2025, février 2026 et août 2026 sont intégrés dans le calcul pour l'option Tempo. Vérifier les dates de validité sur le contrat. Un fichier séparé /config/www/solvya/tempo_2026_couts.csv peut fournir les coûts journaliers manquants de l'énergie SEULEMENT, sans abonnement, au format date;energie_eur;source, par exemple 2026-12-01;1,45;Hello Watt énergie seule. Ne jamais y copier un total incluant abonnement ou taxes fixes. Priorité : six index archivés/importés > six compteurs du jour > coût énergétique externe > ancienne colonne cout_eur de production. Une donnée importée reste non vérifiée sans rapprochement des index EDF.</p>
              <p class="sv-daily-note">Les 4,5 MWh Deye et 26,64 kWh iSyPower sont les valeurs déclarées pour 2026, pas un détail journalier. Les statistiques Home Assistant anormales ne sont pas utilisées ici.</p>
            </details>
            </details>
          </div>
        </section>
        <section id="vehicle-section" hidden>
          <div class="nx-panel" style="margin-top:16px"><h2>🚙 Peugeot e-208 · recharge électrique</h2>
            <p class="note">Informations mesurées depuis Home Assistant · commandes de la borne et automatisations HEMS inchangées.</p>
            <div class="nx-photo-ev" role="img" aria-label="Peugeot e-208 dernière version et borne de recharge"></div>
            <details class="sv-fold">
              <summary>Informations sur le compteur et la connexion de la borne</summary>
            <div class="nx-panel" style="border-color:#f59e0b80;margin-top:12px">
              <strong>⏸ Suivi du compteur Shelly : en attente d'installation</strong>
              <p class="note">La préparation est en lecture seule : aucune commande n'est envoyée à la borne. La recharge réelle peut toujours être pilotée indépendamment par tes automatisations existantes.</p>
              <p class="note" data-nexus="ev-meter-status">Compteur dédié non configuré.</p>
            </div>
            </details>
            <div class="nx-vehicle-layout">
              <article class="nx-panel"><small>Puissance de la borne</small><div class="nx-readout" data-nexus="ev-power">—</div><p data-nexus="ev-status">—</p><p class="note" data-nexus="ev-meter-source">—</p></article>
              <article class="nx-panel"><small>Énergie de recharge aujourd'hui</small><div class="nx-readout" data-nexus="ev-day">—</div><p>Compteur journalier Home Assistant.</p></article>
              <article class="nx-panel"><small>État de charge de la e-208</small><div class="nx-readout" data-nexus="ev-soc">—</div><p>Affiché uniquement si un véritable capteur SOC du véhicule est configuré.</p></article>
            </div>
            <div class="nx-recharge-grid" aria-label="Suivi de la recharge Peugeot">
              <div class="nx-recharge-card"><span>Recharge aujourd'hui</span><strong data-nexus="ev-day">—</strong></div>
              <div class="nx-recharge-card"><span>Recharge ce mois-ci</span><strong id="nx-ev-month">—</strong></div>
              <div class="nx-recharge-card"><span>Coût indicatif · tarif en cours</span><strong id="nx-ev-cost">—</strong></div>
            </div>
            <details class="sv-fold">
              <summary>Historique de recharge · dernières 24 heures</summary>
            <section class="nx-panel" style="margin-top:14px">
              <div class="nx-ev-chart-heading"><h3>Puissance de recharge · dernières 24 h</h3><button type="button" class="nx-button" id="nx-refresh-ev">Actualiser les courbes</button></div>
              <p id="nx-ev-chart-note" class="nx-muted">Historique mesuré par Home Assistant, sans simulation.</p>
              <svg id="nx-ev-chart" viewBox="0 0 760 220" role="img" aria-label="Historique de puissance de la borne électrique sur 24 heures"></svg>
            </section>
            </details>
            <details class="sv-fold">
              <summary>Méthode de calcul et configuration</summary>
              <p class="note">Coût indicatif : consommation du jour × tarif TTC Tempo actuellement en vigueur. Ce n'est pas le coût réel de chaque session lorsque les tarifs changent. Le compteur dédié Shelly demeure en attente ; les mesures Tuya restent prioritaires en l'absence de Shelly configuré.</p>
              <p class="note">Photo Peugeot e-208 validée : déposer solvya-e208-recharge.webp dans /config/www/. Si le SOC est indisponible : Paramètres → Appareils et services → Solvya Home → Configurer → ev_soc. Aucune valeur estimée n'est affichée comme mesure.</p>
            </details>
          </div>
        </section>
        <div id="home-section" hidden>
        <div class="hero">
          <div class="controls">
            <strong>Maison · glisser pour tourner en 3D</strong>
            <button id="left">↶</button>
            <input id="angle" aria-label="Angle de la maison" type="range" min="0" max="360" value="35">
            <button id="right">↷</button>
            <button id="night">Jour / nuit</button>
          </div>
          <p id="photo-warning" class="photo-warning" hidden>La photo ne peut pas être chargée par le panneau. Vérifiez /local/solvya-v06-scene.jpg et actualisez.</p>
          <div class="scene-wrap has-photo" id="scene-wrap">
          <img class="scene-photo" id="solvya-photo" src="/local/solvya-v06-scene.jpg?v=062" alt="Maison contemporaine avec panneaux solaires, garage, véhicule électrique et stockage Zendure" decoding="async">
          <svg viewBox="0 0 640 390" role="img" aria-label="Visualisation vectorielle de secours de la maison">
            <g id="mesh"></g><g id="flows" fill="none" stroke-width="3"></g><g id="labels" fill="white" font-size="13"></g>
          </svg>
          <div class="scene-overlay" aria-label="Indicateurs énergétiques en direct">
            <svg class="scene-flow" viewBox="0 0 1000 562" preserveAspectRatio="none" aria-hidden="true">
              <path id="photo-flow-solar" d="M 560 155 Q 520 230 600 305" stroke="#facc15"/>
              <path id="photo-flow-battery" d="M 195 280 Q 375 230 560 305" stroke="#34d399"/>
              <path id="photo-flow-grid" d="M 930 100 Q 825 200 650 320" stroke="#60a5fa"/>
              <path id="photo-flow-ev" d="M 630 315 Q 800 340 880 425" stroke="#22d3ee"/>
            </svg>
            <div class="scene-tag tag-solar"><span>☀ Production solaire</span><strong data-scene="solar">—</strong></div>
            <div class="scene-tag tag-grid"><span>⚡ Solde Enedis</span><strong data-scene="grid">—</strong></div>
            <div class="scene-tag tag-battery"><span>▣ Stockage Zendure</span><strong data-scene="battery">—</strong><small id="scene-charge" style="display:block;color:#a7f3d0;margin-top:3px"></small></div>
            <div class="scene-tag tag-house"><span>⌂ Conso estimée</span><strong data-scene="house">—</strong></div>
            <div class="scene-tag tag-ev"><span>↯ Peugeot e-208</span><strong data-scene="ev">—</strong></div>
            <div class="scene-caption">Illustration de référence • mesures provenant de Home Assistant</div>
          </div>
          </div>
          <div class="controls">
            <small>Vue 3D · batterie positive en décharge. Animation réseau après confirmation du sens.</small>
            <button type="button" id="confirm24">Confirmer le sens réseau affiché</button>
            <label><input id="gridSign" type="checkbox"> Réseau positif = injection</label>
            <label><input id="batSign" type="checkbox"> Batterie positive = charge</label>
          </div>
          <p class="note">Lecture seule : aucune commande envoyée aux appareils. Le Shelly TBG mesure le solde Enedis. La consommation maison, lorsqu’affichée avec ≈, est une estimation de bilan à confirmer (sens des flux, absence de double comptage solaire/Zendure). Les flèches non vérifiées restent masquées. La photo ne tourne pas.</p>
        </div>
        <div class="tiles dashboard-highlights"></div>
        <section class="nx-pv3-home"><span>☀ Production solaire totale instantanée</span><strong data-solar-combined>—</strong><small data-solar-breakdown>Mesures Shelly + iSyPower PV3</small><small>iSyPower · 1 panneau 500 Wc : <b data-isypower-pv3>—</b></small></section>
        <section class="tile charging-panel"><h3 style="margin:0 0 7px">🔋 Batteries Zendure</h3><div id="charging-status" style="font-size:21px;font-weight:700">—</div><p id="tempo-status" class="note"></p><p id="charging-detail" class="note"></p><details><summary>Détail des cinq contrôleurs</summary><div id="charging-by-device"></div></details></section>
        <details class="tile" style="margin-top:12px"><summary style="cursor:pointer">Détails techniques · bilan énergétique</summary><p id="house-balance" class="note" style="line-height:1.55"></p></details>
        <div class="v7-sections"><section class="tile"><div class="controls"><strong>Historique énergétique</strong><select id="period" aria-label="Période de graphique"><option value="day">24 h</option><option value="week">7 jours</option><option value="month">30 jours</option><option value="year">12 mois</option></select><select id="graph-scale" aria-label="Échelle graphique"><option value="full">Échelle complète</option><option value="centered">Échelle centrée 2–98 %</option></select><a style="color:#10b981" href="/config/integrations/integration/solvya_home">⚙ Modifier les capteurs</a></div><svg id="historygraph" style="width:100%;height:auto;max-height:210px;color:var(--primary-text-color)" viewBox="0 0 655 200"></svg><p class="note" id="historynotice"></p><button id="refresh-history" type="button">↻ Actualiser l’historique</button></section>
        <section class="tile">
          <h3 style="margin:0 0 8px">▣ Contrôleurs Zendure</h3>
          <p class="note">Mesures des cinq appareils, sans compter deux fois les batteries individuelles.</p>
          <p id="coverage-note" class="note" aria-live="polite"></p>
          <div id="quick-controllers"></div>
        </section></div>
        <details class="sv-fold">
          <summary>Diagnostics des capteurs et des flux · avancé</summary>
        <section class="tile sensor-diagnostics" style="margin-top:16px"><div class="controls"><strong>Diagnostic des capteurs</strong><a style="color:#10b981" href="/config/integrations/integration/solvya_home">⚙ Configurer Solvya</a></div>
        <div class="v7-diagnostic" id="diagnostics"></div>
        <h3 style="margin:15px 0 8px">Diagnostic des flux · lecture seule</h3>
        <div id="flux-diagnostic" class="storage-summary"></div></section>
        </details>
        <p class="note data-disclaimer">Les données proviennent directement de vos capteurs Home Assistant. « — » signifie donnée absente.</p>
        </div>
        <section id="heating-section" class="sv-focus-page sv-heating-page" hidden>
          <div class="sv-focus-head">
            <h2><ha-icon icon="mdi:radiator" aria-hidden="true"></ha-icon> Chauffage & confort</h2>
            <p>Chaudière Ariston · capteurs Home Assistant · lecture seule, sans commande</p>
          </div>
          <div class="sv-heating-status" id="sv-heating-status" role="status">Lecture des capteurs Ariston…</div>
          <div class="sv-focus-grid sv-heating-grid" id="sv-heating-grid" aria-label="Températures et consignes de chauffage"></div>
          <div class="sv-heating-gap" id="sv-heating-gap" role="status">Écart à la consigne : —</div>
          <div class="sv-heating-info" id="sv-heating-info" aria-label="États de la chaudière"></div>
          <section class="sv-heating-chart-panel" aria-label="Historique des températures Ariston">
            <div class="sv-heating-chart-head"><h3>Historique des températures</h3>
              <div class="sv-heating-controls">
                <label for="sv-heating-period">Période</label>
                <select id="sv-heating-period" aria-label="Période du graphique">
                  <option value="24">24 heures</option>
                  <option value="168">7 jours</option>
                </select>
                <button type="button" class="sv-focus-button" id="sv-heating-refresh">Actualiser le graphique</button>
              </div></div>
            <p class="sv-focus-note" id="sv-heating-chart-status" role="status">Historique non chargé.</p>
            <div class="sv-heating-legend"><span>● Intérieur</span><span>● Extérieur</span><span>┄ Consigne actuelle</span><span class="sv-heating-held-key">┄ Palier = dernière mesure connue, durée limitée</span></div>
            <svg id="sv-heating-chart" viewBox="0 0 760 210" role="img" aria-label="Historique Ariston sur 24 heures ou 7 jours avec relevés ponctuels et consigne actuelle comme repère"></svg>
          </section>
          <section class="sv-gas-panel" aria-labelledby="sv-gas-heading">
            <div class="sv-gas-head"><h3 id="sv-gas-heading"><ha-icon icon="mdi:fire" aria-hidden="true"></ha-icon> Gazpar · consommation et coût</h3>
              <span class="sv-gas-readonly">GRDF · relevés différés · lecture seule</span></div>
            <div class="sv-gas-controls">
              <label for="sv-gas-period">Période</label>
              <select id="sv-gas-period" aria-label="Période du bilan gaz"></select>
            </div>
            <div class="sv-gas-kpis" id="sv-gas-kpis" role="status"><p>Chargement des données Gazpar…</p></div>
            <div class="sv-gas-chart-box">
              <div class="sv-gas-chart-legend"><span>■ Consommation gaz (kWh)</span><span>● Température GRDF (°C)</span></div>
              <svg id="sv-gas-chart" viewBox="0 0 760 244" role="img" aria-label="Consommation du gaz et températures mesurées GRDF"></svg>
              <p class="sv-focus-note" id="sv-gas-chart-note"></p>
            </div>
            <section class="sv-gas-annual-costs" id="sv-gas-annual-costs" hidden>
              <h4>Coûts mensuels estimés · Gazpar</h4>
              <p class="sv-focus-note">Orange : consommation au tarif EDF de référence. Brun : abonnement calculé selon les jours couverts. Les mois sans données restent vides.</p>
              <svg id="sv-gas-cost-chart" viewBox="0 0 760 228" role="img" aria-label="Graphique des dépenses mensuelles estimées de gaz et abonnement"></svg>
              <details class="sv-fold sv-gas-year-compare">
                <summary>Comparer 2025 et 2026</summary>
                <div id="sv-gas-year-comparison"></div>
              </details>
            </section>
            <details class="sv-fold sv-gas-cost-details">
              <summary>Voir le détail du tarif EDF et du calcul des coûts</summary>
              <div class="sv-gas-tariff" id="sv-gas-tariff" role="status"></div>
              <p class="sv-focus-note" id="sv-gas-notice">Coût indicatif, calculé sur les seules périodes couvertes.</p>
            </details>
            <details class="sv-fold sv-gas-details">
              <summary>Voir les relevés détaillés</summary>
              <div id="sv-gas-daily" class="sv-gas-daily"></div>
            </details>
          </section>
          <details class="sv-fold sv-heating-details">
            <summary>Détails techniques des entités Ariston</summary>
            <div class="sv-heating-entities" id="sv-heating-entities"></div>
          </details>
          <p class="sv-focus-note">Aucune commande de chauffage ou d'eau chaude n'est envoyée. Le gaz provient de Gazpar/GRDF, distinct des capteurs Ariston. Le graphique thermique provient des historiques Recorder disponibles. « — » signifie donnée non disponible.</p>
        </section>
        <section id="night-section" hidden>
          <div class="head62"><h2>Recharges nocturnes · Zendure</h2>
            <input id="night62-date" aria-label="Date après minuit" type="date">
            <button type="button" id="night62-today">Aujourd’hui</button>
          </div>
          <p>De 00 h à 06 h, heure de Paris · batteries uniquement. Lecture automatique toutes les 15 minutes pendant la nuit.</p>
          <small id="night62-status" role="status"></small>
          <div id="night62-body"></div>
        </section>
        <section id="storage-section" hidden>
          <div class="tile" style="margin-top:16px">
            <div id="battery24" class="box24"></div>
            <div id="sv61" style="min-width:0;max-width:1440px;margin:auto"></div>
            <p class="note">Les couleurs des jauges indiquent le niveau de charge. L’écart compare les quatre modules du SolarFlow AC+ et ne mesure pas l’équilibrage des cellules.</p>
            <details class="sv-fold"><summary>Capacités, disponibilité et diagnostic Zendure</summary>
              <div class="storage-summary"></div>
            </details>
            <details class="sv-fold">
              <summary>Contrôleurs Zendure · détail des appareils</summary>
              <div class="storage-controllers"></div>
            </details>
            <details class="sv-fold">
              <summary>Batteries individuelles · mesures détaillées</summary>
              <p class="note">Les quatre identifiants du SolarFlow AC+ et le 00264 de H4 sont regroupés. Les autres batteries restent à associer aux Hyper.</p>
              <div class="storage-packs"></div>
            </details>
          </div>
        </section>
        <section id="insights-section" hidden>
          <div class="insights-shell">
            <div class="insights-overview" id="insights-overview" aria-label="Résumé énergétique"></div>
            <div class="insights-title"><div><h2>⚡ Intelligence énergie</h2><p>Vue synthétique · informations mesurées et estimations identifiées.</p></div><span class="read-only-pill">Premium · V${SolvyaHomePanel.VERSION}</span></div>
            <div class="box24" id="days24"></div>
            <section id="plan52" aria-label="Optimisation Zendure et Tempo">
              <div class="output52"></div>
              <details><summary>Hypothèses et simulation personnalisée</summary>
              <form><label>Rouges restants après annonce<input name="count56" type="number" step="1" min="0" max="22" placeholder="Capteur ou saisie"></label><label>Abonnement (kVA)<input type="number" step="any" min="0.1" max="500" name="contract55" value="9" placeholder=""></label>
<label>Autres usages HC hors VE et Zendure (kVA)<input type="number" step="any" min="0" max="500" name="house55" value="1" placeholder=""></label>
<label>Marge de puissance (kVA)<input type="number" step="any" min="0" max="500" name="buffer55" value="0.5" placeholder=""></label>
<label>e-208 nuit 1 (kW)<input type="number" step="any" min="0" max="500" name="ev55a" value="" placeholder="Mesure ou 0"></label>
<label>e-208 nuit 2 (kW)<input type="number" step="any" min="0" max="500" name="ev55b" value="" placeholder="0"></label>
<label>e-208 nuit 3 (kW)<input type="number" step="any" min="0" max="500" name="ev55c" value="" placeholder="0"></label>
<label>Solaire J+2 (kWh)<input type="number" step="any" min="0" max="500" name="solar551" value="" placeholder="Automatique"></label>
<label>Solaire J+3 (kWh)<input type="number" step="any" min="0" max="500" name="solar552" value="" placeholder="Automatique"></label>
<label>Cible mini rouge à 6 h (%)<input type="number" step="any" min="0" max="100" name="redMin" value="95"></label>
<label>Marge sur besoins rouges (%)<input type="number" step="any" min="0" max="100" name="margin" value="15"></label>
<label>Stock au début de la recharge (%)<input type="number" step="any" min="0" max="100" name="start" value="" placeholder="Facultatif"></label>
<label>Besoins maison en HP (kWh)<input type="number" step="any" min="0" max="500" name="load" value="" placeholder="Facultatif"></label>
<label>Production demain (kWh)<input type="number" step="any" min="0" max="500" name="pv" value="" placeholder="Facultatif"></label>
<label>Solaire utilisé en HP (%)<input type="number" step="any" min="0" max="100" name="share" value="" placeholder="Facultatif"></label>
<label>Cible habituelle à 6 h (%)<input type="number" step="any" min="0" max="100" name="normal" value="" placeholder="Facultatif"></label>
<label>Puissance disponible (kW)<input type="number" step="any" min="0" max="50" name="power" value="" placeholder="Facultatif"></label>
<label>Max. H1 (W réseau)<input type="number" step="any" min="0" max="50000" name="max540" placeholder="Non renseigné"></label>
<label>Max. H2 (W réseau)<input type="number" step="any" min="0" max="50000" name="max541" placeholder="Non renseigné"></label>
<label>Max. H3 (W réseau)<input type="number" step="any" min="0" max="50000" name="max542" placeholder="Non renseigné"></label>
<label>Max. H4 (W réseau)<input type="number" step="any" min="0" max="50000" name="max543" placeholder="Non renseigné"></label>
<label>Max. SF 2400 AC+ (W réseau)<input type="number" step="any" min="0" max="50000" name="max544" placeholder="Non renseigné"></label>
<label>Réserve commune minimale (%)<input type="number" step="any" min="0" max="99" name="reserve" value="10" placeholder="Facultatif"></label>
<label>Plafond (%)<input type="number" step="any" min="0" max="100" name="ceiling" value="95" placeholder="Facultatif"></label>
<label>Rendement charge<select name="charge"><option value="90">90 %</option><option value="95" selected>95 %</option><option value="100">100 %</option></select></label><label>Rendement décharge<select name="discharge"><option value="90">90 %</option><option value="95" selected>95 %</option><option value="100">100 %</option></select></label></form>
              <button type="button" class="reset52">Réinitialiser la simulation</button>
              <p>Jour rouge · la cible de sécurité est le maximum du minimum rouge et du besoin majoré, sous réserve du plafond et de la puissance. Mettre les deux réglages rouges à 0 pour privilégier la cible économique. Pour simuler 100 %, relever aussi le plafond si ton matériel le permet. Avant 22 h, le stock est projeté avec la décharge HP médiane répartie sur 16 heures, sans anticiper de nouvelle charge. Vérifier la mesure à 22 h.</p>
              <p>Les champs vides utilisent les mesures ou les médianes disponibles. Les saisies restent dans cette page. Au changement de date, vérifier à nouveau le stock, le solaire et la borne, dont les saisies sont effacées. Pour une recharge prévue, indiquer la puissance de la borne même si elle est actuellement à l’arrêt. La réserve de 10 %, le plafond de 95 % et les rendements de 95 % sont des hypothèses modifiables. Utilise tes limites réelles. Indique la puissance moyenne disponible après les autres usages.</p>
              <p>À partir de trois jours exploitables sur les quatorze derniers, les besoins HP sont estimés par les achats simulés sans batterie et le solaire direct. La part solaire correspond à la médiane des ratios entre solaire direct en HP et production de la journée. Les jours retenus couvrent au moins 95 % de la plage concernée.</p>
              <p>La référence habituelle reprend la médiane des charges réseau en HC par journée civile, avec et sans la part incertaine, limitée à la place disponible. Après 22 h, indique ta cible habituelle pour comparer la fin de nuit. La simulation suppose un stock conservé pendant la nuit hors recharge. La cible économique minimise les dépenses du cycle modélisé en privilégiant la charge minimale utile, sans modéliser les pointes horaires, les contraintes de chaque batterie ni les variations de production en journée.</p>
              </details>
            </section>
            <section class="sv-six-advice"><h3>Conseils du moment · lecture seule</h3><div id="sv-six-advice-content"></div>
              <small>Conseils indicatifs · aucune commande envoyée aux appareils.</small></section>
            <div id="insights-grid">
              <div class="insights-hero-grid">
                <section class="insight-category insight-tempo" aria-labelledby="insights-tempo-title">
                  <h3 id="insights-tempo-title"><ha-icon icon="mdi:currency-eur"></ha-icon> Tempo & tarifs</h3>
                  <p class="insight-intro">Couleur du jour, prévision et tarifs associés.</p>
                  <div class="insight-category-grid" data-insights-group="tempo"></div>
                </section>
                <section class="insight-category insight-storage" aria-labelledby="insights-storage-title">
                  <h3 id="insights-storage-title"><ha-icon icon="mdi:battery-high"></ha-icon> Stockage & batteries</h3>
                  <p class="insight-intro">État du stockage, réserve conseillée et contrôleurs Zendure.</p>
                  <div class="insight-storage-content">
                    <div class="insight-gauge-area">
                      <div class="insight-gauge" role="img" aria-label="Niveau global des 14 batteries" id="insight-soc-gauge">
                        <div class="insight-gauge-middle">
                          <span>SOC global</span><strong id="insight-gauge-value">—</strong><small id="insight-gauge-count">— batteries</small>
                        </div>
                      </div>
                      <p id="insight-gauge-energy" class="insight-gauge-energy">Énergie nominale : —</p>
                    </div>
                    <div class="insight-storage-details">
                      <div class="insight-storage-metrics" data-insights-group="storage"></div>
                      <div class="insight-controllers-box">
                        <h4>Contrôleurs Zendure · SOC</h4>
                        <div class="insight-controllers-row" id="insight-controller-soc"></div>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
              <details class="sv-fold">
                <summary>Analyses, maison, prévisions et surveillance</summary>
              <div class="insights-bottom-grid">
                <section class="insight-category insight-forecast" aria-labelledby="insights-forecast-title">
                  <h3 id="insights-forecast-title"><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon> Prévisions & conseils</h3>
                  <p class="insight-intro">Recharge, production et indications d'optimisation.</p>
                  <div class="insight-category-grid" data-insights-group="solar"></div>
                  <div class="insight-category-grid insight-analysis-grid" data-insights-group="analysis"></div>
                </section>
                <section class="insight-category insight-house" aria-labelledby="insights-house-title">
                  <h3 id="insights-house-title"><ha-icon icon="mdi:home-lightning-bolt-outline"></ha-icon> Maison & HEMS</h3>
                  <p class="insight-intro">Un aperçu de ton installation, sans modifier la scène originale.</p>
                  <div class="insight-house-image"><img src="/local/solvya-v06-scene.jpg?v=062" alt="Photo originale de la maison avec panneaux photovoltaïques, Zendure et voiture" loading="lazy"><div class="insight-photo-tag insight-tag-solar">☀ Solaire <strong data-insight-scene="solar">—</strong></div><div class="insight-photo-tag insight-tag-grid">⚡ Enedis <strong data-insight-scene="grid">—</strong></div><div class="insight-photo-tag insight-tag-battery">▣ Zendure <strong data-insight-scene="battery">—</strong></div><div class="insight-photo-tag insight-tag-ev">🚗 VE <strong data-insight-scene="ev">—</strong></div></div>
                  <p class="insight-house-caption">Photo d'origine conservée · Gestion HEMS inchangée</p>
                </section>
                <section class="insight-category insight-monitor" aria-labelledby="insights-monitor-title">
                  <h3 id="insights-monitor-title"><ha-icon icon="mdi:chart-line"></ha-icon> Surveillance des données</h3>
                  <p class="insight-intro">Disponibilité des capteurs et état des mesures.</p>
                  <div class="insight-category-grid" data-insights-group="monitor"></div>
                </section>
              </div>
              </details>
              <details class="sv-fold">
                <summary>Compteurs quotidiens · détail des mesures</summary>
              <section class="insight-category insight-meters" aria-labelledby="insights-meters-title">
                <h3 id="insights-meters-title"><ha-icon icon="mdi:counter"></ha-icon> Compteurs d'énergie · aujourd'hui</h3>
                <p class="insight-intro">Compteurs quotidiens issus de Home Assistant, sans prévision.</p>
                <div class="insight-category-grid" data-insights-group="meters"></div>
              </section>
              </details>
              <details class="sv-fold" id="sv-solar-section" open>
                <summary>Solaire · production, potentiel et gains vérifiés</summary>
                <section class="insight-category insight-finance insight-savings" aria-labelledby="insights-savings-title">
                  <h3 id="insights-savings-title"><ha-icon icon="mdi:solar-power"></ha-icon> Mon bilan solaire</h3>
                  <p class="insight-intro">L’essentiel en un coup d’œil. Valorisation = comparaison théorique, pas une économie sur la facture.</p>
                  <div class="insight-category-grid sv-solar-compact sv-solar-overview" data-insights-group="solar-overview"></div>
                  <div class="sv-solar-chart-card">
                    <div class="sv-solar-chart-header"><strong>Production Deye · valeur théorique par mois</strong><small>2026 · référence 0,1654 €/kWh · pas un gain vérifié</small></div>
                    <div class="sv-solar-chart" id="sv-solar-potential-chart" role="group" aria-label="Production Deye : sélectionnez un mois pour lire sa valeur"></div>
                    <p class="sv-solar-chart-selected" id="sv-solar-chart-selected" aria-live="polite">Touchez une barre pour voir la production et sa valorisation.</p>
                    <p class="sv-solar-chart-note" id="sv-solar-potential-note">Historique Deye en cours de chargement.</p>
                  </div>
                  <details class="sv-solar-more" id="sv-solar-more">
                    <summary>Voir les mesures et détails Zendure</summary>
                    <h4 class="sv-solar-head">Production et injection · détails</h4>
                    <div class="insight-category-grid sv-solar-compact" data-insights-group="solar-measured"></div>
                    <div class="sv-solar-balance-card">
                      <div class="sv-solar-balance-head"><strong>Écart production / injection · aujourd'hui</strong><small>kWh · indicateur seulement</small></div>
                      <div class="sv-solar-balance-rows" id="sv-solar-balance-bars"></div>
                      <p class="sv-solar-balance-note" id="sv-solar-balance-note">Mesures disponibles en cours de chargement.</p>
                    </div>
                    <h4 class="sv-solar-head">Zendure · état instantané</h4>
                    <div class="insight-category-grid sv-solar-compact" data-insights-group="solar-battery"></div>
                    <p class="sv-solar-balance-note">L'origine solaire ou EDF de l'énergie stockée n'est pas connue. Aucune décharge n'est ajoutée aux économies sans validation.</p>
                    <h4 class="sv-solar-head">Valorisation théorique · autres périodes</h4>
                    <div class="insight-category-grid sv-solar-compact" data-insights-group="solar-potential"></div>
                  </details>
                  <details class="sv-solar-verified" id="sv-solar-verified">
                    <summary>✓ Économies vérifiées <span id="sv-verified-summary">· données à vérifier</span></summary>
                    <p class="insight-intro" id="sv-savings-source" role="status">Mesures validées : chargement…</p>
                    <div class="insight-category-grid sv-solar-compact" data-insights-group="solar-verified"></div>
                  </details>
                </section>
              </details>
              <section class="insight-category insight-finance" aria-labelledby="insights-finance-title">
                <h3 id="insights-finance-title"><ha-icon icon="mdi:currency-eur"></ha-icon> Coûts & économies · Tempo</h3>
                <p class="insight-intro">Estimations TTC calculées avec tes tarifs Tempo et les kWh réellement mesurés. Pas de montant inventé ni de double comptage solaire/batteries.</p>
                <div class="insight-category-grid" data-insights-group="finance"></div>
              </section>
              <details class="insight-diagnostics sv-fold" id="insight-diagnostics">
                <summary><ha-icon icon="mdi:information-outline"></ha-icon> Détails techniques du stockage et des capteurs <ha-icon icon="mdi:chevron-down"></ha-icon></summary>
                <div class="insight-category-grid" data-insights-group="diagnostics"></div>
              </details>
            </div>
            <p class="insights-footnote">Capacités et énergie nominales DC indicatives, non équivalentes aux kWh AC utilisables. La source d’une recharge n’est pas identifiée par les seuls capteurs batterie. Aucune commande envoyée au HEMS.</p>
          </div>
        </section>
        <section id="appliances-section" hidden>
          <div class="tile" style="margin-top:16px">
            <h2>Appareils · suivi des consommations</h2>
            <p class="note">Lave-linge, sèche-linge et machine à café : puissance instantanée, index d'énergie et compteur journalier lorsqu'il existe. Lecture seule.</p>
            <div class="storage-summary appliance-grid"></div>
            <div class="sv-appliance-overview" id="sv-appliance-overview" role="status"><span>Chargement du bilan mensuel…</span></div>
            <p class="sv-appliance-cycles-intro" id="sv-appliance-cycle-note" role="status">Coûts des cycles : chargement des mesures Home Assistant.</p>
            <button type="button" class="sv-focus-button" id="sv-refresh-cycles">Actualiser les coûts des cycles</button>
            <section class="sv-cycle-history" aria-labelledby="sv-cycle-history-title">
              <div class="sv-cycle-history-head">
                <div><h3 id="sv-cycle-history-title">Historique des cycles · lavage et séchage</h3>
                <p>Consommation mesurée ou estimée par cycle, équivalent EDF Tempo et bilan mensuel.</p></div>
                <div class="sv-cycle-month-controls">
                  <label for="sv-cycle-month">Mois</label>
                  <input type="month" id="sv-cycle-month" min="2026-01"/>
                  <button type="button" id="sv-cycle-month-reload">Analyser le mois</button>
                </div>
              </div>
              <p class="sv-cycle-month-status" id="sv-cycle-month-status" role="status">En attente du chargement des historiques.</p>
              <div class="sv-cycle-month-totals" id="sv-cycle-month-totals"></div>
              <details class="sv-appliance-history-detail">
                <summary>Voir la comparaison des coûts et le détail des cycles</summary>
              <section class="sv-cycle-cost-compare" aria-label="Comparaison des coûts mensuels des cycles chiffrés">
                <h4>Comparaison des coûts · cycles chiffrés seulement</h4>
                <div id="sv-cycle-cost-bars" class="sv-cycle-cost-bars"></div>
                <p id="sv-cycle-cost-coverage" class="sv-cycle-month-legal"></p>
              </section>
              <details class="sv-cycle-list-fold"><summary>Voir la liste complète des cycles</summary><div class="sv-cycle-month-list" id="sv-cycle-month-list"></div></details>
              </details>
              <p class="sv-cycle-month-legal">Coûts indicatifs aux tarifs EDF Tempo, sans déduction de l'énergie solaire ou Zendure. Les cycles non détectables ou non chiffrables ne sont pas assimilés à zéro. L'historique dépend de la conservation des données Recorder.</p>
            </section>
            <details class="sv-fold">
              <summary>Courbes et historique des appareils · dernières 24 heures</summary>
            <section class="tile" style="margin-top:14px" aria-label="Historique de puissance des appareils">
              <div class="appliance-chart-head"><h3>Puissance des appareils · dernières 24 h</h3><button type="button" id="appliance-reload-history">Actualiser les courbes</button></div>
              <p class="appliance-chart-note" id="appliance-chart-status">Courbes issues de l'historique de Home Assistant, jamais simulées.</p>
              <div id="appliance-chart-legend" class="appliance-chart-legend"></div>
              <svg id="appliance-chart" class="appliance-chart" viewBox="0 0 760 240" role="img" aria-label="Courbes de puissance des prises électriques sur les dernières 24 heures"></svg>
              <details class="sv-appliance-graphs-fold"><summary>Voir les graphiques individuels des appareils</summary><div id="appliance-individual-grid" class="appliance-individual-grid" aria-label="Graphiques individuels des appareils"></div></details>
            </section>
            </details>
            <p class="note">L'index total en kWh n'est pas la consommation du jour. Un compteur journalier distinct est nécessaire pour les appareils qui n'en possèdent pas encore.</p>
          </div>
        </section>
      </main>`;
      const showSection=(section)=>{
        const canonical=["savings","nexus","production","consumption","daily","home","storage","night","vehicle","appliances","heating","insights"];
        if(!canonical.includes(section))section="nexus";
        this.section=section;
        root.querySelector("main").classList.toggle("simple63",section==="nexus");
        if(section==="nexus")this.render63();
        if(section==="savings"){this.readArchive48();this.render69(this.parisToday());}
        const category=section==="night"?"storage":section==="home"||section==="daily"||section==="savings"?"finances":
          section==="vehicle"||section==="appliances"||section==="heating"?"consumption":section;
        for(const name of canonical){
          root.getElementById(name+"-section").hidden=section!==name;
        }
        for(const name of ["nexus","production","consumption","storage","finances","insights"]){
          const button=root.getElementById("tab-"+name);
          button.classList.toggle("selected",name===category);
          button.setAttribute("aria-pressed",String(name===category));
        }
        root.getElementById("sv-storage-subnav").hidden=category!=="storage";
        for(const [id,target] of [["main","storage"],["night","night"]]){
          const btn=root.getElementById("sv-storage-"+id);
          btn.classList.toggle("selected",section===target);
          btn.setAttribute("aria-pressed",String(section===target));
        }
        const energySub=root.getElementById("sv-energy-subnav");
        const equipSub=root.getElementById("sv-equipment-subnav");
        energySub.hidden=category!=="finances";
        equipSub.hidden=category!=="consumption";
        for(const name of ["day","month","year","flows","savings"]){
          const button=root.getElementById("sv-energy-"+name);
          const active=category==="finances"&&(section==="home"?name==="flows":section==="savings"?name==="savings":this.energyView===name);
          button.classList.toggle("selected",active);
          button.setAttribute("aria-pressed",String(active));
        }
        for(const [name,target] of [["car","vehicle"],["appliances","appliances"],["heating","heating"]]){
          const button=root.getElementById("sv-equipment-"+name);
          button.classList.toggle("selected",section===target);
          button.setAttribute("aria-pressed",String(section===target));
        }
        if(section==="daily"){
          this.renderDaily2026();
          for(const node of root.querySelectorAll("[data-energy-period]")){
            node.hidden=!node.dataset.energyPeriod.split(" ").includes(this.energyView);
          }
        }
        this.render65();
      };
      const vehicleImage=root.querySelector(".nx-vehicle-image");
      if(vehicleImage){
        vehicleImage.addEventListener("error",()=>{vehicleImage.hidden=true;});
        vehicleImage.addEventListener("load",()=>{vehicleImage.hidden=false;});
        if(vehicleImage.complete&&vehicleImage.naturalWidth===0)vehicleImage.hidden=true;
      }
      const openDaily=(view="day")=>{
        this.energyView=view;
        showSection("daily");
        this.loadTempoArchive2026();
      };
      root.getElementById("tab-nexus").onclick=()=>showSection("nexus");
      root.getElementById("tab-production").onclick=()=>{showSection("production");this.renderGlobalCategories();};
      root.getElementById("tab-consumption").onclick=()=>{showSection("consumption");this.renderGlobalCategories();};
      root.getElementById("tempo73").onchange=()=>this.render73();
      root.getElementById("gain69").oninput=()=>{this.cache69=null;this.render69(this.parisToday());};
      root.getElementById("cycles69").onclick=()=>root.getElementById("sv-storage-night").click();
      root.getElementById("sv-storage-main").onclick=()=>root.getElementById("tab-storage").click();
      root.getElementById("sv-storage-night").onclick=()=>{showSection("night");this.render62();this.read62();};
      const pick62=value=>{
        this.date62=value&&value<=this.parisToday()&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value:null;
        this.render62();
      };
      root.getElementById("night62-date").onchange=e=>pick62(e.target.value);
      root.getElementById("night62-today").onclick=()=>{pick62(null);this.read62();};
      root.getElementById("night62-body").onclick=e=>{
        const item=e.target.closest?.("[data-date62]");
        if(item){pick62(item.dataset.date62);root.getElementById("night-section").scrollIntoView({block:"start"});}
      };
      root.getElementById("tab-storage").onclick=()=>{showSection("storage");this.renderStorage();};
      root.getElementById("tab-finances").onclick=()=>openDaily(this.energyView);
      root.getElementById("red53").onclick=()=>{
        root.getElementById("tab-insights").click();
        root.getElementById("plan52").scrollIntoView({block:"start"});
      };
      root.getElementById("tab-insights").onclick=()=>{showSection("insights");this.renderInsights();};
      for(const name of ["day","month","year"]){
        root.getElementById("sv-energy-"+name).onclick=()=>openDaily(name);
      }
      root.getElementById("sv-energy-savings").onclick=()=>showSection("savings");
      root.getElementById("open75").onclick=()=>{
        showSection("savings");
        root.getElementById("sv-energy-savings").focus({preventScroll:true});
        root.getElementById("sv-energy-subnav").scrollIntoView({block:"start"});
      };
      root.getElementById("sv-energy-flows").onclick=()=>showSection("home");
      root.getElementById("sv-focus-production-details").onclick=()=>openDaily("year");
      root.getElementById("sv-focus-consumption-details").onclick=()=>openDaily("year");
      root.getElementById("sv-focus-car").onclick=()=>{showSection("vehicle");this.loadEvHistory();};
      root.getElementById("sv-focus-appliances").onclick=()=>{showSection("appliances");this.renderAppliances();this.loadApplianceHistory();this.loadApplianceMonth();};
      for(const button of root.querySelectorAll("[data-curve]")){
        button.onclick=()=>{
          this.summaryCurveVisible[button.dataset.curve]=!this.summaryCurveVisible[button.dataset.curve];
          this.drawHistory();
          this.updateSummaryCurveButtons();
        };
      }
      root.getElementById("sv-compare-source").onchange=e=>{
        this.compareEnergySource=e.target.value;this.renderCompareEnergy();
      };
      root.getElementById("sv-summary-period").value=this.period||"day";
      root.getElementById("sv-summary-period").onchange=e=>{
        this.period=e.target.value;
        root.getElementById("period").value=this.period;
        this.loadHistory();
      };
      root.getElementById("sv-equipment-car").onclick=()=>{showSection("vehicle");this.loadEvHistory();};
      root.getElementById("sv-equipment-appliances").onclick=()=>{
        showSection("appliances");this.renderAppliances();this.loadApplianceHistory();this.loadApplianceMonth();
      };
      root.getElementById("sv-equipment-heating").onclick=()=>{showSection("heating");this.renderHeating();this.loadHeatingHistory();};
      root.getElementById("sv-heating-refresh").onclick=()=>this.loadHeatingHistory(true);
      root.getElementById("sv-gas-period").onchange=e=>{this.gasSelectedPeriod=e.target.value;this.renderGas();};
      root.getElementById("sv-heating-period").value=String(this.heatingPeriodHours||24);
      root.getElementById("sv-heating-period").onchange=e=>{
        this.heatingPeriodHours=e.target.value==="168"?168:24;
        this.heatingHistoryFetched=0;
        this.heatingHistory=null;
        this.loadHeatingHistory(true);
      };
      root.getElementById("nx-refresh-ev").onclick=()=>this.loadEvHistory(true);
      root.getElementById("nx-open-energy").onclick=()=>showSection("home");
      root.getElementById("nx-reload-edf").onclick=()=>this.loadEdf2026();
      root.getElementById("nx-pv-2026-refresh").onclick=()=>this.loadPv2026Stats(true);
      root.getElementById("nx-open-vehicle").onclick=()=>{showSection("vehicle");this.loadEvHistory();};
      root.getElementById("nx-open-appliances").onclick=()=>{
        showSection("appliances");this.renderAppliances();this.loadApplianceHistory();this.loadApplianceMonth();
      };
      root.getElementById("nx-open-tempo").onclick=()=>{showSection("insights");this.renderInsights();};
      root.getElementById("year65").onchange=e=>{
        const yr=e.target.value,today=this.parisToday();
        this.pinned65=yr!==today.slice(0,4);
        this.date65=this.pinned65?yr+"-12-31":today;
        if(yr==="2026")this.dailyDate2026=this.date65;
        openDaily(this.energyView);
      };
      root.getElementById("date65").onchange=e=>{
        if(!e.target.value||!e.target.validity.valid)return;
        this.date65=e.target.value;this.pinned65=this.date65!==this.parisToday();this.render65();
      };
      root.getElementById("today65").onclick=()=>root.getElementById("sv-daily-today").click();
      root.getElementById("refresh65").onclick=()=>{this.load65(this.date65.slice(0,4));this.loadTempoArchive2026(true);this.render65();};
      root.getElementById("sv-daily-date").onchange=e=>{if(!e.target.value)return;this.pinned65=true;this.dailyDate2026=e.target.value;this.renderDaily2026();};
      root.getElementById("sv-daily-today").onclick=()=>{
        const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
        const part=k=>p.find(x=>x.type===k)?.value;
        const today=part("year")+"-"+part("month")+"-"+part("day");
        this.date65=today;this.pinned65=false;this.render65();this.loadTempoArchive2026();
        this.dailyDate2026=today.startsWith("2026-")?today:"2026-12-31";
        this.renderDaily2026();
      };
      root.getElementById("sv-daily-refresh").onclick=()=>{
        this.loadEdf2026();this.loadDailySolar2026();this.loadDeyeMonthly2026();this.loadTempoSplit2026();this.loadDailyCosts2026();this.loadSolarSavings2026();this.loadTempoArchive2026(true);this.readArchive48(true);this.loadFlows47(true);this.renderAnnualBalance2026();
      };
      root.getElementById("appliance-reload-history").onclick=()=>this.loadApplianceHistory(true);
      root.getElementById("sv-refresh-cycles").onclick=()=>this.loadApplianceHistory(true);
      const monthPicker=root.getElementById("sv-cycle-month");
      monthPicker.max=this.parisToday().slice(0,7);
      monthPicker.value=this.applianceMonth;
      monthPicker.onchange=e=>{this.applianceMonth=e.target.value;this.loadApplianceMonth(true);};
      root.getElementById("sv-cycle-month-reload").onclick=()=>this.loadApplianceMonth(true);
      const prefs24="solvya24."+(this._hass?.user?.id||"local")+".";
      const save24=(k,v)=>{try{localStorage.setItem(prefs24+k,v);}catch{}};
      const read24=k=>{try{return localStorage.getItem(prefs24+k);}catch{return null;}};
      for(const id of ["pvCost24","batCost24","years24"]){
        const input=root.getElementById(id);
        input.value=read24(id)??input.value;
        input.oninput=()=>{save24(id,input.value);this.investment24();};
      }
      root.getElementById("roiMode24").onchange=()=>this.investment24();
      this.setup241(root);
      root.getElementById("report241").ontoggle=()=>{
        if(root.getElementById("report241").open){
          if(this.date241!==this.parisToday())this.preset241();
          this.preview241();
        }
      };
      root.getElementById("report24").onclick=()=>{
        this.investment24();
        const link=document.createElement("a");
        link.href=URL.createObjectURL(new Blob([this.pdf24()],{type:"application/pdf"}));
        link.download="Solvya-bilan-"+this.parisToday()+".pdf";
        document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      };
      const wall=on=>{
        root.querySelector("main").classList.toggle("wall24",on);
        root.getElementById("mode24").textContent=on?"Quitter le mode mural":"Mode mural";
      };
      wall(read24("wall")==="1");
      root.getElementById("mode24").onclick=()=>{
        const on=!root.querySelector("main").classList.contains("wall24");wall(on);save24("wall",on?"1":"0");
      };
      const alertBtn=root.getElementById("alerts24");
      this.alerts24=read24("alerts")==="1"&&globalThis.Notification?.permission==="granted";
      if(this.alerts24)alertBtn.textContent="Désactiver les notifications";
      alertBtn.onclick=async()=>{
        try{
          this.alerts24=!this.alerts24&&!!globalThis.Notification&&await Notification.requestPermission()==="granted";
        }catch{this.alerts24=false;}
        save24("alerts",this.alerts24?"1":"0");
        alertBtn.textContent=this.alerts24?"Désactiver les notifications":"Alertes à l’écran · activer le navigateur";
        this.renderPlan52();
      };
      root.getElementById("notice24").onclick=()=>root.getElementById("tab-insights").click();
      showSection(this.section);
      const photo=root.getElementById("solvya-photo");
      const scene=root.getElementById("scene-wrap");
      const warning=root.getElementById("photo-warning");
      // The confirmed /local/ image is painted directly by CSS: no JS
      // image-load state is required to reveal it on the dashboard.
      scene.classList.add("has-photo");
      warning.hidden=true;
      photo.addEventListener("load",()=>{warning.hidden=true;});
      photo.addEventListener("error",()=>{
        // Keep CSS background active; report the issue without reverting
        // to the obsolete SVG unless the user chooses the schematic mode.
        warning.hidden=false;
        warning.textContent="Le navigateur signale une erreur sur l'image. Le fond CSS reste actif. Vérifiez /local/solvya-v06-scene.jpg puis actualisez.";
      });
      const photoBtn=document.createElement("button");
      photoBtn.type="button";photoBtn.textContent="Photo / 3D";
      root.getElementById("night").after(photoBtn);
      photoBtn.onclick=()=>{
        scene.classList.toggle("has-photo");
        const usePhoto=scene.classList.contains("has-photo");
        // Swap the CSS background independently of the shadow-DOM img.
        scene.style.backgroundImage=usePhoto?'url("/local/solvya-v06-scene.jpg?v=062")':"none";
        warning.hidden=true;
        if(!usePhoto)this.draw();
      };
      root.getElementById("view24").onclick=()=>{
        showSection("home");
        if(scene.classList.contains("has-photo"))photoBtn.click();
        scene.scrollIntoView({block:"center"});
      };
      const slider=root.getElementById("angle");
      const model=scene.querySelector("svg");
      let drag24;
      model.onpointerdown=e=>{drag24={x:e.clientX,angle:this.angle};model.setPointerCapture(e.pointerId);};
      model.onpointermove=e=>{if(drag24){
        this.angle=(drag24.angle+Math.round((e.clientX-drag24.x)*.55)+3600)%360;
        slider.value=this.angle;this.draw();
      }};
      model.onlostpointercapture=model.onpointercancel=model.onpointerup=()=>{drag24=null;};
      slider.oninput=()=>{this.angle=Number(slider.value);this.draw();};
      root.getElementById("left").onclick=()=>{this.angle=(this.angle+345)%360;slider.value=this.angle;this.draw();};
      root.getElementById("right").onclick=()=>{this.angle=(this.angle+15)%360;slider.value=this.angle;this.draw();};
      root.getElementById("night").onclick=()=>{
        this.night=!this.night;
        root.querySelector(".hero").style.background=this.night?"#080f22":"";
        this.draw();
        this.drawPhotoValues();
      };
      root.getElementById("gridSign").checked=this.gridPositiveExport===null?
        Boolean(this.cfg?.grid_positive_export):this.gridPositiveExport;
      root.getElementById("batSign").checked=this.batPositiveCharge===null?
        Boolean(this.cfg?.battery_positive_charge):this.batPositiveCharge;
      root.getElementById("confirm24").onclick=()=>{
        this.gridPositiveExport=root.getElementById("gridSign").checked;this.draw();
        root.getElementById("confirm24").textContent="Sens confirmé pour cette session";
      };
      root.getElementById("gridSign").onchange=e=>{
        this.gridPositiveExport=e.target.checked;this.render();
      };
      root.getElementById("batSign").onchange=e=>{
        this.batPositiveCharge=e.target.checked;this.render();
      };
      root.getElementById("period").value=this.period;
      root.getElementById("period").onchange=(e)=>{this.period=e.target.value;this.loadHistory();};
      root.getElementById("graph-scale").value=this.graphScale;
      root.getElementById("graph-scale").onchange=(e)=>{this.graphScale=e.target.value;this.drawHistory();};
      root.getElementById("refresh-history").onclick=()=>this.loadHistory();
      const names={solar:"☀ Solaire total (Shelly + iSyPower)",grid:"⚡ Réseau Enedis",house:"⌂ Maison",battery:"▣ Batteries Zendure",soc:"% Batteries",ev:"↯ Peugeot e-208",water:"♨ Chauffe-eau"};
      for(const [key,label] of Object.entries(names)) {
        const tile=document.createElement("div");
        tile.className="tile";
        const title=document.createElement("small");
        title.textContent=label;
        const val=document.createElement("div");
        val.className="val";
        val.dataset.key=key;
        const warning=document.createElement("small");
        warning.dataset.warning=key;
        warning.style.cssText="display:block;color:#e5a84c;margin-top:8px;line-height:1.4";
        tile.append(title,val,warning);
        root.querySelector(".tiles").append(tile);
      }
    }
    for(const val of root.querySelectorAll(".val")) {
      const key=val.dataset.key;
      const charge=this.batteryCharging();
      const chargerKnown=charge.charge!==null&&charge.discharge!==null;
      const charging=chargerKnown&&charge.charge>=10&&charge.discharge<10;
      const discharging=chargerKnown&&charge.discharge>=10&&charge.charge<10;
      const message=this.issue(key);
      val.textContent=key==="solar"?
        (this.solarPowerCombined()===null?"Calcul à vérifier":this.fmt(this.solarPowerCombined(),"W")):
        key==="battery"?
        (charging?"En charge · "+this.fmt(charge.charge,"W"):
          discharging?"En décharge · "+this.fmt(charge.discharge,"W"):
          chargerKnown&&charge.charge<10&&charge.discharge<10?"Au repos":
          "Mesure à vérifier"):
        key==="house"&&this.value("house")==="—"?"Calcul à vérifier":
        this.value(key);
      val.parentElement.title=message||"Mesure instantanée";
      const warning=val.parentElement.querySelector("[data-warning]");
      // Keep technical sensor details accessible, not repeated in each main card.
      if(warning){
        warning.textContent=key==="battery"&&chargerKnown?
          "Puissance des batteries mesurée · pas forcément puissance AC":
          key==="house"?"Bilan incomplet · détails techniques ci-dessous":
          key==="ev"&&this.evPaused()?"Borne hors ligne":
          key==="grid"?"Valeur signée · sens à confirmer":message;
        warning.style.color=key==="ev"&&this.evPaused()?"var(--secondary-text-color)":"";
      }
      val.style.color=message&&message.startsWith("⚠")&&key!=="battery"?"#f59e0b":"";
    }
    this.drawHistory();
    this.draw();
    this.renderStorage();
    this.renderAppliances();
    this.renderApplianceMonth();
    this.renderHeating();
    this.renderGas();
    this.drawPhotoValues();
    this.renderDiagnostics();
    this.renderQuickControllers();
    this.renderHouseBalance();
    this.renderCharging();
    this.renderInsights();
    this.renderFluxDiagnostic();
    this.renderNexus();
    this.renderIsyPowerPv3();
    this.renderEdf2026();
    this.renderDaily2026();
    this.renderSolarYearIndexes();
    this.renderPv2026Stats();
    this.renderGlobalSummary();
    if(this.section==="nexus")this.render63();
    if(this.section==="savings")this.render69(this.parisToday());
    this.render65();
    this.renderGlobalCategories();
  }
  number24(n,d=2){
    return Number.isFinite(n)?n.toLocaleString("fr-FR",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";
  }
  split24(data){
    const m=data?.meter24;
    if(!m||!Number.isFinite(data.energy)||!Number.isFinite(data.load))return "";
    const k=x=>this.number24(x)+" kWh";
    const diff=Number.isFinite(data.yesterday24)?data.load-data.yesterday24:null;
    return '<details class="box24"><summary>Maison hors recharge ≈ '+k(data.load)+' · EDF vers batteries ≈ '+k(m.gridPack)+'</summary>'+
      '<div class="grid24">'+[["Réseau vers maison",m.house],["Solaire direct",data.direct],["Batteries vers maison",data.battery],["Recharge solaire",m.sunPack],["EDF vers batteries",m.gridPack],["Dont minuit – 6 h",m.night]].map(([label,v])=>'<div>'+label+'<b>'+k(v)+'</b></div>').join("")+'</div>'+
      '<p>Maison hier à la même heure · '+(diff===null?"comparaison indisponible":k(data.yesterday24)+" · écart "+(diff>0?"+":"")+k(diff))+'</p>'+
      '<small>Sur '+this.number24(data.coverage*100,1)+' % du temps · réseau intégré '+k(m.grid)+'. Le compteur EDF du haut couvre sa propre période. Priorité au solaire pour la maison, hors pertes de conversion. Origine incertaine pour '+k(m.ambiguous)+' de recharge. Le pourcentage indique la part des besoins couverte par le solaire direct et la décharge, même après recharge EDF. Comparaison si les deux journées couvrent au moins 95 % du temps écoulé.</small></details>';
  }
  performance24(today){
    const a={days:0,input:0,output:0,delta:0,cycles:0,cost:0,stored:0,returned:0,priced:0};
    for(const [key,r] of Object.entries(this.archive48||{})){
      const age=(Date.parse(today)-Date.parse(key))/86400000;
      const m=r.meter24;
      if(!(age>=1&&age<=30&&m&&r.duration>0&&r.valid>=r.duration*.99&&r.capacity51>0)||
         ![r.opening51,r.closing51,m.incoming,m.outgoing].every(v=>Number.isFinite(v)&&v>=0))continue;
      a.days++;a.input+=m.incoming;a.output+=m.outgoing;a.delta+=r.closing51-r.opening51;
      a.cycles+=m.outgoing/r.capacity51;
      const phases=r.phases68,cd=(this.charge51||95)+"-"+(this.discharge51||95);
      if(phases?.length!==3||!phases.every(p=>p.seconds>=p.duration-.01&&p.split70?.[cd]))continue;
      const prices=this.tempoHistoricRates(key)?.prices;
      if(!prices&&!phases.every(p=>p.currency))continue;
      let cost=0;
      for(const p of phases)for(const [i,pair] of Object.entries(p.split70[cd]))cost+=pair[1]*(p.currency?1:prices[i]);
      if(!Number.isFinite(cost))continue;
      a.priced++;a.cost+=cost;a.stored+=m.incoming;a.returned+=m.outgoing;
    }
    const used=a.input-a.delta;
    a.loss=used-a.output;
    a.eff=a.days&&used>=1&&a.output>0&&a.loss>=0?100*a.output/used:null;
    return a;
  }
  storage24(){
    const node=this.shadowRoot.getElementById("battery24");
    if(!node||this.section!=="storage")return;
    this.readArchive48();
    const a=this.performance24(this.parisToday()),pack=this.storageEnergy(),live=this.houseBalance();
    const n=(v,d=2)=>this.number24(v,d);
    const hours=pack.complete&&live?.total>10?Math.max(0,pack.stored-.1*pack.accounted)*(this.discharge51||95)*10/live.total:null;
    const metric=(title,val)=>'<div>'+title+'<b>'+val+'</b></div>';
    const html='<h3>Zendure · 30 derniers jours terminés</h3><div class="grid24">'+
      metric("Autonomie à charge constante",hours===null?"—":n(hours,1)+" h")+
      metric("Cycles équivalents",a.days?n(a.cycles):"—")+
      metric("Rendement apparent DC",a.eff===null?"—":n(a.eff,1)+" %")+
      metric("Pertes apparentes",a.days&&a.loss>=0?n(a.loss)+" kWh":"—")+
      metric("Coût EDF / kWh chargé",a.stored>0?n(a.cost/a.stored,3)+" €":"—")+
      metric("Coût EDF / kWh restitué",a.returned>0?n(a.cost/a.returned,3)+" €":"—")+'</div>'+
      '<p>'+a.days+' jours exploitables · '+a.priced+' jours entièrement tarifés. '+(a.days&&a.loss<0?"Bilan incohérent, vérifier les niveaux de stock et les calibrations.":a.eff!==null&&a.eff<80?"Pertes apparentes supérieures à 20 %, contrôler les relevés.":"")+'</p>'+
      '<small>Autonomie sans réseau ni soleil avec 10 % de réserve. Charge et décharge côté batteries sur les jours couverts à 99 %, variation de stock déduite des entrées. Le rendement reste sensible à la précision des niveaux. Les coûts divisent la recharge EDF des jours tarifés par les flux correspondants, solaire à coût nul. Le stock initial peut décaler les coûts entre périodes.</small>';
    if(node.content24!==html){node.innerHTML=html;node.content24=html;}
  }
  investment24(){
    const r=this.shadowRoot,box=r.getElementById("invest24");
    if(!box?.querySelector)return;
    const read=id=>{const el=r.getElementById(id);return el?.value!==""&&el?.validity?.valid&&Number.isFinite(el.valueAsNumber)?el.valueAsNumber:null;};
    const solar=read("pvCost24"),battery=read("batCost24"),years=read("years24"),base=this.fixed75;
    const n=v=>this.number24(v),cash=v=>Number.isFinite(v)?n(v)+" €":"—";
    const mode=r.getElementById("roiMode24")?.value||"fixed";
    const scenario=mode==="fixed"?"base 2026 à prix fixe":mode==="future"?"projet, coût total à inclure":"puissance actuelle";
    const annual=mode==="fixed"?(base?.valid?base.amount:null):this.table24?.projections?.[mode==="future"?2:1]?.net??null;
    const initial=solar!==null&&battery!==null?solar+battery:null;
    const active=initial>0&&annual!==null&&years!==null;
    const payback=active&&annual>0?initial/annual:null;
    const line=active?"Solde simulé "+cash(annual)+"/an · investissement "+cash(initial)+" · retour simple "+(payback===null?"non atteint":this.number24(payback,1)+" ans")+" · solde après "+years+" ans "+cash(annual*years-initial)+" · ROI "+this.number24(100*(annual*years-initial)/initial,1)+" %":"Saisir les deux coûts nets et la durée. Mettre 0 pour un équipement sans coût. Un profil de production complet est nécessaire.";
    const item=box.querySelector(".result24");
    item.textContent=line;
    this.report24={initial,years,annual,payback,active,solar,battery,scenario};
    const chart=box.querySelector(".chart24");
    if(!active){chart.innerHTML="";box.querySelector(".value24").textContent="";return;}
    const key=[initial,years,annual].join("/");if(chart.key24===key&&chart.innerHTML)return;chart.key24=key;
    const range=Math.max(initial,Math.abs(annual*years-initial),1);
    chart.innerHTML=Array.from({length:years+1},(_,i)=>{
      const v=i*annual-initial,w=Math.abs(v)*49/range;
      return '<button type="button" data-year24="'+i+'" title="Année '+i+' · '+cash(v)+'" aria-label="Année '+i+' · '+cash(v)+'"><i style="height:'+w+'%;'+(v>=0?'bottom:50%;background:#61efd0':'top:50%;background:#ff96a7')+'"></i></button>';
    }).join("");
    const show=e=>{const k=e.target.closest?.("[data-year24]");if(k)box.querySelector(".value24").textContent=k.title;};
    chart.onpointerover=chart.onclick=chart.onfocusin=show;
    box.querySelector(".value24").textContent="Solde cumulé · année "+years+" · "+cash(annual*years-initial);
  }
  // Calendar days, not the 22:00-to-22:00 planning cycles.
  reportData241(start,end){
    const today=this.parisToday(),stamp=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
    const days=(Date.parse(end)-Date.parse(start))/86400000+1;
    if(!stamp(start)||!stamp(end)||days<1||days>366||end>=today)throw Error("Choisir 1 à 366 jours terminés, jusqu’à hier inclus.");
    const c=this.charge51||95,d=this.discharge51||95,cd=c+"-"+d;
    const good=n=>Number.isFinite(n)&&n>=0;
    const money=(key,r)=>{
      const phases=r.phases68;
      if(phases?.length!==3)return null;
      let paid=0,net=0,solar=0,charge=0,secs=0;
      const bands=[0,0,0,0,0,0];
      for(const p of phases){
        if(!p||!(p.duration>0&&p.seconds>=.95*p.duration&&p.seconds<=p.duration+.01))return null;
        secs+=p.seconds;
        const prices=p.currency?[1,1,1,1,1,1]:this.tempoHistoricRates(key)?.prices;
        const delta=p.delta?.[cd],split=p.split70?.[cd];
        if(!prices||prices.length!==6||!prices.every(v=>Number.isFinite(v)&&v>0)||
           p.import74?.length!==6||!p.import74.every(good)||delta?.length!==6||!delta.every(Number.isFinite)||
           !split||!Object.keys(split).length)return null;
        for(let j=0;j<6;j++){
          bands[j]+=p.import74[j]*prices[j];
          paid+=p.import74[j]*prices[j];net+=delta[j]*prices[j];
        }
        for(const [j,pair] of Object.entries(split)){
          if(!/^[0-5]$/.test(j)||pair?.length!==2||!pair.every(good))return null;
          solar+=pair[0]*prices[j];charge+=pair[1]*prices[j];
        }
      }
      if(paid+net<-.001||charge>paid+.001||net+charge<-.001)return null;
      return {paid,net,solar,charge,gain:solar+net,without:paid+solar+net,bands,secs};
    };
    const rows=[];
    for(let i=0;i<days;i++){
      const key=new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10);
      const r=this.archive48?.[key],m=r?.meter24;
      const row={key};
      if(r&&r.duration>0&&r.valid>0&&r.valid<=r.duration+.01){
        const ph=r.phases68;
        const raw=name=>ph?.length===3&&ph.every(p=>good(p?.[name]))&&Math.abs(ph.reduce((s,p)=>s+p.seconds,0)-r.valid)<.1?ph.reduce((s,p)=>s+p[name],0):null;
        const input=m?.incoming??raw("charge"),output=m?.outgoing??raw("discharge");
        const grid=m?.grid??(r.import51?.length===6&&r.import51.every(good)&&Math.abs(r.priced-r.valid)<.1?r.import51.reduce((u,v)=>u+v,0):null);
        const exp=r.smallExport+r.largeExport;
        if([r.pv,r.load,grid,input,output,exp].every(good)){
          Object.assign(row,{pv:r.pv,load:r.load,grid,input,output,exp,coverage:r.valid/r.duration});
          const val=money(key,r);
          if(val)Object.assign(row,val);
        }
      }
      const pv=this.dailySolar2026?.get(key)?.deye_kwh,edf=this.dailyEdf2026?.get(key);
      if(good(pv))row.deye=pv;
      if(good(edf))row.edf=edf;
      rows.push(row);
    }
    const fields=["pv","load","grid","input","output","exp","paid","solar","net","charge","gain","without","deye","edf"];
    const reduce=list=>{
      const t={size:list.length,flows:list.filter(r=>good(r.pv)).length,priced:list.filter(r=>good(r.paid)).length,
        partial:list.filter(r=>r.coverage<.99999).length};
      for(const k of fields){
        const values=list.map(r=>r[k]).filter(Number.isFinite);
        t[k]=values.length?values.reduce((u,v)=>u+v,0):null;
        t[k+"N"]=values.length;
      }
      t.bands=Array.from({length:6},(_,j)=>t.priced?list.reduce((u,v)=>u+(v.bands?.[j]??0),0):null);
      return t;
    };
    const groups=new Map();
    for(const r of rows){
      const label=days<=31?r.key.slice(8)+"/"+r.key.slice(5,7):r.key.slice(5,7)+"/"+r.key.slice(2,4);
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(r);
    }
    const bins=Array.from(groups,([label,rs])=>({label,...reduce(rs)}));
    return {start,end,today,days,c,d,bins,total:reduce(rows),rows};
  }
  setup241(root){
    const el=id=>root.getElementById(id);
    const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
    const setRange=()=>{
      const option=el("range241").value,today=this.parisToday(),end=shift(today,-1);
      const a=el("from241"),b=el("to241");
      a.max=b.max=end;
      if(option==="lastmonth"||option==="lastyear"){
        const year=option==="lastyear";
        b.value=shift(year?today.slice(0,4)+"-01-01":today.slice(0,7)+"-01",-1);
        a.value=year?b.value.slice(0,4)+"-01-01":b.value.slice(0,7)+"-01";
      }else if(option!=="custom"){
        b.value=end;
        a.value=option==="year"?end.slice(0,4)+"-01-01":option==="month"?end.slice(0,7)+"-01":shift(end,1-Number(option));
      }
      this.date241=today;
      this.preview241();
    };
    this.preset241=setRange;
    el("range241").onchange=setRange;
    for(const id of ["from241","to241"])el(id).onchange=()=>{el("range241").value="custom";this.preview241();};
    el("export241").onclick=()=>{
      const report=this.preview241();
      if(!report)return;
      try{
        const blob=new Blob([this.graphPdf241(report)],{type:"application/pdf"});
        const a=document.createElement("a");
        a.download="Solvya-"+report.start+"-"+report.end+".pdf";
        a.href=URL.createObjectURL(blob);a.target="_blank";a.rel="noopener";
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),90000);
      }catch{el("info241").textContent="Création du PDF impossible sur ce navigateur.";}
    };
    setRange();
  }
  preview241(){
    const el=id=>this.shadowRoot.getElementById(id),info=el("info241");
    if(!info||!el("from241")?.value&&!this.preset241)return;
    const button=el("export241");
    button.disabled=true;
    try{
      const data=this.reportData241(el("from241").value,el("to241").value),t=data.total;
      const title=t.flows+" / "+data.days+" jours avec flux, dont "+t.partial+" partiels · "+t.priced+" jours chiffrés";
      info.textContent=title+(t.deyeN||t.edfN?" · CSV séparés, Deye "+t.deyeN+" j, EDF "+t.edfN+" j.":".");
      if(!t.flows&&!t.deyeN&&!t.edfN){
        info.textContent=this.busy48?"Lecture des archives…":this.status48?.startsWith("Archive inaccessible")?"Archive inaccessible. Vérifier les droits de lecture.":"Aucun relevé exploitable. Choisir une autre période.";
        return;
      }
      button.disabled=false;
      return data;
    }catch(e){info.textContent=e.message;}
  }
  graphPdf241(data){
    const {bins,total:t,start,end,days}=data;
    const fmt=(n,d=2)=>Number.isFinite(n)?(Math.abs(n)<.005?0:n).toLocaleString("fr-FR",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";
    const date=k=>k.split("-").reverse().join("/");
    const pages=[];
    const ink="102940",muted="496075",rule="dbe5ed",paper="f1f6fa",teal="007f76",gold="b66400",blue="2469b4",red="c33d55",violet="6752ae";
    const rgb=c=>c.match(/../g).map(h=>(parseInt(h,16)/255).toFixed(3)).join(" ");
    const encode=s=>Array.from(String(s).replace(/[\u202f\u00a0]/g," ").replace(/[’]/g,"'").replace(/[−–]/g,"-"),ch=>
      (ch==="€"?128:ch==="—"?151:ch.charCodeAt(0)>255?63:ch.charCodeAt(0)).toString(16).padStart(2,"0")).join("");
    let out="";
    const rect=(x,y,w,h,c)=>{out+=rgb(c)+" rg "+[x,842-y-h,w,h].map(n=>n.toFixed(2)).join(" ")+" re f\n";};
    const text=(x,y,s,size=10,color=ink,bold=false,max=530)=>{
      const fontSize=Math.min(size,max/(Math.max(1,String(s).length)*.55));
      out+=rgb(color)+" rg BT /"+(bold?"B":"R")+" "+fontSize.toFixed(2)+" Tf "+x+" "+(842-y)+" Td <"+encode(s)+"> Tj ET\n";
    };
    const page=(heading,sub)=>{
      out="";rect(0,0,595,102,ink);rect(0,0,7,102,"25ccb1");
      text(32,26,"SOLVYA HOME     /     ÉNERGIE",10,"68ecd3",true);
      text(406,26,date(start)+"  –  "+date(end),10,"ffffff",true);
      text(32,60,heading,23,"ffffff",true);
      text(32,84,sub,10,"d1e4f4");
    };
    const done=()=>{
      rect(32,798,531,1,rule);
      text(32,817,"SOLVYA HOME     /     Édité le "+date(data.today)+"     /     Europe–Paris",9,muted);
      text(501,817,"PAGE   "+(pages.length+1),9,ink,true);
      pages.push(out);
    };
    const cards=(y,arr)=>{
      const dx=540/arr.length;
      arr.forEach(([label,value,c,caption],i)=>{
        const x=32+dx*i;
        rect(x,y,dx-9,78,paper);rect(x,y,dx-9,3,c);
        text(x+10,y+20,label,10,ink,true,dx-24);
        text(x+10,y+46,value,18,c,true,dx-22);
        text(x+10,y+65,caption,8.5,muted,false,dx-22);
      });
    };
    const plot=(y,title,series,unit)=>{
      const keyMissing=b=>series.some(([k])=>b[k+"N"]<b.size)||(series[0][0]!=="deye"&&b.partial);
      text(32,y,title,14,ink,true);
      let lx=32;
      for(const [,label,color] of series){rect(lx,y+12,9,9,color);text(lx+14,y+20,label,9,muted);lx+=label.length*5.2+33;}
      const vals=bins.flatMap(b=>series.map(([k])=>b[k])).filter(Number.isFinite);
      if(!vals.length){rect(32,y+40,530,118,paper);text(52,y+101,"Aucune donnée exploitable sur cette période.",11,muted);return;}
      const lo=Math.min(0,...vals),hi=Math.max(0,...vals)||(!lo?1:0);
      const Y=v=>y+39+126*(hi-v)/(hi-lo);
      for(const v of [...new Set([lo,(hi+lo)/2,hi,0])]){
        if(v!==0&&v!==lo&&v!==hi&&Math.abs(Y(v)-Y(0))<13)continue;
        rect(86,Y(v),476,v===0?1:.5,v===0?"96adbe":rule);
        if(!v||Math.abs(Y(v)-Y(0))>=11)text(32,Y(v)+3,fmt(v,Math.max(Math.abs(hi),Math.abs(lo))<10?2:1),8,muted,false,52);
      }
      const step=476/bins.length,w=Math.min(33,step*.82/series.length);
      bins.forEach((b,i)=>{
        const center=86+step*(i+.5);
        if((unit==="EUR"?b.priced<b.size:keyMissing(b)))rect(center-step*.35,y+169,step*.7,2,"e6b45e");
        series.forEach(([key,,c],j)=>{
          const x=center+w*(j-series.length/2),v=b[key];
          if(v===null){rect(x,Y(0)-1,w*.86,2,"bac8d2");return;}
          if(v!==0)rect(x,Math.min(Y(v),Y(0)),w*.87,Math.abs(Y(v)-Y(0)),key==="gain"&&v<0?red:c);
        });
        if(i%Math.ceil(bins.length/15)===0)text(center-11,y+183,b.label,8,muted);
      });
      text(32,y+183,unit,8,ink,true);
    };
    const u=(v,unit=" kWh")=>Number.isFinite(v)?fmt(v)+unit:"—";
    const m=v=>u(v," €");
    const count=t.flows+" / "+days+" jours avec mesures communes, dont "+t.partial+" partiels";
    if(t.flows){
      page("Production et consommation",count+"   ·   Journées civiles terminées");
      cards(120,[["Production solaire",u(t.pv),gold,"Capteurs locaux"],["Maison",u(t.load),teal,"Hors recharge des batteries"],["Prélèvements EDF",u(t.grid),blue,"Recharge comprise"]]);
      plot(226,"Énergie de la maison",[["pv","Production",gold],["load","Consommation estimée",teal],["grid","Prélèvements réseau",blue]],"kWh");
      cards(430,[["Entrées batteries",u(t.input),violet,"Charge côté batteries"],["Sorties batteries",u(t.output),teal,"Décharge côté batteries"],["Injection réseau",u(t.exp),blue,"Énergie exportée"]]);
      plot(536,"Échanges avec les batteries",[["input","Entrées",violet],["output","Sorties",teal]],"kWh");
      text(32,744,"La maison consomme le solaire et les achats réseau, plus les sorties, moins les entrées et l’injection.",9,muted);
      text(32,761,"Les flux batterie sont mesurés côté DC. La consommation estimée ignore les pertes de conversion.",9,muted);
      text(32,778,"Trait ambre sous l’axe : période incomplète. Les absences ne sont pas remplacées par zéro.",9,muted);
      done();
      page("Coûts et économies Tempo",t.priced+" / "+days+" jours chiffrés   ·   Coûts estimés TTC de l’énergie seule");
      if(t.priced){
        cards(120,[["Avec installation",m(t.paid),blue,"Achats réseau"],["Sans installation",m(t.without),muted,"Même besoin simulé"],[t.gain<-.005?"Surcoût net":"Économies nettes",m(Math.abs(t.gain)),t.gain<-.005?red:teal,"Solaire et batteries"]]);
        plot(226,"Dépenses et solde",[["paid","Avec installation",blue],["without","Sans installation",muted],["gain","Gain ou surcoût en rouge",teal]],"EUR");
        text(32,440,"Comment se forme le solde",14,ink,true);
        const amounts=[["Achats évités par le solaire direct",t.solar],["Achats évités par la décharge",t.net+t.charge],["Recharge EDF des batteries",-t.charge],["Solde des batteries, recharge déduite",t.net],["Solde total, solaire direct inclus",t.gain]];
        amounts.forEach(([label,v],i)=>{
          const y=451+i*22;
          if(i%2===0)rect(32,y,530,21,paper);
          text(41,y+14,label,10,ink,i>=3);text(454,y+14,m(v),10,v<-.005?red:teal,true);
        });
        text(32,589,"Achats réseau par couleur Tempo",14,ink,true);
        const peak=Math.max(.001,...[0,2,4].map(i=>t.bands[i]+t.bands[i+1]));
        ["Bleu","Blanc","Rouge"].forEach((label,i)=>{
          const y=610+24*i,hc=t.bands[2*i],hp=t.bands[2*i+1],scale=198/peak;
          text(32,y,label,10,ink,true);rect(85,y-9,hc*scale,9,teal);rect(85+hc*scale,y-9,hp*scale,9,violet);
          text(300,y,"HC   "+m(hc),10,teal,true);text(432,y,"HP   "+m(hp),10,violet,true);
        });
      }else{
        text(32,151,"Données tarifaires ou mesures détaillées insuffisantes.",13,muted,true);
        text(32,180,"Les économies sont indisponibles pour cette période. Aucun coût n’est extrapolé.",10,muted);
      }
      text(32,702,"Calcul par intervalle avec au moins 95 % de couverture tarifée sur chacune des trois plages du jour.",9,muted);
      text(32,719,"Le coût avec installation inclut la recharge. Le solde des batteries la déduit une seule fois.",9,muted);
      text(32,736,"Rendements de charge et décharge retenus : "+data.c+" % et "+data.d+" %. Hors abonnement, revente, usure et stock final.",9,muted);
      text(32,753,"Les prix Tempo utilisent la grille intégrée pour 2026 puis les tarifs enregistrés avec les mesures.",9,muted);
      text(32,770,"Les jours sans détail tarifaire sont exclus. Un solde négatif indique un surcoût.",9,muted);
      done();
    }
    if(t.deyeN||t.edfN){
      page("Relevés importés","Sources indépendantes   ·   Données quotidiennes disponibles dans les fichiers CSV");
      cards(120,[["Production Deye",u(t.deye),gold,t.deyeN+" / "+days+" jours"],["Achats EDF",u(t.edf),blue,t.edfN+" / "+days+" jours"]]);
      plot(228,"Production et prélèvements importés",[["deye","Solaire Deye",gold],["edf","EDF",blue]],"kWh");
      text(32,443,"Comment lire ces relevés",14,ink,true);
      ["Les totaux correspondent aux dates disponibles dans chaque fichier. Les couvertures peuvent différer.",
       "Les CSV et les capteurs locaux peuvent mesurer les mêmes flux. Leurs totaux ne s’additionnent pas.",
       "Le compteur EDF inclut les recharges réseau. Il ne donne pas la consommation totale de la maison.",
       "Les achats EDF et la production seuls ne permettent pas de calculer les économies ni les flux batterie.",
       t.flows?"Le détail local figure sur les pages précédentes.":"Aucune journée de flux locaux exploitable. Les coûts et économies restent inconnus."].forEach((s,i)=>text(32,470+21*i,s,10,muted));
      done();
    }
    page("Détail "+(days<=31?"journalier":"mensuel"),"Énergies en kWh   ·   Achats et solde en euros   ·   Tiret pour une valeur indisponible");
    const xs=[32,78,125,173,221,269,316,362,406,455,510];
    const row=(y,values,h=false)=>values.forEach((v,i)=>text(xs[i],y,v,8.5,h?"ffffff":ink,h,(xs[i+1]||564)-xs[i]-3));
    rect(28,122,538,22,ink);
    row(137,["Date","Solaire","Maison","Réseau","Entrée","Sortie","Coût","Solde","Jours¹","Deye²","EDF²"],true);
    bins.forEach((b,i)=>{
      const y=159+i*17;
      if(i%2===0)rect(28,y-11,538,17,paper);
      row(y,[b.label,...["pv","load","grid","input","output","paid","gain"].map(k=>fmt(b[k])),b.flows+"/"+b.priced,...["deye","edf"].map(k=>fmt(b[k]))]);
    });
    text(32,712,"¹ Jours de flux locaux / jours chiffrés. Une journée de flux peut être partielle.",9,muted);
    text(32,731,"² Fichiers quotidiens importés, présentés séparément. Les entrées et sorties concernent les batteries.",9,muted);
    text(32,750,"Date au format "+(days<=31?"jour/mois":"mois/année")+". Les totaux utilisent les valeurs avant arrondi.",9,muted);
    done();
    const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(5+2*i)+" 0 R").join(" ")+"] >>",...["Helvetica","Helvetica-Bold"].map(n=>"<< /Type /Font /Subtype /Type1 /BaseFont /"+n+" /Encoding /WinAnsiEncoding >>")];
    pages.forEach((s,i)=>objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents "+(6+2*i)+" 0 R >>","<< /Length "+s.length+" >>\nstream\n"+s+"endstream"));
    let pdf="%PDF-1.4\n",xref="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
    objects.forEach((o,i)=>{xref+=String(pdf.length).padStart(10,"0")+" 00000 n \n";pdf+=(i+1)+" 0 obj\n"+o+"\nendobj\n";});
    return pdf+xref+"trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+pdf.length+"\n%%EOF\n";
  }
  pdf24(){
    const n=v=>this.number24(v),a=this.actual74,f=this.forecast74,t=this.report24,x=this.table24;
    const rows=[["SOLVYA HOME    /    BILAN ENERGETIQUE",18],["Edition du "+this.parisToday()+"    |    Données locales et simulations",11],
      ["Production et scénario à prix fixe 2026",15],
      ["Deye importé : "+(a?.recorded>0?n(a.recorded)+" kWh":"indisponible")],
      [this.fixed75?.valid?this.fixed75.share+" % direct à "+this.number24(this.fixed75.price,4)+" EUR/kWh   |   Solde simulé "+n(this.fixed75.amount)+" EUR":"Profil incomplet"],
      ["Cycles suivis "+(a?.year||""),15],[a?.count?a.count+(a.count===1?" cycle":" cycles")+"   |   Direct "+n(a.solar)+" EUR   |   Batteries "+n(a.net)+" EUR   |   Net "+n(a.total)+" EUR":"Mesures insuffisantes"]];
    if(x&&f){
      rows.push(["Achats réseau en kWh",15],["Année     "+"Jan Fév Mar Avr Mai Juin Juil Août Sep Oct Nov Déc".split(" ").map(m=>m.padStart(6)).join(""),10,true]);
      x.rows.forEach((months,i)=>rows.push([(2024+i)+"      "+months.map(([v,e])=>(String(v)+(e?"*":"")).padStart(6)).join(""),10,true]));
      rows.push(["* Estimation EDF. Décembre 2026 arrêté au "+this.data73.decembre[0]+". Hors gaz."],["Factures électriques closes le 9 septembre",15]);
      x.bills.forEach(([k,c],i)=>rows.push([(2024+i)+"     "+k+" kWh     "+n(c)+" EUR TTC"]));
      rows.push(["Scénarios annuels, profil Deye 2026",15],[f.share+" % direct, "+(f.tempo?"HP Tempo historiques":"prix fixe")+", batteries "+n(f.battery)+" EUR/an. Projet "+f.year+" à confirmer."]);
      x.projections.forEach(v=>rows.push([v.kw+" kWc     "+n(v.pv)+" kWh/an     "+n(v.net)+" EUR/an simulés"]));
    }
    rows.push(["Retour simple · "+(t?.scenario||"prix fixe"),15],[t?.active?"Coût net "+n(t.initial)+" EUR   |   Retour "+(t.payback?n(t.payback)+" ans":"non atteint")+"   |   Solde à "+t.years+" ans "+n(t.years*t.annual-t.initial)+" EUR":"Coûts ou profil incomplets"],
      ["Hypothèses constantes, sans financement, usure, revente ni remplacement."],["Les cycles partiels ne sont pas extrapolés. Les gains simulés ne sont pas garantis."] );
    const hex=s=>Array.from(s.replace(/[\u202f\u00a0]/g," ").replace(/[’]/g,"'"),c=>(c.charCodeAt(0)>255?63:c.charCodeAt(0)).toString(16).padStart(2,"0")).join("");
    let stream="0.03 0.11 0.19 rg 0 0 595 842 re f\n",y=800;
    for(const [text,size=11,mono] of rows){
      const sz=mono?10:Math.min(size,Math.floor(860/text.length));
      stream+=(size>12?"0.42 0.95 0.83":"0.92 0.96 1")+" rg BT /"+(mono?"M":"F")+" "+sz+" Tf 34 "+y+" Td <"+hex(text)+"> Tj ET\n";
      y-=size>12?31:23;
    }
    const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count 1 /Kids [3 0 R] >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 4 0 R /M 5 0 R >> >> /Contents 6 0 R >>",...["Helvetica","Courier"].map(name=>"<< /Type /Font /Subtype /Type1 /BaseFont /"+name+" /Encoding /WinAnsiEncoding >>"),"<< /Length "+stream.length+" >>\nstream\n"+stream+"endstream"];
    let pdf="%PDF-1.4\n",xref="xref\n0 7\n0000000000 65535 f \n";
    objects.forEach((o,i)=>{xref+=String(pdf.length).padStart(10,"0")+" 00000 n \n";pdf+=(i+1)+" 0 obj\n"+o+"\nendobj\n";});
    return pdf+xref+"trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n"+pdf.length+"\n%%EOF\n";
  }
  offgrid64(data,day){
    const daily=Number.isFinite(data?.energy);
    let {energy,direct,battery,load}=data||{};
    let live=false;
    if(!daily){
      const b=this.houseBalance();
      if(b&&Number.isFinite(b.total)&&b.total>=0&&b.controllers.length===5&&
         b.controllers.every(c=>!(c.charge>0&&c.discharge>0))){
        live=true;
        load=b.total;
        direct=Math.min(load,b.solar);
        battery=Math.min(load-direct,Math.max(0,b.discharge-b.charge));
        energy=direct+battery;
      }else energy=direct=battery=load=null;
    }
    const ratio=load>0&&Number.isFinite(energy)?Math.min(100,Math.round(100*energy/load)):null;
    const fmt=v=>Number.isFinite(v)?v.toLocaleString("fr-FR",{maximumFractionDigits:live?0:2})+(live?" W":" kWh"):"—";
    const rates=this.tempoHistoricRates(day)?.prices;
    const cost=daily&&rates&&data.balance?.length===6&&data.balance.every(Number.isFinite)?
      data.balance.reduce((s,v,i)=>s+rates[i]*v,0):null;
    const line=(cls,icon,title,value)=>'<div class="line64 '+cls+'"><span><ha-icon icon="mdi:'+icon+'"></ha-icon>'+title+'</span><b>'+value+'</b></div>';
    const when=daily?(data.coverage>=.9999?"Depuis minuit":"Relevés partiels"):live?"En direct":"Depuis minuit";
    const info=daily?Math.floor(Math.min(1,data.coverage)*100)+' % du temps suivi à '+data.at:
      this.busy63?'Calcul du jour en cours…':this.issue64||"Historique du jour indisponible";
    const safe=String(info).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    return '<article class="off64"><div><ha-icon icon="mdi:home-battery-outline"></ha-icon>Conso hors réseau</div>'+
      '<div class="line64"><span><strong>'+(daily||live?'≈ ':'')+fmt(energy)+'</strong><small>'+when+'</small></span>'+
      '<span style="text-align:center"><span class="ring64" style="--pc:'+(ratio??0)+'%"><span>'+(ratio===null?'—':ratio+' %')+'</span></span><small>Hors réseau</small></span></div>'+
      line("sun64","white-balance-sunny","Solaire direct",fmt(direct))+
      line("","battery-charging","Batteries utilisées",fmt(battery))+
      (daily?line("cost64","currency-eur",cost===null?"Solde en attente":cost<-.005?"Surcoût provisoire":cost>=.005?"Gain provisoire":"Solde provisoire",
       cost===null?"—":"≈ "+Math.abs(cost).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €"):"")+
      '<small class="diag64">'+safe+(daily?(cost===null?' · Tarif incomplet':' · Recharge incluse, stock non valorisé'):'')+'</small></article>';
  }
  async read63(day){
    this.busy63=true;
    this.day63=day;
    try{
      const data=await this._hass.callWS({type:"solvya_home/today"});
      this.data63=data?.day===day?data:null;
      this.issue64=data?.error||data?.issue||(data?.day!==day?"Historique du jour indisponible":"");
    }catch(e){
      this.data63=null;
      this.issue64=e?.code==="unauthorized"?"Accès aux capteurs refusé":"Lecture de l’historique impossible";
    }
    finally{
      this.busy63=false;
      this.next63=Date.now()+(this.data63?300000:60000);
      if(this.section==="nexus")this.render63();
    }
  }
  async read73(){
    const node=this.shadowRoot.getElementById("history73");
    if(!node||!this._hass?.user?.is_admin)return;
    const seq=this.seq73=(this.seq73||0)+1;
    try{
      const data=await this._hass.callWS({type:"solvya_home/bilan"});
      if(seq!==this.seq73)return;
      this.data73=data;
      this.render73();
    }catch{
      if(seq===this.seq73){this.data73=null;this.forecast74=null;this.table24=null;this.cards74();node.hidden=false;node.querySelector(".body73").textContent="Bilan privé indisponible. Vérifier solvya_bilan.json dans le dossier de configuration.";}
    }
  }
  compute73(p,share,price,battery,tempo){
    const num=v=>{if(!Number.isFinite(v)||v<0||v>1e7)throw Error("valeur");return v;};
    const array=(a,n)=>{if(!Array.isArray(a)||a.length!==n)throw Error("format");return a;};
    if(p.format!==1)throw Error("version");
    const years=[2024,2025,2026],rows=years.map(y=>Array.from({length:12},(_,i)=>{
      if(y===2026&&i===11)return [num(p.decembre[1]),false];
      const r=p.mois[y+"-"+String(i+1).padStart(2,"0")];
      return [num(r[0]),r[1]===true];
    }));
    const sum=a=>a.reduce((s,v)=>s+v[0],0);
    const complete=rows.map(r=>sum(r.slice(1,11)));
    if(!complete[0]||!complete[1])throw Error("référence");
    const bills=array(p.factures,3).map(([v,c,t])=>[num(v),num(c),t===null?null:num(t)-v]);
    const rates=array(p.prix_ttc,6).map(num);
    const cost=array(p.tempo,2).map((a,i)=>{
      if(array(a,6).map(num).reduce((s,v)=>s+v,0)!==bills[i+1][0])throw Error("Tempo");
      return a.reduce((s,v,j)=>s+v*rates[j],0);
    });
    const steps=array(p.historique,2).map(([month,kw])=>{
      if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||!num(kw))throw Error("historique");
      return [month,kw];
    });
    if(steps[0][0]>=steps[1][0]||!num(p.projet[1])||!Number.isInteger(num(p.projet[0])))throw Error("dates");
    let yieldKwh=0,yieldEuro=0;
    array(p.deye_2026,12).forEach((pv,i)=>{
      const date="2026-"+String(i+1).padStart(2,"0");
      const capacity=steps.filter(s=>s[0]<=date).at(-1)?.[1];
      if(!capacity)throw Error("puissance");
      const n=num(p.jours_deye_decembre);
      if(!n||n>31)throw Error("jours");
      const k=num(pv)/capacity*(i===11?31/n:1);
      const [days,b,w,r]=array(p.hp[i],4).map(num);
      if(!Number.isInteger(days)||days>31)throw Error("jours Tempo");
      const rates=this.tempoHistoricRates(date+"-01").prices;
      const unit=tempo&&b+w+r?(b*rates[1]+w*rates[3]+r*rates[5])/(b+w+r):price;
      yieldKwh+=k;yieldEuro+=k*share/100*unit;
    });
    return {rows,complete,bills,delta:cost[0]-cost[1],steps,totals:rows.map(sum),
      projections:[steps[0][1],steps[1][1],p.projet[1]].map(kw=>({kw,pv:kw*yieldKwh,solar:kw*yieldEuro,net:kw*yieldEuro+battery}))};
  }
  render73(){
    const p=this.data73,root=this.shadowRoot,node=root.getElementById("history73");
    if(!node)return;
    node.hidden=!p;
    this.forecast74=null;this.table24=null;
    if(!p){this.cards74();return;}
    const out=node.querySelector(".body73"),title=node.querySelector(".title73");
    const expanded=Array.from(out.querySelectorAll?.("details")||[],d=>d.open);
    try{
      const get=id=>Number(root.getElementById(id).value);
      const tempo=root.getElementById("tempo73").checked;
      const share=get("share71"),price=get("price71"),battery=get("battery71");
      const x=this.compute73(p,share,price,battery,tempo);
      const fmt=(n,d=0)=>{if(!Number.isFinite(n))throw Error("nombre");return n.toLocaleString("fr-FR",{minimumFractionDigits:d,maximumFractionDigits:d});};
      const eur=n=>fmt(n,2)+" €",pct=n=>fmt(n*100,1)+" %";
      const table=(head,rows)=>'<table><thead><tr>'+head.map(c=>'<th>'+c+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
      const bar=(n,max)=>'<i style="width:'+Math.min(100,100*n/Math.max(1,max))+'%"></i>';
      const [,prev,now]=x.bills,peak=Math.max(...x.projections.map(v=>v.pv));
      title.textContent="Achats EDF · "+pct(x.complete[2]/x.complete[1]-1)+" de février à novembre 2026 vs 2025";
      const months=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
      const highest=Math.max(...x.rows.flat().map(r=>r[0]));
      out.innerHTML='<h3>Production et économies simulées sur douze mois</h3>'+
        table(["kWc","kWh/an","Direct","Net"],x.projections.map((v,i)=>[fmt(v.kw,1)+[""," ✓"," *"][i],fmt(v.pv)+bar(v.pv,peak),eur(v.solar),eur(v.net)]))+
        '<details><summary>Hypothèses des scénarios et extensions</summary><p>✓ Puissance installée · * Projet '+fmt(p.projet[0]).replace(/\s/g,"")+' à confirmer. '+x.steps.map(([m,k])=>m+" · "+fmt(k,1)+" kWc").join(" → ")+'. Les dates indiquent le premier mois retenu pour chaque puissance.</p>'+
        '<p>Profil mensuel Deye 2026 ramené à 1 kWc, décembre extrapolé sur 31 jours. Rendement proportionnel et part directe fixe de '+fmt(share)+' %. '+(tempo?'Prix HP historiques pondérés chaque mois par les achats HP bleu, blanc et rouge des index disponibles. Approximation sensible aux jours manquants, notamment en janvier. Les achats ne décrivent pas exactement les heures solaires.':'Prix fixe de '+fmt(price,4)+' €/kWh.')+' Solde batteries supposé '+eur(battery)+'/an dans chaque scénario. Modifier les curseurs dans « Régler la simulation annuelle ». L’extension peut augmenter le surplus injecté et réduire la part directe.</p></details>'+
        '<h3>Achats sur le réseau · kWh</h3>'+
        table(["Période","2024","2025","2026"],[["Fév–nov",...x.complete.map(n=>fmt(n))],...months.map((m,i)=>[m,...x.rows.map((r,j)=>fmt(r[i][0])+(r[i][1]?" *":j===2&&i===11?" †":"")+bar(r[i][0],highest))]),["Cumul",...x.totals.map((v,i)=>fmt(v)+(i===2?" †":""))]]).replace("<table>",'<table class="month74">')+
        '<p>* Estimation EDF · † Jusqu’au '+fmt(p.decembre[0])+' décembre 2026. Février à novembre 2026 comparé à 2024 · '+pct(x.complete[2]/x.complete[0]-1)+'. Les variations incluent les changements d’usage et de météo.</p>'+
        '<details><summary>Contrôle des relevés et de janvier</summary><p>Contrôle 2026 · '+fmt(p.jours[0])+' jours relevés, '+fmt(p.jours[1])+' kWh. Janvier est compté une seule fois au total mensuel estimé. Les index donnent '+fmt(p.janvier[0])+' kWh du 7 au 22, les relevés quotidiens '+fmt(p.janvier[1])+' kWh du 23 au 31. Aucun jour manquant reconstitué.</p></details>'+
        '<h3>Factures d’électricité · périodes closes le 9 septembre</h3>'+
        table(["Fin","kWh","TTC","Écart¹"],x.bills.map(([k,c,e],i)=>[2024+i,fmt(k),eur(c),e===null?"—":fmt(e)]))+
        '<details><summary>Rapprochement des factures et des index</summary><p>¹ Index du 10 septembre moins volumes facturés, en kWh sur la période. Écarts à vérifier. Hors gaz et prestation ponctuelle de 2024.</p>'+
        '<p>2026 moins 2025 · <b>'+eur(now[1]-prev[1])+'</b> sur la facture et <b>'+eur(x.delta)+'</b> à prix constants sur l’énergie seule (six tarifs moyens de la facture 2026, accise et TVA incluses). Ces écarts ne permettent pas d’isoler le gain solaire.</p></details>';
      out.querySelectorAll?.("details").forEach((d,i)=>d.open=!!expanded[i]);
      this.table24=x;
      this.forecast74={year:p.projet[0],...x.projections[2],tempo,share,battery,jan:p.hp[0][0],reduction:100*(1-x.complete[2]/x.complete[1])};
      this.cards74();
    }catch{
      this.forecast74=null;this.table24=null;this.cards74();
      title.textContent="Bilan EDF à vérifier";
      out.textContent="Format ou valeurs incohérentes dans solvya_bilan.json.";
    }
  }
  annual75(){
    const node=this.shadowRoot.getElementById("annual75")?.querySelector?.(".top74");
    if(!node)return;
    const f=this.forecast74,x=this.actual74,v=this.fixed75;
    const num=(n,d)=>n.toLocaleString("fr-FR",{minimumFractionDigits:d,maximumFractionDigits:d});
    const money=n=>num(n,2)+" €";
    const tile=(icon,title,value,note,color)=>'<article style="--t74:'+color+'"><ha-icon aria-hidden="true" icon="mdi:'+icon+'"></ha-icon>'+title+'<b>'+value+'</b><small>'+note+'</small></article>';
    const html=tile("solar-power","Production 2026",x?.recorded>0||v?.valid?num(x.recorded,1)+" kWh":"—","Deye · relevés importés","#ffda79")+
      tile("cash",v?.amount<0?"Surcoût simulé 2026":"Économies simulées 2026",v?.valid?money(Math.abs(v.amount)):"—",v?.valid?v.share+" % direct · "+num(v.price,4)+" €/kWh":"Profil Deye incomplet",v?.amount<0?"#ffa0ad":"#76f0ce")+
      tile("transmission-tower",f?.reduction<0?"Hausse des achats EDF":"Baisse des achats EDF",f?num(Math.abs(f.reduction),1)+" %":"—","Fév.–nov. 2026 vs 2025",f?.reduction<0?"#ffa0ad":"#7ad8ff")+
      tile("chart-line",f?"Projection "+f.year:"Projection annuelle",f?money(f.net):"—",f?num(f.kw,1)+" kWc · "+(f.tempo?"Tempo HP 2026":"prix fixe")+" · "+f.share+" % direct":"Bilan privé indisponible",f?.net<0?"#ffa0ad":"#c0b3ff");
    if(node.innerHTML!==html)node.innerHTML=html;
  }
  cards74(){
    this.investment24();
    this.annual75();
    const node=this.shadowRoot.getElementById("metrics74");
    if(!node?.querySelector)return;
    const x=this.actual74,f=this.forecast74,c=x?.comparison;
    const price=n=>n.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
    const signed=n=>Math.abs(n)<.005?price(0):(n>0?"+":"−")+price(Math.abs(n));
    const badge=(name,value,note,color)=>'<article style="--t74:'+(value<-.005?"#ff9aaa":color)+'">'+name+'<b>'+(Number.isFinite(value)?signed(value):"—")+'</b><small>'+note+'</small></article>';
    const scope=x?.count?x.count+(x.count===1?" cycle · ":" cycles · ")+x.year:"Cycles en attente";
    const forecast=f?badge("Simulation "+f.year,f.net,f.kw+" kWc · "+f.share+" % direct · "+(f.tempo?"HP Tempo 2026 (janv. "+f.jan+" j)":"prix fixe")+" · batteries "+signed(f.battery)+"/an","#a5caff"):
      badge("Projection annuelle",x?.annual,"Historique · "+(x?.ready||0)+"/4 saisons","#a5caff");
    const top=badge("Gain solaire direct",x?.count?x.solar:null,scope,"#ffda79")+
      badge("Batteries · net",x?.count?x.net:null,"Recharge EDF déduite","#b6acff")+
      badge("Solde estimé",x?.count?x.total:null,scope,"#73f1ce")+forecast;
    const head=node.querySelector(".top74"),body=node.querySelector(".compare74");
    if(head.innerHTML!==top)head.innerHTML=top;
    if(!c?.count){
      body.innerHTML="<p>Comparaison des coûts en attente de cycles avec achats et production détaillés.</p>";
      return;
    }
    const ratio=c.pv>0?(100*Math.min(1,c.retained/c.pv)).toLocaleString("fr-FR",{maximumFractionDigits:1})+" %":"—";
    const costs=[c.paid+c.net+c.solar,c.paid+c.net,c.paid];
    const max=Math.max(.01,...costs);
    const opened=body.querySelector("details")?.open;
    body.innerHTML='<details'+(opened?" open":"")+'><summary>Autoconsommation estimée · '+ratio+'　 |　 Coût avec et sans installation · '+c.count+(c.count===1?" cycle sur ":" cycles sur ")+x.count+'</summary>'+
      costs.map((v,i)=>'<div class="cost74"><span>'+["Sans solaire ni batteries","Solaire seul","Solaire et batteries"][i]+'</span><span>'+price(Math.max(0,v))+'</span><i style="width:'+Math.max(0,v/max*100)+'%;background:'+["#69bfff","#ffcd6b","#64e4c1"][i]+'"></i></div>').join("")+
      '<p>Énergie aux six tarifs Tempo sur les mêmes plages suivies, hors abonnement. À besoins identiques, le calcul retire la recharge réseau, rétablit les achats évités par la décharge, puis ajoute le solaire direct. Les coûts sont estimés, hors usure, revente et évolution du stock.</p>'+
      '<p>Autoconsommation = production conservée sur place, stockage compris, divisée par la production suivie. La part solaire directe du scénario reste réglable. Les cycles sans détail des imports sont exclus de ce comparatif.</p></details>';
  }
  gains69(today){
    const year=Number(today.slice(0,4)),start=Date.UTC(year,0,1);
    const days=(Date.UTC(year+1,0,1)-start)/86400000;
    const elapsed=(Date.parse(today)-start)/86400000;
    const seasons=["Hiver","Printemps","Été","Automne"].map(name=>
      ({name,days:0,expected:0,ready:true,months:new Set(),count:0,pv:0,solar:0,net:0}));
    const season=m=>seasons[Math.floor((m%12)/3)];
    // Use the Deye profile as a seasonal reference, with at least 90% of
    // civil dates in every month unless an actual monthly total exists.
    const daily=Array.from({length:12},()=>({sum:0,count:0}));
    for(const [key,row] of this.dailySolar2026||[]){
      if(!key.startsWith("2026-")||!Number.isFinite(row.deye_kwh)||row.deye_kwh<0)continue;
      const slot=daily[Number(key.slice(5,7))-1];
      if(slot){slot.sum+=row.deye_kwh;slot.count++;}
    }
    let recorded=0;
    for(let m=1;m<=12;m++){
      const s=season(m),ref=this.deyeMonthly2026?.get("2026-"+String(m).padStart(2,"0"));
      const n=new Date(Date.UTC(year,m,0)).getUTCDate(),base=new Date(Date.UTC(2026,m,0)).getUTCDate();
      const v=daily[m-1];
      s.days+=n;
      if(Number.isFinite(ref)&&ref>=0){s.expected+=ref*n/base;recorded+=ref;}
      else{
        recorded+=v.sum;
        if(v.count<base*.9)s.ready=false;
        else s.expected+=v.sum*n/v.count;
      }
    }
    const monthly=Array.from({length:12},()=>({count:0,total:0}));
    let count=0,net=0,solar=0,grid=0,stock=0,known=0,legacy=0,legacyNet=0;
    const comparison={count:0,pv:0,retained:0,paid:0,solar:0,net:0};
    // Keep the YTD total separate from the rolling seasonal sample.
    const since=Date.parse(today)-days*86400000;
    for(const key of Object.keys(this.archive48||{})){
      if(!/^\d{4}-\d\d-\d\d$/.test(key)||key>=today||Date.parse(key)<since)continue;
      const r=this.cycle68(key,today);
      if(!Number.isFinite(r.net))continue;
      const current=key.startsWith(year+"-");
      if(current){legacy++;legacyNet+=r.net;}
      if(!r.installation)continue;
      const v=r.installation,m=Number(key.slice(5,7)),s=season(m);
      s.count++;s.months.add(m);s.net+=r.net;s.solar+=v.solar;s.pv+=v.pv;
      if(!current)continue;
      if(r.comparison){
        comparison.count++;comparison.pv+=v.pv;comparison.retained+=r.comparison.retained;
        comparison.paid+=r.comparison.paid;comparison.solar+=v.solar;comparison.net+=r.net;
      }
      monthly[m-1].count++;monthly[m-1].total+=v.solar+r.net;
      count++;solar+=v.solar;grid+=v.grid;net+=r.net;
      if(Number.isFinite(r.stock)){known++;stock+=r.stock;}
    }
    const ready=seasons.filter(s=>s.ready&&s.count>=7&&s.months.size===3&&s.pv>0);
    const annual=ready.length===4?ready.reduce((sum,s)=>sum+s.expected*s.solar/s.pv+s.days*s.net/s.count,0):null;
    return {comparison,monthly,year,days,elapsed,count,solar,grid,net,total:solar+net,legacy,legacyNet,annual,recorded,
      seasons,ready:ready.length,stock:count&&known===count?stock:null};
  }
  render69(today){
    const box=this.shadowRoot?.getElementById("gain69");
    if(!box||!box.querySelector)return;
    const deps=[today,this.archive48,this.status48,this.charge51,this.discharge51,box,this.dailySolar2026,this.deyeMonthly2026];
    if(this.cache69&&deps.every((v,i)=>v===this.cache69[i]))return;
    this.cache69=deps;
    if(this.preset241)this.preview241();
    const x=this.gains69(today);
    this.actual74=x;
    const euro=n=>Math.abs(n).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
    const signed=n=>Math.abs(n)<.005?euro(0):(n>0?"+":"−")+euro(n);
    const kwh=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    const amount=x.count?x.total:null;
    const state=this.status48?.startsWith("Archive inaccessible")?"Archive inaccessible · vérifier les droits":
      !this.archive48?"Lecture des données…":!x.elapsed?"En attente du premier cycle de l’année":"En attente de cycles avec détail solaire";
    box.style.setProperty("--tone69",amount<-.005?"#ff99ad":"#75efd0");
    const put=(key,text)=>{const node=box.querySelector("."+key);if(node)node.textContent=text;};
    put("label69","Cycles suivis · "+(amount<-.005?"Surcoût estimé":amount>=.005?"Gain net estimé":"Bilan estimé")+" · "+x.year);
    put("value69",amount===null?"—":signed(amount));
    const forecast=x.annual===null? "Projection saisonnière en attente · "+x.ready+"/4 saisons":"Projection saisonnière ≈ "+signed(x.annual);
    put("note69",(x.count?x.count+" / "+x.elapsed+" cycles suivis":state)+(x.annual===null?"":" · "+forecast));
    const read=(id,base)=>Number(box.querySelector("#"+id)?.value??base);
    const share=read("share71",50),price=read("price71",.1654),battery=read("battery71",0);
    const rate=price.toFixed(4).replace(".",",");
    const solar=x.recorded*share/100*price;
    put("share71",share+" %");put("price71",rate+" €/kWh");put("battery71",signed(battery));
    const valid=x.seasons.every(s=>s.ready);
    const simulated=solar+battery;
    this.fixed75={valid,amount:simulated,price,share};
    if(this.data73)this.render73();else this.cards74();
    box.style.setProperty("--annual72",valid&&simulated<-.005?"#ffa0ad":"#ffda79");
    put("title72",(valid&&simulated<-.005?"Surcoût":"Économies")+" à prix fixe · base 2026");
    put("scenario71",valid?"≈ "+signed(simulated)+" / an":"—");
    put("basis72",valid?"Deye 2026 · "+kwh(x.recorded)+" · "+share+" % en direct à "+rate+" €/kWh · batteries "+signed(battery)+"/an":"Profil Deye 2026 incomplet · simulation indisponible");
    put("calc71",valid?"Base Deye 2026 renseignée · "+kwh(x.recorded)+" × "+share+" % × "+rate+" €/kWh = "+signed(solar)+" de solaire direct. Les jours manquants ne sont pas extrapolés.":"Chaque mois doit avoir un total ou au moins 90 % de jours renseignés.");
    const chart=box.querySelector(".chart71");
    const max=Math.max(.01,...x.monthly.map(r=>Math.abs(r.total)));
    if(chart)chart.innerHTML=x.count?'<b>Solde mensuel estimé · cycles suivis uniquement</b>'+x.monthly.map((r,i)=>{
      if(!r.count)return "";
      const w=Math.abs(r.total)<.005?0:50*Math.abs(r.total)/max,c=r.total<0?"#ffa0ad":"#75efd0";
      return '<div class="row71"><div>'+["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"][i]+' · '+r.count+' j</div><span><i style="background:'+c+';width:'+w+'%;margin-left:'+(r.total<0?50-w:50)+'%"></i></span><b style="color:'+c+'">'+signed(r.total)+'</b></div>';
    }).join("")+'<p>Les mois sans cycle complet sont masqués.</p>':"";
    const line=(name,v)=>'<div>'+name+'<b class="'+(v<-.005?"debit70":"")+'">'+signed(v)+'</b></div>';
    const items=box.querySelector(".items70");
    if(items)items.innerHTML=x.count?
      line("Solaire direct",x.solar)+line("Achats évités par décharge",x.net+x.grid)+
      line("Recharge EDF déduite",-x.grid)+line("Dont batteries, net",x.net):
      x.legacy?line("Batteries seules · "+x.legacy+" cycles",x.legacyNet):"";
    put("season70",forecast+" · "+x.seasons.map(s=>s.name+" "+s.count+" j").join(" · ")+
      ". Profil Deye 2026 · "+(x.recorded?kwh(x.recorded)+" renseignés":"en attente")+".");
    put("math69","Total = solaire direct + solde des batteries, recharge EDF déjà déduite. Cycles de 22 h à 22 h rattachés à la date de fin, avec au moins 95 % de mesures tarifées par plage. Rendements charge et décharge "+(this.charge51||95)+" % et "+(this.discharge51||95)+" %. "+
      (x.stock===null?"Stock incomplet.":"Variation du stock "+kwh(x.stock)+".")+" Hors valeur du stock, usure, abonnement et revente."+
      (x.count&&x.legacy>x.count?" "+(x.legacy-x.count)+" cycles sans détail solaire exclus du total.":""));
    put("limit69","Projection indicative sur les "+x.days+" derniers jours · au moins 7 cycles par saison et chaque mois représenté. Le profil Deye exige un total mensuel ou 90 % des jours par mois. Chaque saison applique la valeur solaire directe par kWh produit au profil Deye ramené au mois complet, et le solde moyen des batteries au nombre de jours. Les tarifs Tempo observés, la météo et la fréquence des jours rouges peuvent varier.");
  }
  render63(){
    const node=this.shadowRoot.getElementById("simple63");
    if(!node||!this._hass)return;
    const day=this.parisToday();
    if(this.section==="nexus"&&this.shadowRoot.getElementById("gain69")?.querySelector){this.readArchive48();this.render69(day);}
    if(!this.busy63&&(day!==this.day63||Date.now()>=this.next63))this.read63(day);
    const data=this.data63?.day===day?this.data63:null;
    const energy=id=>{
      const m=this.metricFromEntity("sensor.solvya_"+id+"_jour",["kWh","Wh"]);
      return m&&m.value>=0?m.value*(m.unit==="Wh"?0.001:1):null;
    };
    const card=(ink,icon,title,value,caption,estimate=false)=>{
      const label=Number.isFinite(value)?(estimate?"≈ ":"")+value.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh":"—";
      return '<article style="--ink:'+ink+'"><div><ha-icon icon="mdi:'+icon+'"></ha-icon>'+title+'</div><strong>'+label+'</strong><small>'+caption+'</small></article>';
    };
    const t=this.tempoStatus(),tom=this.tempoTomorrow();
    const active=/^(bleu|blanc|rouge)_(hc|hp)$/.exec(this._hass.states?.["select.solvya_tempo_achat_jour"]?.state);
    const hc=t.hc??(active?active[2]==="hc":null);
    const badge=(name,raw)=>{
      const [color,bg,fg]=new Map([
        ["bleu",["Bleu","#1458bd","white"]],["blanc",["Blanc","#f2f7ff","#092035"]],
        ["rouge",["Rouge","#b92241","white"]]
      ]).get(String(raw).trim().toLowerCase())||["En attente","#233c51","#dfebff"];
      return '<div class="day63">'+name+'<b style="background:'+bg+';color:'+fg+'">'+color+'</b></div>';
    };
    const html='<h2>Aujourd’hui · depuis minuit</h2><div class="cards63">'+
      card("#79d6ff","transmission-tower","Achats réseau",energy("achat_edf"),"EDF · recharge des batteries comprise")+
      this.offgrid64(data,day)+
      card("#ffd375","solar-power","Production solaire",energy("production_solaire"),"Mesure du compteur solaire Shelly")+
      '</div><div class="tempo63"><div><h2>EDF Tempo</h2><small>'+
      (hc===null?"Période inconnue":hc?"Heures creuses":"Heures pleines")+'</small></div>'+
      badge("Aujourd’hui",t.color)+badge("Demain",tom.valid?tom.color:null)+'</div>';
    const display=html+this.split24(data);
    if(node.content63!==display){
      const open=node.querySelector?.(".box24")?.open;
      node.innerHTML=display;node.content63=display;
      if(open&&node.querySelector(".box24"))node.querySelector(".box24").open=true;
    }
  }
  isyPowerPv3Watts(){
    const id=this.cfg?.isypower_pv3||
      "sensor.isypower_cloud_villers_12308_551800006e46_isypower_cloud_villers_12308_551800006e46_pv3";
    const e=this._hass?.states?.[id];
    if(!e||["unknown","unavailable",""].includes(e.state))return null;
    const value=Number(e.state),unit=e.attributes?.unit_of_measurement;
    if(!Number.isFinite(value)||value<0||!["W","kW"].includes(unit))return null;
    return value*(unit==="kW"?1000:1);
  }
  solarPowerCombined(){
    const main=this.power("solar"),pv3=this.isyPowerPv3Watts();
    if(main===null||main<0||pv3===null)return null;
    return main+pv3;
  }
  renderIsyPowerPv3(){
    const id=this.cfg?.isypower_pv3||
      "sensor.isypower_cloud_villers_12308_551800006e46_isypower_cloud_villers_12308_551800006e46_pv3";
    const entity=this._hass?.states?.[id];
    const raw=entity?.state,unit=entity?.attributes?.unit_of_measurement;
    // PV3 can be power or energy. No implicit conversion and no double-counting.
    const n=Number(raw);
    const valid=entity&&raw!==""&&raw!=="unknown"&&raw!=="unavailable"&&
      Number.isFinite(n)&&["W","kW","Wh","kWh"].includes(unit);
    const value=valid?n.toLocaleString("fr-FR",{maximumFractionDigits:2})+" "+unit:"Mesure indisponible";
    const combined=this.solarPowerCombined();
    const principal=this.power("solar");
    for(const node of this.shadowRoot?.querySelectorAll("[data-solar-combined]")||[]){
      node.textContent=combined===null?"Calcul indisponible":this.fmt(combined,"W");
    }
    for(const node of this.shadowRoot?.querySelectorAll("[data-solar-breakdown]")||[]){
      node.textContent=principal===null?"Production principale indisponible":
        this.fmt(principal,"W")+" principal + "+
        (this.isyPowerPv3Watts()===null?"PV3 indisponible":this.fmt(this.isyPowerPv3Watts(),"W")+" iSyPower PV3");
    }
    for(const node of this.shadowRoot?.querySelectorAll("[data-isypower-pv3]")||[]){
      node.textContent=value;
      node.title=valid?"Source : "+id+" · séparée du total solaire":
        "Vérifier la mesure et son unité W/kW/Wh/kWh : "+id;
    }
  }
  renderClimate(){
    // Sensor IDs explicitly supplied by the homeowner; never infer or estimate values.
    const root=this.shadowRoot;if(!root)return;
    const entries=[
      ["outdoor-temp","sensor.maison_villers_teperature_exterieure_temperature","°C",-55,65],
      ["outdoor-humidity","sensor.maison_villers_teperature_exterieure_humidite","%",0,100],
      ["indoor-temp","sensor.shellyhtg3_e4b3233c7314_temperature","°C",-20,60],
      ["indoor-humidity","sensor.shellyhtg3_e4b3233c7314_humidity","%",0,100]
    ];
    let available=0;
    for(const [key,id,unit,min,max] of entries){
      // Temperatures below 0 °C are valid outdoors; unlike power metrics,
      // climate sensors must not reject negative numbers.
      const state=this._hass?.states?.[id];
      const v=state&&state.attributes?.unit_of_measurement===unit&&
        !["unknown","unavailable",""].includes(state.state)?
        Number(state.state):null;
      const valid=v!==null&&Number.isFinite(v)&&v>=min&&v<=max;
      for(const node of root.querySelectorAll('[data-climate="'+key+'"]')){
        node.textContent=valid?v.toLocaleString("fr-FR",{maximumFractionDigits:1})+
          (unit==="°C"?" °C":" %"):"—";
        node.title=valid?"Mesure : "+id:"Capteur indisponible ou unité non reconnue : "+id;
      }
      if(valid)available++;
    }
    const note=root.querySelector('[data-climate="status"]');
    if(note)note.textContent=available===4?
      "4 mesures directes Home Assistant · affichage en temps réel.":
      available+"/4 mesures disponibles · aucune valeur manquante estimée.";
  }
  // V0.14 read-only cockpit: never call services, switches or HEMS controls.
  // Five factual readings on the global landing page. Never present grid
  // imports as total home consumption or a partial SOC as a complete SOC.
  // Page Production and Consommation: read-only, scoped to existing data.
  // Empty dates are not treated as 0 kWh. Deye monthly export replaces,
  // rather than adds to, overlapping daily Deye CSV entries.
  // A daily energy sensor is not interchangeable with PV3's instantaneous W.
  // Read only valid kWh/Wh states; never infer energy from a power reading.
  liveIsyPowerDailyKwh(){
    const id="sensor.isypower_cloud_villers_12308_production_jour";
    const metric=this.metricFromEntity(id,["kWh","Wh"]);
    return metric?metric.value*(metric.unit==="Wh"?0.001:1):null;
  }
  parisToday(){
    const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",
      year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const get=k=>parts.find(p=>p.type===k)?.value;
    return get("year")+"-"+get("month")+"-"+get("day");
  }
  renderGlobalCategories(){
    const root=this.shadowRoot;if(!root)return;
    const set=(id,value)=>{const node=root.getElementById(id);if(node)node.textContent=value;};
    const measurement=id=>{
      const metric=this.metricFromEntity(id,["kWh","Wh"]);
      return metric?metric.value*(metric.unit==="Wh"?.001:1):null;
    };
    const kwh=v=>v===null||v===undefined?"—":v.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    const annual=this.solarPotential2026(null);
    set("sv-focus-solar-day",kwh(measurement("sensor.solvya_production_solaire_jour")));
    const isyLive=this.liveIsyPowerDailyKwh();
    set("sv-focus-isy-day",kwh(isyLive));
    set("sv-focus-isy-day-source",isyLive===null?
      "Capteur iSyPower journalier indisponible ou unité non reconnue (kWh/Wh)":
      "Mesure du jour en direct · 1 panneau 500 Wc · non ajoutée au Shelly");
    set("sv-focus-deye-year",annual.coveredMonths?kwh(annual.kwh):"—");
    set("sv-focus-deye-coverage",annual.coveredMonths+
      "/12 mois documentés Deye · mois parfois incomplets");
    set("sv-focus-isy-year","26,64 kWh");
    set("sv-focus-consumption-day",kwh(measurement("sensor.solvya_achat_edf_jour")));
    set("sv-focus-injection-day",kwh(measurement("sensor.solvya_injection_edf_jour")));
    const edf=this.edfData;
    set("sv-focus-consumption-year",edf?.count?kwh(edf.sum):"—");
    set("sv-focus-consumption-coverage",edf?
      edf.count+" journées EDF connues · "+(edf.note||"achats uniquement"):
      "Historique EDF non disponible");
    const names=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
    const pv=names.map((name,i)=>{
      const prefix="2026-"+String(i+1).padStart(2,"0");
      const data=this.solarPotential2026(prefix);
      return {name,value:data.coveredMonths?data.kwh:null,
        extra:data.days?data.days+" journées documentées":"export mensuel Deye"};
    });
    const grid=names.map((name,i)=>{
      const m=edf?.months?.[i];
      return {name,value:m&&m.count?m.sum:null,
        extra:m?m.note||m.count+" journées mesurées":"pas de relevé"};
    });
    const draw=(id,records,tone)=>{
      const host=root.getElementById(id);
      if(!host)return;
      host.replaceChildren();
      const max=Math.max(1,...records.filter(p=>p.value!==null).map(p=>p.value));
      records.forEach((point,i)=>{
        const col=document.createElement("div");col.className="sv-focus-month";
        const value=document.createElement("span");value.className="sv-focus-month-value";
        value.textContent=point.value===null?"—":
          point.value.toLocaleString("fr-FR",{maximumFractionDigits:0});
        const track=document.createElement("div");track.className="sv-focus-month-track";
        const bar=document.createElement("div");bar.className="sv-focus-month-bar "+tone;
        bar.style.height=point.value===null?"0px":Math.max(2,Math.round(point.value/max*112))+"px";
        track.append(bar);
        const label=document.createElement("small");label.textContent=point.name;
        col.title=point.name+" 2026 : "+(point.value===null?"aucune valeur documentée":
          kwh(point.value)+" · "+point.extra);
        col.append(value,track,label);host.append(col);
      });
    };
    draw("sv-focus-production-chart",pv,"solar");
    draw("sv-focus-consumption-chart",grid,"blue");
    set("sv-focus-production-note",annual.coveredMonths+
      "/12 mois avec production Deye documentée ; certains mois sont partiels. SolarMan et Deye ne sont pas cumulés.");
    set("sv-focus-consumption-note",edf?
      edf.count+" jours de consommation réseau relevés en 2026, "+edf.missing+
      " jours explicitement absents du fichier. Les mois sans relevé restent vides.":
      "Historique EDF indisponible : aucune valeur inventée.");
  }
  updateSummaryCurveButtons(){
    const root=this.shadowRoot;if(!root)return;
    const available=new Set((this.historySeries||[]).map(d=>d.key));
    for(const button of root.querySelectorAll("[data-curve]")){
      button.setAttribute("aria-pressed",String(this.summaryCurveVisible[button.dataset.curve]!==false));
      button.dataset.available=String(available.has(button.dataset.curve));
    }
  }
  renderCompareEnergy(){
    const root=this.shadowRoot,chart=root?.getElementById("sv-compare-chart"),rows=root?.getElementById("sv-compare-rows");
    if(!chart||!rows)return;
    chart.replaceChildren();rows.replaceChildren();
    const source=this.compareEnergySource,select=root.getElementById("sv-compare-source");
    if(select&&select.value!==source)select.value=source;
    const explain=root.getElementById("sv-compare-explanation");
    if(source!=="gaz"){
      explain.textContent=source==="edf"?
        "Achats EDF : seul l'historique 2026 est actuellement intégré. Les kWh mensuels de 2025 ne sont pas disponibles ici.":
        "Production solaire Deye : seules les données mensuelles 2026 sont intégrées. Les kWh mensuels de 2025 ne sont pas disponibles ici.";
      const msg=document.createElement("p");msg.className="sv-compare-empty";
      msg.textContent="Aucune comparaison chiffrée n'est affichée sans relevés 2025 vérifiés.";
      chart.append(msg);return;
    }
    const gas=this._hass?.states?.["sensor.gazpar_card"]?.attributes?.monthly;
    const entries=Array.isArray(gas)?gas:[];
    const valid=(year,month)=>{
      const key=year+"-"+String(month).padStart(2,"0")+"-01";
      const r=entries.find(x=>x.start_date===key);
      if(!r||r.energy_kwh===null||r.energy_kwh===undefined||r.energy_kwh==="")return null;
      const n=Number(r.energy_kwh);return Number.isFinite(n)&&n>=0?n:null;
    };
    const today=this.parisToday().slice(0,7);
    const data=Array.from({length:12},(_,i)=>{
      const month=i+1,key="2026-"+String(month).padStart(2,"0");
      return {month,a:valid(2025,month),b:valid(2026,month),partial:key===today,future:key>today};
    });
    const comparable=data.filter(r=>r.a!==null&&r.b!==null&&!r.partial&&!r.future);
    if(!comparable.length){
      explain.textContent="Aucun mois complet commun disponible depuis Gazpar2MQTT.";
      const p=document.createElement("p");p.className="sv-compare-empty";
      p.textContent="Les historiques mensuels 2025 et 2026 ne sont pas tous deux disponibles.";
      chart.append(p);return;
    }
    const fmt=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2});
    const sumA=comparable.reduce((n,r)=>n+r.a,0),sumB=comparable.reduce((n,r)=>n+r.b,0);
    const delta=sumB-sumA;
    explain.textContent=comparable.length+" mois complets comparables · "+
      fmt(sumA)+" kWh (2025) contre "+fmt(sumB)+" kWh (2026) · "+
      (delta>0?"+":"")+fmt(delta)+" kWh"+
      (sumA>0?" ("+(delta>0?"+":"")+fmt(delta*100/sumA)+" %)":"")+
      ". Le mois en cours est exclu du total. Aucune correction météo.";
    const NS="http://www.w3.org/2000/svg",svg=document.createElementNS(NS,"svg");
    svg.setAttribute("viewBox","0 0 760 244");
    svg.setAttribute("role","img");
    svg.setAttribute("aria-label","Comparaison mensuelle des relevés gaz GRDF 2025 et 2026");
    const add=(name,attrs,content)=>{
      const el=document.createElementNS(NS,name);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
      if(content!==undefined)el.textContent=content;
      svg.append(el);return el;
    };
    const visible=data.filter(r=>r.a!==null||r.b!==null);
    const max=Math.max(1,...visible.flatMap(r=>[r.a,r.b].filter(n=>n!==null)));
    const W=760,H=244,L=55,R=15,T=16,B=43,dx=(W-L-R)/12,h=H-T-B;
    const y=n=>H-B-n*h/max,labels=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Aoû","Sep","Oct","Nov","Déc"];
    for(let i=0;i<5;i++){
      const n=max*i/4,yy=y(n);
      add("line",{x1:L,x2:W-R,y1:yy,y2:yy,stroke:"#a5c5d5",opacity:".17"});
      add("text",{x:5,y:yy+3,fill:"#b8d7e3","font-size":11},Math.round(n).toLocaleString("fr-FR"));
    }
    data.forEach((r,i)=>{
      const mid=L+(i+.5)*dx,width=dx*.26;
      add("text",{x:mid,y:H-10,fill:"#beddeb","font-size":11,"text-anchor":"middle"},labels[i]);
      for(const [year,value,shift,color] of [[2025,r.a,-.58,"#44c4df"],
        [2026,r.b,.58,r.partial?"#dda45e":"#ae94f1"]]){
        if(value===null)continue;
        const height=Math.max(1,value/max*h);
        const bar=add("rect",{x:mid+shift*width-width/2,y:H-B-height,
          width,height,rx:2,fill:color,opacity:r.partial&&year===2026?".72":"1"});
        const title=document.createElementNS(NS,"title");
        title.textContent=labels[i]+" "+year+" : "+fmt(value)+" kWh"+
          (r.partial&&year===2026?" (mois en cours, non comparable)":"");
        bar.append(title);
      }
    });
    chart.append(svg);
    const legend=document.createElement("div");legend.className="sv-compare-legend";
    for(const [name,color] of [["■ 2025","#44c4df"],["■ 2026","#ae94f1"],
      ["■ 2026 incomplet","#dda45e"]]){
      const el=document.createElement("span");el.textContent=name;el.style.color=color;legend.append(el);
    }
    chart.append(legend);
    const tableHead=document.createElement("div");tableHead.className="sv-compare-row sv-compare-row-head";
    for(const val of ["Mois","2025","2026","Différence"]){
      const el=document.createElement("strong");el.textContent=val;tableHead.append(el);
    }
    rows.append(tableHead);
    for(const r of data){
      if(r.a===null&&r.b===null)continue;
      const delta=r.a!==null&&r.b!==null?r.b-r.a:null;
      const row=document.createElement("div");row.className="sv-compare-row";
      for(const [i,val] of [labels[r.month-1]+(r.partial?" *":""),
        r.a===null?"—":fmt(r.a)+" kWh",
        r.b===null?"—":fmt(r.b)+" kWh",
        delta===null?"—":(delta>0?"+":"")+fmt(delta)+" kWh"].entries()){
        const col=document.createElement("span");col.textContent=val;
        if(i===3&&delta!==null)col.className=r.partial?"sv-compare-partial":
          delta<0?"sv-compare-less":delta>0?"sv-compare-more":"";
        row.append(col);
      }
      rows.append(row);
    }
    if(data.some(r=>r.partial&&r.b!==null)){
      const p=document.createElement("p");p.className="sv-six-note";
      p.textContent="* Mois 2026 encore incomplet : écart informatif uniquement, non inclus dans le total comparatif.";
      rows.append(p);
    }
  }
  renderSixUpgrade(){
    this.renderCompareEnergy();
    const root=this.shadowRoot;if(!root)return;
    const set=(id,v)=>{const el=root.getElementById(id);if(el)el.textContent=v;};
    const fmt=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2});
    const euro=n=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
    const today=this.parisToday(),cost=today.startsWith("2026-")?this.financeDay2026(today):this.liveTempo2026(today);
    const fixed=today.startsWith("2026-")?this.subscriptionDaily2026(today):null;
    const live=this.liveTempo2026(today),diagnostic=root.getElementById("sv-six-tempo-diagnostic");
    const amount=Number.isFinite(cost?.cost)?cost.cost:null;
    const subscription=Number.isFinite(fixed)?fixed:null;
    set("sv-six-day-electric",amount===null?"—":euro(amount));
    set("sv-six-day-subscription",subscription===null?"—":euro(subscription));
    set("sv-six-day-total",amount===null||subscription===null?"—":euro(amount+subscription));
    set("sv-six-day-note",amount===null?
      "Électricité non chiffrée · abonnement seul connu. Ouvrir le diagnostic Tempo pour identifier la mesure manquante.":
      "Coût "+(cost.source||"Tempo")+" · "+(cost.unknownExcluded?
        Number(cost.unknownKwh).toLocaleString("fr-FR",{maximumFractionDigits:5})+
        " kWh non classés exclus · ":"")+
      "estimatif, à confirmer sur facture EDF.");
    if(diagnostic){
      diagnostic.replaceChildren();
      const lines=[
        Number.isFinite(fixed)?"Abonnement seul : "+euro(fixed)+" TTC/jour (référence : 19,70 €/mois).":"Abonnement indisponible.",
        Number.isFinite(cost?.cost)?"Coût énergie : "+euro(cost.cost)+" · "+(cost.source||"source non indiquée")+
          (cost.unknownExcluded?" · ESTIMATION : "+Number(cost.unknownKwh).toLocaleString("fr-FR",{maximumFractionDigits:5})+
          " kWh non classés exclus du calcul.":""):
          "Coût énergie : non calculable ; aucun total fictif n'est affiché.",
        !Number.isFinite(cost?.cost)?(live?.reason||"Vérifier six compteurs journaliers Tempo, leur remise à zéro et les six tarifs TTC."):"",
        "Achats EDF, injection et consommation totale maison sont des grandeurs différentes."
      ].filter(Boolean);
      for(const line of lines){const p=document.createElement("p");p.textContent=line;diagnostic.append(p);}
      const source=this._hass?.states?.["select.solvya_tempo_achat_jour"];
      const selected=source?.state||"Indisponible";
      const unknown=this._hass?.states?.["sensor.solvya_tempo_achat_jour_inconnu"];
      const rawUnknown=unknown?.state;
      const buckets=this.tempo2026Keys().map(key=>{
        const suffix=key.replace("_kwh","");
        const entity=this._hass?.states?.["sensor.solvya_tempo_achat_jour_"+suffix];
        const raw=entity?.state;
        return {suffix,raw,valid:entity&&raw!==""&&
          !["unavailable","unknown"].includes(raw)&&
          entity.attributes?.unit_of_measurement==="kWh"&&
          Number.isFinite(Number(raw))&&Number(raw)>=0};
      });
      const more=[
        "Tarif actif : "+selected+" (select.solvya_tempo_achat_jour).",
        "Compteur « inconnu » : "+(unknown?String(rawUnknown)+" "+
          String(unknown.attributes?.unit_of_measurement||"unité absente"):"entité absente")+".",
        "Compteurs des six périodes : "+buckets.filter(x=>x.valid).length+
          "/6 disponibles ("+buckets.filter(x=>!x.valid).map(x=>x.suffix).join(", ")+").",
        Number.isFinite(Number(rawUnknown))&&Number(rawUnknown)>0.005?
          "Action : plus de 5 Wh non classés. Vérifier le sélecteur et l'automatisation Tempo ; le coût provisoire reste suspendu.":
          Number.isFinite(Number(rawUnknown))&&Number(rawUnknown)>0.001?
          "Tolérance provisoire active : jusqu'à 5 Wh non classés exclus du calcul, avec avertissement. L'archivage quotidien reste strict (1 Wh maximum).":
          "Répartition Tempo : aucun écart significatif sur le compteur « inconnu ». Les autres contrôles de validité restent obligatoires."
      ];
      for(const line of more){const p=document.createElement("p");p.className="sv-six-tempo-check";
        p.textContent=line;diagnostic.append(p);}
    }
    const solar=this.solarPowerCombined(),grid=this.power("grid"),battery=this.batteryCharging();
    const charge=battery.charge!==null&&battery.discharge!==null&&battery.charge>=50&&battery.discharge<10;
    const discharge=battery.charge!==null&&battery.discharge!==null&&battery.discharge>=50&&battery.charge<10;
    set("sv-six-flow-solar",solar===null?"Indisponible":fmt(solar)+" W");
    set("sv-six-flow-grid",grid===null?"Indisponible":(grid>=0?"+":"−")+fmt(Math.abs(grid))+" W");
    set("sv-six-flow-battery",charge?"Charge "+fmt(battery.charge)+" W":
      discharge?"Décharge "+fmt(battery.discharge)+" W":
      battery.charge===null||battery.discharge===null?"Indisponible":"Pas de flux net confirmé");
    for(const [id,active,direction] of [
      ["sv-six-flow-solar-link",solar!==null&&solar>=50,"activity"],
      ["sv-six-flow-battery-link",charge||discharge,"activity"],
      ["sv-six-flow-grid-link",grid!==null&&Math.abs(grid)>=50,"unsigned"]]){
      const el=root.getElementById(id);
      if(el){el.dataset.active=String(active);el.dataset.direction=direction;}
    }
    const energy=this.storageEnergy(),coverage=this.storageCoverage();
    const annual=root.getElementById("sv-six-annual-grid");
    if(annual){
      const pv=this.solarPotential2026(null),edf=this.edfData;
      const yearly=this._hass?.states?.["sensor.gazpar_card"]?.attributes?.yearly;
      const gas=Array.isArray(yearly)?yearly.find(r=>r.start_date==="2026-01-01"):null;
      const gasKwh=gas&&Number.isFinite(Number(gas.energy_kwh))&&Number(gas.energy_kwh)>=0?Number(gas.energy_kwh):null;
      const cards=[
        ["☀ Production Deye",pv.coveredMonths?fmt(pv.kwh)+" kWh":"—",pv.coveredMonths+"/12 mois documentés · partiels possibles"],
        ["⚡ Achats EDF",edf?.count?fmt(edf.sum)+" kWh":"—",edf?edf.count+" journées mesurées"+(edf.note?" · complément mensuel inclus":" · achats uniquement"):"Historique indisponible"],
        ["🔥 Gaz GRDF",gasKwh===null?"—":fmt(gasKwh)+" kWh","Relevés différés · année 2026 incomplète"],
        ["€ Coût variable du gaz",gasKwh===null?"—":euro(gasKwh*.1011),
          "Estimation à 0,1011 €/kWh · hors abonnement, sans addition EDF"]
      ];
      annual.replaceChildren();
      for(const [title,value,detail] of cards){
        const art=document.createElement("article");
        for(const [tag,txt] of [["span",title],["strong",value],["small",detail]]){
          const el=document.createElement(tag);el.textContent=txt;art.append(el);
        }
        annual.append(art);
      }
    }
    const advice=root.getElementById("sv-six-advice-content");
    if(advice){
      const t=this.tempoStatus(),tom=this.tempoTomorrow();
      const soc=energy.complete&&energy.accounted>0?100*energy.stored/energy.accounted:null;
      const msgs=[];
      if(String(t.color||"").toLowerCase().includes("rouge")&&t.hc===false)
        msgs.push("Tempo rouge en heures pleines : reporter les usages énergivores si possible.");
      else if(t.hc===true)msgs.push("Heures creuses actives : possibilité de planifier les appareils selon les besoins.");
      else if(t.hc===false)msgs.push("Heures pleines actives : consulter le tarif avant les usages importants.");
      else msgs.push("Période HC/HP inconnue : conseil de tarification suspendu.");
      if(String(tom.color||"").toLowerCase().includes("rouge"))
        msgs.push("Jour rouge demain annoncé : anticiper la réserve Zendure et la recharge Peugeot e-208.");
      if(soc===null)msgs.push("SOC Zendure incomplet : recommandations de recharge suspendues.");
      else if(soc<25)msgs.push("Réserve Zendure inférieure à 25 % : surveiller l'autonomie.");
      else if(soc>95)msgs.push("Batteries presque pleines : surveiller l'excédent solaire.");
      if(solar!==null&&solar>=800)msgs.push("Solaire actif : envisager la recharge VE si la borne est disponible.");
      advice.replaceChildren();
      for(const msg of msgs){const p=document.createElement("p");p.textContent=msg;advice.append(p);}
    }
  }
  renderGlobalSummary(){
    this.updateSummaryCurveButtons();
    this.renderSixUpgrade();
    const root=this.shadowRoot;if(!root)return;
    // Read-only, live header figures. No inferred grid import/export direction.
    const liveSet=(id,value,state)=>{
      const el=root.getElementById(id);
      if(!el)return;
      el.textContent=value;
      el.parentElement?.setAttribute("data-state",state);
    };
    const solar=this.solarPowerCombined();
    const charge=this.batteryCharging();
    const grid=this.power("grid");
    const fmt=v=>Math.round(v).toLocaleString("fr-FR")+" W";
    liveSet("sv-hero-live-solar",solar===null?"Indisponible":fmt(solar),
      solar===null?"unknown":solar>=50?"active":"idle");
    const charging=charge.charge!==null&&charge.discharge!==null&&charge.charge>=50&&charge.discharge<10;
    const discharging=charge.charge!==null&&charge.discharge!==null&&charge.discharge>=50&&charge.charge<10;
    const batteryText=charging?"Charge · "+fmt(charge.charge):
      discharging?"Décharge · "+fmt(charge.discharge):
      charge.charge===null||charge.discharge===null?"Indisponible":
      charge.charge<50&&charge.discharge<50?"Au repos":"Charge / décharge à vérifier";
    liveSet("sv-hero-live-battery",batteryText,charging?"active":discharging?"discharge":"idle");
    liveSet("sv-hero-live-grid",grid===null?"Indisponible":(grid>=0?"+":"−")+fmt(Math.abs(grid)),
      grid===null?"unknown":Math.abs(grid)>=50?"active":"idle");
    const set=(id,v)=>{const node=root.getElementById(id);if(node)node.textContent=v;};
    const energy=id=>{
      const metric=this.metricFromEntity(id,["kWh","Wh"]);
      return metric?metric.value*(metric.unit==="Wh"?0.001:1):null;
    };
    const kwh=v=>v===null?"—":v.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    set("sv-global-production",kwh(energy("sensor.solvya_production_solaire_jour")));
    set("sv-global-consumption",kwh(energy("sensor.solvya_achat_edf_jour")));
    set("sv-global-injection",kwh(energy("sensor.solvya_injection_edf_jour")));
    const battery=this.storageEnergy();
    const soc=battery.complete&&battery.accounted>0?
      Math.min(100,Math.max(0,100*battery.stored/battery.accounted)):null;
    set("sv-global-storage",soc===null?"—":soc.toLocaleString("fr-FR",{maximumFractionDigits:1})+" %");
    set("sv-global-storage-note",soc===null?
      "SOC global non complet · détail dans Stockage":
      battery.known+"/"+battery.expected+" batteries · SOC nominal DC");
    // Calculate today's cost independently of the date chosen in Finances.
    // Reuse the exact existing Tempo precedence and the daily subscription
    // allocation; never display a historical day's cost as "today".
    const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const p=k=>parts.find(x=>x.type===k)?.value;
    const today=p("year")+"-"+p("month")+"-"+p("day");
    const todayResult=today.startsWith("2026-")?this.financeDay2026(today):this.liveTempo2026(today);
    const variableCost=todayResult?.cost;
    const fixed=today.startsWith("2026-")?this.subscriptionDaily2026(today):null;
    set("sv-global-cost",Number.isFinite(variableCost)&&Number.isFinite(fixed)?
      (variableCost+fixed).toLocaleString("fr-FR",{style:"currency",currency:"EUR"}):"—");
    set("sv-global-cost-note",Number.isFinite(variableCost)&&Number.isFinite(fixed)?
      "Énergie Tempo + abonnement proratisé · "+todayResult.source+
      (todayResult.unknownExcluded?" · estimation : "+Number(todayResult.unknownKwh).toLocaleString("fr-FR",{maximumFractionDigits:5})+" kWh non classés exclus":""):
      fixed===null?"Abonnement à confirmer pour cette année":"Énergie du jour non chiffrée");
    const periodLabel={day:"24 heures",week:"7 jours",month:"30 jours",year:"12 mois"}[this.period]||"24 heures";
    const graphTitle=root.querySelector(".sv-summary-graph-title h3");
    if(graphTitle)graphTitle.textContent="Énergie · dernières "+periodLabel;
    const periodSelect=root.getElementById("sv-summary-period");
    if(periodSelect&&periodSelect.value!==this.period)periodSelect.value=this.period||"day";
    const host=root.getElementById("sv-summary-history");
    const source=root.getElementById("nx-historygraph");
    if(host&&source){
      const previous=host.querySelector("svg");
      if(previous)previous.remove();
      const svg=source.cloneNode(true);
      svg.removeAttribute("id");
      svg.setAttribute("aria-label","Historique des puissances : production solaire, réseau signé et capteur Zendure");
      svg.classList.add("sv-summary-history-svg");
      host.replaceChildren(svg);
    }
  }
  renderNexus(){
    const root=this.shadowRoot;if(!root?.getElementById("nexus-section"))return;
    this.renderClimate();
    const set=(name,value)=>root.querySelectorAll('[data-nexus="'+name+'"]').forEach(node=>node.textContent=value);
    const fmtKwh=id=>{
      const metric=this.metricFromEntity(id,["kWh","Wh"]);
      return metric?this.fmt(metric.value*(metric.unit==="Wh"?.001:1),"kWh"):"—";
    };
    set("solar-day",fmtKwh("sensor.solvya_production_solaire_jour"));
    set("grid-day",fmtKwh("sensor.solvya_achat_edf_jour"));
    set("export-day",fmtKwh("sensor.solvya_injection_edf_jour"));
    const combined=this.solarPowerCombined();
    set("solar-power",combined===null?"—":this.fmt(combined,"W"));
    const grid=this.power("grid");
    const isExport=this.gridPositiveExport===null?
      Boolean(this.cfg?.grid_positive_export):this.gridPositiveExport;
    set("grid-power",grid===null?"—":
      this.fmt(grid,"W")+" ("+(Math.abs(grid)<8?"quasi nul":
        (grid>0)===isExport?"injection présumée":"achat présumé")+")");
    const charging=this.batteryCharging();
    const batteryMotion=root.getElementById("nx-motion-battery");
    const batteryMotionText=root.getElementById("nx-motion-battery-status");
    const chargingNow=charging.charge!==null&&charging.discharge!==null&&charging.charge>=50&&charging.discharge<10;
    const dischargingNow=charging.charge!==null&&charging.discharge!==null&&charging.discharge>=50&&charging.charge<10;
    if(batteryMotion){
      batteryMotion.dataset.active=String(chargingNow||dischargingNow);
      batteryMotion.dataset.direction=chargingNow?"charge":dischargingNow?"discharge":"none";
    }
    if(batteryMotionText)batteryMotionText.textContent=chargingNow?"Batteries : charge mesurée":dischargingNow?"Batteries : décharge mesurée":"Batteries : pas de flux confirmé";
    const motionActive=(selector,active)=>{const el=root.querySelector(selector);if(el)el.dataset.active=String(Boolean(active));};
    motionActive(".nx-kpi.solar",combined!==null&&combined>=50);
    motionActive(".nx-kpi.grid",grid!==null&&Math.abs(grid)>=50);
    // Export sign has not been validated on site: retain its blue/cyan color but no active animation.
    motionActive(".nx-kpi.export",false);
    const evMetric=this.metricFromEntity(this.cfg?.ev||"sensor.puissance_de_charge_ve",["W","kW"]);
    motionActive(".nx-kpi.vehicle",evMetric!==null&&evMetric.value*(evMetric.unit==="kW"?1000:1)>=100);
    set("battery-charge-summary",charging.charge===null?"Charge batteries : indisponible":
      "Charge batteries : "+this.fmt(charging.charge,"W"));
    set("battery-discharge-summary",charging.discharge===null?"Décharge batteries : indisponible":
      "Décharge batteries : "+this.fmt(charging.discharge,"W"));
    set("storage-power",charging.charge===null||charging.discharge===null?"—":
      charging.charge>=10&&charging.discharge<10?"charge "+this.fmt(charging.charge,"W"):
      charging.discharge>=10&&charging.charge<10?"décharge "+this.fmt(charging.discharge,"W"):
      "Charge / décharge : "+this.fmt(charging.charge,"W")+" / "+this.fmt(charging.discharge,"W"));
    const energy=this.storageEnergy(),coverage=this.storageCoverage();
    const soc=energy.complete&&energy.accounted>0?
      Math.min(100,Math.max(0,100*energy.stored/energy.accounted)):null;
    // Only the fallback below may display a partial value, explicitly marked.
    const shownSoc=soc!==null?soc:
      coverage.covered>0&&Number.isFinite(coverage.weighted)?coverage.weighted:null;
    set("soc",shownSoc===null?"—":
      shownSoc.toLocaleString("fr-FR",{maximumFractionDigits:1})+" %"+(soc===null?"*":""));
    const ring=root.getElementById("nx-soc-ring");
    if(ring){
      ring.style.setProperty("--nx-percent",(shownSoc===null?0:shownSoc)+"%");
      // A glowing state is shown only when SOC exists and charge/discharge telemetry agrees.
      ring.dataset.flow=shownSoc===null?"unknown":chargingNow?"charge":dischargingNow?"discharge":"unknown";
      ring.title=chargingNow?"Stockage : recharge mesurée":dischargingNow?"Stockage : décharge mesurée":"Stockage : pas de flux confirmé";
    }
    set("storage-detail",energy.complete?
      this.fmt(energy.stored,"kWh")+" stockés théoriques sur "+
      this.fmt(energy.accounted,"kWh")+" nominaux DC (pas une énergie AC garantie).":
      "Mesures partielles : "+energy.known+" / "+energy.expected+" packs avec SOC et capacité exploitables."+
      (soc===null&&shownSoc!==null?" * Valeur provisoire pondérée sur "+
      coverage.covered+" / "+coverage.total+" packs via les contrôleurs, PAS le SOC global des 14 batteries.":""));
    const controllers=root.getElementById("nx-controller-list");
    if(controllers){
      controllers.replaceChildren();
      for(const d of coverage.details){
        const line=document.createElement("div");line.className="nx-soc-row";
        const label=document.createElement("span");label.textContent=d.name.split(" · ")[0];
        const meter=document.createElement("span");meter.className="nx-meter";
        const fill=document.createElement("i");fill.style.width=(d.valid?Math.max(0,Math.min(100,d.soc)):0)+"%";
        meter.append(fill);
        const value=document.createElement("span");
        value.textContent=d.valid?this.fmt(d.soc,"%"):"—";
        line.append(label,meter,value);controllers.append(line);
      }
    }
    // Prefer the optional dedicated EV feeder meter once installed; otherwise
    // retain the existing Tuya charger telemetry. This is read-only.
    const meteredPower=this.metricFromEntity(this.cfg?.ev_meter_power,["W","kW"]);
    const chargePower=meteredPower||
      this.metricFromEntity(this.cfg?.ev||"sensor.puissance_de_charge_ve",["W","kW"])||
      this.metricFromEntity("sensor.puissance_de_charge_ve",["W","kW"]);
    const meterEnergy=this.metricFromEntity(this.cfg?.ev_meter_energy,["kWh","Wh"]);
    const meterReady=Boolean(meteredPower&&meterEnergy);
    set("ev-meter-status",meterReady?
      "✓ Compteur Shelly dédié actif · puissance et index disponibles":
      "⏸ Suivi Shelly en pause · compteur dédié à installer/configurer");
    set("ev-meter-source",meteredPower?
      "Mesure dédiée : "+meteredPower.id:
      chargePower?"Mesure actuelle : borne Tuya · compteur Shelly non installé":"Mesure indisponible");
    const vehicleW=chargePower?chargePower.value*(chargePower.unit==="kW"?1000:1):null;
    set("ev-power",vehicleW===null?"—":this.fmt(vehicleW,"W"));
    const evDay=this.cfg?.ev_energy_today||"sensor.recharge_ve_jour";
    const measuredDay=this.metricFromEntity(evDay,["kWh","Wh"])||
      this.metricFromEntity("sensor.recharge_ve_jour",["kWh","Wh"]);
    set("ev-day",measuredDay?
      this.fmt(measuredDay.value*(measuredDay.unit==="Wh"?.001:1),"kWh"):"—");
    const vehicleSoc=this.metricFromEntity(this.cfg?.ev_soc,["%"]);
    const validSoc=vehicleSoc&&vehicleSoc.value<=100;
    set("ev-soc",validSoc?this.fmt(vehicleSoc.value,"%"):"Non disponible");
    this.renderEvFinancials();
    set("ev-status",vehicleW===null?(this.evPaused()?"Borne hors ligne · puissance indisponible":"Recharge non mesurée · capteur indisponible"):
      vehicleW>=100?"Recharge mesurée en cours":"Aucune recharge détectée · suivi Shelly "+(meterReady?"actif":"en pause"));
    const applianceHost=root.getElementById("nx-appliance-summary");
    if(applianceHost){
      applianceHost.replaceChildren();
      for(const p of this.applianceSources()){
        const item=document.createElement("div");
        const label=document.createElement("span");label.textContent=p.label;
        const value=document.createElement("b");
        value.textContent=p.watts?this.fmt(p.watts.watts,"W"):"—";
        const detail=document.createElement("small");
        detail.textContent=p.dailyEntity?
          " · aujourd'hui "+this.fmt(p.dailyEntity.value*(p.dailyEntity.unit==="Wh"?.001:1),"kWh"):"";
        item.append(label,value,detail);applianceHost.append(item);
      }
    }
    const t=this.tempoStatus(),tomorrow=this.tempoTomorrow();
    const raw=String(t.color||"").toLowerCase();
    const color=raw.includes("bleu")?"Bleu":raw.includes("blanc")?"Blanc":raw.includes("rouge")?"Rouge":null;
    set("tempo-today",(color||"Inconnu")+(t.hc===null?"":t.hc?" HC":" HP"));
    set("tempo-tomorrow",tomorrow.valid?tomorrow.color:"Non annoncé");
    const tariff=color?this.tempoTariffs(color):null;
    set("tempo-price",tariff?
      "Tarifs TTC : HC "+this.tariffDisplay(tariff.hc)+" · HP "+this.tariffDisplay(tariff.hp):
      "Tarifs Tempo : capteurs indisponibles.");
    this.drawNexusGraph();
  }
  renderEvFinancials(){
    const root=this.shadowRoot;if(!root)return;
    const month=root.getElementById("nx-ev-month");
    const cost=root.getElementById("nx-ev-cost");
    const metric=(ids)=>{
      for(const id of ids){
        const m=this.metricFromEntity(id,["kWh","Wh"]);
        if(m)return m.value*(m.unit==="Wh"?0.001:1);
      }
      return null;
    };
    const monthKwh=metric([this.cfg?.ev_energy_month,"sensor.recharge_ve_mois"]);
    if(month)month.textContent=monthKwh===null?"—":
      monthKwh.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    const dayKwh=metric([this.cfg?.ev_energy_today,"sensor.recharge_ve_jour"]);
    const state=this.tempoStatus(),raw=String(state.color||"").toLowerCase();
    const color=raw.includes("bleu")?"Bleu":raw.includes("blanc")?"Blanc":raw.includes("rouge")?"Rouge":null;
    const tariffs=color?this.tempoTariffs(color):null;
    const rate=state.hc===null?null:state.hc?tariffs?.hc:tariffs?.hp;
    if(cost)cost.textContent=dayKwh===null||rate===null||rate===undefined?
      "—":(dayKwh*rate).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
  }
  evPowerSource(){
    for(const id of [this.cfg?.ev_meter_power,this.cfg?.ev,"sensor.puissance_de_charge_ve"]){
      if(this.metricFromEntity(id,["W","kW"]))return id;
    }
    return null;
  }
  async loadEvHistory(force=false){
    if(this.evHistoryBusy||!this._hass?.callApi)return;
    const source=this.evPowerSource();
    if(this.evHistory&&!force&&source===this.evHistorySource){this.drawEvHistory();return;}
    this.evHistoryBusy=true;this.evHistoryMessage="Chargement des mesures Home Assistant…";
    this.drawEvHistory();
    try{
      if(!source)throw Error("Aucun capteur de puissance de la borne disponible");
      const end=new Date(),start=new Date(end.getTime()-86400000);
      const data=await this._hass.callApi("GET",
        "history/period/"+encodeURIComponent(start.toISOString())+
        "?filter_entity_id="+encodeURIComponent(source)+
        "&end_time="+encodeURIComponent(end.toISOString())+
        "&minimal_response=0&no_attributes=1&significant_changes_only=0");
      const unit=this._hass?.states?.[source]?.attributes?.unit_of_measurement;
      const points=this.extractHistoryEntries(data,source).map(row=>{
        const raw=row.state??row.s,time=row.last_changed??row.last_updated??row.lc??row.lu;
        const t=typeof time==="number"?(time>1e11?time:time*1000):Date.parse(time);
        const y=Number(raw)*(unit==="kW"?1000:1);
        return {t,y};
      }).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.t>=start.getTime()&&p.t<=end.getTime())
        .sort((a,b)=>a.t-b.t);
      this.evHistory=points;this.evHistorySource=source;
      this.evHistoryMessage=points.length?
        "Mesures enregistrées du capteur "+source+" · lecture seule · puissance en W.":
        "Aucune mesure enregistrée sur les dernières 24 heures.";
    }catch(error){
      this.evHistory=null;this.evHistorySource=null;
      this.evHistoryMessage="Courbe indisponible : "+(error?.message||"erreur inconnue");
    }finally{
      this.evHistoryBusy=false;this.drawEvHistory();
    }
  }
  drawEvHistory(){
    const root=this.shadowRoot,svg=root?.getElementById("nx-ev-chart");
    if(!svg)return;
    const note=root.getElementById("nx-ev-chart-note");
    if(note)note.textContent=this.evHistoryMessage;
    svg.replaceChildren();
    const NS="http://www.w3.org/2000/svg";
    const add=(name,attrs,content)=>{
      const el=document.createElementNS(NS,name);
      for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
      if(content!==undefined)el.textContent=content;
      svg.append(el);return el;
    };
    const end=Date.now(),start=end-86400000;
    const pts=(this.evHistory||[]).filter(p=>p.t>=start&&p.t<=end);
    const max=Math.max(1000,...pts.map(p=>Math.max(0,p.y)))*1.07;
    const L=62,R=15,T=20,B=32,W=760,H=220;
    const xp=t=>L+(t-start)/86400000*(W-L-R);
    const yp=y=>T+(max-Math.max(0,y))/max*(H-T-B);
    for(let i=0;i<5;i++){
      const n=max*i/4,y=yp(n);
      add("line",{x1:L,x2:W-R,y1:y,y2:y,stroke:"#90b6be",opacity:".2"});
      add("text",{x:5,y:y+4,fill:"#c9e6e5","font-size":11},(n/1000).toFixed(1)+" kW");
      const time=new Date(start+i*86400000/4);
      add("text",{x:L+i*(W-L-R)/4,y:H-10,fill:"#c9e6e5","font-size":11,"text-anchor":"middle"},
        time.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}));
    }
    const samples=this.graphPoints(pts,start,end);
    if(samples.length>=2){
      add("polyline",{points:samples.map(p=>xp(p.t).toFixed(1)+","+yp(p.y).toFixed(1)).join(" "),
        fill:"none",stroke:"#22d3ee","stroke-width":2.5,"stroke-linecap":"round","stroke-linejoin":"round"});
    }else if(samples.length===1){
      add("circle",{cx:xp(samples[0].t),cy:yp(samples[0].y),r:3,fill:"#22d3ee"});
    }else add("text",{x:W/2,y:H/2,fill:"#a7d2cb","text-anchor":"middle","font-size":14},
      this.evHistoryBusy?"Chargement…":"Aucun historique de recharge disponible");
  }
  drawNexusGraph(){
    const root=this.shadowRoot;
    const destination=root?.getElementById("nx-historygraph"),source=root?.getElementById("historygraph");
    if(!destination||!source)return;
    destination.replaceChildren(...Array.from(source.childNodes,child=>child.cloneNode(true)));
    const status=root.getElementById("nx-graph-status");
    const notice=root.getElementById("historynotice");
    if(status)status.textContent=notice?.textContent||
      "Historique réel issu des capteurs Home Assistant.";
    // Keep the summary's graph in sync when Recorder history arrives.
    this.renderGlobalSummary();
  }
  renderFluxDiagnostic(){
    const host=this.shadowRoot.getElementById("flux-diagnostic");
    if(!host)return;
    host.replaceChildren();
    const gridId=this.cfg?.grid;
    const solarId=this.cfg?.solar;
    const grid=this.power("grid"),solar=this.power("solar");
    const positiveExport=this.gridPositiveExport===null
      ?Boolean(this.cfg?.grid_positive_export):this.gridPositiveExport;
    this.storageCard(host,"Shelly Linky · solde Enedis",[
      ["Capteur",gridId||"Non configuré"],
      ["Puissance signée",this.fmt(grid,"W")],
      ["Interprétation choisie",positiveExport?"Positif = injection":"Positif = importation"],
      ["Validation terrain","Signe à confirmer avec un appareil connu"]
    ],grid===null);
    this.storageCard(host,"Shelly solaire · production",[
      ["Capteur",solarId||"Non configuré"],
      ["Production normalisée",this.fmt(solar,"W")],
      ["Point à vérifier","Production réelle positive en plein soleil"],
      ["Risque à écarter","Double comptage si le Shelly mesure Zendure et PV"]
    ],solar===null);
    const coverage=this.storageCoverage();
    const h4=coverage.details.find(d=>d.key==="h4");
    this.storageCard(host,"H4 · 1 batterie confirmée",[
      ["SOC",h4?.valid?this.fmt(h4.soc,"%"):"Non transmis"],
      ["Décharge batterie",this.fmt(this.observed("sensor."+h4.prefix+"_pack_input_power","W"),"W")],
      ["Charge batterie",this.fmt(this.observed("sensor."+h4.prefix+"_output_pack_power","W"),"W")],
      ["Batterie installée","1 confirmée"],
      ["Couverture du SOC",coverage.covered+" / "+coverage.total]
    ],!h4?.valid);
    const b=this.houseBalance();
    this.storageCard(host,"Contrôle du bilan maison",[
      ["Contrôleurs exploitables",b?String(b.controllers.length)+" / 5":"Une ou plusieurs mesures manquent"],
      ["Charge présumée",b?this.fmt(b.charge,"W"):"—"],
      ["Décharge présumée",b?this.fmt(b.discharge,"W"):"—"],
      ["Estimation",this.fmt(this.houseEstimate(),"W")],
      ["Validité","Provisoire · sens des capteurs et circuits à confirmer"]
    ],!b);
  }
  // CSV placé dans /config/www/solvya/ ; aucune écriture dans les statistiques HA.
  async csv65(file,year,key,fields){
    const res=await fetch("/local/solvya/"+file+".csv?ts="+Date.now(),{cache:"no-cache"});
    if(res.status===404)return new Map();
    if(!res.ok)throw Error(file);
    const lines=(await res.text()).replace(/^\uFEFF/,"").trim().split(/\r?\n/);
    const header=lines.shift().split(";").map(s=>s.trim());
    const pos=[key,...fields].map(k=>header.indexOf(k)),map=new Map();
    if(pos.some(i=>i<0))throw Error(file);
    for(const line of lines){
      if(!line.trim())continue;
      const cells=line.split(";").map(s=>s.trim()),id=cells[pos[0]];
      const date=key==="mois"?id+"-01":id;
      if(!/^\d{4}-\d\d-\d\d$/.test(date)||date.slice(0,4)!==year||
         new Date(date+"T12:00Z").toISOString().slice(0,10)!==date||map.has(id))throw Error(file);
      if(header.includes("qualite")&&cells[header.indexOf("qualite")]!=="reel")continue;
      const values=pos.slice(1).map(i=>{
        const raw=cells[i];
        if(raw==="")return null;
        if(!/^\d+(?:[.,]\d+)?$/.test(raw))throw Error(file);
        const n=Number(raw.replace(",","."));
        if(!Number.isFinite(n))throw Error(file);
        return n;
      });
      if(values.every(Number.isFinite))map.set(id,values);
    }
    return map;
  }
  monthly65(months,refs){
    const notes=[];
    let extra=0;
    for(const [key,[total,...parts]] of refs){
      const m=months[Number(key.slice(5))-1];
      const days=new Date(Date.UTC(2026,Number(key.slice(5)),0)).getUTCDate();
      if(m.count===days||!m.count||key>=this.parisToday().slice(0,7))continue;
      const delta=total-m.sum;
      if(delta<0||Math.abs(parts.reduce((a,b)=>a+b,0)-total)>3){
        notes.push(key+" · référence mensuelle incohérente, cumul quotidien conservé");continue;
      }
      const fmt=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2});
      m.dailySum=m.sum;m.sum=total;m.extra=delta;m.parts66=parts.slice();extra+=delta;
      m.note=key+" · EDF "+fmt(total)+" kWh dont "+fmt(delta)+" kWh sans détail journalier ("+
        (days-m.count)+" jours). Tempo HC / HP en kWh · "+
        ["Bleu","Blanc","Rouge"].map((c,i)=>c+" "+fmt(parts[2*i])+" / "+fmt(parts[2*i+1])).join(" · ")+
        ". Somme des plages "+fmt(parts.reduce((a,b)=>a+b,0))+" kWh. Le total EDF est retenu une seule fois.";
      notes.push(m.note);
    }
    return {extra,note:notes.join(" ")};
  }
  async load65(year){
    const seq=this.seq65=(this.seq65||0)+1;
    this.yearData65={year,busy:true};
    const files=[["edf_"+year+"_quotidien",["soutirage_edf_kwh"]],["production_"+year+"_quotidien",["deye_kwh"]],
      ["tempo_"+year+"_repartition",this.tempo2026Keys()],["tempo_"+year+"_couts",["energie_eur"]]];
    const errors=[];
    const [grid,pv,tempo,costs]=await Promise.all(files.map(async ([name,fields])=>{
      try{return await this.csv65(name,year,"date",fields);}
      catch{errors.push(name);return new Map();}
    }));
    if(seq!==this.seq65)return;
    this.yearData65={year,grid,pv,tempo,costs,errors};
    this.render65();
  }
  period65(prefix,today){
    const {grid,pv,tempo,costs}=this.yearData65;
    const days=new Set([...grid.keys(),...pv.keys(),...tempo.keys(),...costs.keys(),...this.tempoArchive2026.keys(),today]);
    const totals={grid:0,pv:0,cost:0,g:0,p:0,c:0,archive:0};
    const live=id=>{
      const m=this.metricFromEntity("sensor.solvya_"+id+"_jour",["Wh","kWh"]);
      return m?m.value*(m.unit==="Wh"?.001:1):null;
    };
    for(const d of days){
      if(!d.startsWith(prefix)||d>today)continue;
      const now=d===today,record=this.tempoArchive2026.get(d);
      const parts=tempo.get(d)??(record?this.tempo2026Keys().map(k=>record.buckets[k.slice(0,-4)]):null);
      let edf=grid.get(d)?.[0]??(now?live("achat_edf"):null);
      if(!now&&edf==null&&parts?.length===6&&parts.every(Number.isFinite)){
        edf=parts.reduce((a,b)=>a+b,0);totals.archive++;
      }
      const sun=pv.get(d)?.[0]??(now?live("production_solaire"):null);
      const cost=costs.get(d)?.[0]??(now?this.liveTempo2026(d)?.cost:null);
      if(Number.isFinite(edf)){totals.grid+=edf;totals.g++;}
      if(Number.isFinite(sun)){totals.pv+=sun;totals.p++;}
      if(Number.isFinite(cost)){totals.cost+=cost;totals.c++;}
    }
    return totals;
  }
  render65(){
    const root=this.shadowRoot,select=root?.getElementById("year65");
    if(!select)return;
    const today=this.parisToday(),current=today.slice(0,4);
    if(this.today65!==today){
      this.today65=today;
      if(!this.pinned65){this.date65=today;if(current==="2026")this.dailyDate2026=today;}
      select.innerHTML=Array.from({length:Math.max(1,Number(current)-2025)},(_,i)=>'<option>'+String(2026+i)+'</option>').join("");

      if(this.section==="daily")this.loadTempoArchive2026();
    }
    const year=(this.date65||today).slice(0,4);
    select.hidden=current<="2026"||this.section==="savings";
    select.value=year;
    root.getElementById("sv-energy-year").textContent="Année "+year;
    const active=this.section==="daily",modern=year>"2026";
    root.getElementById("daily-section").hidden=!active||modern;
    root.getElementById("next65").hidden=!active||!modern;
    if(!active||!modern)return;
    const picker=root.getElementById("date65");
    picker.min=year+"-01-01";picker.max=year===current?today:year+"-12-31";picker.value=this.date65;
    if(this.yearData65?.year!==year)this.load65(year);
    const data=this.yearData65,host=root.getElementById("body65");
    if(data.busy){host.textContent="Lecture des relevés…";return;}
    const period=this.energyView==="year"?year:this.energyView==="month"?this.date65.slice(0,7):this.date65;
    const t=this.period65(period,today);
    const fmt=(n,c,u=" kWh")=>c?n.toLocaleString("fr-FR",{maximumFractionDigits:2})+u:"—";
    const card=(label,n,c,u)=>'<article><div>'+label+'</div><strong>'+fmt(n,c,u)+'</strong><small>'+c+' j renseignés</small></article>';
    let html='<h2>Bilan · '+period+'</h2><div class="grid65">'+card("Achats réseau",t.grid,t.g)+card("Production solaire",t.pv,t.p)+
      card("Énergie Tempo hors abonnement",t.cost,t.c," €")+'</div><p>Totaux sur les relevés disponibles · '+t.archive+' j issus des index Tempo. '+
      (today.startsWith(period)?"Journée en cours provisoire. ":"")+'Les jours sans mesure restent vides.</p>';
    if(period.length===4){
      html+='<table><thead><tr><th>Mois</th><th>Réseau</th><th>Solaire</th><th>Coût connu</th></tr></thead><tbody>';
      for(let i=1;i<=12;i++){
        const key=year+"-"+String(i).padStart(2,"0"),m=this.period65(key,today);
        html+='<tr><td>'+key+'</td><td>'+fmt(m.grid,m.g)+'</td><td>'+fmt(m.pv,m.p)+'</td><td>'+fmt(m.cost,m.c," €")+'</td></tr>';
      }
      html+='</tbody></table>';
    }
    if(data.errors.length)html+='<p>Fichiers à vérifier · '+data.errors.join(", ")+'</p>';
    html+='<details><summary>Sources et historique</summary><p>Compteurs du jour et archives Tempo validées. Imports facultatifs dans /config/www/solvya/ · edf_'+year+'_quotidien.csv, production_'+year+'_quotidien.csv, tempo_'+year+'_repartition.csv et tempo_'+year+'_couts.csv (date;energie_eur). Les coûts passés nécessitent un montant importé. Aucun tarif de 2026 reconduit automatiquement.</p></details>';
    if(host.last65!==html){
      const open=host.querySelector?.("details")?.open;
      host.innerHTML=html;host.last65=html;
      if(open)host.querySelector("details").open=true;
    }
  }
  async loadEdf2026(){
    const seq=this.edfSeq65=(this.edfSeq65||0)+1;
    try{
      this.edfMessage="Chargement des données EDF…";this.renderEdf2026();
      const response=await fetch("/local/solvya/edf_2026_quotidien.csv?ts="+Date.now(),{cache:"no-cache"});
      if(!response.ok)throw Error("fichier CSV absent (HTTP "+response.status+")");
      const lines=(await response.text()).replace(/^\uFEFF/,"").trim().split(/\r?\n/);
      const h=lines.shift().split(";").map(v=>v.trim()),di=h.indexOf("date"),vi=h.indexOf("soutirage_edf_kwh"),qi=h.indexOf("qualite"),si=h.indexOf("source");
      if(di<0||vi<0||qi<0)throw Error("colonnes CSV inattendues");
      // Import based on unique dates. A CSV pasted twice must not double
      // count energy or prevent a newer, valid Hello Watt row being read.
      const unique=new Map();
      let duplicateLines=0,conflicts=0,invalidLines=0;
      for(const line of lines){
        if(!line.trim())continue;
        const c=line.replace(/^\uFEFF/,"").split(";").map(v=>v.trim());
        const date=c[di],quality=c[qi];
        // Ignore repeated CSV headers, especially after pasting a full file.
        if(date==="date")continue;
        if(!/^2026-\d{2}-\d{2}$/.test(date))continue;
        const month=Number(date.slice(5,7)),day=Number(date.slice(8,10));
        if(month<1||month>12||day<1||day>31||
           new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date){
          invalidLines++;continue;
        }
        let value=null;
        if(quality==="reel"){
          const raw=c[vi];
          if(!raw){invalidLines++;continue;}
          value=Number(raw.replace(",","."));
          if(!Number.isFinite(value)||value<0){invalidLines++;continue;}
        }else if(quality!=="absent"){invalidLines++;continue;}
        const entry={value,source:si<0?"origine non précisée":
          String(c[si]||"origine non précisée").slice(0,80)};
        if(unique.has(date)){
          duplicateLines++;
          const old=unique.get(date);
          if(old.value!==null&&value!==null&&Math.abs(old.value-value)>.00001)
            conflicts++;
          // Never discard a real measurement because a repeated stale row
          // claims the same day is absent. Otherwise last valid row wins.
          if(value!==null||old.value===null)unique.set(date,entry);
        }else unique.set(date,entry);
      }
      if(!unique.size)throw Error("aucune donnée 2026 exploitable");
      const months=Array.from({length:12},()=>({sum:0,count:0,missing:0}));
      const dailyEdf=new Map(),dailySource=new Map();
      let sum=0,count=0,missing=0;
      for(const [date,{value,source}] of unique){
        const m=months[Number(date.slice(5,7))-1];
        dailyEdf.set(date,value);dailySource.set(date,source);
        if(value===null){m.missing++;missing++;continue;}
        m.sum+=value;m.count++;sum+=value;count++;
      }
      let refs=new Map(),warning="";
      try{refs=await this.csv65("edf_2026_mensuel","2026","mois",["soutirage_edf_kwh",...this.tempo2026Keys()]);}
      catch{warning=" Fichier mensuel illisible. Seuls les relevés quotidiens sont utilisés.";}
      if(seq!==this.edfSeq65)return;
      const adjustment=this.monthly65(months,refs);
      sum+=adjustment.extra;
      this.edfData={months,sum,count,missing,note:adjustment.note,latest:[...unique.keys()].sort().at(-1),
        duplicateLines,conflicts,invalidLines};
      this.dailyEdf2026=dailyEdf;
      this.edfSource2026=dailySource;
      this.edfMessage="Relevés EDF quotidiens · "+count+" jours réels, "+missing+
        " jours absents."+(duplicateLines?
          " ATTENTION : "+duplicateLines+" ligne(s) en double ignorée(s)"+
          (conflicts?", "+conflicts+" valeur(s) contradictoire(s) : dernière valeur réelle retenue.":".")+
          " Nettoyer le CSV conseillé.":"")+
        (invalidLines?" "+invalidLines+" ligne(s) invalides ignorée(s).":"");
      this.edfMessage+=warning+(adjustment.note?" "+adjustment.note:"");
    }catch(error){if(seq!==this.edfSeq65)return;this.dailyEdf2026=new Map();this.edfSource2026=new Map();this.edfData=null;this.edfMessage="Historique non disponible : "+error.message+". Installer le CSV dans /config/www/solvya/.";}
    if(this.preset241)this.preview241();
    this.renderEdf2026();
    this.renderDaily2026();
    this.renderGlobalCategories();
  }
  renderEdf2026(){
    const root=this.shadowRoot;if(!root)return;
    const set=(id,value)=>{const el=root.getElementById(id);if(el)el.textContent=value;};
    set("nx-edf-status",this.edfMessage);
    const d=this.edfData;
    set("nx-edf-total",d?d.sum.toLocaleString("fr-FR")+" kWh":"—");
    set("nx-edf-days",d?String(d.count):"—");
    set("nx-edf-missing",d?String(d.missing):"—");
    const box=root.getElementById("nx-edf-months");if(!box)return;
    box.replaceChildren();if(!d)return;
    const names=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
    const max=Math.max(1,...d.months.map(m=>m.sum));
    d.months.forEach((m,i)=>{
      const col=document.createElement("div");col.style.textAlign="center";
      const val=document.createElement("small");val.textContent=m.count?Math.round(m.sum)+" kWh":"—";val.style.cssText="font-size:11px;display:block";
      const track=document.createElement("div");track.style.cssText="height:84px;display:flex;align-items:end;justify-content:center";
      const bar=document.createElement("div");bar.style.cssText="width:60%;max-width:28px;background:#22c9aa;border-radius:4px 4px 0 0";bar.style.height=(84*m.sum/max)+"px";track.append(bar);
      const label=document.createElement("small");
      const lastDay=new Date(Date.UTC(2026,i+1,0)).getUTCDate();
      const incomplete=m.missing>0 || m.count+m.missing<lastDay;
      label.textContent=names[i]+(incomplete?" *":"");
      label.style.cssText="font-size:11px;display:block";
      label.title=incomplete?"Mois incomplet":"Mois complet";
      col.title=m.count+" jours mesurés, "+m.missing+" absents";col.append(val,track,label);box.append(col);
    });
  }
  // Optional daily solar and actual grid costs; never infer daily readings from annual totals.
  async loadDailySolar2026(){
    try{
      const response=await fetch("/local/solvya/production_2026_quotidien.csv?ts="+Date.now(),{cache:"no-cache"});
      if(!response.ok){
        this.dailySolar2026=new Map();
        this.dailySolarStatus="Fichier de production quotidienne non installé (facultatif).";
        if(["nexus","savings"].includes(this.section))this.render69(this.parisToday());
        this.renderDaily2026();this.renderInsights();return;
      }
      const lines=(await response.text()).replace(/^\uFEFF/,"").trim().split(/\r?\n/);
      const columns=lines.shift().split(";").map(v=>v.trim().toLowerCase());
      const dateCol=columns.indexOf("date");
      if(dateCol<0||(!columns.includes("deye_kwh")&&!columns.includes("isypower_kwh")))throw Error("colonnes date et deye_kwh ou isypower_kwh requises");
      const map=new Map();
      for(const line of lines){
        if(!line.trim())continue;
        const cells=line.split(";").map(v=>v.trim());
        const date=cells[dateCol];
        if(!/^2026-\d{2}-\d{2}$/.test(date)||new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date)throw Error("date incorrecte : "+date);
        if(map.has(date))throw Error("date en double : "+date);
        const row={};
        for(const key of ["deye_kwh","isypower_kwh","cout_eur"]){
          const index=columns.indexOf(key),raw=index<0?"":(cells[index]??"");
          if(raw===""){row[key]=null;continue;}
          const value=Number(raw.replace(",","."));
          if(!Number.isFinite(value)||value<0)throw Error(key+" incorrect pour "+date);
          row[key]=value;
        }
        for(const key of ["conso_maison_kwh","production_totale_kwh","injection_solaire_kwh"]){
          const raw=cells[columns.indexOf(key)]?.trim()||"";
          const value=Number(raw.replace(",","."));
          row[key]=/^\d+(?:[.,]\d+)?$/.test(raw)&&Number.isFinite(value)?value:null;
        }
        map.set(date,row);
      }
      this.dailySolar2026=map;
      this.dailySolarStatus=map.size+" journées de production importées (CSV).";
    }catch(error){
      this.dailySolar2026=new Map();
      this.dailySolarStatus="Historique solaire indisponible : "+(error?.message||"fichier incorrect");
    }
    if(["nexus","savings"].includes(this.section))this.render69(this.parisToday());
    this.renderDaily2026();
    this.renderInsights();
    this.renderGlobalCategories();
  }
  // Optional external daily ENERGY-ONLY expenses; never treat an inclusive bill as energy.
  async loadDailyCosts2026(){
    try{
      const response=await fetch("/local/solvya/tempo_2026_couts.csv?ts="+Date.now(),{cache:"no-cache"});
      if(!response.ok){
        this.dailyCosts2026=new Map();
        this.dailyCostsMessage="Coûts externes : fichier tempo_2026_couts.csv absent (facultatif).";
        this.renderDaily2026();return;
      }
      const lines=(await response.text()).replace(/^\uFEFF/,"").trim().split(/\r?\n/);
      const headings=lines.shift().split(";").map(x=>x.trim().toLowerCase());
      const dateCol=headings.indexOf("date"),costCol=headings.indexOf("energie_eur"),sourceCol=headings.indexOf("source");
      if(dateCol<0||costCol<0||sourceCol<0)throw Error("colonnes date;energie_eur;source requises");
      const map=new Map();
      for(const line of lines){
        if(!line.trim())continue;
        const cells=line.split(";").map(x=>x.trim());
        const date=cells[dateCol],raw=cells[costCol]??"",origin=cells[sourceCol]??"";
        if(!/^2026-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)||
          new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date||map.has(date))
          throw Error("date incorrecte ou en double : "+date);
        if(raw===""||!origin||origin.length>120)
          throw Error("montant d'énergie ou source absent(e) : "+date);
        const value=Number(raw.replace(",","."));
        if(!Number.isFinite(value)||value<0||value>1000)
          throw Error("coût énergétique incorrect pour "+date);
        map.set(date,{cost:value,source:origin});
      }
      this.dailyCosts2026=map;
      this.dailyCostsMessage=map.size+" coût(s) quotidien(s) externe(s) importé(s), non vérifié(s). L'abonnement est exclu des valeurs.";
    }catch(error){
      this.dailyCosts2026=new Map();
      this.dailyCostsMessage="Import des coûts externes refusé : "+(error?.message||"fichier incorrect");
    }
    this.renderDaily2026();
  }
  // Authentic Deye monthly export; no allocation of monthly energy to arbitrary days.
  async loadDeyeMonthly2026(){
    try{
      const response=await fetch("/local/solvya/production_2026_mensuelle.csv?ts="+Date.now(),{cache:"no-cache"});
      if(!response.ok){
        this.deyeMonthly2026=new Map();
        this.deyeMonthlyStatus="CSV mensuel non installé.";
        if(["nexus","savings"].includes(this.section))this.render69(this.parisToday());
        this.renderDaily2026();this.renderInsights();return;
      }
      const lines=(await response.text()).replace(/^\uFEFF/,"").trim().split(/\r?\n/);
      const h=lines.shift().split(";").map(x=>x.trim().toLowerCase());
      const mi=h.indexOf("mois"),pi=h.indexOf("deye_kwh");
      if(mi<0||pi<0)throw Error("colonnes mois;deye_kwh requises");
      const map=new Map();
      for(const line of lines){
        if(!line.trim())continue;
        const row=line.split(";").map(v=>v.trim()),m=row[mi];
        if(!/^2026-(0[1-9]|1[0-2])$/.test(m)||map.has(m))throw Error("mois invalide ou dupliqué : "+m);
        const raw=row[pi];
        if(!raw)continue;
        const val=Number(raw.replace(",","."));
        if(!Number.isFinite(val)||val<0)throw Error("production invalide : "+m);
        map.set(m,val);
      }
      this.deyeMonthly2026=map;
      this.deyeMonthlyStatus=map.size+" mois Deye importés depuis le relevé mensuel.";
    }catch(error){
      this.deyeMonthly2026=new Map();
      this.deyeMonthlyStatus="Import Deye impossible : "+(error?.message||"fichier invalide");
    }
    if(["nexus","savings"].includes(this.section))this.render69(this.parisToday());
    this.renderDaily2026();
    this.renderInsights();
    this.renderGlobalCategories();
  }
  // TTC historical EDF Tempo regulated tariffs, €/kWh.
  // Official EDF grids applicable 2025-08-01, 2026-02-01, 2026-08-01.
  // Validate effective date against the user's actual option Tempo contract.
  tempoHistoricRates(date){
    if(date>="2027-01-01"&&date===this.parisToday())return this.liveTempo2026(date)?.rates||null;
    if(date>="2026-08-01"&&date<"2027-01-01")
      return {effective:"2026-08-01",prices:[.1356,.1654,.1536,.1921,.1615,.7295]};
    if(date>="2026-02-01"&&date<"2026-08-01")
      return {effective:"2026-02-01",prices:[.1325,.1612,.1499,.1871,.1575,.7060]};
    if(date>="2026-01-01"&&date<"2026-02-01")
      return {effective:"2025-08-01",prices:[.1232,.1494,.1391,.1730,.1460,.6468]};
    return null;
  }
  tempo2026Keys(){
    return ["bleu_hc_kwh","bleu_hp_kwh","blanc_hc_kwh","blanc_hp_kwh","rouge_hc_kwh","rouge_hp_kwh"];
  }
  async loadTempoSplit2026(){
    try{
      const response=await fetch("/local/solvya/tempo_2026_repartition.csv?ts="+Date.now(),{cache:"no-cache"});
      if(!response.ok){
        this.tempoSplit2026=new Map();
        this.tempoSplitMessage="Fichier tempo_2026_repartition.csv absent (données HC/HP par couleur nécessaires).";
        this.renderDaily2026();return;
      }
      const lines=(await response.text()).replace(/^\uFEFF/,"").trim().split(/\r?\n/);
      const headings=lines.shift().split(";").map(x=>x.trim().toLowerCase());
      const dateCol=headings.indexOf("date"),keys=this.tempo2026Keys();
      if(dateCol<0||keys.some(k=>!headings.includes(k)))throw Error("colonnes date et six index Tempo HC/HP requises");
      const map=new Map();
      for(const line of lines){
        if(!line.trim())continue;
        const cells=line.split(";").map(x=>x.trim());
        const date=cells[dateCol];
        if(!/^2026-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)||
          new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date||
          map.has(date))throw Error("date incorrecte ou doublon : "+date);
        const vals=keys.map(key=>{
          const raw=cells[headings.indexOf(key)]??"";
          if(raw==="")return null;
          const value=Number(raw.replace(",","."));
          if(!Number.isFinite(value)||value<0)throw Error("index invalide pour "+date+" : "+key);
          return value;
        });
        map.set(date,vals);
      }
      this.tempoSplit2026=map;
      this.tempoSplitMessage=map.size+" journées d'index Tempo importées.";
    }catch(error){
      this.tempoSplit2026=new Map();
      this.tempoSplitMessage="Import Tempo impossible : "+(error?.message||"fichier incorrect");
    }
    this.renderDaily2026();
  }
  // Archives generated by Home Assistant after a verified midnight reset;
  // no frontend writes or changes to existing utility meters.
  async loadTempoArchive2026(force=false){
    if(this.tempoArchiveBusy)return;
    const todayParts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part=k=>todayParts.find(p=>p.type===k)?.value;
    const today=part("year")+"-"+part("month")+"-"+part("day");
    if(!force&&this.tempoArchiveLoadDay===today)return;
    this.tempoArchiveBusy=true;
    try{
      const payload=await this._hass.callWS({type:"solvya_home/tempo_archive"});
      const result=new Map();
      for(const [date,record] of Object.entries(payload?.records||{})){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!record?.buckets)continue;
        const buckets={};
        const keys=this.tempo2026Keys();
        let valid=true;
        for(const key of keys){
          const bucket=key.replace("_kwh","");
          const raw=record.buckets[bucket];
          if(typeof raw!=="number"||!Number.isFinite(raw)||raw<0){valid=false;break;}
          buckets[bucket]=raw;
        }
        if(valid&&record.unknown_kwh<=.001)result.set(date,{buckets,source:record.source});
      }
      this.tempoArchive2026=result;
      const pending=new Map();
      for(const [date,record] of Object.entries(payload?.pending_records||{})){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!record?.buckets)continue;
        const keys=this.tempo2026Keys().map(key=>key.replace("_kwh",""));
        const valid=keys.every(key=>typeof record.buckets[key]==="number"&&
          Number.isFinite(record.buckets[key])&&record.buckets[key]>=0);
        if(valid&&Number.isFinite(record.unknown_kwh)&&record.unknown_kwh>.001)
          pending.set(date,record);
      }
      this.tempoPending2026=pending;
      this.tempoArchiveMessage=(payload?.status||"Archives chargées")+
        " · "+result.size+" jour(s) validé(s), "+pending.size+
        " jour(s) conservé(s) à vérifier (kWh non classés).";
      this.tempoArchiveLoadDay=today;
    }catch(error){
      this.tempoArchiveMessage="Impossible de charger l'archive Tempo : "+(error?.message||"erreur");
      this.tempoArchiveLoadDay=null;
    }finally{
      this.tempoArchiveBusy=false;
      this.renderDaily2026();this.render65();
    }
  }
  tempoDailyCost(date,edf){
    const csv=this.tempoSplit2026.get(date);
    const archive=this.tempoArchive2026.get(date);
    const keys=this.tempo2026Keys();
    const archived=archive?keys.map(key=>archive.buckets[key.replace("_kwh","")]):null;
    const amounts=csv?.every(x=>Number.isFinite(x)&&x>=0)?csv:(archived||csv);
    const rates=this.tempoHistoricRates(date);
    const fromArchive=amounts===archived;
    if(!amounts)return {reason:"Index HC/HP par couleur absents pour cette journée."};
    if(amounts.some(x=>x===null||!Number.isFinite(x)||x<0))
      return {reason:"Index Tempo incomplets : seuls les compteurs confirmés sont utilisables."};
    if(!rates)return {reason:"Grille tarifaire EDF applicable à cette date indisponible."};
    if((edf===null||edf===undefined)&&!fromArchive)
      return {reason:"Relevé EDF du jour absent : rapprochement impossible."};
    const energy=amounts.reduce((sum,n)=>sum+n,0);
    if(!Number.isFinite(energy)||energy<0)return {reason:"Index tarifaires invalides."};
    // EDF daily import may be rounded in existing historical export.
    // 0.75 kWh or 10% (whichever higher) detects gross mapping mistakes.
    const noEdf=edf===null||edf===undefined;
    const delta=noEdf?null:Math.abs(energy-edf),tolerance=noEdf?null:Math.max(.75,edf*.10);
    if(!noEdf&&delta>tolerance)return {reason:"Écart entre les 6 index ("+energy.toLocaleString("fr-FR",{maximumFractionDigits:2})+
      " kWh) et le relevé EDF ("+edf.toLocaleString("fr-FR")+" kWh) : calcul suspendu."};
    const charges=amounts.map((kwh,i)=>kwh*rates.prices[i]);
    return {energy,cost:charges.reduce((sum,n)=>sum+n,0),amounts,rates,charges,delta,
      source:fromArchive?"archive automatique HA":"import CSV",
      unverified:fromArchive&&noEdf};
  }
  // Read only: reuse the existing six daily utility_meters (never create duplicates).
  liveTempo2026(date){
    const todayParts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part=k=>todayParts.find(p=>p.type===k)?.value;
    const today=part("year")+"-"+part("month")+"-"+part("day");
    if(date!==today)return null;
    const entities=this.tempo2026Keys().map(key=>this._hass?.states?.["sensor.solvya_tempo_achat_jour_"+key.replace("_kwh","")]);
    if(entities.some(entity=>!entity||entity.state===""||
      ["unavailable","unknown"].includes(entity.state)||
      entity.attributes?.unit_of_measurement!=="kWh"))return {reason:"Un ou plusieurs compteurs journaliers Tempo ne sont pas disponibles."};
    const values=entities.map(entity=>Number(entity.state));
    if(values.some(v=>!Number.isFinite(v)||v<0))return {reason:"Un compteur Tempo renvoie une valeur incorrecte."};
    const unknown=this._hass?.states?.["sensor.solvya_tempo_achat_jour_inconnu"];
    if(!unknown)return {reason:"Compteur « inconnu » absent : vérifier l'entité sensor.solvya_tempo_achat_jour_inconnu. Ne pas supprimer le tarif inconnu du utility_meter : il protège contre les kWh non classés.",
      tempoBlocker:"unknown_missing"};
    const unknownRaw=unknown.state;
    const unknownValue=Number(unknownRaw);
    if(unknownRaw===""||["unavailable","unknown"].includes(unknownRaw)||
      unknown.attributes?.unit_of_measurement!=="kWh"||
      !Number.isFinite(unknownValue)||unknownValue<0)
      return {reason:"Compteur « inconnu » non exploitable ("+String(unknownRaw)+") : vérifier son état et son unité kWh.",
        tempoBlocker:"unknown_invalid"};
    // A very small unknown bucket may come from the tariff-switching interval.
    // Permit a provisional estimate from the six known tariff buckets only;
    // NEVER silently assign or bill these unclassified Wh. The daily
    // persistent archive keeps its existing strict 0.001 kWh threshold.
    const maxUnknownProvisionalKwh=0.005;
    if(unknownValue>maxUnknownProvisionalKwh)return {reason:"Énergie non classée : "+
      unknownValue.toLocaleString("fr-FR",{maximumFractionDigits:5})+
      " kWh dans « inconnu » (seuil provisoire : 0,005 kWh). Vérifier le sélecteur Tempo et l'automatisation de répartition. Coût suspendu.",
      tempoBlocker:"unknown_nonzero",unknownKwh:unknownValue};
    const allResetToday=entities.every(entity=>{
      const reset=entity.attributes?.last_reset;
      if(typeof reset!=="string")return false;
      const parsed=new Date(reset);
      if(!Number.isFinite(parsed.getTime()))return false;
      const pieces=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(parsed);
      const get=k=>pieces.find(p=>p.type===k)?.value;
      return get("year")+"-"+get("month")+"-"+get("day")===today;
    });
    if(!allResetToday)return {reason:"Les six compteurs ne confirment pas encore une remise à zéro à minuit (heure de Paris)."};
    // Use the EDF integration's actual current tariffs, not assumptions about today.
    const tariffIds=[
      "sensor.tarif_bleu_tempo_heures_creuses_ttc","sensor.tarif_bleu_tempo_heures_pleines_ttc",
      "sensor.tarif_blanc_tempo_heures_creuses_ttc","sensor.tarif_blanc_tempo_heures_pleines_ttc",
      "sensor.tarif_rouge_tempo_heures_creuses_ttc","sensor.tarif_rouge_tempo_heures_pleines_ttc"
    ];
    const tariffEntities=tariffIds.map(id=>this._hass?.states?.[id]);
    if(tariffEntities.some(e=>!e||!["EUR/kWh","€/kWh"].includes(e.attributes?.unit_of_measurement)||
      ["unknown","unavailable",""].includes(e.state)))return {reason:"Tarifs actuels de l'intégration EDF indisponibles."};
    const prices=tariffEntities.map(e=>Number(e.state));
    if(prices.some(v=>!Number.isFinite(v)||v<0||v>3))return {reason:"Un tarif EDF est incorrect."};
    const rates={effective:"Intégration EDF · aujourd'hui",prices};
    const charges=values.map((kwh,i)=>kwh*prices[i]);
    return {amounts:values,energy:values.reduce((a,b)=>a+b,0),
      cost:charges.reduce((a,b)=>a+b,0),charges,rates,provisional:true,
      unknownKwh:unknownValue,unknownExcluded:unknownValue>.001,
      reason:"Coût provisoire : six compteurs journaliers × six tarifs de l'intégration EDF."+
        (unknownValue>.001?" Attention : "+unknownValue.toLocaleString("fr-FR",{maximumFractionDigits:5})+
          " kWh non classés EXCLUS du montant ; archive quotidienne toujours stricte.":"")};
  }
  renderTempoDailyDetail(result){
    const root=this.shadowRoot,host=root?.getElementById("sv-tempo-lines");
    if(!host)return;
    host.replaceChildren();
    const note=root.getElementById("sv-tempo-source");
    if(!result.cost&&result.cost!==0){
      if(note)note.textContent=(result.reason||"Informations Tempo manquantes")+" "+this.tempoSplitMessage;
      return;
    }
    if(note)note.textContent=result.provisional?
      "Suivi en cours · coût provisoire de 00 h 00 à maintenant, sans rapprochement EDF de fin de journée.":
      result.unverified?
      "Coût archivé depuis six compteurs Tempo · grille historique "+result.rates.effective+
      " · rapprochement EDF encore indisponible.":
      "Calcul TTC sur six index tarifaires · grille EDF du "+result.rates.effective+
      " · rapprochement EDF : écart "+result.delta.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh.";
    const labels=["Bleu HC","Bleu HP","Blanc HC","Blanc HP","Rouge HC","Rouge HP"];
    labels.forEach((label,i)=>{
      const card=document.createElement("div");card.className="sv-tempo-line";
      const head=document.createElement("small");head.textContent=label;
      const val=document.createElement("strong");val.textContent=result.amounts[i].toLocaleString("fr-FR",{maximumFractionDigits:2})+
        " kWh × "+result.rates.prices[i].toLocaleString("fr-FR",{minimumFractionDigits:4,maximumFractionDigits:4})+" €";
      const sum=document.createElement("small");sum.textContent="= "+result.charges[i].toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
      card.append(head,val,sum);host.append(card);
    });
  }
  // A past daily expense is available only when archived from six tariff buckets
  // (or explicitly supplied as cout_eur). Today's live counters are provisional.
  financeDay2026(date){
    const edf=this.dailyEdf2026.get(date);
    const rec=this.dailySolar2026.get(date);
    const saved=this.tempoDailyCost(date,edf);
    if(saved.cost!==undefined)return {
      edf:edf===null||edf===undefined?saved.energy:edf,
      edfSource:edf===null||edf===undefined?
        (saved.source==="archive automatique HA"?"Archive des 6 compteurs Tempo · à confirmer EDF":"6 index Tempo importés · à confirmer EDF"):
        "Relevé quotidien EDF",
      cost:saved.cost,
      source:saved.source==="archive automatique HA"?"Coût archivé Tempo":"6 index Tempo importés",
      unverified:!!saved.unverified
    };
    const live=this.liveTempo2026(date);
    if(live?.cost!==undefined)return {
      edf:edf===null||edf===undefined?live.energy:edf,
      edfSource:edf===null||edf===undefined?"6 compteurs Tempo · provisoire":"relevé EDF",
      cost:live.cost,source:"compteurs en cours · provisoire",
      unknownKwh:live.unknownKwh,unknownExcluded:live.unknownExcluded
    };
    const external=this.dailyCosts2026.get(date);
    if(external)return {edf,cost:external.cost,source:"Coût externe : "+external.source+" · non vérifié",unverified:true};
    if(rec?.cout_eur!==null&&rec?.cout_eur!==undefined)
      return {edf,cost:rec.cout_eur,source:"coût importé · non vérifié",unverified:true};
    return {edf,cost:null,source:null};
  }
  subscriptionDaily2026(date){
    // Calendar-day allocation for display, not an EDF invoice's exact billing allocation.
    const year=Number(date.slice(0,4)),month=Number(date.slice(5,7));
    return 19.70/new Date(Date.UTC(year,month,0)).getUTCDate();
  }
  renderMonthSummary2026(){
    const root=this.shadowRoot;if(!root)return;
    const date=this.dailyDate2026,prefix=date.slice(0,7);
    const year=Number(date.slice(0,4)),month=Number(date.slice(5,7));
    const days=new Date(Date.UTC(year,month,0)).getUTCDate();
    let edf=0,edfCount=0,deye=0,deyeCount=0,energy=0,energyCount=0;
    let unpricedKwh=0,unpricedCount=0,unpricedPositive=0;
    for(let i=1;i<=days;i++){
      const d=prefix+"-"+String(i).padStart(2,"0");
      const finance=this.financeDay2026(d);
      if(finance.edf!==null&&finance.edf!==undefined){edf+=finance.edf;edfCount++;}
      if(finance.cost!==null&&finance.cost!==undefined){energy+=finance.cost;energyCount++;}
      if(finance.edf!==null&&finance.edf!==undefined&&
        (finance.cost===null||finance.cost===undefined)){
        unpricedKwh+=finance.edf;unpricedCount++;
        if(finance.edf>0)unpricedPositive++;
      }
      const pv=this.dailySolar2026.get(d)?.deye_kwh;
      if(pv!==null&&pv!==undefined){deye+=pv;deyeCount++;}
    }
    const money=n=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
    const kwh=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    const set=(id,v)=>{const el=root.getElementById(id);if(el)el.textContent=v;};
    set("sv-month-summary-title","Mois "+prefix+" · "+days+" jours calendaires · abonnement EDF déclaré 19,70 €/mois");
    const monthly=this.edfData?.months?.[month-1];
    const useRef=monthly?.extra!=null&&edfCount<days&&edf<=monthly.sum;
    set("sv-month-edf",useRef?kwh(monthly.sum):edfCount?kwh(edf):"—");
    set("sv-month-edf-days",useRef?monthly.note:edfCount+"/"+days+" jours de relevés ou d'archives · autres jours non chiffrés");
    set("sv-month-deye",deyeCount?kwh(deye):"—");
    set("sv-month-deye-days",deyeCount+"/"+days+" jours Deye documentés");
    set("sv-month-energy-cost",energyCount?money(energy):"—");
    set("sv-month-cost-days",energyCount+"/"+days+" jours de coût calculé ou importé");
    set("sv-cost-import-status",this.dailyCostsMessage+
      " Les index archivés priment toujours sur les montants importés, afin d'éviter les doublons.");
    const monthlyGap=useRef?Math.max(0,monthly.sum-edf):0;
    set("sv-month-unpriced-kwh",unpricedCount||monthlyGap?kwh(unpricedKwh+monthlyGap):edfCount?"0 kWh":"—");
    set("sv-month-unpriced-days",monthlyGap?"Dont "+kwh(monthlyGap)+" sans détail quotidien, exclus du coût":unpricedCount?
      unpricedCount+" jour(s) d'achats mesurés sans coût calculable"+
      (unpricedPositive?" · dont "+unpricedPositive+" avec soutirage positif":""):
      edfCount?"Aucun achat EDF mesuré non chiffré sur les journées disponibles":
      "Aucun relevé EDF disponible pour établir ce montant");
    const parts=new Intl.DateTimeFormat("en-GB",{
      timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"
    }).formatToParts(new Date());
    const p=k=>parts.find(x=>x.type===k)?.value;
    const today=p("year")+"-"+p("month")+"-"+p("day");
    const elapsed=prefix<today.slice(0,7)?days:
      prefix===today.slice(0,7)?Math.min(days,Number(today.slice(8,10))):0;
    // Daily allocation: 19.70 divided by the calendar days of the chosen month.
    // The full 19.70 is only counted when the whole month has elapsed.
    const subscription=19.70*elapsed/days;
    const completeEnergy=energyCount===days&&prefix<today.slice(0,7);
    set("sv-month-subscription",money(subscription));
    set("sv-month-subscription-days",
      elapsed+"/"+days+" jours écoulés × "+money(19.70/days)+"/jour · tarif mensuel 19,70 €");
    set("sv-month-total",energyCount?money(energy+subscription):"—");
    set("sv-month-total-note",energyCount?
      (completeEnergy?"Énergie de tous les jours + abonnement du mois complet.":
      "Énergie chiffrée sur "+energyCount+" jour(s), "+unpricedCount+
      " jour(s) avec achats EDF non chiffrés, + "+elapsed+
      " jour(s) d'abonnement. Autres jours non estimés."):
      "Coût de l'énergie indisponible : abonnement "+money(subscription)+
      " suivi séparément, sans estimation du total.");

  }
  // Detailed Tempo visual, using only existing six tariff buckets.
  // Subscription is allocated independently so absent energy is never shown as zero.
  financeTempoBreakdown2026(date){
    const edf=this.dailyEdf2026.get(date);
    const verified=this.tempoDailyCost(date,edf);
    if(verified.cost!==undefined)return {charges:verified.charges,source:verified.source,provisional:false};
    const live=this.liveTempo2026(date);
    if(live?.cost!==undefined)return {charges:live.charges,source:"Compteurs en cours",provisional:true};
    const external=this.dailyCosts2026.get(date);
    if(external)return {unclassified:external.cost,source:"Coût externe : "+external.source+" · non vérifié",provisional:false};
    const amount=this.dailySolar2026.get(date)?.cout_eur;
    if(amount!==null&&amount!==undefined&&Number.isFinite(amount)&&amount>=0)
      return {unclassified:amount,source:"Coût quotidien importé, non ventilé",provisional:false};
    return null;
  }
  renderFinanceChart2026(){
    const root=this.shadowRoot,host=root?.getElementById("sv-edf-chart");
    if(!host)return;
    host.replaceChildren();
    const date=this.dailyDate2026,year=Number(date.slice(0,4)),month=Number(date.slice(5,7));
    const days=new Date(Date.UTC(year,month,0)).getUTCDate();
    const records=Array.from({length:days},(_,i)=>{
      const day=date.slice(0,7)+"-"+String(i+1).padStart(2,"0");
      return {day,...this.financeDay2026(day),breakdown:this.financeTempoBreakdown2026(day)};
    });
    const purchases=records.filter(x=>x.edf!==null&&x.edf!==undefined);
    const expenses=records.filter(x=>x.breakdown!==null);
    const eMax=Math.max(1,...purchases.map(x=>x.edf));
    const nowParts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const p=k=>nowParts.find(x=>x.type===k)?.value;
    const today=p("year")+"-"+p("month")+"-"+p("day");
    const palette=["#b7d4e5","#148dc8","#f4b4bb","#d45a6a","#f59e0b","#ec4636"];
    const labels=["Bleu HC","Bleu HP","Blanc HC","Blanc HP","Rouge HC","Rouge HP"];
    const billPerDay=this.subscriptionDaily2026(date);
    const chartData=records.map(record=>{
      const active=record.day<=today;
      const fixed=active?billPerDay:0;
      const charges=record.breakdown?.charges||null;
      const other=record.breakdown?.unclassified??null;
      const variable=charges?charges.reduce((sum,n)=>sum+n,0):other;
      return {...record,fixed,charges,other,variable};
    });
    const cMax=Math.max(.01,...chartData.map(x=>x.fixed+(x.variable??0)));
    chartData.forEach((v,i)=>{
      const col=document.createElement("div");col.className="sv-finance-col"+(v.day===date?" selected":"");
      const track=document.createElement("div");track.className="sv-finance-track";
      const gridBar=document.createElement("div");gridBar.className="sv-finance-bar edf";
      gridBar.style.height=v.edf===null||v.edf===undefined?"0":Math.max(2,Math.round(126*v.edf/eMax))+"px";
      gridBar.title=v.edf===null||v.edf===undefined?"Aucun relevé d'achat":
        v.edf.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh"+
        (v.edfSource?" · "+v.edfSource:"");
      track.append(gridBar);
      const stack=document.createElement("div");stack.className="sv-finance-stack";
      const segments=[];
      if(v.fixed>0)segments.push({value:v.fixed,color:"#223e54",label:"Abonnement"});
      if(v.charges)for(let k=0;k<6;k++)if(v.charges[k]>0)
        segments.push({value:v.charges[k],color:palette[k],label:labels[k]});
      if(v.other!==null&&v.other>0)
        segments.push({value:v.other,color:"#a78bfa",label:"Énergie non ventilée"});
      for(const segment of segments){
        const piece=document.createElement("div");
        piece.className="sv-finance-piece";
        piece.style.background=segment.color;
        piece.style.height=Math.max(1,126*segment.value/cMax)+"px";
        piece.title=segment.label+" : "+segment.value.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
        stack.append(piece);
      }
      track.append(stack);
      const label=document.createElement("small");label.textContent=String(i+1);
      const edfText=v.edf===null||v.edf===undefined?"Achat EDF inconnu":v.edf.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
      const energyText=v.variable===null?"coût de l'énergie non renseigné":
        "énergie "+v.variable.toLocaleString("fr-FR",{style:"currency",currency:"EUR"})+
        " ("+v.breakdown.source+(v.breakdown.provisional?", provisoire":"")+")";
      col.title=String(i+1)+"/"+String(month)+" : "+edfText+" · "+energyText+
        (v.fixed>0?" · abonnement "+v.fixed.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}):"")+
        (v.variable!==null?" · total "+(v.variable+v.fixed).toLocaleString("fr-FR",{style:"currency",currency:"EUR"}):" · total inconnu");
      col.append(track,label);host.append(col);
    });
    const set=(id,txt)=>{const el=root.getElementById(id);if(el)el.textContent=txt;};
    set("sv-edf-chart-caption",purchases.length+"/"+days+" jours EDF · "+expenses.length+"/"+days+" jours Tempo chiffrés");
    set("sv-edf-chart-notice",
      "Deux échelles indépendantes : achats EDF en kWh à gauche de chaque jour, dépenses en € à droite. "+
      "Abonnement : 19,70 € / nombre de jours du mois, comptabilisé uniquement sur les jours écoulés. "+
      "Les coûts d'énergie inconnus restent absents ; le montant global n'est pas une facture définitive.");
    set("sv-temp-graph-note","Température extérieure actuelle disponible sur Maison · Nexus. "+
      "Aucune courbe historique de température n'est dessinée sans relevés datés.");
  }
  // Integrate state changes on a common time axis. Missing states break coverage.
  flowEstimate47(series,cfg,start,end,date){
    const rates=this.tempoHistoricRates(date).prices,keys=this.tempo2026Keys().map(k=>k.slice(0,-4));
    const events=[];
    for(const entries of series){
      const id=entries[0]?.entity_id;
      if(!cfg.ids.includes(id))continue;
      for(const row of entries){
        const t=Date.parse(row.last_updated||row.last_changed);
        if(!Number.isFinite(t)||t>=end)continue;
        const raw=String(row.state??"").trim(),n=Number(raw);
        const unit=row.attributes?.unit_of_measurement??this._hass.states[id]?.attributes?.unit_of_measurement;
        const watts=raw&&Number.isFinite(n)&&["W","kW"].includes(unit)?n*(unit==="kW"?1000:1):null;
        events.push([Math.max(start,t),id,id===cfg.tariff?rates[keys.indexOf(raw)]:watts]);
      }
    }
    events.sort((a,b)=>a[0]-b[0]);
    const v=new Map(),res={duration:end-start,valid:0,priced:0,pv:0,direct:0,battery:0,load:0,retained:0,directEuro:0,batteryEuro:0};
    let prev=start;
    const step=t=>{
      const ms=t-prev;prev=t;
      if(ms<=0||cfg.power.some(id=>!Number.isFinite(v.get(id))||(id!==cfg.grid&&v.get(id)<0)))return;
      const sum=ids=>ids.reduce((n,id)=>n+v.get(id),0);
      const pv=sum(cfg.solar),charge=sum(cfg.charge),discharge=sum(cfg.discharge);
      const grid=v.get(cfg.grid)*(cfg.exportPositive?-1:1);
      const load=pv+grid+discharge-charge;
      if(load<0||(charge>0&&discharge>0&&cfg.charge.some((id,i)=>
        v.get(id)>0&&v.get(cfg.discharge[i])>0)))return;
      const factor=ms/3600000000;
      const netOut=Math.max(0,discharge-charge);
      const solarExport=Math.max(0,-grid-netOut);
      const direct=Math.min(pv,load)*factor;
      const battery=Math.min(netOut,Math.max(0,load-pv))*factor;
      res.valid+=ms;res.pv+=pv*factor;res.load+=load*factor;
      res.retained+=Math.max(0,pv-solarExport)*factor;
      res.direct+=direct;res.battery+=battery;
      const price=v.get(cfg.tariff);
      if(Number.isFinite(price)){
        res.priced+=ms;res.directEuro+=direct*price;res.batteryEuro+=battery*price;
      }
    };
    for(const [t,id,value] of events){step(t);v.set(id,value);}
    step(end);
    return res;
  }
  history59(series,devices){
    const map=new Map(series.filter(a=>a?.length).map(a=>[a[0].entity_id,a]));
    const stamp=r=>Date.parse(r.last_updated||r.last_changed);
    for(const dev of devices){
      if(dev.prefix===dev.legacy)continue;
      const channels=["_output_pack_power","_pack_input_power"].map(s=>["sensor."+dev.prefix+s,"sensor."+dev.legacy+s]);
      let cut=Infinity;
      for(const [id] of channels)for(const r of map.get(id)||[])if(Number.isFinite(stamp(r)))cut=Math.min(cut,stamp(r));
      for(const [id,old] of channels){
        const prev=(map.get(old)||[]).filter(r=>stamp(r)<cut).map(r=>({...r,entity_id:id}));
        const current=map.get(id)||[];
        if(prev.length&&Number.isFinite(cut)&&(!current.length||stamp(current[0])>cut))
          prev.push({entity_id:id,state:"unavailable",last_changed:new Date(cut).toISOString()});
        if(prev.length)map.set(id,prev.concat(current));
        map.delete(old);
      }
    }
    return [...map.values()];
  }
  async loadFlows47(force=false){
    if(this.section!=="daily"||this.energyView!=="year"||!this._hass?.callApi)return;
    const today=this.parisToday();
    const yesterday=new Date(Date.parse(today+"T12:00:00Z")-86400000).toISOString().slice(0,10);
    const date=this.dailyDate2026<today?this.dailyDate2026:yesterday;
    if(!/^2026-\d\d-\d\d$/.test(date))return;
    const solar=this.idsFor("solar"),grid=this.cfg?.grid;
    const devices=this.zendureControllers();
    const idsFor=suffix=>devices.map(d=>"sensor."+d.prefix+suffix);
    const charge=idsFor("_output_pack_power"),discharge=idsFor("_pack_input_power");
    const tariff="select.solvya_tempo_achat_jour",power=[grid,...solar,...charge,...discharge];
    const old59=devices.filter(dev=>dev.prefix!==dev.legacy).flatMap(dev=>["_output_pack_power","_pack_input_power"].map(s=>"sensor."+dev.legacy+s));
    const cfg={solar,grid,charge,discharge,tariff,power,ids:[...power,tariff],
      exportPositive:this.gridPositiveExport??Boolean(this.cfg?.grid_positive_export)};
    const key=JSON.stringify([date,cfg]);
    if(!force&&this.flowKey47===key)return;
    this.flowKey47=key;
    const token=this.flowToken47={};
    this.flow47={date,msg:"Lecture de l’historique Home Assistant…"};
    try{
      if(!solar.length||!grid||!charge.length||new Set(power).size!==power.length)
        throw Error("Vérifier les sources réseau, solaire et batteries dans Solvya.");
      // Local midnight in Paris, including the 23 h and 25 h civil days.
      const clock=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",hourCycle:"h23"});
      const midnight=t=>t-Number(clock.formatToParts(t).find(part=>part.type==="hour").value)*3600000;
      const utc=Date.parse(date+"T00:00:00Z"),start=midnight(utc),end=midnight(utc+86400000);
      const url="history/period/"+encodeURIComponent(new Date(start).toISOString())+
        "?filter_entity_id="+encodeURIComponent([...cfg.ids,...old59].join(","))+"&end_time="+encodeURIComponent(new Date(end).toISOString())+
        "&minimal_response=1";
      const response=this.history59(await this._hass.callApi("GET",url),devices);
      if(token!==this.flowToken47)return;
      const seen=new Set(response.map(rows=>rows[0]?.entity_id));
      const missing=power.filter(id=>!seen.has(id));
      this.flow47=missing.length?{date,msg:"Historique manquant · "+missing.join(", ")}:
        {date,...this.flowEstimate47(response,cfg,start,end,date),exportPositive:cfg.exportPositive};
    }catch(error){
      if(token!==this.flowToken47)return;
      this.flow47={date,msg:error.message?.startsWith("Vérifier les sources")?error.message:"Historique inaccessible. Vérifier la rétention de Recorder et les capteurs."};
    }
    this.renderAnnualBalance2026();
  }
  renderLive47(host){
    const target=host.querySelector(".live47");
    if(!target||!this._hass?.states)return;
    const power=n=>Number.isFinite(n)?Math.round(n).toLocaleString("fr-FR")+" W":"—";
    const z=this.batteryCharging(),total=z.devices.length;
    target.textContent="En direct · réseau signé "+power(this.power("grid"))+" · solaire configuré "+power(this.power("solar"))+
      " · Zendure en charge "+power(z.charge)+" ("+z.chargeAvailable+"/"+total+") · décharge "+power(z.discharge)+" ("+z.dischargeAvailable+"/"+total+") · sortie maison "+power(z.home);
  }
  cycle68(date,today){
    if(this.status48?.startsWith("Archive inaccessible"))return {reason:"Accès aux flux indisponible. Vérifie les droits de lecture."};
    if(date>=today)return {reason:"Cycle en cours · calcul après l’archivage de minuit."};
    const prev=new Date(Date.parse(date)-86400000).toISOString().slice(0,10);
    const a=this.archive48?.[prev],b=this.archive48?.[date];
    if(!a?.phases68||!b?.phases68)return {reason:"Deux journées consécutives de flux archivés et l’accès aux tarifs sont nécessaires."};
    const c=this.charge51||95,d=this.discharge51||95;
    const slices=[a.phases68[2],b.phases68[0],b.phases68[1]];
    const amounts=[];
    let paid74=0,retained74=0,ok74=true;
    let coverage=1,solar70=0,grid70=0,pv70=0,complete70=true;
    for(const [i,p] of slices.entries()){
      if(!p||!(p.duration>0)||!(p.seconds>=.95*p.duration)||p.seconds>p.duration+.01){
        return {reason:(p?.missingPrice?"Tarifs historiques incomplets":"Couverture insuffisante")+" · "+["22 h – minuit","minuit – 6 h","6 h – 22 h"][i]+"."};
      }
      coverage=Math.min(coverage,p.seconds/p.duration);
      const values=p.delta?.[c+"-"+d];
      const key=i===0?prev:date;
      const prices=p.currency?Array(6).fill(1):this.tempoHistoricRates(key)?.prices;
      if(values?.length!==6||!values.every(Number.isFinite)||!prices)return {reason:"Tarifs ou flux absents."};
      amounts.push(values.reduce((sum,v,j)=>sum+v*prices[j],0));
      if(p.import74?.length===6&&p.import74.every(n=>Number.isFinite(n)&&n>=0)&&
          Number.isFinite(p.retained74)&&p.retained74>=0&&p.retained74<=p.pv70+.00001){
        paid74+=p.import74.reduce((sum,n,j)=>sum+n*prices[j],0);
        retained74+=p.retained74;
      }else ok74=false;
      const split=p.split70?.[c+"-"+d];
      if(!split||!Object.keys(split).length||!Number.isFinite(p.pv70))complete70=false;
      else{
        pv70+=p.pv70;
        for(const [band,pair] of Object.entries(split)){
          if(!Number.isFinite(prices[band])||!Array.isArray(pair)||pair.length!==2||
             !pair.every(n=>Number.isFinite(n)&&n>=0)){complete70=false;break;}
          solar70+=pair[0]*prices[band];
          grid70+=pair[1]*prices[band];
        }
      }
    }
    const night=amounts[0]+amounts[1],day=amounts[2];
    const stock=a.capacity51>0&&a.capacity51===b.capacity51&&Number.isFinite(a.stock58_22)&&Number.isFinite(b.stock58_22)?
      b.stock58_22-a.stock58_22:null;
    return {night,day,net:night+day,stock,coverage,comparison:ok74&&complete70?{paid:paid74,retained:retained74}:null,installation:complete70?{solar:solar70,grid:grid70,pv:pv70}:null,charge:slices[0].charge+slices[1].charge,discharge:slices[2].discharge};
  }
  view68(date,today){
    const money=v=>(v>=.005?"+":"")+(Math.abs(v)<.005?0:v).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
    const kwh=v=>Number.isFinite(v)?v.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh":"—";
    const tone=v=>v>=.005?"win68":v<=-.005?"loss68":"";
    const short=k=>k.slice(5).split("-").reverse().join("/");
    const choices=Object.keys(this.archive48||{}).filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)&&k<today).sort().reverse().slice(0,30)
      .map(k=>[k,this.cycle68(k,today)]).filter(([,r])=>Number.isFinite(r.net));
    const r=this.cycle68(date,today);
    const card=(title,value,sub,cls="")=>'<article><small>'+title+'</small><strong class="'+cls+'">'+value+'</strong><span>'+sub+'</span></article>';
    let html='<div class="night62-box cycle68"><h3>Batteries · bilan du '+short(date)+' de 22 h la veille à 22 h</h3>';
    if(r.reason)html+='<p>'+r.reason+'</p>';
    else html+='<div class="night62-grid">'+
      card("Effet de la nuit · 22 h – 6 h",money(r.night),kwh(r.charge)+" chargés côté batteries",tone(r.night))+
      card("Effet du jour · 6 h – 22 h",money(r.day),kwh(r.discharge)+" déchargés côté batteries",tone(r.day))+
      card("Solde estimé hors stock",money(r.net),"Achats simulés sans batteries moins achats avec batteries",tone(r.net))+
      card("Variation du stock à 22 h",kwh(r.stock),r.stock===null?"Niveaux ou capacité indisponibles":r.stock<0?"Réserve entamée":"Réserve stable ou en hausse")+
      '</div><p>Couverture minimale des trois plages · '+Math.floor(100*r.coverage)+' %. Un solde positif indique des achats évités. La variation de stock reste à part.</p>';
    if(choices.length){
      const button=([k,v])=>'<button type="button" class="row68" data-date62="'+k+'"><span>'+short(k)+' · nuit '+money(v.night)+' · jour '+money(v.day)+'</span><b class="'+tone(v.net)+'">'+money(v.net)+'</b></button>';
      if(r.reason)html+='<p>Dernier cycle comparable</p>'+button(choices[0]);
      html+='<details><summary>Cycles comparables parmi les 30 derniers jours archivés · '+choices.length+'</summary>'+choices.map(button).join("")+'</details>';
    }
    return html+'<p>Simulation à usages et solaire identiques · rendement charge '+(this.charge51||95)+' %, décharge '+(this.discharge51||95)+' %. Au moins 95 % de mesures tarifées par plage, sans extrapolation. Chaque plage inclut les charges et décharges. Le coût nocturne est déjà pris en compte. Hors usure, revente et abonnement.</p></div>';
  }
  async read62(){
    if(this.section!=="night"||this.busy62||!this._hass?.callWS)return;
    this.readArchive48();
    this.busy62=true;
    try{
      const payload=await this._hass.callWS({type:"solvya_home/nights"});
      this.data62=payload;
      if(payload.busy&&this.isConnected){
        clearTimeout(this.timer62);
        this.timer62=setTimeout(()=>this.read62(),8000);
      }
    }catch{
      this.data62={records:{},status:"Archive inaccessible · vérifier les droits et redémarrer Home Assistant."};
    }finally{
      this.busy62=false;
    }
    if(this.section==="night")this.render62();
  }
  cost62(key,row){
    if(!row?.valid||row.unknown>0)return null;
    if(!row.kwh)return 0;
    if(!row.priceMissing)return row.amount/.95;
    const rates=this.tempoHistoricRates(key)?.prices;
    return rates?row.colors.reduce((sum,k,i)=>sum+k*rates[2*i],0)/.95:null;
  }
  render62(){
    const root=this.shadowRoot,body=root.getElementById("night62-body");
    if(!body)return;
    const picker=root.getElementById("night62-date"),today=this.parisToday();
    picker.max=today;
    const date=this.date62||today;
    picker.value=date;
    const prev=new Date(Date.parse(date)-86400000).toISOString().slice(0,10);
    const fmtDate=d=>d.split("-").reverse().join("/");
    const records=this.data62?.records||{},row=records[date];
    root.getElementById("night62-status").textContent=this.data62?.status||"Chargement des données…";
    const n=(v,p=2)=>Number.isFinite(v)?v.toLocaleString("fr-FR",{minimumFractionDigits:p,maximumFractionDigits:p}):"—";
    const u=(v,s="kWh",p=2)=>Number.isFinite(v)?n(v,p)+" "+s:"—";
    const duration=v=>v<60?n(v,0)+" s":Math.floor(v/3600)+" h "+String(Math.floor(v/60)%60).padStart(2,"0");
    const complete=r=>r.finished&&r.valid>=r.duration-.01;
    const color=i=>["Bleu","Blanc","Rouge"][i];
    const tile=(title,value,sub)=>'<article><small>'+title+'</small><strong>'+value+'</strong><span>'+sub+'</span></article>';
    const card=(title,html)=>'<div class="night62-box"><h3>'+title+'</h3>'+html+'</div>';
    let html="";
    if(row?.valid){
      const cost=this.cost62(date,row),avg=row.active>0?row.kwh*3600000/row.active:null;
      const tariff=row.tariffs.map(color).join(" / ")||"Inconnu";
      html+='<div class="night62-grid">'+
        tile("Charge reçue · 00 h – 06 h",u(row.kwh),complete(row)?"Nuit complète":row.finished?"Relevé partiel":"En cours · données provisoires")+
        tile("Durée de charge",duration(row.active),"Puissance moyenne · "+u(avg,"W",0))+
        tile("Puissance maximale",u(row.peak,"W",0),"Sur les périodes observées")+
        tile("Estimation si 100 % réseau",u(cost,"€"),"Tempo HC · "+tariff)+'</div>';
      const peak=Math.max(.001,...row.hours.map(h=>h.kwh));
      html+=card("Charge par heure · "+fmtDate(date),'<div class="night62-scroll"><div class="night62-chart">'+row.hours.map(h=>
        '<div><b>'+(h.seconds?n(h.kwh):"—")+'</b><i><em style="height:'+100*h.kwh/peak+'%"></em></i><span>'+h.label.replace(/ CEST?$/,"")+(row.hours.length===7&&h.label.startsWith("02")?(h.label.includes("CEST")?" A":" B"):"")+(h.seconds&&h.seconds<3599.99?" *":"")+'</span></div>').join("")+'</div></div>'+
        '<p>En kWh · '+duration(row.valid)+' de mesures sur '+duration(row.duration)+'. * Heure partielle. Un tiret indique une mesure absente.'+(row.hours.length===7?" A puis B indiquent les deux passages à 2 h.":"")+'</p>'+
        '<p>'+(row.active?"Première charge observée à "+row.first+" · fin du dernier intervalle observé à "+row.last+".":"Aucune charge observée.")+'</p>');
      const names=["H1 · Hyper 2000","H2 · Hyper 2000","H3 · Hyper 2000","H4 · SolarFlow 2400 AC","SolarFlow 2400 AC+"];
      html+=card("Répartition Zendure",row.aggregate>0?'<p>Total disponible, détail incomplet sur '+duration(row.aggregate)+'. Les valeurs individuelles sont masquées.</p>':
        row.devices.map((e,i)=>'<div class="night62-line"><span>'+names[i]+'</span><i><em style="width:'+(row.kwh?100*e/row.kwh:0)+'%"></em></i><b>'+u(e)+'</b></div>').join(""));
    }else html+=card("Nuit du "+fmtDate(date),"<p>Aucune mesure exploitable entre minuit et 6 h. Cette nuit reste inconnue.</p>");
    html+=card("Soir du "+fmtDate(prev)+" · 22 h – 00 h",'<p><b>'+u(row?.eveningSeconds?row.evening:null)+'</b> '+(row?.eveningSeconds&&row.eveningSeconds<7199.99?"· partiel ":"")+'· hors total nocturne du '+fmtDate(date)+'.</p>');
    const totals=(title,prefix)=>{
      const list=Object.entries(records).filter(([k,r])=>k.startsWith(prefix)&&complete(r));
      const costs=list.map(([k,r])=>this.cost62(k,r));
      const amount=list.length&&costs.every(Number.isFinite)?costs.reduce((a,b)=>a+b,0):null;
      return tile(title,list.length?u(list.reduce((s,[k,r])=>s+r.kwh,0)):"—",list.length+" nuits complètes · "+u(amount,"€")+" estimés");
    };
    html+=this.view68(date,today);
    html+='<div class="night62-grid two">'+totals("Mois · "+date.slice(5,7)+"/"+date.slice(0,4),date.slice(0,7))+totals("Année · "+date.slice(0,4),date.slice(0,4))+'</div>';
    const list=Object.entries(records).filter(([k])=>k.startsWith(date.slice(0,7))).sort(([a],[b])=>b.localeCompare(a));
    if(list.length)html+=card("Nuits du mois",list.map(([k,r])=>'<button type="button" class="night62-list" data-date62="'+k+'"><span>'+fmtDate(k)+'</span><b>'+u(r.valid?r.kwh:null)+'</b><span>'+(complete(r)?"Complète":r.finished?"Partielle":"En cours")+'</span></button>').join(""));
    html+='<p class="note">Calcul local sur les puissances de charge des batteries, avec secours par le total Zendure. Les intervalles sans mesure sont exclus. L’estimation suppose une charge entièrement sur le réseau, un rendement de 95 % et le tarif HC enregistré, avec la grille historique Solvya en secours. Hors abonnement. Ne pas additionner cette estimation au coût EDF. Les bilans journaliers conservent leurs valeurs d’origine.</p>';
    if(this.html62!==html||!body.firstChild){
      const open=body.querySelector?.(".cycle68 details")?.open;
      body.innerHTML=html;this.html62=html;
      if(open&&body.querySelector(".cycle68 details"))body.querySelector(".cycle68 details").open=true;
    }
  }
  async readArchive48(force=false){
    if(!["daily","insights","night","nexus","savings","storage"].includes(this.section)||!this._hass?.callWS||this.busy48)return;
    const now=Date.now();
    if(!force&&this.next48>now)return;
    this.busy48=true;
    try{
      const payload=await this._hass.callWS({type:"solvya_home/flow_archive"});
      this.archive48=payload.records||{};this.tracker58=payload.tracker58??null;
      this.status48=payload.status;
      this.next48=Date.now()+(payload.busy?5000:60000);
      clearTimeout(this.timer48);
      if(payload.busy)this.timer48=setTimeout(()=>{
        if(this.isConnected&&["daily","insights","night","nexus","savings","storage"].includes(this.section))this.readArchive48(true);
      },5100);
    }catch(error){
      this.status48="Archive inaccessible · vérifier les droits et le redémarrage de Home Assistant.";
      this.archive48={};this.tracker58=null;this.next48=Date.now()+60000;
    }finally{
      this.busy48=false;
    }
    if(this.preset241)this.preview241();
    if(this.isConnected&&["nexus","savings"].includes(this.section))this.render69(this.parisToday());
    if(this.isConnected&&this.section==="storage")this.storage24();
    if(this.isConnected&&this.section==="night")this.render62();
    if(this.isConnected&&["insights","nexus"].includes(this.section))this.renderPlan52();
    if(this.isConnected&&this.section==="daily"){
      this.renderArchive48();this.renderAnnualBalance2026();
    }
  }
  totals48(prefix){
    const t={valid:0,priced:0,days:0,duration:0,pv:0,load:0,retained:0,direct:0,battery:0,directEuro:0,batteryEuro:0,missing:0};
    const today=this.parisToday(),until=Date.parse(today+"T00:00:00Z");
    const start=Date.parse(prefix+(prefix.length===4?"-01-01":prefix.length===7?"-01":"")+"T00:00:00Z");
    const end=new Date(start);
    if(!Number.isFinite(start))return t;
    if(prefix.length===4)end.setUTCFullYear(end.getUTCFullYear()+1);
    else if(prefix.length===7)end.setUTCMonth(end.getUTCMonth()+1);
    else end.setUTCDate(end.getUTCDate()+1);
    const midnight=ts=>ts-Number(this.clock48.formatToParts(ts).find(p=>p.type==="hour").value)*3600000;
    const limit=Math.min(until,+end);
    if(limit<=start)return t;
    t.duration=(midnight(limit)-midnight(start))/1000;
    for(let ts=start;ts<limit;ts+=86400000){
      const date=new Date(ts).toISOString().slice(0,10),r=this.archive48?.[date];
      if(!r||!r.valid){t.missing++;continue;}
      t.days++;
      for(const k of ["valid","priced","load","retained","pv","direct","battery"])t[k]+=r[k];
      const prices=this.tempoHistoricRates(date)?.prices;
      if(prices)prices.forEach((v,i)=>{
        t.directEuro+=v*r.directBuckets[i];t.batteryEuro+=v*r.batteryBuckets[i];
      });
    }
    return t;
  }
  color50(date){
    const colors=new Set(this.archive48?.[date]?.hpColors||[]);
    const parts=this.tempoSplit2026.get(date);
    const archived=this.tempoArchive2026.get(date)?.buckets;
    ["bleu","blanc","rouge"].forEach((name,index)=>{
      if(parts?.[index*2+1]>0||archived?.[name+"_hp"]>0)colors.add(index);
    });
    return colors.size===1?[...colors][0]:-1;
  }
  compare51(prefix,today){
    const c=this.charge51||95,d=this.discharge51||95;
    const empty=()=>({actual:0,without:0,seconds:0,net:0});
    const result={...empty(),colors:[empty(),empty(),empty()],rows:[],stock:null,c,d};
    const list=Object.entries(this.archive48||{}).filter(([date,r])=>
      date.startsWith(prefix)&&date<today&&r.model===51&&r.priced>0).sort(([a],[b])=>a.localeCompare(b));
    let run=null;
    for(const [date,r] of list){
      const rates=this.tempoHistoricRates(date)?.prices,w=r.without51?.[c+"-"+d];
      if(!rates||!w||!r.import51||!r.seconds51)continue;
      const row={...empty(),date};
      rates.forEach((rate,i)=>{
        const actual=r.import51[i]*rate,without=w[i]*rate;
        for(const target of [result,row,result.colors[Math.floor(i/2)]]){
          target.actual+=actual;target.without+=without;target.net+=without-actual;
          target.seconds+=r.seconds51[i];
        }
      });
      result.rows.push(row);
      // Compare only contiguous civil days with both SOC boundaries and near-full coverage.
      if(!Number.isFinite(r.opening51)||!Number.isFinite(r.closing51)||r.priced<.95*r.duration){
        run=null;continue;
      }
      if(!run||Date.parse(date)-Date.parse(run.end)!==86400000||run.capacity!==r.capacity51){
        run={start:date,opening:r.opening51,capacity:r.capacity51,net:0,seconds:0,duration:0,days:0};
      }
      run.end=date;run.closing=r.closing51;run.net+=row.net;run.days++;
      run.seconds+=row.seconds;run.duration+=r.duration;
      run.delta=run.closing-run.opening;
      run.rate=rates[0];
      run.value=run.delta*d/100*run.rate;
      run.adjusted=run.net+run.value;
      if(!result.stock||run.days>=result.stock.days)result.stock={...run};
    }
    return result;
  }
  profitability51(prefix,today){
    const r=this.compare51(prefix,today),s=r.stock;
    const number=(x,n=2)=>x.toLocaleString("fr-FR",{minimumFractionDigits:n,maximumFractionDigits:n});
    const euro=x=>number(Math.abs(x)<.005?0:x)+" €";
    const sign=x=>Math.abs(x)<.005?"flat51":x>0?"gain51":"loss51";
    const short=date=>date.slice(5).split("-").reverse().join("/");
    const card=(title,val,cls="")=>'<div><small>'+title+'</small><b class="'+cls+'">'+val+'</b></div>';
    const choose=(title,field,value)=>'<label>'+title+' <select data-eff51="'+field+'">'+
      [90,95,100].map(n=>'<option value="'+n+'" '+(n===value?'selected':'')+'>'+n+' %</option>').join("")+'</select></label>';
    const title='<div class="tile50 profit51"><div class="head50"><h3>Batteries · comparaison Tempo</h3><div class="eff51">'+
      choose("Charge","charge",r.c)+choose("Décharge","discharge",r.d)+'</div></div>'+
      '<p>Hypothèses de rendement · aller-retour '+number(r.c*r.d/100)+' % · hors abonnement, revente et usure.</p>';
    if(!r.seconds)return title+'<p>En attente de plages tarifées recalculées en V0.20.51. Sélectionne une journée terminée ou consulte le diagnostic.</p></div>';
    const breakdown=r.colors.map((x,i)=>'<div class="color51"><span style="color:'+["#68caff","#ffffff","#ff93a3"][i]+'">● '+["Bleu","Blanc","Rouge"][i]+'</span><span>'+
      (x.seconds?number(x.seconds/3600,1)+" h":"—")+'</span><b class="'+sign(x.net)+'">'+(x.seconds?euro(x.net):"—")+'</b></div>').join("");
    const bars=[];
    for(const row of r.rows){
      const key=prefix.length===4?row.date.slice(0,7):row.date;
      if(bars.at(-1)?.key!==key)bars.push({key,net:0});
      bars.at(-1).net+=row.net;
    }
    const max=Math.max(.005,...bars.map(x=>Math.abs(x.net)));
    const chart=bars.map(x=>{
      const label=x.key.length===7?["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"][Number(x.key.slice(-2))-1]:short(x.key);
      return '<div class="bar51 '+sign(x.net)+'"><span>'+label+'</span><div><i style="'+(x.net>=0?'left':'right')+':50%;width:'+Math.abs(x.net)/max*50+'%"></i></div><b>'+euro(x.net)+'</b></div>';
    }).join("");
    const stock=s?'<h3>Stock estimé · '+short(s.start)+' → '+short(s.end)+'</h3>'+
      '<p>'+s.days+' j consécutifs · '+number(100*s.seconds/s.duration,1)+' % des heures tarifées · capacité nominale '+number(s.capacity)+' kWh</p>'+
      '<div class="cards50">'+card("Début",number(s.opening)+" kWh")+card("Fin",number(s.closing)+" kWh")+
      card("Variation du stock",number(s.delta)+" kWh")+card("Solde ajusté ≈",euro(s.adjusted),sign(s.adjusted))+'</div>'+
      '<p>Solde sur cette série '+euro(s.net)+' · variation valorisée '+euro(s.value)+' au tarif bleu HC de fin de période ('+number(s.rate,4)+' €/kWh), après décharge. Scénario indicatif, hors heures manquantes.</p>':
      '<p>Stock indisponible · il faut les 14 niveaux de batterie en début et fin de journée et au moins 95 % de couverture tarifée. Le solde reste hors stock.</p>';
    return title+'<div class="cards50">'+card("Avec batteries · mesuré × tarif",euro(r.actual))+
      card("Sans batteries · simulation",euro(r.without))+card("Écart hors stock",euro(r.net),sign(r.net))+
      card("Plages comparées",number(r.seconds/3600,1)+" h")+'</div>'+
      '<p>'+r.rows.length+' jours exploitables du '+short(r.rows[0].date)+' au '+short(r.rows.at(-1).date)+' · vert = achats réduits, rouge = surcoût. Les périodes absentes sont exclues.</p>'+
      '<div class="split50"><div><h3>Écart hors stock · '+(prefix.length===4?"mois":"jours")+'</h3><div class="plot51">'+chart+'</div></div>'+
      '<div><h3>Écart par couleur Tempo</h3>'+breakdown+'</div></div>'+stock+'</div>';
  }
  balance50(prefix,today){
    const x={solar:0,grid:0,mixed:0,charge:0,uncertain:0,gross:0,days:0,priced:0};
    for(const [date,r] of Object.entries(this.archive48||{})){
      if(!date.startsWith(prefix)||date>=today||![50,51].includes(r.model)||!r.valid)continue;
      x.days++;x.solar+=r.solarCharge;x.grid+=r.gridCharge;x.mixed+=r.mixedCharge;
      if(!r.priced)continue;
      const rates=this.tempoHistoricRates(date)?.prices;
      if(!rates)continue;
      x.priced+=r.priced;
      rates.forEach((v,i)=>{
        x.gross+=v*r.batteryBuckets[i];
        x.charge+=v*r.gridBuckets[i];x.uncertain+=v*r.mixedBuckets[i];
      });
    }
    return x;
  }
  savings50(prefix,day,today){
    if(!/^2026-(0[1-9]|1[0-2])-\d\d$/.test(day))return "";
    const month=day.slice(0,7),m=Number(day.slice(5,7));
    const pad=n=>String(n).padStart(2,"0");
    const names=["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
    const labels=["Bleu","Blanc","Rouge"],codes=["B","W","R"];
    const num=x=>x.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2});
    const eur=x=>num(x)+" €";
    const monthly=this.monthChart50??(this.energyView==="year");
    const count=new Date(Date.UTC(2026,m,0)).getUTCDate();
    const dates=Array.from({length:count},(_,i)=>month+"-"+pad(i+1));
    const items=(monthly?names.map((_,i)=>"2026-"+pad(i+1)):dates).map((key,i)=>{
      const t=this.totals48(key);
      return {key,t,name:monthly?names[i].slice(0,3):pad(i+1)};
    });
    const peak=Math.max(.01,...items.map(({t})=>Math.max(t.directEuro,t.batteryEuro)));
    const bars=items.map(({key,t,name})=>{
      const target=monthly?key+"-01":key;
      const known=t.priced>0;
      const info=known?name+" · direct "+eur(t.directEuro)+" · décharge brute "+eur(t.batteryEuro):name+" · sans flux tarifés";
      const bar=(value,cls)=>'<i class="'+cls+'" style="height:'+(value?Math.max(2,value/peak*100):0)+'%"></i>';
      return '<button type="button" class="column50" title="'+info+'" aria-label="'+info+'" data-date50="'+target+'" aria-pressed="'+(monthly?key===month:key===day)+'"><span>'+
        (known?bar(t.directEuro,"sun50")+bar(t.batteryEuro,"bat50"):"—")+'</span>'+name+'</button>';
    }).join("");
    const cells=dates.map((date,i)=>{
      const r=this.archive48?.[date],idx=this.color50(date);
      const pct=r?.duration&&date<today?100*r.valid/r.duration:null;
      const tone=pct===null?"off":pct>=95?"good":pct>=75?"mid":"low";
      const label=pct===null?"—":Math.floor(pct+1e-8)+"%";
      const info=date+" · "+(labels[idx]||"Couleur inconnue")+" · couverture "+label;
      return '<button class="date50 '+(codes[idx]||"U")+'" title="'+info+'" aria-label="'+info+'" type="button" data-date50="'+date+'" aria-pressed="'+(day===date)+'"><b>'+(i+1)+'</b><small class="'+tone+'">'+label+'</small></button>';
    }).join("");
    const shift=(newMonth,label)=>'<button type="button" '+(newMonth>0&&newMonth<=12?'data-date50="2026-'+pad(newMonth)+'-01"':'disabled')+' aria-label="'+(newMonth<m?'Mois précédent':'Mois suivant')+'">'+label+'</button>';
    const x=this.balance50(prefix,today),lo=x.gross-x.charge-x.uncertain,hi=x.gross-x.charge;
    const metric=(title,val)=>'<div><small>'+title+'</small><b>'+val+'</b></div>';
    const selected=this.totals48(day),period=this.totals48(monthly?"2026":month);
    return '<div class="wrap50">'+this.profitability51(prefix,today)+'<h3>Origine de la charge · bilan brut</h3><div class="cards50">'+
      metric("☀ Charge solaire min.",x.days?num(x.solar)+" kWh":"—")+
      metric("⚡ Charge réseau min.",x.days?num(x.grid)+" kWh":"—")+
      metric("Origine indéterminée",x.days?num(x.mixed)+" kWh":"—")+
      metric("Solde brut V0.20.50",x.priced?'<span class="'+(lo>0?"gain51":hi<0?"loss51":"flat51")+'">'+(num(lo)===num(hi)?eur(hi):eur(lo)+" à "+eur(hi))+'</span>':"—")+
      '</div><p>'+(x.days?x.days+' j avec origine analysée · solde sur '+num(x.priced/3600)+' h tarifées. Décharge valorisée moins charge réseau, hors variation du stock.':'Aucune charge analysable sur cette période.')+'</p>'+
      '<div class="split50"><div class="tile50"><div class="head50"><h3>Achats évités · 2026</h3><div><button type="button" data-scale50="days" aria-pressed="'+!monthly+'">Jours</button> <button type="button" data-scale50="months" aria-pressed="'+monthly+'">Mois</button></div></div>'+
      '<p><b style="color:#ffdc7f">● Solaire direct</b>　<b style="color:#61e7cf">● Décharge brute</b></p>'+
      '<small>'+(monthly?"Année 2026":names[m-1])+' · '+(items.some(x=>x.t.priced)?'échelle de 0 à '+eur(peak):'aucune donnée tarifée')+'</small>'+
      '<div class="scroll50"><div class="bars50" style="min-width:'+(items.length*23)+'px">'+bars+'</div></div>'+
      '<p>Sur les plages tarifées · '+(period.priced?eur(period.directEuro)+' de solaire direct et '+eur(period.batteryEuro)+' de décharge brute':'sans valeur disponible')+'. Sélectionne une barre pour consulter la période.</p></div>'+
      '<div class="tile50"><div class="head50">'+shift(m-1,"‹")+'<h3>'+names[m-1]+' · Tempo</h3>'+shift(m+1,"›")+'</div>'+
      '<div class="calendar50">'+["L","M","M","J","V","S","D"].map(n=>"<span>"+n+"</span>").join("")+
      '<span></span>'.repeat((new Date(Date.UTC(2026,m-1,1)).getUTCDay()+6)%7)+cells+'</div>'+
      '<p><span style="color:#67baff">● Bleu</span>　<span style="color:white">● Blanc</span>　<span style="color:#ff879b">● Rouge</span>　● Inconnu<br>La bordure indique la couleur Tempo. Le pourcentage indique la couverture.</p></div></div>'+
      '<p class="selection50" aria-live="polite">'+day.slice(8)+"/"+pad(m)+' · '+(labels[this.color50(day)]||"Tempo inconnu")+
      (selected.priced?' · direct '+eur(selected.directEuro)+' · décharge brute '+eur(selected.batteryEuro):" · aucune plage tarifée archivée")+'</p></div>';
  }
  renderArchive48(){
    const node=this.shadowRoot?.getElementById("sv-archive48");
    if(!node||this.section!=="daily")return;
    this.readArchive48();
    const day=this.dailyDate2026,view=this.energyView,today=this.parisToday();
    const prefix=view==="year"?"2026":view==="month"?day.slice(0,7):day;
    const key=[prefix,day,today,this.archive48,this.status48,node,this.monthChart50,this.charge51,this.discharge51,this.tempoSplit2026,this.tempoArchive2026];
    if(this.key48&&key.every((x,i)=>x===this.key48[i]))return;
    this.key48=key;
    const t=this.totals48(prefix),pct=t.duration?t.valid/t.duration:0;
    const n=x=>x.toLocaleString("fr-FR",{maximumFractionDigits:2});
    const label=pct>=.95?"🟢 élevée":pct>=.75?"🟠 partielle":"🔴 faible";
    const date=day<today?day:new Date(Date.parse(today+"T12:00Z")-86400000).toISOString().slice(0,10);
    const r=this.archive48?.[date];
    const h=x=>n(x/3600)+" h";
    const lines=[this.status48||"Lecture en cours…"];
    if(r){
      lines.push("Diagnostic du "+date+" · "+h(r.valid)+" exploitables sur "+h(r.duration)+
        " · "+h(r.priced)+" avec tarif connu.");
      if(r.model===51){
        const level=v=>Number.isFinite(v)?n(v)+" kWh":"indisponible";
        lines.push(r.capacity51?"Stock théorique · début "+level(r.opening51)+" · fin "+level(r.closing51)+" · capacité "+level(r.capacity51):"Stock suspendu · vérifier les 14 capteurs soc_level et les identifiants des batteries.");
      }else lines.push("Comparaison avec et sans batteries indisponible sur cette ancienne archive.");
      if(r.model>=49){
        if(Number.isFinite(r.baselineValid))lines.push("Avant recalcul "+h(r.baselineValid)+" · gain "+h(r.valid-r.baselineValid)+" · couverture du jour "+n(100*r.valid/r.duration)+" %");
        const wh=x=>n(1000*x)+" Wh";
        lines.push("Injection mesurée de 0 à 30 W inclus · "+h(r.smallSeconds)+" · "+wh(r.smallExport),
          "Injection supérieure à 30 W · "+h(r.largeSeconds)+" · "+wh(r.largeExport),
          "Plages conservées pendant la décharge avec injection · "+h(r.exportDischargeSeconds),
          "Charge et décharge entre contrôleurs distincts · "+h(r.concurrentSeconds));
      }else lines.push("Ancienne archive conservée · recalcul en attente ou historique insuffisant.");
      for(const [reason,secs] of Object.entries(r.reasons||{}))lines.push(h(secs)+" · "+reason);
      if(r.gapCount)lines.push("Plages les plus longues, heure de Paris · "+r.gapCount+" interruption(s) ou tarif(s) absent(s)");
      for(const [interval,reason] of r.gaps||[])lines.push(interval+" · "+reason);
    }else lines.push("Aucune archive pour le "+date+". Vérifier la rétention de Recorder.");
    const keep=node.querySelector("details")?.open;
    const scroll=node.querySelector(".scroll50")?.scrollLeft||0;
    node.innerHTML='<h3>Historique local · '+(view==="year"?"année":view==="month"?"mois":"jour")+'</h3>'+
      (t.duration?'<p>Couverture '+label+' · '+n(100*pct)+' % des heures écoulées sur les jours terminés · '+t.days+' jours exploitables · '+t.missing+' jours sans mesures utilisables · '+n(100*t.priced/t.duration)+' % avec tarif.</p>':
      '<p>La journée en cours sera traitée après minuit.</p>')+
      (t.valid?'<p>☀ Direct '+n(t.direct)+' kWh · 🔋 Décharge utilisée '+n(t.battery)+' kWh · 🏠 Besoins '+n(t.load)+' kWh</p>'+
      (t.priced?'<p>Achats évités par le solaire direct ≈ '+n(t.directEuro)+' € · valeur brute de décharge ≈ '+n(t.batteryEuro)+' € sur les plages tarifées.</p>':'<p>Aucun tarif disponible sur ces plages.</p>')+
      '<p>Part solaire directe '+(t.load?n(100*t.direct/t.load)+' %':'—')+' · autoconsommation estimée '+(t.pv?n(100*t.retained/t.pv)+' %':'—')+'</p>':'')+
      this.savings50(prefix,day,today)+
      '<details class="gaps50"><summary>Couverture, interruptions et tarifs</summary><p class="archive-text"></p>'+
      '<p>Les barres montrent le coût évité estimé par le solaire direct et la valeur brute de la décharge. Le calendrier reprend la couleur HP observée dans le sélecteur ou les index. Une couleur absente ou contradictoire reste grise. Les pourcentages utilisent la durée réelle du jour.</p>'+
      '<p>Comparaison batterie · sur chaque intervalle, le réseau simulé sans batteries correspond au réseau signé mesuré, plus la décharge multipliée par son rendement, moins la charge divisée par son rendement. Seuls les achats positifs sont valorisés. Les prix sont ceux des six plages Tempo. La simulation suppose la même production et les mêmes usages, avec charge et décharge mesurées côté batterie.</p>'+
      '<p>Stock théorique · somme des capacités nominales multipliées par les niveaux enregistrés à minuit et juste avant le minuit suivant. Le solde ajusté concerne la plus longue série continue avec au moins 95 % de couverture tarifée chaque jour. Une hausse de stock ajoute une valeur potentielle et une baisse la retire. Ce solde ne s’additionne ni au bilan brut ni à la facture.</p>'+
      '<p>Charge nette après compensation entre contrôleurs. La contribution minimale de chaque source correspond à la charge que l’autre source ne pouvait pas fournir. Le solde retranche le coût de charge réseau, avec deux hypothèses pour la part indéterminée. Il ne tient compte ni du stock initial ou final, ni de la revente, de l’usure ou des pertes.</p>'+
      '<p>Le seuil de 30 W sert uniquement au diagnostic. Toutes les injections sont déduites. Les transferts entre contrôleurs sont compensés. Par hypothèse, le solaire alimente en priorité la maison et l’export provient d’abord de la décharge nette. Les durées peuvent se chevaucher.</p><p>Vert dès 95 %, orange dès 75 %, rouge en dessous. La couleur mesure la couverture temporelle. Les calculs utilisent les derniers états enregistrés entre deux changements. Une panne silencieuse peut passer inaperçue. Les pertes réelles et le coût de charge exact restent inconnus. La décharge ne prouve pas une origine solaire. Aucune extrapolation aux jours absents.</p></details>';
    node.querySelector(".archive-text").textContent=lines.join("\n");
    if(keep)node.querySelector("details").open=true;
    const area=node.querySelector(".scroll50");
    if(area)area.scrollLeft=scroll;
    node.onchange=e=>{
      const field=e.target.dataset?.eff51,n=Number(e.target.value);
      if(!["charge","discharge"].includes(field)||![90,95,100].includes(n))return;
      this[field+"51"]=n;
      this.renderArchive48();
      node.querySelector('[data-eff51="'+field+'"]')?.focus?.({preventScroll:true});
    };
    node.onclick=e=>{
      const btn=e.target.closest?.("button");
      if(!btn||btn.disabled)return;
      if(btn.dataset.scale50){
        this.monthChart50=btn.dataset.scale50==="months";
        this.renderArchive48();
      }else if(btn.dataset.date50){
        if(btn.classList.contains("column50")&&(this.monthChart50??(this.energyView==="year")))this.monthChart50=false;
        this.dailyDate2026=btn.dataset.date50;this.pinned65=true;
        this.renderDaily2026();
      }
    };
    this.groupDiagnostics50();
  }
  groupDiagnostics50(){
    const root=this.shadowRoot,menu=root?.getElementById("sv-diag50");
    if(!menu?.querySelectorAll)return;
    for(const [selector,slot] of [[".gaps50","gaps"],[".review47","review"],[".sources47","sources"]]){
      const target=menu.querySelector('[data-slot="'+slot+'"]');
      const el=root.querySelector("#sv-archive48 "+selector+",#sv-balance26 "+selector);
      if(el){
        el.open=target.firstElementChild?.open||false;
        target.replaceChildren(el);
      }
      if(slot!=="gaps")target.hidden=this.energyView!=="year";
    }
  }
  // Independent monthly estimate. Never overwrite daily readings or billing buckets.
  estimate66(today){
    const rows=[],keys=this.tempo2026Keys();
    const valid=n=>Number.isFinite(n)&&n>=0;
    let energy=0,fixed=0,kwh=0,days=0;
    for(let i=0;i<12;i++){
      const prefix="2026-"+String(i+1).padStart(2,"0");
      if(prefix+"-01">=today)break;
      const length=new Date(Date.UTC(2026,i+1,0)).getUTCDate();
      const elapsed=prefix===today.slice(0,7)?Number(today.slice(8))-1:length;
      const ref=this.edfData?.months?.[i];
      const monthly=elapsed===length&&ref?.parts66;
      let total=0,parts=Array(6).fill(0),count=0,last="",issue="";
      const rates=this.tempoHistoricRates(prefix+"-01");
      for(let j=1;j<=elapsed;j++){
        const d=prefix+"-"+String(j).padStart(2,"0");
        if(!rates||this.tempoHistoricRates(d)?.effective!==rates.effective){issue="Tarifs à vérifier";break;}
        if(!monthly){
          const edf=this.dailyEdf2026.get(d);
          const archived=this.tempoArchive2026.get(d)?.buckets;
          const values=this.tempoSplit2026.get(d)??(archived?keys.map(k=>archived[k.slice(0,-4)]):null);
          if(!valid(edf)||values?.length!==6||!values.every(valid))continue;
          if(count!==j-1){issue="Jours manquants";break;}
          total+=edf;
          parts=parts.map((n,k)=>n+values[k]);
        }
        count++;last=d;
      }
      if(monthly){total=ref.sum;parts=ref.parts66;}
      const split=parts.reduce((a,b)=>a+b,0);
      if(!issue&&!count)issue="Données absentes";
      if(!issue&&((!split&&total>0)||(!total&&split>0)||Math.abs(total-split)>6))issue="Écart à vérifier";
      if(issue){rows.push({prefix,issue});continue;}
      const cost=split?total/split*parts.reduce((sum,n,k)=>sum+n*rates.prices[k],0):0;
      const sub=this.subscriptionDaily2026(last)*count;
      rows.push({prefix,total,split,cost,sub,count,length,last,monthly:!!monthly});
      energy+=cost;fixed+=sub;kwh+=total;days+=count;
    }
    return {rows,energy,fixed,kwh,days};
  }
  renderEstimate66(today,b,euro,fmt){
    const s=this.estimate66(today);
    if(!s.days)return "";
    const detail=s.rows.map(r=>'<tr><td>'+r.prefix+(r.monthly?" *":"")+'</td>'+
      (r.issue?'<td colspan="5">'+r.issue+'</td>':
       '<td>'+r.count+'/'+r.length+'</td><td>'+fmt(r.total,1)+'</td><td>'+fmt(r.split,1)+'</td><td>'+euro(r.cost)+'</td><td>'+euro(r.cost+r.sub)+'</td>')+'</tr>').join("");
    return '<details class="estimate47 estimate66"><summary>Estimation par mois · <strong>≈ '+euro(s.energy+s.fixed)+
      '</strong> · '+s.days+' / '+b.days+' jours · abonnement inclus</summary>'+
      '<p>'+fmt(s.kwh,1)+' kWh · énergie estimée '+euro(s.energy)+' + abonnement au prorata '+euro(s.fixed)+
      '. Ce montant se lit séparément du coût journalier rapproché. Ne pas les additionner.</p>'+
      '<div class="review-scroll"><table><thead><tr><th>Mois</th><th>Jours</th><th>EDF kWh</th><th>Tempo kWh</th><th>Énergie</th><th>Avec abonnement</th></tr></thead><tbody>'+
      detail+'</tbody></table></div><p>Pour chaque période, les proportions des six plages Tempo sont appliquées aux achats EDF aux tarifs historiques de Solvya. Un astérisque indique une référence mensuelle sans ventilation quotidienne complète. Les autres périodes couvrent les dates communes consécutives depuis le 1er du mois. Les écarts supérieurs à 6 kWh sont exclus par précaution. Les écarts journaliers restent visibles. Estimation indicative, hors régularisations de facture.</p></details>';
  }
  annualBalance2026(today){
    const months=Array.from({length:12},()=>({days:0,pv:0,grid:0,pairs:0,house:0,homePv:0,homes:0}));
    const b={months,days:0,costDays:0,noEdf:0,mismatch:0,review:[],scaled:0,extra:0,energy:0,fixed:0,coveredFixed:0,
      savedDays:0,direct:0,battery:0,directKwh:0,batteryKwh:0,
      served:0,load:0,autonomyDays:0,generated:0,retained:0,selfDays:0};
    for(let i=0;i<365;i++){
      const date=new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10);
      if(date>=today)break;
      const m=months[Number(date.slice(5,7))-1],fixed=this.subscriptionDaily2026(date);
      b.days++;m.days++;b.fixed+=fixed;b.last=date;
      const edf=this.dailyEdf2026.get(date),row=this.dailySolar2026.get(date);
      const measured=Number.isFinite(edf)&&edf>=0;
      const cost=this.tempoDailyCost(date,edf);
      if(measured&&Number.isFinite(cost.cost)){
        b.energy+=cost.cost;b.coveredFixed+=fixed;b.costDays++;
      }
      if(!measured)b.noEdf++;
      else if(cost.reason?.startsWith("Écart")){
        b.mismatch++;
        const csv=this.tempoSplit2026.get(date);
        const amounts=csv?.length===6&&csv.every(n=>Number.isFinite(n)&&n>=0)?csv:
          this.tempo2026Keys().map(k=>this.tempoArchive2026.get(date)?.buckets?.[k.slice(0,-4)]);
        const sum=amounts.reduce((n,k)=>n+k,0),prices=this.tempoHistoricRates(date).prices;
        const value=sum>0?amounts.reduce((n,k,i)=>n+k*prices[i],0)*edf/sum:null;
        if(value!==null){b.extra+=value;b.scaled++;}
        b.review.push({date,edf,sum,value});
      }
      const pv=row?.deye_kwh,house=row?.conso_maison_kwh;
      if(Number.isFinite(pv)&&measured){m.pv+=pv;m.grid+=edf;m.pairs++;}
      if(Number.isFinite(pv)&&Number.isFinite(house)){m.homePv+=pv;m.house+=house;m.homes++;}
      const savings=this.calculateSolarSavings2026(date);
      if(savings&&(!Number.isFinite(house)||savings.totalKwh<=house)){
        b.savedDays++;b.direct+=savings.directEuro;b.battery+=savings.batteryEuro;
        b.directKwh+=savings.directKwh;b.batteryKwh+=savings.batteryKwh;
        if(Number.isFinite(house)){
          b.served+=savings.totalKwh;b.load+=house;b.autonomyDays++;
        }
      }
      const total=row?.production_totale_kwh,out=row?.injection_solaire_kwh;
      if(Number.isFinite(total)&&Number.isFinite(out)&&out<=total){
        b.generated+=total;b.retained+=total-out;b.selfDays++;
      }
    }
    return b;
  }
  renderAnnualBalance2026(){
    const host=this.shadowRoot?.getElementById("sv-balance26");
    if(!host||this.energyView!=="year")return;
    const today=this.parisToday();
    this.loadFlows47();
    this.renderLive47(host);
    const refs=[today,this.archive48,this.flow47,this.edfData,this.dailyEdf2026,this.dailySolar2026,this.tempoSplit2026,
      this.tempoArchive2026,this.solarSavings2026,this.solarSavingsMessage,this.edfMessage,this.tempoSplitMessage];
    if(this.balanceHost===host&&refs.every((v,i)=>v===this.balanceRefs[i]))return;
    const b=this.annualBalance2026(today);
    const fmt=(n,d=2)=>n.toLocaleString("fr-FR",{minimumFractionDigits:d,maximumFractionDigits:d});
    const euro=n=>fmt(n)+" €",kwh=n=>fmt(n,1)+" kWh",days=n=>n+" / "+b.days+" j";
    const card=(title,value,note,color)=>'<article style="--ink:'+color+'"><span>'+title+
      '</span><strong>'+value+'</strong><small>'+note+'</small></article>';
    const color=["#8bd7ff","#ffdb76","#71efcf","#c6afff"];
    const ratio=(n,d)=>d>0?fmt(100*n/d,1)+" %":"—";
    const cover=b.costDays===b.days?"Coût Tempo calculé":"Coût Tempo partiel";
    const count=b.savedDays;
    const a=this.totals48("2026");
    const stored="Estimation locale · "+a.days+" j · "+(a.duration?fmt(100*a.valid/a.duration,1):"0")+" % du temps";
    const money=(eur,amount)=>a.priced?"≈ "+euro(eur):a.valid?kwh(amount):"—";
    const origin=a.valid?stored+(a.priced?" · euros sur plages tarifées":" · tarif absent"):"En attente de mesures";
    const autonomy=a.load?ratio(a.direct,a.load)+(a.battery>0?" – "+ratio(Math.min(a.load,a.direct+a.battery),a.load):""):"—";
    const months=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
    const keep=host.querySelector(".sources47")?.open;
    const estimateOpen=host.querySelector(".estimate66")?.open;
    const reviewOpen=host.querySelector(".review47")?.open;
    const hasHome=b.months.some(m=>m.homes);
    const chart=home=>{
      const rows=b.months.map(m=>home?[m.homePv,m.house,m.homes]:[m.pv,m.grid,m.pairs]);
      const max=Math.max(1,...rows.flatMap(([p,c])=>[p,c]));
      const bar=(n,c)=>'<i style="background:'+c+';width:'+n/max*100+'%"></i>';
      return '<div class="b26-row b26-head"><span>Mois</span><span>Deye</span><span></span><span>'+
        (home?"Maison":"EDF")+'</span><span>Jours</span></div>'+rows.map(([p,c,n],i)=>
        '<div class="b26-row"><span>'+months[i]+'</span><b>'+(n?fmt(p,1):"—")+'</b><div aria-hidden="true">'+
        (n?bar(p,color[1])+bar(c,color[0]):"")+'</div><b>'+(n?fmt(c,1):"—")+'</b><span>'+
        (b.months[i].days?n+"/"+b.months[i].days:"—")+'</span></div>').join("");
    };
    const flow=this.flow47;
    const flowSection=()=>{
      if(!flow)return "";
      const heading='<h3>☀ Flux Shelly et Zendure · '+flow.date.split("-").reverse().join("/")+'</h3>';
      if(flow.msg)return heading+'<p class="flow47-msg"></p>';
      if(!flow.valid)return heading+'<p>Aucun intervalle exploitable. Vérifier les unités, les signes et les mesures simultanées.</p>';
      const pct=n=>fmt(100*n/flow.duration,1)+" %";
      const note="Estimation · couverture "+pct(flow.valid)+" · tarif connu sur "+pct(flow.priced)+" de la journée";
      return heading+'<p>'+note+'. Réseau positif = '+(flow.exportPositive?"injection":"achat")+'.</p><div class="b26-cards">'+
        card("☀ Solaire direct",kwh(flow.direct),flow.priced?euro(flow.directEuro)+" évités sur les plages tarifées":"Tarif indisponible",color[1])+
        card("🔋 Décharge utilisée",kwh(flow.battery),flow.priced?euro(flow.batteryEuro)+" de valeur brute sur les plages tarifées":"Tarif indisponible",color[2])+
        card("⌂ Besoins estimés",kwh(flow.load),"Part solaire directe "+ratio(flow.direct,flow.load)+" · autoconsommation "+ratio(flow.retained,flow.pv),color[0])+
        '</div><p>Estimation indicative sur les intervalles disponibles, hors bilan annuel. Production configurée, charge et décharge côté batterie, pertes ignorées. La valeur de décharge ne déduit pas le coût de charge et son origine solaire reste inconnue. Vérifier le sens réseau et éviter tout double comptage. Sélectionner une date passée pour changer de journée.</p>';
    };
    const discrepancies=b.review.length?'<details class="review47"><summary>Écarts Tempo · '+b.review.length+' jours à vérifier</summary>'+
      '<p>Estimation séparée · '+euro(b.extra)+' d’énergie sur '+b.scaled+' jours en écart. Fiabilité faible.</p><p>'+b.scaled+' jours estimés en appliquant les proportions des six index au total EDF. '+(b.review.length-b.scaled)+' jours sans répartition exploitable. Estimation de faible fiabilité, hors abonnement et exclue du coût rapproché.</p>'+
      '<div class="review-scroll"><table><thead><tr><th>Date</th><th>EDF (kWh)</th><th>Tempo (kWh)</th><th>Estimation</th></tr></thead><tbody>'+
      b.review.map(r=>'<tr><td>'+r.date.slice(5).split("-").reverse().join("/")+'</td><td>'+fmt(r.edf)+'</td><td>'+fmt(r.sum)+'</td><td>'+(r.value===null?"—":euro(r.value))+'</td></tr>').join("")+
      '</tbody></table></div></details>':"";
    host.innerHTML='<h3>Bilan financier et autonomie · 2026</h3><p>Journées terminées'+
      (b.last?' du 01/01 au '+b.last.slice(5).split("-").reverse().join("/"):"")+
      ' · '+b.days+' jours écoulés</p><div class="b26-cards">'+
      card("⚡ "+cover,b.costDays?euro(b.energy+b.coveredFixed):"—",days(b.costDays)+" · énergie "+(b.costDays?euro(b.energy)+" + abonnement "+euro(b.coveredFixed):"à rapprocher"),color[0])+
      card("📅 Abonnement écoulé",euro(b.fixed),"Estimation à 19,70 €/mois · part des jours couverts déjà incluse",color[3])+
      card("☀ Solaire direct",count?euro(b.direct):money(a.directEuro,a.direct),count?kwh(b.directKwh)+" · "+days(count)+" · flux validés":origin,color[1])+
      card(count?"🔋 Batterie solaire":"🔋 Décharge brute",count?euro(b.battery):money(a.batteryEuro,a.battery),count?kwh(b.batteryKwh)+" · "+days(count)+" · flux validés":origin+" · coût de charge inconnu",color[2])+
      card("🏠 Autonomie solaire",b.load?ratio(b.served,b.load):autonomy,b.load?days(b.autonomyDays)+" · "+kwh(b.served)+" sur "+kwh(b.load):a.load?stored+" · selon la part solaire de la décharge, de 0 à 100 %":"En attente de mesures",color[2])+
      card("🔆 Autoconsommation",b.generated?ratio(b.retained,b.generated):ratio(a.retained,a.pv),b.generated?days(b.selfDays)+" · "+kwh(b.retained)+" sur "+kwh(b.generated):a.pv?stored+" · production non exportée":"En attente de production",color[1])+
      '</div><p>'+(count?'Achats évités estimés · <b>'+euro(b.direct+b.battery)+'</b> sur '+count+' jours. ':'')+
      (b.days-b.costDays)+' jours exclus du coût · '+b.noEdf+' sans relevé EDF · '+b.mismatch+' avec écart entre EDF et Tempo · '+(b.days-b.costDays-b.noEdf-b.mismatch)+' sans index complets.</p>'+
      this.renderEstimate66(today,b,euro,fmt)+
      discrepancies+'<p class="live47"></p>'+flowSection()+
      '<h3>Production et achats réseau · kWh</h3><p>Seules les dates communes sont comparées. EDF indique les achats réseau. Les chiffres sont en kWh et la dernière colonne indique le nombre de jours comparés sur les jours écoulés.</p>'+
      chart(false)+(hasHome?'<h3>Production et consommation totale · kWh</h3>'+chart(true):'<p>Comparatif maison disponible avec la consommation totale journalière.</p>')+
      '<details class="sources47"><summary>Sources, calculs et données à compléter</summary>'+
      '<p class="b26-status"></p><p>Coût calculé avec les six index Tempo rapprochés du relevé quotidien, aux tarifs historiques de Solvya. Abonnement réparti par jour du mois. Écart admis entre EDF et les index Tempo : le plus élevé de 0,75 kWh ou 10 % du relevé. Le résultat peut différer de la facture.</p>'+
      '<p>Les indicateurs privilégient les flux validés disponibles. À défaut, ils utilisent uniquement les plages archivées, sans les additionner aux imports. Les bornes d’autonomie sont deux scénarios, sans puis avec la totalité de la décharge supposée solaire.</p>'+
      '<p>Dans solvya_economies_solaires_2026.csv, renseigner les 6 flux directs et les 6 décharges d’origine solaire livrées à la maison par tarif Tempo, avec source et validation « valide ». Gain brut estimé au tarif évité, hors usure et vente du surplus. La charge des batteries est exclue.</p>'+
      '<p>Colonnes facultatives dans production_2026_quotidien.csv · conso_maison_kwh (usages hors charge), production_totale_kwh (tous les panneaux), injection_solaire_kwh (surplus de cette production exporté). Garder les cases inconnues vides.</p>'+
      '<p>Autonomie = solaire direct et décharge solaire utilisés / consommation maison. Autoconsommation = production non exportée / production totale, stockage et pertes inclus. Les rapports portent sur les sommes des jours communs valides.</p></details>';
    host.querySelector(".b26-status").textContent=[this.edfMessage,this.tempoSplitMessage,this.solarSavingsMessage].filter(Boolean).join(" · ");
    if(estimateOpen&&host.querySelector(".estimate66"))host.querySelector(".estimate66").open=true;
    if(keep)host.querySelector(".sources47").open=true;
    if(reviewOpen&&b.review.length)host.querySelector(".review47").open=true;
    if(flow?.msg)host.querySelector(".flow47-msg").textContent=flow.msg;
    this.renderLive47(host);
    this.balanceHost=host;this.balanceRefs=refs;
    if(!b.review.length)this.shadowRoot?.querySelector?.('#sv-diag50 [data-slot="review"]')?.replaceChildren();
    this.groupDiagnostics50();
  }
  renderYearEdf2026(){
    this.renderAnnualBalance2026();
    const root=this.shadowRoot,host=root?.getElementById("sv-year-edf-chart");
    if(!host)return;
    host.replaceChildren();
    const d=this.edfData;
    const set=(id,txt)=>{const el=root.getElementById(id);if(el)el.textContent=txt;};
    if(!d){
      set("sv-year-edf-coverage",this.edfMessage||"Historique EDF indisponible");
      return;
    }
    const names=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
    const max=Math.max(1,...d.months.map(m=>m.sum));
    d.months.forEach((m,i)=>{
      const col=document.createElement("div");col.className="sv-annual-month";
      const val=document.createElement("span");
      val.textContent=m.count?m.sum.toLocaleString("fr-FR",{maximumFractionDigits:0})+" kWh":"—";
      const track=document.createElement("div");track.className="sv-annual-track";
      const bar=document.createElement("div");bar.className="sv-annual-bar";
      bar.style.background="linear-gradient(#93c5fd,#2563eb)";
      bar.style.height=m.count?Math.max(2,Math.round(144*m.sum/max))+"px":"0";
      track.append(bar);
      const label=document.createElement("small");label.textContent=names[i]+(m.count?"":" *");
      col.title=names[i]+" : "+m.count+" jours mesurés ; "+
        (m.count?m.sum.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh":"aucune donnée");
      col.append(val,track,label);host.append(col);
    });
    set("sv-year-edf-coverage",
      "Soutirage mesuré : "+d.sum.toLocaleString("fr-FR",{maximumFractionDigits:2})+
      " kWh · "+d.count+" jours détaillés · "+d.missing+" jours sans relevé quotidien. "+(d.note||""));
  }
  renderLocalTempoComparison(date,reference,pending){
    const root=this.shadowRoot;if(!root)return;
    const set=(id,value)=>{const el=root.getElementById(id);if(el)el.textContent=value;};
    const fmt=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:3})+" kWh";
    const archived=this.tempoArchive2026.get(date);
    const buckets=archived?.buckets||pending?.buckets||null;
    const keys=this.tempo2026Keys().map(key=>key.replace("_kwh",""));
    const valid=buckets&&keys.every(key=>typeof buckets[key]==="number"&&
      Number.isFinite(buckets[key])&&buckets[key]>=0);
    const classified=valid?keys.reduce((sum,key)=>sum+buckets[key],0):null;
    const unknown=pending?Number(pending.unknown_kwh):archived?0:null;
    const local=classified===null||!Number.isFinite(unknown)?null:classified+unknown;
    const ref=typeof reference==="number"&&Number.isFinite(reference)&&reference>=0?reference:null;
    const source=this.edfSource2026.get(date)||"origine non précisée";
    set("sv-local-ref",ref===null?"—":fmt(ref));
    set("sv-local-ref-source",ref===null?
      "Aucun relevé externe pour cette date dans le CSV chargé":
      "CSV local · "+source.replaceAll("_"," "));
    set("sv-local-archive",local===null?"—":fmt(local));
    set("sv-local-archive-source",local===null?
      "Archive locale indisponible : la journée ne peut pas être reconstituée":
      "Six tarifs : "+fmt(classified)+
      (pending?" · non classés : "+fmt(unknown)+" · à vérifier":" · archive validée"));
    const delta=ref!==null&&local!==null?local-ref:null;
    set("sv-local-delta",delta===null?"—":(delta>0?"+":"−")+fmt(Math.abs(delta)));
    const now=this.parisToday(),current=date>=now;
    let status="",note="";
    if(current){
      status="Journée en cours ou future";
      note="Une comparaison de journées complètes nécessite d'attendre la fin de la journée et ses relevés. Les valeurs d'aujourd'hui ne sont pas un contrôle définitif.";
    }else if(delta===null){
      status="Comparaison impossible";
      note="Il manque "+(ref===null?"un relevé Linky/Hello Watt importé":"une archive des compteurs locaux")+
        (ref===null&&local===null?" et une archive des compteurs locaux":"")+
        ". Aucun écart ni économie n'est inventé.";
    }else{
      const threshold=Math.max(.75,ref*.10);
      const large=Math.abs(delta)>threshold;
      status=large?"Écart important à examiner":pending?"Écart calculé · archive non classée":"Relevés proches · contrôle indicatif";
      const percent=ref>0?Math.abs(delta)/ref*100:null;
      note="Shelly Tempo moins référence : "+(delta>0?"+":"−")+fmt(Math.abs(delta))+
        (percent===null?"":" ("+percent.toLocaleString("fr-FR",{maximumFractionDigits:1})+" %)")+
        ". Seuil de signalement : "+fmt(threshold)+
        " (maximum entre 0,75 kWh et 10 % de la référence). "+
        (pending?"Attention, des kWh non classés ont été conservés : le coût par tarif reste non validé. ":"")+
        "La comparaison suppose un même périmètre de comptage et des journées alignées sur minuit (Europe/Paris).";
    }
    const indicator=root.getElementById("sv-local-compare-status");
    if(indicator){indicator.textContent=status;
      indicator.dataset.status=current?"partial":delta===null?"unknown":
        Math.abs(delta)>Math.max(.75,ref*.10)?"warning":pending?"partial":"ok";}
    set("sv-local-compare-note",note);
  }
  renderDaily2026(){
    const root=this.shadowRoot;if(!root)return;
    const dateInput=root.getElementById("sv-daily-date");
    if(!dateInput)return;
    // Values are taken from the same civil calendar day, midnight-to-midnight in Paris.
    const date=this.dailyDate2026;
    if(dateInput.value!==date)dateInput.value=date;
    const archiveStatus=root.getElementById("sv-tempo-archive-status");
    if(archiveStatus)archiveStatus.textContent=this.tempoArchiveMessage;
    const set=(id,value)=>{const el=root.getElementById(id);if(el)el.textContent=value;};
    const fmt=(x,unit)=>x===null||x===undefined?"—":x.toLocaleString("fr-FR",{minimumFractionDigits:0,maximumFractionDigits:2})+" "+unit;
    const edf=this.dailyEdf2026.get(date);
    const rec=this.dailySolar2026.get(date);
    const savedEnergy=this.tempoDailyCost(date,edf);
    const liveEnergy=this.liveTempo2026(date);
    const pendingTempo=this.tempoPending2026.get(date);
    const pendingKnown=pendingTempo?
      this.tempo2026Keys().reduce((n,key)=>n+Number(pendingTempo.buckets[key.replace("_kwh","")]||0),0):null;
    const archivedEnergy=savedEnergy.cost!==undefined&&
      (savedEnergy.source==="archive automatique HA"||savedEnergy.source==="import CSV")?
      savedEnergy.energy:null;
    // A saved pending Tempo day still contains a real local energy reading,
    // even if its tariff split is unverified. Show it as local, never EDF.
    const pendingTotal=pendingTempo&&Number.isFinite(Number(pendingTempo.unknown_kwh))?
      pendingKnown+Number(pendingTempo.unknown_kwh):null;
    const displayedEdf=edf===null||edf===undefined?
      (archivedEnergy!==null?archivedEnergy:
        pendingTotal!==null?pendingTotal:
        liveEnergy?.cost!==undefined?liveEnergy.energy:null):edf;
    set("sv-day-edf",fmt(displayedEdf,"kWh"));
    this.renderLocalTempoComparison(date,edf,pendingTempo);
    const isToday=date===this.parisToday();
    // Only today's missing CSV reading may use a live daily energy sensor.
    // Shelly is not re-labelled as Deye: its electrical perimeter can differ.
    const liveShelly=isToday?
      this.metricFromEntity("sensor.solvya_production_solaire_jour",["kWh","Wh"]):null;
    const shellyKwh=liveShelly?liveShelly.value*(liveShelly.unit==="Wh"?0.001:1):null;
    const liveIsy=isToday?this.liveIsyPowerDailyKwh():null;
    const csvDeye=rec?.deye_kwh;
    const csvIsy=rec?.isypower_kwh;
    const deyeShellyFallback=(csvDeye===null||csvDeye===undefined)&&shellyKwh!==null;
    const dayDeye=deyeShellyFallback?shellyKwh:csvDeye;
    const dayIsy=csvIsy!==null&&csvIsy!==undefined?csvIsy:liveIsy;
    set("sv-day-deye",fmt(dayDeye,"kWh"));
    set("sv-day-isy",fmt(dayIsy,"kWh"));
    set("sv-day-deye-label",deyeShellyFallback?
      "Production solaire suivie · Shelly":"Production Deye");
    const savedCost=this.tempoDailyCost(date,edf);
    const liveCost=this.liveTempo2026(date);
    const verifiedCost=savedCost.cost!==undefined?savedCost:
      (liveCost?.cost!==undefined?liveCost:savedCost);
    const fallbackCost=this.dailyCosts2026.get(date);
    const cost=verifiedCost.cost!==undefined?verifiedCost.cost:
      fallbackCost?.cost??rec?.cout_eur;
    set("sv-day-cost",fmt(cost,"€"));
    const fixedDay=this.subscriptionDaily2026(date);
    set("sv-day-subscription",fmt(fixedDay,"€"));
    set("sv-day-all-in",cost!==null&&cost!==undefined?fmt(cost+fixedDay,"€"):"—");
    set("sv-day-all-in-note",cost===null||cost===undefined?
      "Abonnement connu, énergie non chiffrée · total indisponible":
      "Dont énergie "+fmt(cost,"€")+" + abonnement "+fmt(fixedDay,"€")+
      (verifiedCost.provisional?" · provisoire":""));
    this.renderTempoDailyDetail(verifiedCost);
    set("sv-day-edf-source",edf!==null&&edf!==undefined?
      "Relevé quotidien EDF · mesuré":
      archivedEnergy!==null?
        "Archive des six compteurs Tempo · à confirmer EDF":
      liveEnergy?.cost!==undefined?
        "Compteurs Tempo du jour · provisoire":
      pendingTempo?"Mesure locale Shelly · archive Tempo à vérifier : "+
        pendingKnown.toLocaleString("fr-FR",{maximumFractionDigits:3})+
        " kWh classés + "+Number(pendingTempo.unknown_kwh).toLocaleString("fr-FR",{maximumFractionDigits:5})+
        " kWh non classés ; pas un relevé EDF et aucun coût Tempo validé.":
      edf===null?"EDF : journée sans relevé":"Aucun relevé EDF pour ce jour");
    set("sv-day-deye-source",deyeShellyFallback?
      "Compteur Shelly du jour · ne mesure pas nécessairement Deye seul":
      csvDeye===null||csvDeye===undefined?"Production Deye non renseignée":"Relevé Deye importé");
    set("sv-day-isy-source",csvIsy!==null&&csvIsy!==undefined?
      "Relevé iSyPower importé":
      liveIsy!==null?"Capteur iSyPower du jour · Home Assistant":
      "Capteur iSyPower indisponible ou unité incompatible (kWh/Wh)");
    set("sv-day-cost-source",verifiedCost.provisional?
      "Estimation Tempo en cours · 6 compteurs · hors abonnement":
      verifiedCost.unverified?
      "Coût archivé · non rapproché EDF · hors abonnement":
      verifiedCost.cost!==undefined?
      "Calcul Tempo TTC sur 6 index · hors abonnement":
      fallbackCost?"Coût externe "+fallbackCost.source+" · hors abonnement · non vérifié":
      rec?.cout_eur===null||rec?.cout_eur===undefined?"HC/HP historiques requis · hors abonnement":"Coût importé · vérification nécessaire");
    const now=new Date();
    const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
    const getPart=type=>parts.find(p=>p.type===type)?.value;
    const parisDate=getPart("year")+"-"+getPart("month")+"-"+getPart("day");
    const incomplete=date>=parisDate;
    set("sv-day-status","Période : "+date+" 00 h 00 → lendemain 00 h 00 (Europe/Paris). "+
      (incomplete?"Journée en cours ou future : relevé potentiellement incomplet. ":"")+
      this.dailySolarStatus+" "+(pendingTempo?
        "Archive locale préservée avec "+
        Number(pendingTempo.unknown_kwh).toLocaleString("fr-FR",{maximumFractionDigits:5})+
        " kWh non classés : répartition Tempo incomplète. ":"")+
      (archivedEnergy!==null&&(edf===null||edf===undefined)?
        "Soutirage estimé depuis l'archive Tempo, non encore rapproché du relevé EDF. ":"")+
      (verifiedCost.provisional?
        "Coût provisoire d'après les six compteurs journaliers, sans contrôle EDF final.":
        verifiedCost.cost!==undefined?
        "Coût calculé avec les tarifs historiques officiels EDF (hors abonnement).":
        fallbackCost?
          "Coût d'énergie importé ("+fallbackCost.source+"), non vérifié par les six index HC/HP.":
        rec?.cout_eur!==null&&rec?.cout_eur!==undefined?
          "Coût énergétique importé depuis le CSV de production, non vérifié.":
          "Coût Tempo non calculable : "+verifiedCost.reason));
    this.renderFinanceChart2026();
    this.renderMonthSummary2026();
    this.renderArchive48();
    this.renderYearEdf2026();
    this.groupDiagnostics50();
    const viewTitle=root.getElementById("sv-energy-view-title");
    if(viewTitle)viewTitle.textContent={
      day:"📅 Bilan énergétique · journée 2026",
      month:"📊 Bilan énergétique · mois 2026",
      year:"📈 Bilan énergétique · année 2026"
    }[this.energyView]||"Bilan énergétique 2026";
    const chart=root.getElementById("sv-day-chart");
    if(chart){
      chart.replaceChildren();
      const year=Number(date.slice(0,4)),month=Number(date.slice(5,7)),days=new Date(Date.UTC(year,month,0)).getUTCDate();
      const points=Array.from({length:days},(_,i)=>this.dailySolar2026.get(date.slice(0,7)+"-"+String(i+1).padStart(2,"0"))?.deye_kwh??null);
      const maximum=Math.max(1,...points.filter(x=>x!==null));
      let known=0;
      points.forEach((value,i)=>{
        const col=document.createElement("div");col.className="sv-day-col"+(Number(date.slice(8,10))===i+1?" selected":"");
        const number=document.createElement("strong");
        number.textContent=value===null?"":value.toLocaleString("fr-FR",{maximumFractionDigits:1});
        const track=document.createElement("div");track.className="sv-day-track";
        const bar=document.createElement("div");bar.className="sv-day-bar";
        bar.style.height=value===null?"0":Math.max(2,Math.round(96*value/maximum))+"px";
        if(value!==null)known++;
        track.append(bar);
        const label=document.createElement("small");label.textContent=String(i+1);
        col.title=String(i+1).padStart(2,"0")+"/"+String(month).padStart(2,"0")+"/"+year+
          (value===null?" : aucune donnée":" : "+value.toLocaleString("fr-FR")+" kWh");
        col.append(number,track,label);chart.append(col);
      });
      set("sv-day-chart-caption",known+" / "+days+" jours renseignés · jour sélectionné en cyan");
    }
    this.renderSolar67(root,fmt);
    this.renderGlobalSummary();
  }
  renderSolar67(root,fmt){
    const months=Array.from({length:12},()=>({deye:0,isy:0,deyeCount:0,isyCount:0}));
    for(const [d,row] of this.dailySolar2026){
      const idx=Number(d.slice(5,7))-1,m=months[idx];if(!m)continue;
      if(Number.isFinite(row.deye_kwh)){m.deye+=row.deye_kwh;m.deyeCount++;}
      if(row.isypower_kwh!==null){m.isy+=row.isypower_kwh;m.isyCount++;}
    }
    // Prefer trusted monthly export over partial daily CSV; never add both.
    const monthlyCsv=this.deyeMonthly2026;
    const monthlyBars=months.map((m,i)=>{
      const key="2026-"+String(i+1).padStart(2,"0");
      return monthlyCsv.has(key)?monthlyCsv.get(key):(m.deyeCount?m.deye:null);
    });
    const partial=months.map((m,i)=>{
      const key="2026-"+String(i+1).padStart(2,"0");
      return monthlyCsv.has(key)?key>=this.parisToday().slice(0,7):
        m.deyeCount!==new Date(Date.UTC(2026,i+1,0)).getUTCDate();
    });
    const plot=root.getElementById("sv-annual-chart");
    if(plot){
      plot.replaceChildren();
      const names=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
      const max=Math.max(1,...monthlyBars.filter(v=>v!==null));
      months.forEach((m,i)=>{
        const col=document.createElement("div");col.className="sv-annual-month";
        const value=document.createElement("span");
        const pv=monthlyBars[i];
        value.textContent=pv!==null?pv.toLocaleString("fr-FR",{maximumFractionDigits:1})+" kWh":"—";
        const track=document.createElement("div");track.className="sv-annual-track";
        const bar=document.createElement("div");bar.className="sv-annual-bar";
        bar.style.height=pv!==null?Math.max(2,Math.round(144*pv/max))+"px":"0";
        bar.style.background=pv!==null?"linear-gradient(#ffdc79,#e9a323)":"transparent";
        track.append(bar);
        const month=document.createElement("small");
        month.textContent=names[i]+(partial[i]?" *":"");
        col.title=names[i]+": "+(pv!==null?fmt(pv,"kWh")+(monthlyCsv.has("2026-"+String(i+1).padStart(2,"0"))?" · export mensuel Deye":" · somme de "+m.deyeCount+" jours"):"Aucune production mesurée importée");
        col.append(value,track,month);
        plot.append(col);
      });
    }
    const dCount=months.reduce((a,m)=>a+m.deyeCount,0);
    const bars=monthlyBars.filter(Number.isFinite);
    const total=bars.reduce((sum,n)=>sum+n,0);
    const ref=root.getElementById("sv-reference67");
    if(ref)ref.hidden=bars.length>0;
    const note=root.getElementById("sv-annual-note");
    const coverage=monthlyCsv.size?bars.length+" mois renseignés":dCount+" jours renseignés";
    if(note)note.textContent=bars.length?"Deye · "+fmt(total,"kWh")+" sur "+coverage:
      "Aucun relevé Deye disponible. La référence annuelle est indicative.";
    const source=root.getElementById("sv-monthly-source");
    if(source){
      const messages=[];
      if(monthlyCsv.size)messages.push("Export mensuel prioritaire sur "+monthlyCsv.size+" mois");
      if(this.deyeMonthlyStatus?.startsWith("Import Deye impossible"))messages.push(this.deyeMonthlyStatus);
      if(bars.length&&partial.some(Boolean))messages.push("* Mois incomplet ou sans relevé");
      source.textContent=messages.join(" · ");
      source.hidden=!messages.length;
    }
  }
  // Annual solar report. Query Home Assistant's pre-existing long-term statistics
  // without writing Recorder, changing sensor configuration or summing unknown arrays.
  solar2026Sources(){
    return [
      {id:"sensor.inverter_2_total_production",label:"Deye · Inverter 2"},
      {id:"sensor.inverter_total_production",label:"Deye · Inverter"},
      {id:"sensor.maison_villers_inverter_total_production",label:"Deye · Maison Villers"},
      {id:"sensor.isypower_cloud_villers_12308_production_total",label:"iSyPower · 500 Wc"}
    ];
  }
  async loadPv2026Stats(force=false){
    if(this.pv2026Busy || (this.pv2026Stats&&!force))return;
    if(!this._hass?.callWS)return;
    this.pv2026Busy=true;
    this.pv2026Message="Lecture des statistiques mensuelles 2026…";
    this.renderPv2026Stats();
    try{
      const sources=this.solar2026Sources();
      const until=new Date();
      const cap=new Date("2027-01-01T00:00:00+01:00");
      const end=until<cap?until:cap;
      const start=new Date("2026-01-01T00:00:00+01:00");
      if(end<=start)throw Error("La période 2026 n'a pas commencé");
      const response=await this._hass.callWS({
        type:"recorder/statistics_during_period",
        start_time:start.toISOString(),end_time:end.toISOString(),
        statistic_ids:sources.map(x=>x.id),period:"month",types:["change"]
      });
      const bySource={};
      const nums=sources.map(src=>{
        const rows=Array.isArray(response?.[src.id])?response[src.id]:[];
        const perMonth=Array(12).fill(null),timestamps=[];
        let total=0,count=0;
        for(const row of rows){
          const ts=typeof row.start==="number"?(row.start>1e11?row.start:row.start*1000):Date.parse(row.start);
          if(!Number.isFinite(ts)||ts<start.getTime()||ts>=cap.getTime())continue;
          // Use Paris civil months, not UTC month boundaries.
          const month=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",month:"2-digit"}).format(new Date(ts)))-1;
          const val=row.change===null||row.change===undefined?NaN:Number(row.change);
          if(!Number.isFinite(val)||val<0||month<0||month>11)continue;
          if(perMonth[month]===null)perMonth[month]=0;
          perMonth[month]+=val;
          total+=val;count++;timestamps.push(ts);
        }
        // HA may contain corrupted statistic changes. A total far exceeding an
        // inverter's currently reported cumulative lifetime index is suspect.
        // On a device reset this can be a false alarm: flag for review, never
        // silently correct values or overwrite Recorder.
        const current=this._hass?.states?.[src.id];
        const indexValue=current&&!["unavailable","unknown",""].includes(current.state)&&
          current.attributes?.unit_of_measurement==="kWh"?Number(current.state):NaN;
        const indexValid=Number.isFinite(indexValue)&&indexValue>=0;
        const maxPossible=src.id.includes("isypower")?4380:Infinity; // 0.5 kW × 8760 h
        const suspect=(indexValid&&total>indexValue*1.25+50)||
          total>maxPossible ||
          perMonth.some((v,i)=>v!==null&&v>maxPossible*(((new Date(2026,i+1,0)).getDate())/365));
        bySource[src.id]={label:src.label,months:perMonth,total,count,
          first:timestamps.length?Math.min(...timestamps):null,
          suspect,index:indexValid?indexValue:null};
        return count;
      });
      this.pv2026Stats=bySource;
      this.pv2026Message=Object.values(bySource).some(x=>x.suspect)?
        "⚠ Anomalie détectée : certaines statistiques solaires sont incohérentes avec les index. Valeurs suspectes masquées.":nums.some(x=>x>0)?
        "Statistiques Home Assistant · valeurs par source, non additionnées.":
        "Aucune statistique solaire historique exploitable pour les capteurs identifiés.";
    }catch(error){
      this.pv2026Stats=null;
      this.pv2026Message="Statistiques solaires indisponibles : "+(error?.message||"erreur")+". Voir les index ci-dessous ou exporter l'historique Deye.";
    }finally{
      this.pv2026Busy=false;this.renderPv2026Stats();
    }
  }
  renderPv2026Stats(){
    const root=this.shadowRoot;if(!root)return;
    const status=root.getElementById("nx-pv-2026-status"),host=root.getElementById("nx-pv-2026-results");
    if(status)status.textContent=this.pv2026Message;
    if(!host)return;
    host.replaceChildren();
    if(!this.pv2026Stats)return;
    const names=["J","F","M","A","M","J","J","A","S","O","N","D"];
    for(const src of this.solar2026Sources()){
      const data=this.pv2026Stats[src.id];
      const card=document.createElement("article");
      card.style.cssText="background:#172b30;border:1px solid "+(data?.suspect?"#f87171":"#fbbf2466")+";border-radius:12px;padding:13px;min-width:0";
      const head=document.createElement("strong");
      head.textContent=src.label;head.style.cssText="display:block;font-size:13px;color:#ffe08c";
      const total=document.createElement("strong");
      total.style.cssText="display:block;font-size:23px;margin:9px 0;color:#ffdd79";
      total.textContent=data?.suspect?"⚠ À vérifier":
        data?.count?data.total.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh":"—";
      if(data?.suspect)total.style.color="#fca5a5";
      const note=document.createElement("small");
      note.textContent=data?.suspect?
        "Statistiques incohérentes avec l'index actuel"+
        (data.index!==null?" ("+data.index.toLocaleString("fr-FR")+" kWh)":"")+
        ". Exporter l'historique Deye pour vérification.":
        data?.count?
        (data.count+" périodes enregistrées · vérifier la couverture depuis janvier"):
        "Pas de statistiques enregistrées en 2026";
      note.style.cssText="display:block;color:#b9c9d4;font-size:10px";
      const bars=document.createElement("div");
      bars.style.cssText="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:3px;align-items:end;margin-top:12px";
      const values=data?.suspect?Array(12).fill(null):(data?.months||Array(12).fill(null));
      const max=Math.max(1,...values.filter(v=>v!==null));
      values.forEach((value,i)=>{
        const col=document.createElement("div");col.style.cssText="display:flex;flex-direction:column;justify-content:end;align-items:center;gap:3px";
        const track=document.createElement("div");track.style.cssText="height:56px;width:100%;display:flex;align-items:end;justify-content:center";
        const bar=document.createElement("div");bar.style.cssText="width:85%;max-width:16px;border-radius:3px 3px 0 0;background:"+(value===null?"#3b5360":"#fbbf24");
        bar.style.height=value===null?"2px":Math.max(2,Math.round(52*value/max))+"px";
        col.title=names[i]+(value===null?" : aucune donnée":" : "+value.toLocaleString("fr-FR",{maximumFractionDigits:1})+" kWh");
        track.append(bar);
        const label=document.createElement("small");label.textContent=names[i];label.style.cssText="font-size:9px;color:#a8c9d6";
        col.append(track,label);bars.append(col);
      });
      card.append(head,total,note,bars);host.append(card);
    }
    const footer=document.createElement("small");
    footer.textContent="Bilan 2026 non additionné : doublons possibles. Statistiques suspectes exclues ; vérifier les index Deye et les mois absents. Aucune valeur manquante remplacée par zéro.";
    footer.style.cssText="grid-column:1/-1;color:#b9c9d4;font-size:11px";
    host.append(footer);
  }
  renderSolarYearIndexes(){
    const host=this.shadowRoot?.getElementById("nx-solar-year-indexes");
    if(!host)return;
    host.replaceChildren();
    const sources=[
      ["Deye · Inverter 2","sensor.inverter_2_total_production"],
      ["Deye · Inverter","sensor.inverter_total_production"],
      ["Deye · Maison Villers","sensor.maison_villers_inverter_total_production"],
      ["iSyPower · 500 Wc","sensor.isypower_cloud_villers_12308_production_total"]
    ];
    for(const [label,id] of sources){
      const entity=this._hass?.states?.[id];
      const unit=entity?.attributes?.unit_of_measurement;
      const number=Number(entity?.state);
      const valid=entity&&unit==="kWh"&&!["unknown","unavailable",""].includes(entity.state)&&Number.isFinite(number)&&number>=0;
      const card=document.createElement("div");
      card.style.cssText="padding:12px;background:#0b2833;border:1px solid #2dd4bf44;border-radius:10px";
      const head=document.createElement("small");
      head.textContent=label;head.style.cssText="display:block;color:#a8c9d6";
      const value=document.createElement("strong");
      value.textContent=valid?number.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh":"Indisponible";
      value.style.cssText="font-size:17px;display:block;margin:6px 0";
      const note=document.createElement("small");
      note.textContent="Index cumulatif · 2026 non isolé";
      note.style.cssText="display:block;color:#a8c9d6;font-size:10px";
      card.title=id;card.append(head,value,note);host.append(card);
    }
  }
  renderDiagnostics(){
    const div=this.shadowRoot.getElementById("diagnostics");
    if(!div)return;
    div.replaceChildren();
    const checks=[
      {key:"solar",label:"Production photovoltaïque",hint:"Utiliser sensor.solvya_production_solaire (W), issu du Shelly solaire ; confirmer le sens du signe en plein soleil."},
      {key:"soc",label:"Niveau des batteries",hint:"Capteurs de charge Zendure en %, pas les paramètres de consigne. Ne pas mélanger les batteries appartenant à d'autres appareils."},
      {key:"ev",label:"Peugeot e-208",hint:"Borne hors tension ou inaccessible : mesure indisponible. Ne pas inventer 0 W tant que les capteurs sont absents."},
      {key:"house",label:"Consommation maison estimée",hint:"Bilan provisoire avec solaire, 5 contrôleurs Zendure et Shelly Linky. Vérifier le sens des signes et que Shelly solaire ne compte pas les mêmes flux Zendure."}
    ];
    for(const check of checks){
      const issue=this.issue(check.key);
      const card=document.createElement("article");
      const paused=check.key==="ev"&&this.evPaused();
      card.className=paused?"":issue?"problem":"ok";
      const head=document.createElement("strong");
      head.textContent=(paused?"⏸ ":issue?"⚠ ":"✓ ")+check.label;
      const configured=document.createElement("small");
      configured.textContent="Sélection : "+(this.idsFor(check.key).join(", ")||"aucune");
      const warning=document.createElement("small");
      warning.textContent=paused?"Borne hors ligne · aucune puissance mesurée.":issue||"Capteur compatible avec la mesure affichée.";
      const hint=document.createElement("small");
      hint.textContent=check.hint;
      card.append(head,configured,warning);
      if(issue&&!paused)card.append(hint);
      div.append(card);
    }
  }
  renderQuickControllers(){
    const host=this.shadowRoot.getElementById("quick-controllers");
    if(!host)return;
    host.replaceChildren();
    const coverage=this.storageCoverage();
    const energy=this.storageEnergy();
    const globalSoc=energy.accounted>0?100*energy.stored/energy.accounted:null;
    const coverageNode=this.shadowRoot.getElementById("coverage-note");
    if(coverageNode){
      const individual=this.individualSocCoverage();
      const absent=coverage.details.filter(d=>!d.valid).map(d=>d.name);
      coverageNode.textContent="SOC global des batteries : "+
        (energy.complete?this.fmt(globalSoc,"%"):"partiel · "+this.fmt(globalSoc,"%"))+
        " · "+energy.known+"/"+energy.expected+" batteries représentées, pondération par capacité"+
        " · SOC contrôleurs : "+coverage.covered+"/"+coverage.total+" packs représentés"+
        (absent.length?" (diagnostic seulement : "+absent.join(", ")+")":"")+".";

    }
    for(const device of coverage.details){
      const row=document.createElement("div");row.className="controller-row";
      const name=document.createElement("span");name.textContent=device.name;
      const watts=this.observed("sensor."+device.prefix+"_pack_input_power","W");
      const count=this.observed("sensor."+device.prefix+"_pack_num");
      const value=document.createElement("b");
      value.textContent=(device.valid?this.fmt(device.soc,"%"):"SOC indisponible")+
        " · "+(watts===null?"—":this.fmt(watts,"W"))+
        " · "+(count===null?device.expected+" pack(s) configuré(s)":count+" / "+device.expected+" packs mesurés");
      row.append(name,value);host.append(row);
    }
    const note=document.createElement("p");note.className="note";
    note.textContent="Puissances observées par contrôleur (sens charge/décharge à confirmer). Les niveaux de charge individuels figurent dans Stockage Zendure.";
    host.append(note);
  }
  drawPhotoValues(){
    const root=this.shadowRoot;
    if(!root)return;
    const chargeLabel=root.getElementById("scene-charge");
    if(chargeLabel){
      const p=this.batteryCharging().charge;
      chargeLabel.textContent=p!==null&&p>=10?"Recharge "+this.fmt(p,"W"):"";
    }
    for(const node of root.querySelectorAll("[data-scene]")){
      if(node.dataset.scene==="solar"){
        const combined=this.solarPowerCombined();
        node.textContent=combined===null?"Calcul à vérifier":this.fmt(combined,"W");
      }else if(node.dataset.scene==="battery"){
        const c=this.batteryCharging();
        node.textContent=c.charge===null||c.discharge===null?"Mesure à vérifier":
          c.charge>=10&&c.discharge<10?"En charge · "+this.fmt(c.charge,"W"):
          c.discharge>=10&&c.charge<10?"En décharge · "+this.fmt(c.discharge,"W"):
          c.charge<10&&c.discharge<10?"Au repos":"Charge/décharge";
      }else if(node.dataset.scene==="house"&&this.value("house")==="—"){
        node.textContent="Calcul à vérifier";
      }else node.textContent=this.value(node.dataset.scene);
    }
    const ids=["solar","grid","battery","ev"];
    for(const key of ids){
      const path=root.getElementById("photo-flow-"+key);
      if(!path)continue;
      const val=this.power(key);
      // Grid current polarity and Zendure pack_input_power direction are unverified.
      // Avoid showing misleading directional animation for those flows.
      const valid=val!==null&&Number.isFinite(val)&&Math.abs(val)>=10&&!this.issue(key)
        &&key!=="grid"&&key!=="battery";
      path.style.display=valid?"":"none";
      let reverse=key==="ev";
      if(key==="grid"||key==="battery"){
        const flag=key==="grid"?"gridSign":"batSign";
        const positive=root.getElementById(flag)?.checked||false;
        reverse=(val>0)===positive;
      }
      path.style.animationDirection=reverse?"reverse":"normal";
    }
    const photo=root.getElementById("solvya-photo");
    if(photo && this.night)photo.style.filter="brightness(.63) saturate(.9)";
    else if(photo)photo.style.filter="";
  }
  // Zendure unit labels are user-confirmed. Battery-to-controller mapping is
  // intentionally not inferred from entity IDs: those IDs do not encode a link.
  zendureControllers(){
    const states=this._hass?.states||{};
    const devices=[
      ["H1 · Hyper 2000","h1","hyper2000_672",3],
      ["H2 · Hyper 2000","h2","hyper2000_699",3],
      ["H3 · Hyper 2000","h3","hyper2000_148",3],
      ["H4 · SolarFlow 2400 AC","h4","sf2400ac_112",1],
      ["SolarFlow 2400 AC+","solarflow_2400_ac_plus","sf2400ac_699",4]
    ];
    return devices.map(([name,key,legacy,expected])=>{
      const modern=["electric_level","total_kwh","output_pack_power","pack_input_power","output_home_power"]
        .some(s=>Object.hasOwn(states,"sensor."+key+"_"+s));
      return {name,key,legacy,expected,prefix:modern?key:legacy};
    });
  }
  time61(dev){
    const states=this._hass?.states||{};
    const obj=states["sensor."+dev.key+"_next_calibration"]??states["sensor."+dev.legacy+"_next_calibration"];
    const raw=String(obj?.state??"").trim();
    if(!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d.*(?:Z|[+-]\d\d:?\d\d)$/i.test(raw))return null;
    const time=Date.parse(raw);
    if(!Number.isFinite(time))return null;
    return time;
  }
  calibration59(dev){
    const time=this.time61(dev);
    if(time==null)return null;
    return new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",dateStyle:"short",timeStyle:"short"}).format(time)+
      (time<Date.now()?" · date passée":"");
  }
  calibration61(dev,now=new Date()){
    const time=this.time61(dev);
    if(time===null)return {time:Infinity,date:"—",clock:"—",status:"Date absente"};
    const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}).formatToParts(time).map(p=>[p.type,p.value]));
    const {day,month,year,hour,minute}=parts;
    const iso=year+"-"+month+"-"+day;
    const shift=(d,i)=>new Date(Date.parse(d)+86400000*i).toISOString().slice(0,10);
    const tariffDate=+hour<6?shift(iso,-1):iso;
    const today=this.parisToday(),next=this.tempoTomorrow();
    let color=tariffDate===today?this.tempoStatus().color:
      tariffDate===shift(today,1)&&next.valid?next.color:null;
    const hourNow=+new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",hourCycle:"h23",hour:"2-digit"}).format(now);
    if(tariffDate===shift(today,1)&&hourNow<11)color=null;
    const red=["red","rouge"].includes(String(color||"").trim().toLowerCase());
    const past=time<now.getTime();
    const hp=+hour>=6&&+hour<22;
    const alert=red&&!past;
    const status=past?"Date passée":alert?(hp?"ROUGE · HP":"Rouge · HC"):
      ["bleu","blue","blanc","white"].includes(String(color||"").trim().toLowerCase())?"Hors rouge":
      this.rule56(tariffDate).eligible?"À confirmer":"Rouge exclu";
    return {time,date:day+"/"+month+"/"+year,clock:hour+" h "+minute,status,alert,hp};
  }
  storage61(width){
    const small=width<620,mid=!small&&width<990;
    const W=small?360:mid?760:1200,pad=small?12:22,gap=small?10:14;
    const cols=small?2:mid?3:5;
    const cw=(W-2*pad-gap*(cols-1))/cols,ch=small?222:253;
    const top=small?362:mid?277:268;
    const count=Math.ceil(5/cols);
    const bottom=top+count*(ch+gap);
    const calY=bottom+(small?0:mid?0:92);
    const H=calY+(small?369:mid?226:204);
    const white="#ecf8ff",muted="#a2c2d7",mint="#5af5c3",cyan="#66d8ff",gold="#ffca70",red="#ff8193";
    const tint=s=>s==null?muted:s<20?red:s<40?gold:s<70?cyan:mint;
    const f=(v,p=1)=>Number.isFinite(v)?v.toLocaleString("fr-FR",{maximumFractionDigits:p}):"—";
    const unit=(v,u,p=1)=>Number.isFinite(v)?f(v,p)+" "+u:"—";
    const escape=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const rect=(x,y,w,h,r,fill,stroke="none",more="")=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" '+more+'/>';
    const text=(x,y,t,size=14,color=white,bold=500,anchor="start",space=0)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+bold+'" text-anchor="'+anchor+'" letter-spacing="'+space+'">'+escape(t)+'</text>';
    const line=(x,y,a,b,c="#25465e",weight=1)=>'<path d="M'+x+' '+y+' L'+a+' '+b+'" stroke="'+c+'" stroke-width="'+weight+'"/>';
    const circle=(x,y,r,fill,stroke="none",sw=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
    const group=(x,y,s)=>'<g transform="translate('+x+' '+y+')">'+s+'</g>';
    const grad=(id,a,b)=>'<linearGradient id="sv61'+id+'" x2="0" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>';
    const pack=this.storageEnergy(),live=this.batteryCharging(),coverage=this.storageCoverage(),individual=this.individualSocCoverage();
    const soc=pack.complete&&pack.accounted>0?100*pack.stored/pack.accounted:null;
    const stack=this.sf2400acPlusStack();
    const levels=stack.members.map(m=>m.pack?.soc);
    const spread=stack.good===4?Math.max(...levels)-Math.min(...levels):null;
    const available=this.observed("sensor.total_energie_disponible_maison","kWh");
    const now=new Date();
    const cards=coverage.details.map((d,i)=>{
      const p="sensor."+d.prefix;
      return {...d,label:["H1","H2","H3","H4","AC+"][i],model:i<3?"Hyper 2000":i===3?"SolarFlow 2400 AC":"SolarFlow 2400 AC+",
        cap:this.observed(p+"_total_kwh","kWh"),free:this.observed(p+"_available_kwh","kWh"),flow:live.devices[i],cal:this.calibration61(d,now)};
    });
    const dates=[...cards].sort((a,b)=>a.cal.time-b.cal.time);
    const alarms=dates.filter(d=>d.cal.alert);
    let s='<defs>'+grad("bg","#0b2036","#041121")+grad("card","#102b45","#091c31")+
      '<radialGradient id="sv61halo"><stop stop-color="#1b7086" stop-opacity=".46"/><stop offset="1" stop-color="#0b263e" stop-opacity="0"/></radialGradient></defs>';
    s+=rect(0,0,W,H,20,"url(#sv61bg)","#244860");
    for(let i=0;i<8;i++)s+=line(W-330+i*29,0,W-380+i*29,55,"#12324b");
    s+=text(pad,small?30:40,"Stockage Zendure",small?20:28,white,750);
    s+=text(W-pad,small?29:37,"LECTURE SEULE",small?10:12,cyan,650,"end",1.3);
    const heroY=small?47:63,heroH=small?269:156;
    s+=rect(pad,heroY,W-pad*2,heroH,16,"#081d30","#2a5369");
    const cx=pad+(small?71:mid?82:104),cy=heroY+(small?70:78),radius=small?48:56,accent=tint(soc);
    let dial=circle(0,0,96,"url(#sv61halo)");
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30,b=radius+10,e=b+(i%5===0?6:2);
      dial+=line(Math.cos(a)*b,Math.sin(a)*b,Math.cos(a)*e,Math.sin(a)*e,i%5===0?cyan:"#345975",1.4);
    }
    dial+=circle(0,0,radius,"none","#1d4058",7);
    if(soc!=null)dial+='<circle transform="rotate(-90)" r="'+radius+'" fill="none" stroke="'+accent+'" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+(2*Math.PI*radius*soc/100)+' 400"/>';
    dial+=text(0,3,unit(soc,"%"),small?20:23,white,750,"middle")+text(0,22,"GLOBAL",10,accent,650,"middle",1.5);
    s+=group(cx,cy,dial);
    const infoX=pad+(small?142:mid?161:210);
    s+=text(infoX,heroY+(small?40:43),"STOCK NOMINAL",small?11:12,muted,650,"start",1.1);
    s+=text(infoX,heroY+(small?72:85),pack.complete?unit(pack.stored,"kWh",2):"Incomplet",small?24:mid?27:34,white,750);
    s+=text(infoX,heroY+(small?95:113),"sur "+unit(pack.accounted,"kWh",2),small?13:15,muted);
    const metrics=[["Disponible",unit(available,"kWh",2),mint],["Décharge",unit(live.discharge,"W",0),cyan],["Charge",unit(live.charge,"W",0),white],["Sortie maison",unit(live.home,"W",0),gold]];
    metrics.forEach(([title,value,ink],i)=>{
      const x=small?pad+18+(i%2)*159:mid?378+(i%2)*182:460+i*178;
      const y=heroY+(small?163+Math.floor(i/2)*58:mid?38+Math.floor(i/2)*65:62);
      if(!small&&!mid)s+=line(x-20,y-25,x-20,y+59);
      s+=text(x,y,title,small?12:14,muted)+text(x,y+(small?24:31),value,small?18:mid?21:24,ink,700);
    });
    if(small)s+=line(pad+15,heroY+132,W-pad-15,heroY+132);
    s+=text(pad,top-16,"CONTRÔLEURS",small?12:14,cyan,700,"start",1.3);
    s+=text(W-pad,top-16,individual.available+" / "+individual.expected+" SOC individuels",small?12:15,individual.complete?mint:gold,600,"end");
    cards.forEach((d,i)=>{
      const v=d.soc,ink=tint(v),x=pad+i%cols*(cw+gap),y=top+Math.floor(i/cols)*(ch+gap);
      const bx=small?15:20,by=small?76:86,bw=small?39:51,bh=small?89:104;
      const tx=bx+bw+(small?11:16);
      let c=rect(0,0,cw,ch,15,"url(#sv61card)","#30516a");
      c+='<path d="M1 30V15Q1 1 15 1H44 M'+(cw-1)+' '+(ch-32)+'v17q0 14 -14 14h-29" fill="none" stroke="'+ink+'" opacity=".65" stroke-width="1.5"/>';
      c+=rect(16,0,cw-32,2,1,ink,"none",'opacity=".75"')+text(16,31,d.label,21,white,750);
      c+=circle(cw-19,24,7,ink,"none").replace('r="7"','r="7" opacity=".14"')+circle(cw-19,24,3.2,ink);
      c+=text(16,52,d.model,small?11.8:14,muted);
      const n=10,step=(bh-12)/n;
      c+=rect(bx+bw*.3,by-6,bw*.4,5,2,ink)+rect(bx,by,bw,bh,7,"#071927",ink);
      for(let j=0;j<n;j++){
        const h=step-2,left=Math.max(0,Math.min(1,(v??0)/10-j));
        const yy=by+bh-6-step*j;
        c+=rect(bx+5,yy-h,bw-10,h,1.5,"#183952");
        if(left)c+=rect(bx+5,yy-left*h,bw-10,h*left,1.5,ink,"none",'opacity="'+(.62+.04*j)+'"');
      }
      c+=rect(bx+4,by+5,6,bh-10,3,"#ffffff","none",'opacity=".12"');
      for(let k=0;k<5;k++)c+=line(bx-5,by+6+k*(bh-12)/4,bx-2,by+6+k*(bh-12)/4,ink);
      c+=text(tx,by+23,unit(v,"%"),small?19:26,ink,750);
      c+=text(tx,by+48,unit(d.free,"kWh"),small?13:16,white,650);
      c+=text(tx,by+65,"disponibles",small?11:13,muted);
      c+=text(tx,by+bh-2,"Cap. "+unit(d.cap,"kWh"),small?10.5:13,muted);
      const {charge,discharge}=d.flow;
      const state=charge==null||discharge==null?"Flux incomplet":charge&&discharge?"Flux simultanés":charge?"Charge":discharge?"Décharge":"Repos";
      c+=line(14,ch-43,cw-14,ch-43)+text(14,ch-16,state,small?12:14,muted);
      if(charge!=null&&discharge!=null&&!(charge&&discharge))c+=text(cw-14,ch-16,unit(charge||discharge,"W",0),small?13:15,white,650,"end");
      s+=group(x,y,c);
    });
    const compact=small||mid;
    const bw=compact?cw:W-pad*2;
    let b=rect(0,0,bw,compact?ch:75,14,"#0b243a","#2c5069");
    b+=text(15,compact?27:29,"Écart de SOC",compact?14:16,white,650)+text(15,compact?47:52,"SolarFlow AC+",13,muted);
    b+=text(compact?15:193,compact?79:47,spread===null?"Incomplet":unit(spread,"pts"),compact?20:22,spread===null?gold:cyan,700);
    levels.forEach((v,i)=>{
      const x=compact?15:342+i*198,y=compact?110+i*29:30;
      b+=text(x,y,["00326","00071","02279","01950"][i],13,muted)+text(x+(compact?cw-30:150),y,unit(v,"%"),13,white,650,"end");
      b+=rect(x,y+7,compact?cw-30:150,4,2,"#264963");
      if(v!=null)b+=rect(x,y+7,(compact?cw-30:150)*v/100,4,2,cyan);
    });
    s+=group(compact?W-pad-cw:pad,compact?top+(count-1)*(ch+gap):bottom,b);
    s+=text(pad,calY+23,"Calibrations",small?19:21,white,700)+text(W-pad,calY+22,"Heure de Paris",13,muted,500,"end");
    const dx=(W-2*pad)/5;
    if(!small)s+=line(pad+dx/2,calY+52,W-pad-dx/2,calY+52,"#366481",2);
    dates.forEach((d,i)=>{
      const cal=d.cal,ink=cal.alert?(cal.hp?red:gold):cal.status==="À confirmer"?gold:muted;
      const x=small?pad:pad+dx*(i+.5),y=calY+(small?37+i*56:52);
      if(small){
        s+=rect(x,y,W-pad*2,50,9,"#102a40",cal.alert?ink:"#233e58");
        s+=text(x+10,y+30,d.label,15,white,700)+text(x+61,y+20,cal.date,13,white,600)+text(x+61,y+39,cal.clock,12,muted);
        s+=text(W-pad-10,y+29,cal.status,12,ink,650,"end");
      }else{
        s+=circle(x,y,6,"#071927",cal.alert?ink:cyan,2.5);
        s+=text(x,y+29,d.label,15,cyan,700,"middle")+text(x,y+52,cal.date,mid?14:16,white,650,"middle");
        s+=text(x,y+73,cal.clock,14,muted,500,"middle")+text(x,y+97,cal.status,13,ink,650,"middle");
      }
    });
    const strong=alarms.filter(d=>d.cal.hp);
    const note=alarms.length?"Tempo rouge · "+alarms.map(d=>d.label).join(" / "):"Tempo · couleur à vérifier la veille";
    s+=text(pad,H-(small?33:19),note,small?12:14,strong.length?red:alarms.length?gold:muted,600);
    if(small)s+=text(pad,H-13,"HP 6 h – 22 h  ·  HC 22 h – 6 h",11,muted);
    else s+=text(W-pad,H-19,"HP 6 h – 22 h   /   HC 22 h – 6 h",13,muted,500,"end");
    const desc=cards.map(d=>d.label+" "+unit(d.soc,"%")+" · "+d.cal.date+" "+d.cal.clock+" "+d.cal.status).join(". ");
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="'+escape("Stockage Zendure · "+unit(soc,"%")+". "+desc)+'" font-family="Inter, Arial, sans-serif" style="width:100%;height:auto;display:block">'+s+'</svg>';
  }
  update61(){
    const node=this.shadowRoot?.getElementById?.("sv61");
    if(!node||this.section!=="storage")return;
    if(this.host61!==node){
      this.resize61?.disconnect();
      this.host61=node;
      if(typeof ResizeObserver!=="undefined"){
        this.resize61=new ResizeObserver(()=>this.update61());
        this.resize61.observe(node);
      }
    }
    const svg=this.storage61(node.clientWidth);
    if(this.svg61!==svg||!node.firstChild){node.innerHTML=svg;this.svg61=svg;}
  }
  fleet59(){
    const groups=this.zendureControllers().map(dev=>{
      const id="sensor."+dev.prefix;
      const soc=this.observed(id+"_electric_level","%");
      const capacity=this.observed(id+"_total_kwh","kWh");
      return {...dev,soc,capacity,valid:capacity>0&&soc!==null&&soc>=0&&soc<=100};
    });
    if(!groups.every(g=>g.valid))return null;
    const accounted=groups.reduce((s,g)=>s+g.capacity,0);
    const calculated=groups.reduce((s,g)=>s+g.soc*g.capacity,0)/accounted;
    const reading=this.observed("sensor.solvya_soc_zendure_pondere","%");
    const trusted=reading!==null&&reading>=0&&reading<=100&&Math.abs(reading-calculated)<=.051;
    const soc=trusted?reading:calculated;
    return {groups,accounted,stored:soc*accounted/100,soc,trusted,calculated,reading};
  }
  storageCoverage(){
    // Based on controller SOC entities and the user-confirmed number of packs.
    // Do not mistake discovery of a pack entity for current availability.
    const devices=this.zendureControllers();
    const details=devices.map(dev=>{
      const id="sensor."+dev.prefix+"_electric_level";
      const soc=this.observed(id,"%");
      const valid=soc!==null&&soc>=0&&soc<=100;
      return {...dev,id,soc:valid?soc:null,valid};
    });
    const covered=details.reduce((n,dev)=>n+(dev.valid?dev.expected:0),0);
    const total=details.reduce((n,dev)=>n+dev.expected,0);
    const weighted=this.fleet59()?.soc??(covered>0?details.reduce((n,dev)=>n+(dev.valid?dev.expected*dev.soc:0),0)/covered:null);
    return {details,covered,total,weighted};
  }
  individualSocCoverage(){
    // Distinct from controller coverage: pack entities are not reliably linked
    // to individual controllers, so they cannot fill H4's controller SOC.
    const packs=this.packList();
    const available=packs.filter(p=>p.available&&p.soc>=0&&p.soc<=100);
    const expected=this.zendureControllers().reduce((n,c)=>n+c.expected,0);
    return {
      total:packs.length,available:available.length,expected,
      mean:available.length?
        available.reduce((sum,p)=>sum+p.soc,0)/available.length:null,
      complete:packs.length===expected&&available.length===expected
    };
  }
  sf2400acPlusStack(){
    // This group includes I2400. Never add its capacity to the controller total.
    const expected=[
      {short:"326",position:"Master"},
      {short:"071",position:"Slave 1"},
      {short:"279",position:"Slave 2"},
      {short:"950",position:"Slave 3"}
    ];
    const packs=this.packList();
    const members=expected.map(x=>{
      const pack=packs.find(p=>p.short===x.short);
      return {...x,pack:pack||null};
    });
    const good=members.filter(m=>m.pack?.available&&m.pack.soc>=0&&m.pack.soc<=100);
    return {members,good:good.length,average:good.length===4?
      good.reduce((n,m)=>n+m.pack.soc,0)/4:null};
  }
  storageEnergy(){
    // The individual readings are diagnostic when all controller capacities are present.
    // Nominal DC energy is NOT guaranteed usable energy on the AC side.
    const expected=this.zendureControllers().reduce((sum,d)=>sum+d.expected,0);
    const packs=this.packList();
    const known={"AB3000X":2.88,"AB2000":1.92,"AB2000S":1.92,"AB3000L":2.88};
    const items=packs.map(p=>{
      let type=p.base.startsWith("sensor.ab3000x_")?"AB3000X":p.base.startsWith("sensor.ab2000s_")?"AB2000S":
        p.base.startsWith("sensor.ab2000_")?"AB2000":
        p.base.startsWith("sensor.ab3000l_")?"AB3000L":
        p.base.startsWith("sensor.ab3000_")?"AB3000":"UNKNOWN";

      const h4Member=p.short==="264";
      const stackMember=["326","071","279","950"].includes(p.short);
      if(h4Member)type="AB3000X";
      if(stackMember)type=p.integrated?"I2400":"AB3000L";
      const capacity=p.integrated||p.serial==="00326"?null:h4Member||stackMember?2.88:(known[type]||null);
      const valid=capacity!==null&&p.available&&p.soc>=0&&p.soc<=100;
      return {...p,type,capacity,valid,
        nominalKwh:valid?capacity*p.soc/100:null};
    });
    const good=items.filter(p=>p.valid);
    const accounted=good.reduce((sum,p)=>sum+p.capacity,0);
    const stored=good.reduce((sum,p)=>sum+p.nominalKwh,0);
    const fleet=this.fleet59();
    if(fleet)return {...fleet,items,expected,known:expected,complete:true,missing:[]};
    const countComplete=items.length===expected&&new Set(items.map(p=>p.short)).size===expected;
    return {items,expected,known:good.length,accounted,stored,
      complete:countComplete&&good.length===expected,
      missing:items.filter(p=>!p.valid).map(p=>p.family+" · "+p.short)};
  }
  observed(id,unit){
    const state=this._hass?.states?.[id];
    if(!state||!String(state.state??"").trim()||["unknown","unavailable"].includes(state.state))return null;
    const value=Number(state.state);
    if(!Number.isFinite(value))return null;
    if(unit && state.attributes?.unit_of_measurement!==unit)return null;
    return value;
  }
  packList(){
    const states=this._hass?.states||{};
    const found=new Map();
    const known={"00326":"326","00071":"071","02279":"279","01950":"950","00264":"264"};
    for(const id of Object.keys(states)){
      const match=/^sensor\.(ab2000s?|ab3000[lx]?|unknown|[il]2400)_([a-z0-9]+)_(soc_level|electric_level|soc|battery_soc)$/.exec(id);
      if(!match)continue;
      const [,model,serial,suffix]=match;
      const short=Object.hasOwn(known,serial)?known[serial]:serial;
      const integrated=/^[il]2400$/.test(model);
      if(integrated&&short!=="326")continue;
      if(model==="unknown"&&!["071","279","950","326"].includes(short))continue;
      const base=id.slice(0,-suffix.length-1);
      const family=short==="264"?"AB3000X":integrated?"I2400":
        model==="unknown"?"Modèle inconnu":model.toUpperCase();
      const raw=this.observed(id,"%");
      const soc=raw!==null&&raw>=0&&raw<=100?raw:null;
      const score=(integrated?100:0)+(soc!==null?20:0)+(serial.length===5?5:0)+(suffix==="soc_level"?2:0)+(model!=="unknown"?1:0);
      if((found.get(short)?.score??-1)>=score)continue;
      found.set(short,{id,base,family,serial,short,score,integrated,soc,available:soc!==null,
        temp:this.observed(base+"_max_temp","°C"),watts:this.observed(base+"_power","W"),
        current:this.observed(base+"_batcur","A"),volts:this.observed(base+"_total_vol","V")});
    }
    const group=p=>["326","071","950","279","264"].indexOf(p.short)+1||6;
    return [...found.values()].sort((a,b)=>group(a)-group(b)||a.id.localeCompare(b.id));
  }
  storageCard(container,title,lines,alert=false){
    const card=document.createElement("article");
    card.className="storage-card"+(alert?" offline":"");
    const heading=document.createElement("h4");heading.textContent=title;card.append(heading);
    for(const [label,value] of lines){
      const p=document.createElement("p");
      const small=document.createElement("span");small.className="storage-label";
      small.textContent=label+" : ";
      const bold=document.createElement("b");bold.textContent=value;
      p.append(small,bold);card.append(p);
    }
    container.append(card);
    return card;
  }
  fmt(value,unit=""){
    return value===null?"—":value.toLocaleString("fr-FR",{maximumFractionDigits:1})+(unit?" "+unit:"");
  }
  renderStorage(){
    this.storage24();
    this.update61();
    const root=this.shadowRoot;
    const cards=root.querySelector(".storage-controllers");
    const packsContainer=root.querySelector(".storage-packs");
    const summary=root.querySelector("#storage-section .storage-summary");
    if(!cards||!packsContainer||!summary)return;
    const packs=this.packList();
    const online=packs.filter(p=>p.available);
    const soc=online.length?online.reduce((s,p)=>s+p.soc,0)/online.length:null;
    const controllers=this.zendureControllers();
    const measuredCharge=[],measuredDischarge=[],home59=[];
    cards.replaceChildren();packsContainer.replaceChildren();summary.replaceChildren();
    for(const dev of controllers){
      const p="sensor."+dev.prefix;
      const charge=this.observed(p+"_output_pack_power","W");
      const discharge=this.observed(p+"_pack_input_power","W");
      const count=this.observed(p+"_pack_num");
      if(charge!==null)measuredCharge.push(charge);
      if(discharge!==null)measuredDischarge.push(discharge);
      const socLevel=this.observed(p+"_electric_level","%");
      const validSoc=socLevel!==null&&socLevel>=0&&socLevel<=100;
      const home=this.observed(p+"_output_home_power","W");
      if(home!==null)home59.push(home);
      const capacity=this.observed(p+"_total_kwh","kWh");
      const calibration=this.calibration59(dev);
      const missing=[this.observed(p+"_available_kwh","kWh")===null&&"available_kwh",count!==null&&count!==dev.expected&&"nombre de batteries",!validSoc&&"electric_level",!(capacity>0)&&"total_kwh",charge===null&&"output_pack_power",
        discharge===null&&"pack_input_power",home===null&&"output_home_power",!calibration&&"next_calibration"].filter(Boolean);
      this.storageCard(cards,dev.name,[
        ["Source",p+"_*"],
        ["Capacité déclarée",capacity>0?this.fmt(capacity,"kWh"):"Indisponible"],
        ["Énergie disponible",this.fmt(this.observed(p+"_available_kwh","kWh"),"kWh")],
        ["Sortie vers la maison",this.fmt(home,"W")],
        ["Prochaine calibration · Paris",calibration??"Non renseignée"],
        ["SOC contrôleur",validSoc?this.fmt(socLevel,"%"):"Indisponible"],
        ["Batteries attendues",String(dev.expected)],
        ["Batteries indiquées par le capteur",count===null?"Non renseigné":String(count)],
        ["Batteries configurées",String(dev.expected)+(dev.key==="h4"?" (H4 : 1 confirmée)":"")],
        ["Charge batteries (output_pack_power)",this.fmt(charge,"W")],
        ["Décharge batteries (pack_input_power)",this.fmt(discharge,"W")],
        ["Diagnostic",missing.length?"Vérifier "+missing.join(", "):"Mesures reçues"]
      ],missing.length>0);
    }
    const stack=this.sf2400acPlusStack();
    for(const pack of packs){
      const stackPosition=stack.members.find(m=>m.short===pack.short);
      const lines=[
        ...(stackPosition?[["Association","SolarFlow 2400 AC+"]]:[]),
        ...(pack.short==="264"?[["Association","H4 · SolarFlow 2400 AC · AB3000X (confirmé)"]]:[]),
        ["Niveau",this.fmt(pack.soc,"%")],
        ["Puissance",this.fmt(pack.watts,"W")],
        ["Température",this.fmt(pack.temp,"°C")],
        ["Intensité",this.fmt(pack.current,"A")],
        ["Tension",this.fmt(pack.volts,"V")],
        ["Statut",pack.available?"Mesures disponibles":"Indisponible"]
      ];
      const card=this.storageCard(packsContainer,
        stackPosition?pack.family+" · "+pack.serial:
        pack.short==="264"?"H4 · AB3000X "+pack.serial:
        pack.family+" · "+pack.serial,lines,!pack.available);
      if(pack.available){
        const gauge=document.createElement("div");gauge.className="battery-gauge";
        const fill=document.createElement("span");
        fill.style.width=Math.max(0,Math.min(100,pack.soc))+"%";
        gauge.append(fill);
        card.insertBefore(gauge,card.children[2]||null);
      }
    }
    if(!stack.members[0].pack){
      this.storageCard(packsContainer,"I2400 · 00326",[
        ["Association","SolarFlow 2400 AC+"],["SOC","Identifiant à vérifier dans Home Assistant"]
      ],true);
    }
    const chargeTotal=measuredCharge.length===controllers.length?
      measuredCharge.reduce((a,b)=>a+b,0):null;
    const dischargeTotal=measuredDischarge.length===controllers.length?
      measuredDischarge.reduce((a,b)=>a+b,0):null;
    this.storageCard(summary,"Batteries suivies",[
      ["Capteurs individuels",online.length+" / "+packs.length],
      ["Configuration attendue","14 batteries / 5 appareils"]
    ]);
    const coverage=this.storageCoverage();
    this.storageCard(summary,"Couverture SOC contrôleurs",[
      ["Packs représentés",coverage.covered+" / "+coverage.total],
      ["Contrôleurs SOC disponibles",coverage.details.filter(d=>d.valid).length+" / "+coverage.details.length],
      ["SOC pondéré estimé",this.fmt(coverage.weighted,"%")],
      ["Fiabilité",this.fleet59()?"Complète · pondération par kWh":coverage.covered===coverage.total?"Complète (pondération par nombre de packs)":"Partielle : certains SOC indisponibles"]
    ],coverage.covered!==coverage.total);
    const individual=this.individualSocCoverage();
    const energy=this.storageEnergy();
    const available59=this.observed("sensor.total_energie_disponible_maison","kWh");
    this.storageCard(summary,"Zendure · sources de la simulation",[
      ["SOC retenu",energy.groups?this.fmt(energy.soc,"%"):"Calcul par batteries individuelles"],
      ["Source",energy.trusted?"Solvya SOC Zendure Pondéré":energy.groups?"Calcul sur les cinq capacités déclarées":"Capacités nominales des batteries"],
      ["Contrôle du capteur pondéré",energy.trusted?"Concordant":energy.groups&&energy.reading!=null?"Écart détecté, calcul local utilisé":"Non vérifiable"],
      ["Disponible selon Zendure",this.fmt(available59,"kWh")],
      ["Capacités déclarées",energy.groups?this.fmt(energy.accounted,"kWh"):"Incomplètes"]
    ],!energy.complete);
    const levels60=stack.members.filter(m=>m.pack?.available).map(m=>m.pack.soc);
    this.storageCard(summary,"SolarFlow 2400 AC+ · niveaux individuels",[
      ...stack.members.map((m,i)=>[["I2400 00326","AB3000L 00071","AB3000L 02279","AB3000L 01950"][i],this.fmt(m.pack?.soc??null,"%")]),
      ["Écart entre les niveaux",stack.good===4?this.fmt(Math.max(...levels60)-Math.min(...levels60),"points"):"Mesures incomplètes"],
      ["Capacité du contrôleur",this.fmt(this.observed("sensor."+controllers[4].prefix+"_total_kwh","kWh"),"kWh")]
    ],stack.good!==4);
    if(!energy.groups||packs.some(p=>p.short==="264"))this.storageCard(summary,"H4 · batterie AB3000X confirmée",[["Identification","264 · 2,88 kWh nominaux"],["SOC individuel",this.fmt(packs.find(p=>p.short==="264")?.soc??null,"%")]],!packs.some(p=>p.short==="264"&&p.available));
    this.storageCard(summary,"Bilan énergétique nominal",[
      ["Couverture",energy.groups?"5 / 5 contrôleurs":energy.known+" / "+energy.expected+" packs"],
      ["Capacité nominale suivie",this.fmt(energy.accounted,"kWh")],
      ["Énergie nominale théorique au SOC actuel",this.fmt(energy.stored,"kWh")],
      ["Statut",energy.groups?"5 contrôleurs · périmètre déclaré par Zendure":energy.complete?"14/14 batteries externes identifiées · valeur nominale DC":
        "Données SOC ou identification manquantes : total partiel"],
      ["I2400 00326",energy.groups?"Inclus selon la déclaration du contrôleur, sans ajout séparé":"Capacité individuelle non déduite du nom"]
    ],!energy.complete);
    if(!energy.groups||individual.total)this.storageCard(summary,"SOC des batteries individuelles",[
      ["Capteurs individuels disponibles",individual.available+" / "+individual.expected],
      ["Capteurs individuels détectés",String(individual.total)],
      ["SOC moyen individuel",this.fmt(individual.mean,"%")],
      ["Interprétation",individual.complete?
        "Toutes les mesures individuelles sont reçues, mais non associées aux contrôleurs":
        "Couverture individuelle incomplète ou capteurs supplémentaires"],
      ["Énergie disponible selon Zendure",this.fmt(available59,"kWh")]
    ],!individual.complete);
    this.storageCard(summary,"Flux de stockage",[
      ["Charge batteries",this.fmt(chargeTotal,"W")],
      ["Décharge batteries",this.fmt(dischargeTotal,"W")],
      ["Sortie maison",this.fmt(home59.length===5?home59.reduce((a,b)=>a+b,0):null,"W")],
      ["Contrôle charge YAML",this.fmt(this.observed("sensor.solvya_charge_zendure","W"),"W")],
      ["Contrôle sortie YAML",this.fmt(this.observed("sensor.solvya_sortie_maison_zendure","W"),"W")],
      ["Périmètre","5 appareils, totaux masqués si valeur manquante"]
    ]);
    const warning=document.createElement("p");
    warning.className="note";
    warning.textContent="La sortie vers la maison peut inclure du solaire. Elle ne s’ajoute pas à la décharge des batteries. Les dates de calibration sont lues en heure de Paris. Aucun pilotage.";
    summary.after(warning);
    // Keep only one disclaimer as hass pushes frequent state updates.
    const all=[...root.querySelectorAll("#storage-section .storage-summary ~ p.note")];
    all.slice(0,-1).forEach(el=>el.remove());
  }
  tempoTomorrow(){
    const states=this._hass?.states||{};
    const candidates=[this.cfg?.tempo_color_tomorrow,
      "sensor.rte_tempo_prochaine_couleur",
      "sensor.tarif_tempo_couleur_demain",
      "sensor.tempo_couleur_demain",
      "sensor.tempo_couleur_du_lendemain",
      "sensor.rte_tempo_couleur_demain",
      "sensor.rte_tempo_couleur_du_lendemain",
      "sensor.tempo_tomorrow_color"].filter(Boolean);
    const normalize=(raw)=>{
      if(raw===null||raw===undefined)return null;
      const clean=String(raw).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
      if(["rouge","red"].includes(clean))return "Rouge";
      if(["blanc","white"].includes(clean))return "Blanc";
      if(["bleu","blue"].includes(clean))return "Bleu";
      return null;
    };
    for(const id of [...new Set(candidates)]){
      const entity=states[id];
      if(!entity)continue;
      const color=normalize(entity.state);
      if(color){
        const date=new Date(Date.parse(this.parisToday())+86400000).toISOString().slice(0,10);
        const rule=this.rule56(date);
        if((color==="Rouge"&&!rule.eligible)||(color==="Blanc"&&rule.sunday))return {id,color:null,valid:false,conflict:true};
        return {id,color,valid:true};
      }
    }
    return {id:null,color:null,valid:false};
  }
  tempoTariffs(color){
    const lower={Bleu:"bleu",Blanc:"blanc",Rouge:"rouge"}[color];
    if(!lower)return null;
    const prefix="sensor.tarif_"+lower+"_tempo_heures_";
    const read=(id)=>{
      const state=this._hass?.states?.[id];
      const unit=state?.attributes?.unit_of_measurement;
      if(!state||!["EUR/kWh","€/kWh"].includes(unit)||
        ["unknown","unavailable",""].includes(state.state))return null;
      const number=Number(state.state);
      return Number.isFinite(number)&&number>=0?number:null;
    };
    return {hc:read(prefix+"creuses_ttc"),hp:read(prefix+"pleines_ttc")};
  }
  tariffDisplay(rate){
    return rate===null?"—":rate.toLocaleString("fr-FR",{minimumFractionDigits:4,maximumFractionDigits:4})+" €/kWh";
  }
  metricFromEntity(id,units){
    if(!id)return null;
    const entity=this._hass?.states?.[id],unit=entity?.attributes?.unit_of_measurement;
    if(!entity||!units.includes(unit)||["unavailable","unknown",""].includes(entity.state))return null;
    const value=Number(entity.state);
    return Number.isFinite(value)&&value>=0?{id,value,unit}:null;
  }
  solarForecastTomorrow(){
    // User confirmed these two Forecast.Solar entities represent distinct PV groups.
    // Prefer explicit multi-selection; preserve a configured unrelated single source.
    const known=["sensor.energy_production_tomorrow","sensor.energy_production_tomorrow_3"];
    const multiple=this.cfg?.solar_forecast_sources;
    const configured=this.cfg?.solar_forecast;
    const ids=Array.isArray(multiple)&&multiple.length?multiple:
      configured&&!known.includes(configured)?[configured]:known;
    const unique=[...new Set(ids.filter(Boolean))];
    const parts=unique.map(id=>{
      const metric=this.metricFromEntity(id,["kWh","Wh"]);
      return {id,kwh:metric?metric.value*(metric.unit==="Wh"?0.001:1):null};
    });
    const good=parts.filter(p=>p.kwh!==null);
    return {
      parts,available:good.length,expected:parts.length,
      kwh:parts.length>0&&good.length===parts.length?
        good.reduce((sum,p)=>sum+p.kwh,0):null
    };
  }
  // Optional daily PV-origin kWh by six Tempo buckets, separately for direct
  // house use and battery-to-house discharge. Never infer these from PV-export.
  async loadSolarSavings2026(){
    try{
      const res=await fetch("/local/solvya/solvya_economies_solaires_2026.csv?ts="+Date.now(),{cache:"no-cache"});
      if(!res.ok){
        this.solarSavings2026=new Map();
        this.solarSavingsMessage="CSV facultatif de mesures validées absent : aucun gain en euros supposé.";
        this.renderInsights();return;
      }
      const lines=(await res.text()).replace(/^\uFEFF/,"").split(/\r?\n/).filter(x=>x.trim());
      const head=(lines.shift()||"").split(";").map(x=>x.trim().toLowerCase());
      const buckets=["bleu_hc","bleu_hp","blanc_hc","blanc_hp","rouge_hc","rouge_hp"];
      const keys=[...buckets.map(x=>"direct_"+x+"_kwh"),
        ...buckets.map(x=>"batterie_solaire_"+x+"_kwh")];
      if(["date",...keys,"source","validation"].some(x=>!head.includes(x))||
         new Set(head).size!==head.length)throw Error("colonnes date, 12 kWh, source, validation attendues");
      const map=new Map();
      for(const line of lines){
        const cells=line.split(";").map(x=>x.trim());
        if(cells.length!==head.length)throw Error("nombre de colonnes invalide");
        const f=k=>cells[head.indexOf(k)],date=f("date");
        if(!/^2026-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)||
           new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date||map.has(date))
          throw Error("date incorrecte ou doublon : "+date);
        if(f("validation").toLowerCase()!=="valide"||!f("source")||f("source").length>150)
          throw Error("validation 'valide' et source requises : "+date);
        const values=keys.map(k=>{
          const raw=f(k);
          if(!/^\d+(?:[.,]\d+)?$/.test(raw))throw Error("mesure incomplète : "+date+" "+k);
          const num=Number(raw.replace(",","."));
          if(!Number.isFinite(num)||num>100)throw Error("mesure excessive : "+date+" "+k);
          return num;
        });
        if(!this.tempoHistoricRates(date))throw Error("tarifs historiques absents : "+date);
        map.set(date,{direct:values.slice(0,6),battery:values.slice(6),source:f("source")});
      }
      this.solarSavings2026=map;
      this.solarSavingsMessage=map.size+" journée(s) de flux validés importée(s), dates absentes exclues.";
    }catch(error){
      this.solarSavings2026=new Map();
      this.solarSavingsMessage="Import des économies refusé : "+(error?.message||"fichier incorrect");
    }finally{this.renderAnnualBalance2026();}
    this.renderInsights();
  }
  calculateSolarSavings2026(date){
    const row=this.solarSavings2026.get(date),rates=this.tempoHistoricRates(date);
    if(!row||!rates)return null;
    const sum=a=>a.reduce((x,y)=>x+y,0);
    const euros=a=>a.reduce((x,v,i)=>x+v*rates.prices[i],0);
    const directKwh=sum(row.direct),batteryKwh=sum(row.battery);
    const directEuro=euros(row.direct),batteryEuro=euros(row.battery);
    return {directKwh,batteryKwh,directEuro,batteryEuro,
      totalKwh:directKwh+batteryKwh,totalEuro:directEuro+batteryEuro,source:row.source};
  }
  aggregateSolarSavings2026(prefix){
    const result={days:0,directKwh:0,batteryKwh:0,directEuro:0,batteryEuro:0,totalKwh:0,totalEuro:0};
    for(const date of this.solarSavings2026.keys()){
      if(!date.startsWith(prefix))continue;
      const record=this.calculateSolarSavings2026(date);
      if(!record)continue;
      result.days++;
      for(const key of ["directKwh","batteryKwh","directEuro","batteryEuro","totalKwh","totalEuro"])
        result[key]+=record[key];
    }
    return result;
  }
  // Monetary illustration ONLY, not verified or estimated bill savings.
  // This uniform comparison tariff must never replace actual six-tariff
  // valuations. For an AC-coupled multi-PV system, injected and self-used
  // solar remain unknown for past periods.
  solarPotential2026(monthPrefix){
    const comparisonRate=0.1654; // Bleu HP from the user's Tempo tariff list (€/kWh).
    const months=monthPrefix?[monthPrefix]:
      Array.from({length:12},(_,i)=>"2026-"+String(i+1).padStart(2,"0"));
    let kwh=0,days=0,coveredMonths=0,monthNames=[];
    for(const prefix of months){
      // Monthly Deye/SolarMan export takes precedence. Never add daily rows
      // from the same inverter on top of a monthly Deye total.
      const monthly=this.deyeMonthly2026.get(prefix);
      if(Number.isFinite(monthly)&&monthly>=0){
        kwh+=monthly;coveredMonths++;monthNames.push(prefix.slice(5));
        continue;
      }
      const rows=[...this.dailySolar2026].filter(([date,row])=>
        date.startsWith(prefix)&&Number.isFinite(row.deye_kwh)&&row.deye_kwh>=0);
      if(!rows.length)continue;
      days+=rows.length;coveredMonths++;monthNames.push(prefix.slice(5));
      kwh+=rows.reduce((total,[,row])=>total+row.deye_kwh,0);
    }
    return {kwh,eur:kwh*comparisonRate,rate:comparisonRate,
      coveredMonths,days,monthNames};
  }
  // Monthly production valuation uses the existing 2026 Deye export,
  // on one € scale, without counting Deye daily data twice or filling gaps.
  // Three measured/safely derived daily volumes only; this deliberately
  // does not label the remainder as direct solar self-consumption.
  renderSolarBalanceBars(solar,exported,remainder){
    const root=this.shadowRoot,container=root?.getElementById("sv-solar-balance-bars");
    const note=root?.getElementById("sv-solar-balance-note");
    if(!container)return;
    const values=[
      {label:"Solaire suivi",value:solar,color:"solar"},
      {label:"Injection réseau",value:exported,color:"export"},
      {label:"Différence indicative",value:remainder,color:"difference"}
    ];
    const max=Math.max(0.001,...values.map(x=>Number.isFinite(x.value)?x.value:0));
    container.replaceChildren();
    for(const entry of values){
      const row=document.createElement("div");row.className="sv-solar-balance-row";
      const head=document.createElement("div");head.className="sv-solar-balance-row-head";
      const name=document.createElement("span");name.textContent=entry.label;
      const val=document.createElement("strong");
      val.textContent=entry.value===null?"—":entry.value.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
      head.append(name,val);
      const track=document.createElement("div");track.className="sv-solar-balance-track";
      const bar=document.createElement("div");bar.className="sv-solar-balance-fill "+entry.color;
      bar.style.width=entry.value===null?"0%":Math.min(100,entry.value/max*100).toFixed(1)+"%";
      track.append(bar);row.append(head,track);container.append(row);
    }
    if(note)note.textContent=remainder===null?
      "Calcul de différence suspendu : mesures manquantes ou injection supérieure à la production suivie.":
      "Différence de deux compteurs non exhaustifs. Les batteries AC et les multiples circuits PV empêchent de déduire une autoconsommation fiable. Aucun gain Tempo calculé depuis cette différence.";
  }
  renderSolarPotentialChart2026(){
    const root=this.shadowRoot,chart=root?.getElementById("sv-solar-potential-chart");
    const note=root?.getElementById("sv-solar-potential-note");
    const selected=root?.getElementById("sv-solar-chart-selected");
    if(!chart)return;
    const names=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];
    const points=names.map((name,i)=>{
      const prefix="2026-"+String(i+1).padStart(2,"0"),value=this.solarPotential2026(prefix);
      return {name,prefix,value,known:value.coveredMonths>0};
    });
    const maximum=Math.max(1,...points.filter(x=>x.known).map(x=>x.value.eur));
    let known=0;chart.replaceChildren();
    for(const point of points){
      if(point.known)known++;
      const col=document.createElement("button");col.type="button";
      col.className="sv-solar-month"+(point.known?"":" missing");
      col.disabled=!point.known;
      if(point.known)col.setAttribute("aria-label",point.prefix+" : "+point.value.kwh.toLocaleString("fr-FR",{maximumFractionDigits:1})+
        " kWh, valorisation théorique "+point.value.eur.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" euros");
      const label=document.createElement("small");label.className="sv-solar-month-label";label.textContent=point.name;
      const amount=document.createElement("span");amount.className="sv-solar-month-value";
      amount.textContent=point.known?Math.round(point.value.eur).toLocaleString("fr-FR")+" €":"—";
      const track=document.createElement("div");track.className="sv-solar-month-track";
      const bar=document.createElement("div");bar.className="sv-solar-month-bar";
      bar.style.height=point.known?Math.max(2,Math.round(point.value.eur/maximum*118))+"px":"0";
      track.append(bar);
      col.title=point.known?point.prefix+" · "+point.value.kwh.toLocaleString("fr-FR",{maximumFractionDigits:1})+
        " kWh Deye documentés · valeur théorique "+point.value.eur.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" € (mois pouvant être partiel)":
        point.prefix+" · aucune donnée Deye documentée.";
      col.append(amount,track,label);
      if(point.known)col.addEventListener("click",()=>{
        for(const node of chart.children)node.classList.remove("selected");
        col.classList.add("selected");
        if(selected)selected.textContent=point.name+" 2026 : "+point.value.kwh.toLocaleString("fr-FR",{maximumFractionDigits:1})+
          " kWh Deye documentés · valeur théorique "+point.value.eur.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+
          " € au prix fixe de 0,1654 €/kWh. Ce n'est pas une économie réelle.";
      });
      chart.append(col);
    }
    const total=this.solarPotential2026(null);
    chart.setAttribute("aria-label",known+" mois connus sur 12 ; valorisation théorique "+
      total.eur.toLocaleString("fr-FR",{maximumFractionDigits:2})+" € en 2026.");
    if(selected){
      selected.textContent=known?
        "Sélectionnez un mois pour consulter sa valeur et sa production.":
        "Aucune production mensuelle Deye disponible.";
    }
    if(note)note.textContent=known?
      known+"/12 mois documentés, parfois partiels · valorisation brute Deye "+
      total.eur.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+
      " € · aucune économie réelle ni injection déduite.":
      "Aucun historique Deye présent : aucune valeur inventée.";
  }
  history52(today,c,d){
    const median=a=>{
      if(!a.length)return null;
      const b=a.slice().sort((x,y)=>x-y),i=Math.floor(b.length/2);
      return (b[i]+b[b.length-1-i])/2;
    };
    const load=[],share=[],usual=[],upper=[],winter=[],draws=[];
    for(const [date,r] of Object.entries(this.archive48||{})){
      const age=(Date.parse(today)-Date.parse(date))/86400000;
      if(age<1||age>14||r.model!==51)continue;
      const w=r.without51?.[c+"-"+d],secs=r.seconds51;
      if(!w||!secs)continue;
      const sum=(arr,start)=>arr[start]+arr[start+2]+arr[start+4];
      const hp=sum(secs,1),hc=sum(secs,0);
      if(hp>=.95*57600&&hp<=57660){
        const solar=sum(r.directBuckets,1);
        const demand=sum(w,1)+solar;
        load.push(demand);
        if(["12","01","02"].includes(date.slice(5,7)))winter.push(demand);
        if(r.batteryBuckets?.length===6&&r.batteryBuckets.every(k=>Number.isFinite(k)&&k>=0))
          draws.push(sum(r.batteryBuckets,1));
        if(r.pv>.05&&r.valid>=r.duration*.95)share.push(Math.min(1,solar/r.pv));
      }
      if(hc>0&&hc>=.95*(r.duration-57600)&&r.gridBuckets&&r.mixedBuckets){
        const grid=sum(r.gridBuckets,0);
        usual.push(grid);upper.push(grid+sum(r.mixedBuckets,0));
      }
    }
    winter.sort((a,b)=>a-b);
    return {days:load.length,nights:usual.length,pvDays:share.length,
      winterDays:winter.length,winter:winter.length>=3?winter[Math.ceil(.75*winter.length)-1]:null,
      draw:draws.length>=3?median(draws):null,drawDays:draws.length,
      load:load.length>=3?median(load):null,share:share.length>=3?median(share):null,
      usual:usual.length>=3?median(usual):null,upper:upper.length>=3?median(upper):null};
  }
  alert53(){
    const btn=this.shadowRoot?.getElementById("red53");
    if(!btn||this.section!=="nexus")return;
    const h=Number(this.clock48.formatToParts(new Date()).find(p=>p.type==="hour").value);
    const current=String(this.tempoStatus().color||"").trim().toLowerCase();
    const active=["red","rouge"].includes(current)&&h>=6&&h<22;
    const tomorrow=this.tempoTomorrow();
    const future=h>=11&&tomorrow.valid&&tomorrow.color==="Rouge";
    btn.hidden=!(future||active);
    if(!btn.hidden)btn.textContent=(active?"🔴 Tempo rouge aujourd’hui · heures pleines jusqu’à 22 h. ":"")+
      (future?"🔴 Demain rouge · préparer la réserve cette nuit (22 h – 6 h). ":"")+"Voir la simulation Zendure ›";
  }
  projected53(soc,cap,minutes,draw,reserve){
    if(!Number.isFinite(soc)||!(cap>0))return null;
    if(minutes>=1320||!Number.isFinite(draw))return soc;
    return Math.max(Math.min(soc,reserve),soc-100*draw*Math.max(0,1320-minutes)/(960*cap));
  }
  solve52(o){
    const {cap,start,reserve,ceiling,hc,hp,load,pv,share,hours,kw,c,d}=o;
    if(![cap,start,reserve,ceiling,hc,hp,load,pv,share,hours,c,d].every(Number.isFinite)||
       cap<=0||start<0||start>100||reserve<0||reserve>=ceiling||ceiling>100||
       hc<=0||hp<=0||load<0||pv<0||share<0||share>1||hours<=0||c<=0||c>1||d<=0||d>1||
       (kw!=null&&(!Number.isFinite(kw)||kw<0)))return null;
    const initial=cap*start/100,floor=cap*reserve/100;
    const room=Math.max(0,cap*ceiling/100-initial);
    const maxAdd=Math.min(room,kw==null?room:kw*hours*c);
    const direct=Math.min(load,pv*share),need=load-direct;
    const use=add=>Math.min(need,Math.max(0,initial+add-floor)*d);
    const base=use(0),limit=Math.max(0,floor+need/d-initial);
    const run=add=>{
      const stored=Math.min(Math.max(0,add),maxAdd);
      const grid=stored/c,served=use(stored),left=need-served;
      const cost=grid*hc+left*hp;
      return {stored,grid,served,left,cost,soc:100*(initial+stored)/cap,
        gain:(served-base)*hp-grid*hc,end:initial+stored-served/d};
    };
    const none=run(0),candidate=run(limit),best=candidate.gain>.000001?candidate:none;
    const baseline=o.usual==null?null:run(o.usual);
    const high=o.upper==null?baseline:run(o.upper);
    const economic=best;
    const red=o.red===true;
    const margin=red?(o.margin??15):0,min=red?(o.redMin??95):0;
    if(![min,margin].every(x=>Number.isFinite(x)&&x>=0&&x<=100))return null;
    const safeLoad=Math.max(0,load*(1+margin/100)-direct);
    const target=red&&(min>0||margin>0)?Math.max(min,(floor+safeLoad/d)/cap*100):
      Math.max(o.restore57?reserve:0,economic.soc);
    const scenario=goal=>run((goal-start)*cap/100);
    const proposal=((red&&(min>0||margin>0))||(o.restore57&&economic.soc<reserve))?scenario(target):economic;
    const choices=red?[80,90,95,100].map(goal=>({goal,required:Math.max(0,(goal-start)*cap/100)/c,...scenario(goal)})):[];
    return {best:proposal,economic,target,choices,safeLoad,none,baseline,high,need,direct,limit,room,maxAdd,breakEven:hc/(c*d),
      profitable:hp*c*d>hc,short:Math.max(0,need-proposal.served)};
  }
  rule56(date){
    const y=+date.slice(0,4),md=date.slice(5),dow=new Date(date).getUTCDay();
    // Gregorian Easter, UTC calendar days.
    const a=y%19,b=Math.floor(y/100),c=y%100,f=Math.floor((b+8)/25);
    const h=(19*a+b-Math.floor(b/4)-Math.floor((b-f+1)/3)+15)%30;
    const l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7;
    const z=h+l-7*Math.floor((a+11*h+22*l)/451)+114;
    const easter=Date.UTC(y,Math.floor(z/31)-1,z%31+1);
    const holiday=["01-01","05-01","05-08","07-14","08-15","11-01","11-11","12-25"].includes(md)||
      [1,39,50].includes((Date.parse(date)-easter)/86400000);
    const reason=dow===0?"dimanche":holiday?"jour férié":date>="2026-11-01"&&["12-24","12-31"].includes(md)?"réveillon":
      dow===6?"samedi":md>"03-31"&&md<"11-01"?"hors saison":"";
    return {reason,eligible:!reason,sunday:dow===0};
  }
  counter56(next,manual){
    const year=+next.slice(0,4)-(next.slice(5)<"09-01"?1:0);
    const unknown={left:null,source:"compteur absent",year};
    const md=next.slice(5);
    const valid=v=>Number.isInteger(v)&&v>=0&&v<=22&&
      (md>="11-01"?v>=16:md<="03-31"?v<=16:md<"09-01"?v===0:v===22);
    if(manual!=null)return valid(manual)?{left:manual,source:"saisie",year}:unknown;
    const entries=Object.entries(this._hass?.states||{}).filter(([id,s])=>
      /^sensor\./.test(id)&&id.includes("tempo")&&/rouge|red/.test(id)&&/restant|remaining/.test(id)&&
      !/blanc|bleu|heure|prix|cost|kwh|_hp|_hc|mois|mensuel|decembre/.test(id)&&/^\d{1,2}$/.test(s.state)&&valid(+s.state));
    if(entries.length===1)return {left:+entries[0][1].state,source:"capteur HA",year};
    return unknown;
  }
  calendar56(next,color,count){
    const rows=[];
    let left=count.left;
    for(let i=0;i<3;i++){
      const date=new Date(Date.parse(next)+i*86400000).toISOString().slice(0,10);
      const rule=this.rule56(date),md=date.slice(5);
      const remaining=md>="11-01"?left==null?null:Math.max(0,6-(22-left)):left==null?null:Math.min(16,left);
      const possible=rule.eligible&&remaining!==0;
      const chosen=i===0?color:rule.sunday?"Bleu":possible&&color==="Rouge"?"Rouge":"Blanc";
      rows.push({date,color:chosen,reason:rule.reason||(remaining===0?"quota épuisé":"rouge possible"),possible,
        status:i===0?"annoncé":rule.sunday?"calendrier":"hypothèse"});
      if(i&&chosen==="Rouge"&&left!=null)left=Math.max(0,left-1);
    }
    return rows;
  }
  mode56(o,mode){
    if(!mode)return {...o};
    const reserve=Math.max(o.reserve,mode==="balance"?30:mode==="eco"?10:0);
    const base={...o,reserve,restore57:true};
    if(mode==="eco")return {...base,redMin:0,margin:0};
    if(mode==="balance"&&o.red){
      const cover=Math.max(0,o.load*(1+o.margin/100)-.7*o.pv*o.share);
      return {...base,redMin:Math.min(100,reserve+100*cover/(o.d*o.cap))};
    }
    return base;
  }
  compare56(inputs,pack,limits,budget,next){
    const modes=[["eco","Économique","#78d9ff","10 5"],["balance","Équilibré","#ffce70","3 5"],["safe","Sécurité","#79f5c9",""]].map(([key,title,ink,dash])=>{
      const params=this.mode56(inputs,key);
      const first=this.solve52(params);
      if(!first)return {key,title,ink,dash,disabled:true,rows:[]};
      const rows=this.horizon55(inputs,first,pack,limits,{...budget,mode:key},next);
      const cost=rows.reduce((s,r)=>s+r.cost,0);
      let stored=inputs.start*inputs.cap/100,stress=0,redBuy=0;
      for(const [i,r] of rows.entries()){
        stored+=r.stored;
        const need=Math.max(0,inputs.load*(1+inputs.margin/100)-r.pv*.7*(budget.share??0));
        const given=Math.min(need,Math.max(0,stored-params.reserve*inputs.cap/100)*inputs.d);
        stored-=given/inputs.d;
        stress+=r.grid*r.hc+(need-given)*r.hp;
        if(budget.dates?.[i]?.color==="Rouge")redBuy+=need-given;
      }
      return {key,title,ink,dash,rows,cost,stress,redBuy,stressEnd:stored,reserve:params.reserve,end:rows.at(-1).end};
    });
    const valid=modes.filter(m=>!m.disabled);
    const last=budget.dates?.[2]?.color;
    const rate=last?this.tempoTariffs(last)?.hc:null;
    if(rate>0&&valid.every(m=>m.rows.length===3)){
      const reference=Math.max(...valid.map(m=>m.end));
      const stressRef=Math.max(...valid.map(m=>m.stressEnd));
      for(const m of valid){
        m.reference=reference;m.rate=rate;
        m.value=m.end*rate/inputs.c;
        m.adjusted=m.cost+(reference-m.end)*rate/inputs.c;
        m.stressAdjusted=m.stress+(stressRef-m.stressEnd)*rate/inputs.c;
      }
    }
    return modes;
  }
  recommend57(modes,dates){
    const valid=modes.filter(m=>!m.disabled);
    const consecutive=dates.some((r,i)=>i&&r.color==="Rouge"&&dates[i-1].color==="Rouge");
    if(!valid.length||valid.some(m=>!Number.isFinite(m.adjusted)))return null;
    const ranked=[...valid].sort((a,b)=>{
      if(consecutive&&Math.abs(a.redBuy-b.redBuy)>.001)return a.redBuy-b.redBuy;
      return Math.round(100*a.stressAdjusted)-Math.round(100*b.stressAdjusted)||
        Math.round(100*a.adjusted)-Math.round(100*b.adjusted)||a.cost-b.cost;
    });
    return {best:ranked[0],consecutive};
  }
  split54(pack,o,grid,limits){
    const devices=this.zendureControllers();
    const special=["326","071","279","950","264"];
    if(!pack.complete||!pack.items||(!pack.groups&&!special.every(id=>pack.items.filter(p=>p.short===id).length===1)))return null;
    const hypers=pack.items.filter(p=>!special.includes(p.short));
    if(!pack.groups&&(hypers.length!==9||!hypers.every(p=>p.capacity===1.92)))return null;
    const rows=devices.map((dev,i)=>{
      const p="sensor."+dev.prefix;
      const count=this.observed(p+"_pack_num");
      const soc=this.observed(p+"_electric_level","%");
      if(soc===null||soc<0||soc>100||count!==null&&count!==dev.expected)return null;
      const cap=pack.groups?.[i].capacity??dev.expected*(i<3?1.92:2.88);
      const limit=limits[i]??Infinity;
      return {name:dev.name,soc,cap,limit,watts:0};
    });
    if(rows.includes(null)||rows.some(r=>!(r.limit>=0)))return null;
    // Shift controller levels together to match the aggregate starting energy.
    let lo=-100,hi=100;
    const level=(r,shift)=>Math.min(100,Math.max(0,r.soc+shift));
    for(let i=0;i<48;i++){
      const shift=(lo+hi)/2;
      if(rows.reduce((a,r)=>a+level(r,shift)*r.cap,0)<o.start*o.cap)lo=shift;
      else hi=shift;
    }
    for(const r of rows){
      r.start=level(r,hi);
      r.room=Math.max(0,o.ceiling-r.start)*r.cap*10/(o.hours*o.c);
    }
    let rest=grid*1000/o.hours;
    for(let i=0;i<rows.length&&rest>1e-7;i++){
      const free=rows.filter(r=>Math.min(r.limit,r.room)-r.watts>1e-7);
      const weight=free.reduce((a,r)=>a+r.room,0);
      if(!weight)break;
      const request=rest;
      for(const r of free){
        const add=Math.min(Math.min(r.limit,r.room)-r.watts,request*r.room/weight);
        r.watts+=add;rest-=add;
      }
    }
    return {rows,rest:Math.max(0,rest)};
  }
  solar55(forecast,i){
    if(!forecast.parts?.length)return null;
    let total=0;
    for(const {id} of forecast.parts){
      if(!/_tomorrow(_\d+)?$/.test(id))return null;
      const matches=i===1?["_day_after_tomorrow","_in_2_days"]:["_in_3_days"];
      const m=matches.map(key=>this.metricFromEntity(id.replace("_tomorrow",key),["kWh","Wh"])).find(Boolean);
      if(!m||!String(this._hass.states[m.id].state).trim())return null;
      total+=m.value*(m.unit==="Wh"?.001:1);
    }
    return total;
  }
  window55(o,pack,limits,settings,i){
    const ev=settings.ev[i];
    const room=settings.contract-settings.house-settings.buffer-ev;
    const split=this.split54(pack,o,0,limits);
    const devices=split?split.rows.reduce((a,r)=>a+Math.min(r.limit,r.room),0)/1000:Infinity;
    const kw=Math.max(0,Math.min(room,settings.power??Infinity,devices));
    return {kw,ev,room};
  }
  horizon55(o,first,pack,limits,settings,next){
    const rows=[];
    let start=o.start;
    for(let i=0;i<3;i++){
      const date=new Date(Date.parse(next)+i*86400000).toISOString().slice(0,10);
      let opts={...o,start,hours:settings.hours[i],pv:settings.pv[i],hc:i?settings.nextHC:o.hc};
      if(i&&settings.dates){
        const color=settings.dates[i].color;
        opts.hp=this.tempoTariffs(color)?.hp;
        opts.hc=this.tempoTariffs(settings.dates[i-1].color)?.hc;
        opts.red=color==="Rouge";
        if(!(opts.hp>0))break;
      }
      if(i&&(!(opts.hc>0)||opts.pv>0&&settings.share==null))break;
      if(i)opts.share=settings.share??0;
      opts=this.mode56(opts,settings.mode);
      const w=this.window55(opts,pack,limits,settings,i);
      const result=i?this.solve52({...opts,kw:w.kw}):first;
      if(!result)break;
      const b=result.best;
      rows.push({...w,...b,hc:opts.hc,hp:opts.hp,date:date.slice(8)+"/"+date.slice(5,7),pv:opts.pv,hours:opts.hours,
        start,finish:100*b.end/o.cap,limited:b.soc+.01<result.target,source:settings.source[i]});
      start=Math.min(100,Math.max(0,100*b.end/o.cap));
    }
    return rows;
  }
  chart55(rows,n,modes){
    const duration=rows.reduce((s,r)=>s+r.hours+16,0);
    const x=t=>50+642*t/duration,y=v=>190-v*1.52;
    let t=0,bands="",grid="",paths="",marks="",labels="";
    for(const level of [0,25,50,75,100]){
      grid+='<path d="M50 '+y(level)+'H692" stroke="#7195ac" opacity=".34" stroke-dasharray="3 5"/><text x="21" y="'+(y(level)+4)+'">'+level+' %</text>';
    }
    for(const r of rows){
      bands+='<rect x="'+x(t)+'" y="35" width="'+(x(t+r.hours)-x(t))+'" height="155" fill="#4186bd" opacity=".22"/><text x="'+x(t+r.hours+8)+'" y="235">'+r.date+'</text>';
      t+=r.hours;
      bands+='<text x="'+x(t)+'" y="211">6 h</text>';
      t+=16;
      bands+='<text x="'+x(t)+'" y="211">22 h</text>';
    }
    for(const m of [...modes].reverse()){
      let tick=0;
      const pts=[[0,m.rows[0].start]];
      for(const r of m.rows){tick+=r.hours;pts.push([tick,r.soc]);tick+=16;pts.push([tick,r.finish]);}
      const selected=m.rows===rows;
      paths+='<polyline points="'+pts.map(([at,v])=>x(at)+","+y(v)).join(" ")+'" fill="none" stroke="'+m.ink+'" stroke-width="'+(selected?4:2.5)+'" stroke-dasharray="'+(m.dash||"none")+'" stroke-linecap="round"/>';
      for(const [at,v] of pts){
        const shape=m.key==="safe"?'<circle r="8"/>':m.key==="balance"?'<path d="M0 -6L6 0L0 6L-6 0Z"/>':'<rect x="-2" y="-2" width="4" height="4"/>';
        marks+='<g transform="translate('+x(at)+' '+y(v)+')" stroke="'+m.ink+'" stroke-width="2" fill="'+(m.key==="eco"?m.ink:"#10293d")+'">'+shape+'<title>'+m.title+' · '+n(v)+' %</title></g>';
        if(selected)labels+='<text x="'+(at===0?78:x(at))+'" y="'+(y(v)-14)+'" stroke="#081e31" stroke-width="4" paint-order="stroke" fill="'+m.ink+'" font-weight="bold">'+n(v,0)+' %</text>';
      }
    }
    return '<div class="legend57">'+modes.map(m=>'<b style="color:'+m.ink+'">'+({eco:"■",balance:"◆",safe:"●"})[m.key]+' '+m.title+'</b>').join("")+'</div>'+
      '<div style="overflow:auto;max-width:100%"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 730 248" style="display:block;width:100%;min-width:570px" role="img" aria-label="Niveaux simulés à 6 h et 22 h selon les stratégies" fill="#def4ff" text-anchor="middle" font-size="13">'+bands+grid+paths+marks+labels+'</svg></div>'+
      '<details><summary>Niveaux comparés à 6 h et 22 h</summary><div class="row52"><b>Date</b>'+modes.map(m=>'<b style="color:'+m.ink+'">'+m.title+'</b>').join("")+'</div>'+
      rows.map((r,i)=>'<div class="row52"><b>'+r.date+'</b>'+modes.map(m=>'<span>'+n(m.rows[i].soc)+' % / '+n(m.rows[i].finish)+' %</span>').join("")+'</div>').join("")+'</details>';
  }
  tracking58(today,n){
    const f=this.tracker58;
    if(!f)return '<p class="note52">Suivi des prévisions · archive indisponible ou accès limité.</p>';
    const rows=Object.entries(f.plans||{}).filter(([date])=>/^\d{4}-\d{2}-\d{2}$/.test(date)).sort(([a],[b])=>b.localeCompare(a));
    const valid=Number.isFinite;
    const history=rows.filter(([date])=>date<today&&Date.parse(today)-Date.parse(date)<=30*86400000);
    const fmt=(v,u,p=1)=>valid(v)?n(v,p)+' '+u:'—';
    const signed=(v,u,p=1)=>valid(v)?(v>0?'+':'')+fmt(v,u,p):'—';
    const labels=[["load","Besoins HP","kWh"],["pv","Solaire","kWh"],["six","Batteries à 6 h","%"],["night","Batteries à 22 h","%"]];
    const score=key=>{
      const pairs=history.map(([,r])=>[r[key],r.actual?.[key]]).filter(x=>x.every(valid));
      const total=pairs.reduce((s,x)=>s+x[1],0),err=pairs.reduce((s,x)=>s+Math.abs(x[0]-x[1]),0);
      return {days:pairs.length,mae:pairs.length?err/pairs.length:null,accuracy:pairs.length>=5&&total>0?100*Math.max(0,1-err/total):null};
    };
    const stats=labels.map(([key,title,unit])=>{
      const s=score(key);
      return '<article><small>'+title+' · '+s.days+' j</small><strong>'+fmt(unit==="%"?s.mae:s.accuracy,unit==="%"?"pts":"%")+'</strong><span>'+
        (unit==="%"?'Écart absolu moyen':'Fiabilité · écart moyen '+fmt(s.mae,unit))+'</span></article>';
    }).join("");
    const gain=history.map(([,r])=>r.saving).filter(valid);
    const detail=rows.slice(0,32).map(([date,r])=>{
      const lines=labels.map(([key,title,u])=>{
        const a=r.actual?.[key],p=r[key];
        return '<div class="row52"><span>'+title+'</span><span>'+fmt(p,u)+'</span><span>'+fmt(a,u)+'</span><b>'+signed(valid(a)&&valid(p)?a-p:null,u==="%"?"pts":u)+'</b></div>';
      }).join("");
      return '<details><summary>'+date.split("-").reverse().join("/")+' · '+(date>=today?'en attente':r.actual?.load==null?'relevés partiels':'bilan')+'</summary>'+
        '<div class="row52"><b>Mesure</b><b>Prévu</b><b>Observé</b><b>Écart</b></div>'+lines+
        '<p>Écart estimé face à l’habitude · '+signed(r.saving,"€",2)+' · un montant positif indique une économie.</p></details>';
    }).join("");
    const adjustment=k=>signed(((f.learning?.[k]?.factor??1)-1)*100,"%",1)+' ('+(f.learning?.[k]?.n??0)+' j)';
    return '<section class="view56 track58"><h4>Suivi des prévisions · 30 derniers jours</h4><div class="metrics52">'+stats+'</div>'+
      '<p>Économie estimée face à la recharge habituelle · <b>'+signed(gain.length?gain.reduce((a,b)=>a+b,0):null,"€",2)+'</b> sur '+gain.length+' jours comparables.</p>'+
      '<p>Corrections automatiques · besoins HP '+adjustment("load")+' · solaire '+adjustment("pv")+'.</p>'+
      (detail||'<p>Première prévision à 21 h 55, heure de Paris. Les relevés seront comparés après la fin de la journée prévue.</p>')+
      '<details><summary>Méthode et limites</summary><p>Référence automatique à 21 h 55, avec nouvelles tentatives jusqu’à 21 h 59. Mode Sécurité standard, sans saisies du navigateur. Départ estimé à 22 h, réserve 10 %, plafond 95 %, rendement 95 % par sens. Budget 7,5 kW moins la borne mesurée, supposée à zéro si indisponible. Limites individuelles ignorées. Aucune commande.</p>'+
      '<p>Après minuit, Recorder fournit les niveaux des 14 batteries à 6 h et 22 h, les besoins reconstitués de 6 h à 22 h et la production solaire journalière. Couverture minimale de 95 % par série énergétique. Les écarts de batterie dépendent aussi de la stratégie réellement appliquée.</p>'+
      '<p>Fiabilité après cinq jours · 100 % moins la somme des erreurs absolues divisée par le total observé, minimum 0 %. Correction après cinq paires · moitié du biais relatif médian des 14 dernières prévisions brutes d’au moins 0,1 kWh sur 30 jours, plafonnée à ±20 %. Les saisies manuelles restent prioritaires.</p>'+
      '<p>Économie théorique sur les besoins HP reconstitués, à stock initial identique. Comparaison avec la charge réseau minimale médiane des 14 derniers jours, hors abonnement, usure et valeur du stock final. Les dépenses réelles peuvent différer. Historique local limité à 366 prévisions.</p></details></section>';
  }
  renderPlan52(){
    if(!["insights","nexus"].includes(this.section)&&!this.alerts24)return;
    const root=this.shadowRoot?.getElementById("plan52");
    if(!root)return;
    this.readArchive48();
    const out=root.querySelector(".output52");
    if(!out)return;
    const today=this.parisToday(),next=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
    const time=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",hourCycle:"h23",hour:"2-digit",minute:"2-digit"});
    const clock=time.format(new Date()),mins=Number(clock.slice(0,2))*60+Number(clock.slice(3));
    const midnight=ts=>ts-Number(this.clock48.formatToParts(ts).find(p=>p.type==="hour").value)*3600000;
    const hours=8+(midnight(Date.parse(next)+86400000)-midnight(Date.parse(next)))/3600000-24-Math.max(0,mins/60-22);
    if(this.day55&&this.day55!==today){
      for(const key of ["count56","start","pv","solar551","solar552","ev55a","ev55b","ev55c"]){
        const el=root.querySelector('[name="'+key+'"]');
        if(el)el.value="";
      }
    }
    this.day55=today;
    const get=k=>root.querySelector('[name="'+k+'"]');
    const read=(k,fallback)=>get(k).value===""?fallback:Number(get(k).value);
    const c=read("charge",95),d=read("discharge",95);
    const hist=this.history52(today,c,d);
    const pack=this.storageEnergy(),forecast=this.solarForecastTomorrow();
    const tomorrow=this.tempoTomorrow(),current=this.tempoStatus();
    const colors={blue:"Bleu",bleu:"Bleu",white:"Blanc",blanc:"Blanc",red:"Rouge",rouge:"Rouge"};
    const active=this._hass?.states?.["select.solvya_tempo_achat_jour"]?.state;
    const selected=colors[String(active||"").split("_")[0]];
    const raw=String(current.color||"").trim().toLowerCase();
    const color=(Object.hasOwn(colors,raw)?colors[raw]:null)||(typeof selected==="string"?selected:null);
    const hc=this.tempoTariffs(color)?.hc,hp=this.tempoTariffs(tomorrow.color)?.hp;
    const soc=pack.complete&&pack.accounted>0?100*pack.stored/pack.accounted:null;
    const n=(v,p=1)=>Number.isFinite(v)?v.toLocaleString("fr-FR",{minimumFractionDigits:p,maximumFractionDigits:p}):"—";
    const kwh=v=>n(v)+" kWh",eur=v=>n(Number.isFinite(v)&&Math.abs(v)<.005?0:v,2)+" €";
    const red=tomorrow.valid&&tomorrow.color==="Rouge";
    const winter=red&&["12","01","02"].includes(next.slice(5,7))&&hist.winter!==null;
    const correction58=(key,v)=>v==null?null:v*(this.tracker58?.learning?.[key]?.factor??1);
    const expected=correction58("load",winter?Math.max(hist.winter,hist.load):hist.load);
    const correctedPV=correction58("pv",forecast.kwh);
    const pv=read("pv",correctedPV),load=read("load",expected);
    const ceiling=read("ceiling",95),reserve=read("reserve",10),kw=read("power",null);
    const share=read("share",hist.share===null?null:100*hist.share);
    const normal=read("normal",null);
    const projected=this.projected53(soc,pack.accounted,mins,red?hist.draw:null,reserve);
    const start=read("start",projected);
    const redMin=read("redMin",95),margin=read("margin",15);
    const manual=normal===null?null:Math.max(0,(normal-start)*pack.accounted/100);
    const inputs={cap:pack.accounted,start,reserve,ceiling,hc,hp,load,pv,red,redMin,margin,
      share:pv===0?0:share===null?null:share/100,hours,kw,c:c/100,d:d/100,
      usual:manual??(mins>1320?null:hist.usual),upper:manual??(mins>1320?null:hist.upper)};
    for(const [k,v] of Object.entries({start:projected,load:expected,pv:correctedPV,share:hist.share===null?null:100*hist.share})){
      get(k).placeholder=v==null?"À préciser":n(v);
    }
    const warn=[];
    if(mins<660)warn.push("Attendre la publication de la couleur du lendemain à partir de 11 h.");
    if(!tomorrow.valid)warn.push(tomorrow.conflict?"Couleur incohérente avec le calendrier Tempo. Vérifier le capteur.":"Couleur de demain indisponible.");
    if(!color||!hc||!hp)warn.push("Vérifier la couleur du jour et les tarifs HC et HP.");
    if(typeof selected==="string"&&color&&selected!==color)warn.push("Le sélecteur Tempo et la couleur du jour divergent.");
    if(!pack.complete)warn.push("Stock incomplet · "+pack.known+"/"+pack.expected+" batteries disponibles.");
    if(load===null)warn.push("Renseigner les besoins de 6 h à 22 h dans les hypothèses.");
    if(pv===null)warn.push("Prévision solaire incomplète. Indiquer une production pour simuler.");
    if(pv>0&&share===null)warn.push("Indiquer la part du solaire utilisée directement en HP.");
    if([...root.querySelectorAll("input")].some(el=>!el.validity.valid)||reserve>=ceiling)warn.push("Corriger les valeurs. La réserve doit être inférieure au plafond.");
    const limits54=this.zendureControllers().map((_,i)=>get("max54"+i)?.value?Number(get("max54"+i).value):null);
    const capacity54=warn.length?null:this.split54(pack,inputs,0,limits54);
    const opt55=(name,fallback)=>get(name)?.value?Number(get(name).value):fallback;
    const meter55=this.metricFromEntity(this.evPowerSource(),["W","kW"]);
    const live55=meter55?meter55.value*(meter55.unit==="W"?.001:1):null;
    const budget55={
      contract:opt55("contract55",9),house:opt55("house55",1),buffer:opt55("buffer55",.5),
      ev:[opt55("ev55a",live55??0),opt55("ev55b",0),opt55("ev55c",0)],
      power:kw,share:share==null?null:share/100,nextHC:this.tempoTariffs(tomorrow.color)?.hc,
      hours:[hours,...[1,2].map(i=>8+(midnight(Date.parse(next)+(i+1)*86400000)-midnight(Date.parse(next)+i*86400000))/3600000-24)],
      pv:[pv],source:[get("pv").value?"saisie":"prévision"]
    };
    for(const i of [1,2]){
      const manualPV=opt55("solar55"+i,null),futurePV=manualPV??correction58("pv",this.solar55(forecast,i));
      budget55.pv.push(futurePV??pv);
      budget55.source.push(manualPV!=null?"saisie":futurePV!=null?"prévision":"J+1 repris");
    }
    if(!warn.length)inputs.kw=this.window55(inputs,pack,limits54,budget55,0).kw;
    const watts54=capacity54?.rows.reduce((a,r)=>a+Math.min(r.limit,r.room),0);

    const count56=this.counter56(next,opt55("count56",null));
    if(opt55("count56",null)!=null&&count56.left==null)warn.push("Compteur incompatible avec la période Tempo. Vérifier le nombre de jours rouges restants.");
    const dates56=this.calendar56(next,tomorrow.color,count56);
    budget55.dates=dates56;
    const fallback57=this.mode56(inputs,this.strategy56||"safe").reserve>=ceiling;
    const mode56=fallback57?"safe":this.strategy56||"safe";
    const chosen56=this.mode56(inputs,mode56);
    const plan=warn.length?null:this.solve52(chosen56);
    const notice=this.shadowRoot.getElementById("notice24");
    const solar24=budget55.pv.map((v,i)=>budget55.source[i]==="J+1 repris"?null:v);
    const msg=(tomorrow.valid?"Demain "+tomorrow.color:"Tempo à confirmer")+" · "+(pv==null?"solaire inconnu":kwh(pv)+" prévus")+
      (plan?" · recharge simulée "+kwh(plan.best.grid)+" · cible "+n(plan.best.soc,0)+" %":" · données à compléter")+
      (budget55.ev[0]>0?" · e-208 "+n(budget55.ev[0])+" kW":"");
    if(notice){
      notice.hidden=mins<1080&&(!red||mins<660);
      if(!notice.hidden){
        notice.textContent=msg+" ›";
        const id=today+(red?"red":"evening");
        if(this.alerts24&&this.last24!==id&&mins>=1080&&(plan||red)){
          try{new Notification("Solvya · Préparer la nuit",{body:msg,tag:"solvya-"+id});this.last24=id;}
          catch{this.alerts24=false;this.shadowRoot.getElementById("alerts24").textContent="Alertes à l’écran uniquement";}
        }
      }
    }
    if(this.section!=="insights")return;
    const days=this.shadowRoot.getElementById("days24");
    if(days)days.innerHTML='<h3>Prochains jours · solaire et Tempo</h3><div class="grid24">'+dates56.map((row,i)=>
      '<div>'+row.date.slice(5).split("-").reverse().join("/")+' · '+(i===0&&!tomorrow.valid?"En attente":(["Rouge","Blanc","Bleu"].includes(row.color)?row.color:"—")+' · '+row.status)+
      '<b>'+(solar24[i]===null?"Indisponible":kwh(solar24[i]))+'</b>'+(solar24[i]===null?"Simulation sur J+1":budget55.source[i])+'</div>').join("")+'</div><small>Les couleurs futures restent hypothétiques hors annonce. La puissance de la voiture réduit la puissance disponible pour les batteries. Ajuster les trois nuits dans les hypothèses.</small>';
    const todayLabel=color||"—",label=tomorrow.color||"Inconnu";
    const tip=label==="Rouge"?"Jour rouge · Décaler les usages flexibles hors de 6 h–22 h. ":"";
    const header='<div class="top52"><div><h3>Optimisation Zendure &amp; Tempo · '+({safe:"Sécurité",eco:"Économique",balance:"Équilibré"})[mode56]+'</h3><span>Simulation locale · aucune commande envoyée</span></div><b class="tempo52 '+label+'">'+next.slice(8)+'/'+next.slice(5,7)+' · '+label+'</b></div>'+
      '<div class="facts52"><span>Stock actuel <b>'+n(soc)+' %</b></span><span>Solaire demain <b>'+kwh(pv)+'</b></span><span>HC '+todayLabel+' <b>'+n(hc,4)+' €/kWh</b></span><span>HP '+label+' <b>'+n(hp,4)+' €/kWh</b></span></div>';
    const projection=get("start").value!==""?"Stock de départ saisi.":mins>=1320?"Stock actuel après 22 h.":
      red&&hist.draw!==null?"Stock à 22 h estimé à "+n(projected)+" % par décharge moyenne de "+n(hist.draw/16,2)+" kW sur "+hist.drawDays+" jours. À revérifier ce soir.":"Stock supposé constant jusqu’à 22 h.";
    const sources='<p class="note52">14 derniers jours · '+hist.days+' jours HP, '+hist.pvDays+' jours solaires et '+hist.nights+' jours HC exploitables. Prévision solaire · '+forecast.available+'/'+forecast.expected+' sources. '+(get("pv").value!==""?"Production saisie pour la simulation. ":"")+projection+'</p>';
    let html=header;
    if(!plan)html+='<p class="alert52">'+tip+(warn.join(" ")||"Données insuffisantes pour cette simulation.")+'</p>';
    else{
      const {best,baseline,high,none}=plan;
      const cloudy=this.solve52(this.mode56({...inputs,pv:pv*.7},mode56));
      const risk=label==="Rouge"?'<p>Scénario rouge · avec 30 % de solaire en moins, cible simulée <b>'+n(cloudy.best.soc)+' %</b>. Avec la cible initiale, achats HP estimés <b>'+kwh(Math.max(0,cloudy.need-Math.max(0,pack.accounted*(best.soc-chosen56.reserve)/100)*d/100))+'</b>.</p>':"";
      const extra=best.cost-plan.economic.cost;
      const comparison=red&&mode56==="safe"?'<section class="red53"><h4>Jour rouge · réserve de sécurité</h4><p>'+
        (get("load").value!==""?"Besoins saisis":winter?"Hiver · 75ᵉ percentile sur "+hist.winterDays+" jours":"Médiane récente")+
        " · "+kwh(load)+" en HP, marge de "+n(margin,0)+" % pour la cible. Minimum demandé "+n(redMin)+" %.</p>"+
        '<p>Cible économique <b>'+n(plan.economic.soc)+' %</b> · coût supplémentaire prévu pour la réserve <b>'+eur(extra)+'</b>. Stock supplémentaire en fin de journée '+kwh(Math.max(0,best.end-plan.economic.end))+'.</p>'+
        (best.soc+.001<redMin||best.soc+.001<Math.min(plan.target,100)&&margin>0?'<p>⚠ Cible limitée par le plafond ou la puissance disponible.</p>':'')+
        (plan.target>100&&margin>0?'<p>Les besoins majorés dépassent la capacité nominale.</p>':'')+
        '<div class="row52"><b>Objectif</b><b>HC requises</b><b>Coût cible</b><b>Stock à 6 h</b></div>'+
        plan.choices.map(x=>'<div class="row52 '+(Math.abs(best.soc-x.goal)<.01?"picked53":"")+'"><span>'+x.goal+' %</span><span>'+kwh(x.required)+'</span><span>'+eur(x.required*hc)+'</span><b>'+n(x.soc)+' %'+(x.soc+.001<x.goal?" *":"")+'</b></div>').join("")+
        '<p>* Stock limité par le plafond ou la puissance. Énergie et coût théoriques pour atteindre chaque objectif avant application des limites. Le stock à 6 h tient compte des limites saisies.</p></section>':"";
      const range=(a,b,f)=>f(a)===f(b)?f(a):f(Math.min(a,b))+" à "+f(Math.max(a,b));
      const row=(name,a,b=a)=>'<div class="row52"><span>'+name+'</span><span>'+range(a.grid,b.grid,kwh)+'</span><span>'+range(a.left,b.left,kwh)+'</span><b>'+range(a.cost,b.cost,eur)+'</b></div>';
      const text=best.grid<=1e-7&&best.soc+.001<plan.target?"Puissance insuffisante pour atteindre la cible.":best.grid>0?"Recharge proposée "+(mins>=1320?"dès maintenant":"à partir de 22 h")+" · "+kwh(best.grid)+" à acheter avant 6 h.":
        plan.need<=none.served?"Le solaire prévu et le stock disponible couvrent les besoins estimés. Pas de recharge réseau supplémentaire.":
        !plan.profitable?"La recharge réseau ne couvre pas ses pertes à ces tarifs.":"Aucun ajout avantageux dans les limites simulées.";
      const metric=(title,val,sub)=>'<article><small>'+title+'</small><strong>'+val+'</strong><span>'+sub+'</span></article>';
      html+='<p class="alert52">'+tip+text+'</p><div class="metrics52">'+
        metric("Cible à 6 h",n(best.soc)+" %","Stock de départ "+n(start)+" %")+
        metric("Solaire direct prévu",kwh(plan.direct),"Besoins HP "+kwh(load))+
        metric("Puissance moyenne requise",n(best.grid/hours,2)+" kW","Sur "+n(hours)+" h restantes")+
        metric(best.gain<=-.005?"Surcoût simulé":"Gain simulé",eur(Math.abs(best.gain)),"Face à zéro recharge réseau")+'</div>'+
        '<div class="compare52"><div class="row52"><b>Scénario</b><b>Recharge HC</b><b>Achats HP</b><b>Coût</b></div>'+
        row("Sans recharge",none)+(baseline?row(manual===null?"Habitude estimée":"Cible habituelle",baseline,high):"")+row("Proposition",best)+'</div>'+comparison+risk+
        '<p>'+(baseline?"Écart de dépenses face à l’habitude · <b>"+range(baseline.cost-best.cost,high.cost-best.cost,eur)+"</b>. Stock final estimé · "+kwh(best.end)+" proposé contre "+range(baseline.end,high.end,kwh)+" habituel. Le stock restant a de la valeur.":"Indique une cible habituelle pour comparer si les archives sont insuffisantes ou que la nuit a déjà commencé.")+'</p>'+
        '<p class="note52">Seuil HP après pertes · '+n(plan.breakEven,4)+' €/kWh. '+(kw===null?"Puissance disponible inconnue, faisabilité horaire à vérifier. ":"")+(best.soc+.001<chosen56.reserve?"La réserve demandée reste à reconstituer. ":"")+'Coûts limités à la recharge et aux achats HP. Hors usure, abonnement et revente.</p>';
      const modes56=this.compare56(inputs,pack,limits54,budget55,next);
      const days55=modes56.find(m=>m.key===mode56).rows;
      const available57=modes56.filter(m=>!m.disabled);
      const ready56=available57.every(m=>m.rows.length===3);
      const rec57=this.recommend57(modes56,dates56);
      if(fallback57)html+='<p class="alert52">Plafond incompatible avec le mode choisi. Affichage du mode Sécurité.</p>';
      const usable56=Math.max(0,best.end-inputs.cap*chosen56.reserve/100)*inputs.d;
      html+='<section class="view56"><h4>Tempo · calendrier sur trois jours</h4><div class="grid56">'+
        dates56.map((r,i)=>'<article><small>'+r.date.slice(8)+'/'+r.date.slice(5,7)+' · '+r.status+'</small><b class="tempo52 '+r.color+'">'+r.color+'</b><span>'+(!i?"À partir de 6 h":r.reason)+'</span><small>HC avant 6 h · '+(i?dates56[i-1].color:todayLabel)+'</small></article>').join("")+'</div>'+
        '<p>Rouges restants · <b>'+(count56.left??"—")+' / 22</b> · saison '+count56.year+'–'+(count56.year+1)+' · '+count56.source+'. Compteur attendu après les annonces, hors hypothèses.</p>'+
        '<p class="note52">Six rouges de novembre à décembre et seize de janvier à mars. Les jours éligibles ne sont pas tous rouges. Pour les jours inconnus, le scénario prolonge le rouge si possible, sinon retient le blanc, ou le bleu le dimanche. Vérifier la couleur la veille.</p></section>'+
        '<section class="view56"><h4>Comparer les stratégies · '+(ready56?'trois nuits':'projection partielle')+'</h4><div class="grid56">'+
        modes56.map(m=>m.disabled?'<article><b>'+m.title+'</b><span>Plafond trop bas pour cette réserve.</span></article>':
          '<button type="button" data-mode56="'+m.key+'" aria-pressed="'+(mode56===m.key)+'" style="--ink:'+m.ink+'"><b>'+m.title+'</b><strong>'+eur(m.cost)+'</strong><span>Dépenses EDF simulées</span>'+
          '<span>Réserve · '+n(m.reserve)+' %</span><span>Demain 6 h · '+n(m.rows[0].soc)+' %</span><span>Stock final · '+kwh(m.end)+'</span>'+
          (rec57?'<span>Valeur du stock · '+eur(m.value)+'</span><b>À stock égal · '+eur(m.adjusted)+'</b>':'')+
          '<span>Cas défavorable · '+eur(m.stress)+'</span><span>Achats HP rouges dans ce cas · '+kwh(m.redBuy)+'</span></button>').join("")+'</div>'+
        (rec57?'<p class="alert52">Conseil prudent · <b>'+rec57.best.title+'</b>. '+
          (rec57.consecutive?'Si les rouges se suivent, priorité aux achats HP rouges les plus faibles en cas défavorable, puis au coût à stock égal.':'Priorité au coût à stock égal en cas défavorable.')+
          ' À égalité, le scénario courant départage les modes. Le choix reste manuel.</p>'+
          '<p>À stock égal · complément théorique jusqu’à '+kwh(rec57.best.reference)+' au tarif HC de la dernière couleur simulée ('+n(rec57.best.rate,4)+' €/kWh), rendement de charge '+n(c)+' %. La valeur du stock correspond à son coût de recharge. Aucun complément ajouté aux dépenses EDF.</p>':
          '<p>Comparaison à stock égal indisponible. Vérifier les trois journées et le dernier tarif HC.</p>')+
        '<p class="note52">Cas défavorable · solaire réduit de 30 %, besoins majorés de '+n(margin,0)+' %, mêmes recharges. Le conseil ramène les stocks de ce cas au plus élevé des trois au même tarif HC. Économique protège au moins 10 %, Équilibré 30 % et anticipe ce cas en rouge. Sécurité vise le minimum rouge configuré. Une réserve réglée plus haut reste prioritaire.</p>'+
        '<p>Après les HP de demain · '+kwh(usable56)+' restituables au-dessus de la réserve, soit au maximum '+eur(usable56*hp)+' au tarif HP de demain.</p></section>';
      const span55=days55.reduce((a,r)=>a+r.hours+16,0);
      html+='<section class="compare52"><h4>Trajectoire Zendure · '+n(span55,span55%1?1:0)+' h avec recharge chaque nuit si nécessaire</h4>'+
        '<p>Abonnement '+n(budget55.contract)+' kVA · autres usages '+n(budget55.house)+' kVA · marge '+n(budget55.buffer)+' kVA. e-208 cette nuit · '+n(budget55.ev[0],2)+' kW ('+
        (get("ev55a")?.value?"saisie":live55==null?"mesure absente, 0 supposé":"mesure actuelle prolongée")+').</p>'+
        '<p>Fond bleu · heures creuses. Chiffres du mode sélectionné au départ, à 6 h et à 22 h.</p>'+this.chart55(days55,n,available57)+
        '<div class="row52"><b>Jour et solaire</b><b>VE / limite Zendure</b><b>Recharge HC / achats HP</b><b>Coût simulé</b></div>'+
        days55.map((r,i)=>'<div class="row52"><span>'+r.date+(i?' *':'')+'<br>'+kwh(r.pv)+'<br>'+r.source+'</span><span>'+n(r.ev,2)+' kW<br>'+n(r.kw,2)+' kW</span><span>'+kwh(r.grid)+'<br>'+kwh(r.left)+'</span><b>'+eur(r.cost)+(r.limited?'<br>Cible limitée':'')+'</b></div>').join("")+
        '<p>Total recharge Zendure et achats HP · <b>'+eur(days55.reduce((a,r)=>a+r.cost,0))+'</b>. Hors véhicule, autres usages HC et abonnement.</p>'+
        (days55.some(r=>r.room<=0)?'<p class="alert52">Budget épuisé sur au moins une nuit. Vérifier la puissance de la borne et des autres appareils.</p>':'')+
        (days55.length<3?'<p>Projection incomplète. Vérifier le tarif HC suivant et la part de solaire direct.</p>':'')+
        '<p class="note52">* Scénario du calendrier ci-dessus, mêmes besoins HP. Cible recalculée chaque nuit selon le stock restant, les prix et les réglages de réserve. Aucun surplus solaire stocké. Les limites individuelles futures sont estimées avec les niveaux actuels ajustés. Puissances réservées sur toute la nuit, facteur de puissance supposé égal à 1. Cette estimation ne protège pas contre les pointes. Ajuster les hypothèses ci-dessous.</p></section>';
      if(limits54.some(x=>x!==null)&&!capacity54)html+='<p class="alert52">Les limites individuelles ne peuvent pas être appliquées sans les mesures des contrôleurs.</p>';
      if(capacity54&&watts54<.01&&best.soc+.001<plan.target)html+='<p class="alert52">Aucune puissance de recharge disponible selon les limites individuelles.</p>';
      if(best.grid>1e-7){
        const split=this.split54(pack,inputs,best.grid,limits54);
        html+='<section class="compare52"><h4>Répartition Zendure · puissance moyenne côté réseau</h4>'+
          (split?'<div class="row52"><b>Appareil</b><b>Départ estimé</b><b>Puissance</b><b>Énergie HC</b></div>'+
            split.rows.map(r=>'<div class="row52"><span>'+r.name+'</span><span>'+n(r.start)+' %</span><b>'+n(r.watts,0)+' W</b><span>'+kwh(r.watts*hours/1000)+'</span></div>').join("")+
            (split.rest>.01?'<p class="alert52">Il manque '+n(split.rest,1)+' W en moyenne. Cible et scénarios ci-dessus non réalisables avec ces limites.</p>':'')+
            '<p>Estimation selon la place disponible jusqu’au plafond. Niveaux des contrôleurs ajustés au stock de départ global. Capacités déclarées des contrôleurs si complètes, sinon capacités nominales des batteries identifiées. Limites non saisies ignorées · vérifier les puissances réelles dans les hypothèses.</p>':
            '<p>Répartition indisponible. Vérifier les niveaux des cinq contrôleurs et le nombre de batteries par appareil.</p>')+'</section>';
      }
    }
    html+=sources+this.tracking58(today,n);
    if(html!==this.html52||this.host52!==out){
      const opened=new Set(Array.from(out.querySelectorAll?.(".track58 details[open]")||[],d=>d.querySelector("summary").textContent));
      out.innerHTML=html;
      for(const d of out.querySelectorAll?.(".track58 details")||[])d.open=opened.has(d.querySelector("summary").textContent);
      this.html52=html;this.host52=out;}
    out.onclick=e=>{
      const button=e.target.closest?.("[data-mode56]");
      if(!button)return;
      this.strategy56=button.dataset.mode56;
      this.renderPlan52();
      out.querySelector('[data-mode56="'+this.strategy56+'"]')?.focus({preventScroll:true});
    };
    root.querySelector("form").onsubmit=e=>e.preventDefault();
    root.oninput=()=>this.renderPlan52();
    root.onchange=()=>this.renderPlan52();
    root.querySelector(".reset52").onclick=()=>{this.strategy56="safe";root.querySelector("form").reset();this.renderPlan52();};
  }
  renderInsights(){
    this.alert53();
    this.renderPlan52();
    const host=this.shadowRoot?.getElementById("insights-grid");
    const overview=this.shadowRoot?.getElementById("insights-overview");
    if(!host||!overview)return;
    // Keep diagnostics expanded while Home Assistant pushes live states.
    const diagnosticPanel=host.querySelector("#insight-diagnostics");
    const open=diagnosticPanel?.open||false;
    for(const group of host.querySelectorAll("[data-insights-group]"))group.replaceChildren();
    if(diagnosticPanel)diagnosticPanel.open=open;
    overview.replaceChildren();
    const overviewCard=(icon,title,value,detail,cls="")=>{
      const card=document.createElement("article");
      card.className="overview-card"+(cls?" "+cls:"");
      const label=document.createElement("div");label.className="overview-label";
      const i=document.createElement("ha-icon");i.setAttribute("icon",icon);
      const n=document.createElement("span");n.textContent=title;label.append(i,n);
      const v=document.createElement("div");v.className="overview-value";v.textContent=value;
      const d=document.createElement("div");d.className="overview-detail";d.textContent=detail;
      card.append(label,v,d);overview.append(card);
    };
    for(const node of this.shadowRoot.querySelectorAll("[data-insight-scene]")){
      node.textContent=this.value(node.getAttribute("data-insight-scene"));
    }
    const energyOverview=this.storageEnergy();
    const tomorrowOverview=this.tempoTomorrow();
    const solarOverview=this.solarForecastTomorrow();
    const allPacks=energyOverview.complete&&energyOverview.accounted>0;
    const percent=allPacks?100*energyOverview.stored/energyOverview.accounted:null;
    overviewCard("mdi:battery-charging","SOC global",
      percent===null?"Mesures partielles":this.fmt(percent,"%"),
      energyOverview.known+"/"+energyOverview.expected+" batteries suivies");
    overviewCard("mdi:battery-high","Énergie nominale stockée",
      (energyOverview.complete?"":"≈ ")+this.fmt(energyOverview.stored,"kWh"),
      "sur "+this.fmt(energyOverview.accounted,"kWh")+" nominaux suivis");
    // Tempo tomorrow is already presented in the large color-coded cards
    // directly below. Avoid repeating it in the compact overview row.
    overviewCard("mdi:weather-sunny","Solaire prévu demain",
      solarOverview.kwh===null?"Non disponible":this.fmt(solarOverview.kwh,"kWh"),
      solarOverview.available+"/"+solarOverview.expected+" prévisions disponibles");
    const gauge=this.shadowRoot.getElementById("insight-soc-gauge");
    const gaugeValue=this.shadowRoot.getElementById("insight-gauge-value");
    const gaugeCount=this.shadowRoot.getElementById("insight-gauge-count");
    const gaugeEnergy=this.shadowRoot.getElementById("insight-gauge-energy");
    if(gauge&&gaugeValue&&gaugeCount&&gaugeEnergy){
      gauge.style.setProperty("--gauge-progress",
        (percent===null?0:Math.min(100,Math.max(0,percent))*2.7).toFixed(2)+"deg");
      gauge.setAttribute("aria-label",percent===null?
        "SOC global non calculable : mesures incomplètes":
        "SOC global : "+this.fmt(percent,"%")+" sur "+energyOverview.expected+" batteries");
      gaugeValue.textContent=percent===null?"—":this.fmt(percent,"%");
      gaugeCount.textContent=energyOverview.known+"/"+energyOverview.expected+" batteries";
      gaugeEnergy.textContent="Énergie théorique : "+this.fmt(energyOverview.stored,"kWh")+
        " / "+this.fmt(energyOverview.accounted,"kWh")+" nominaux";
    }
    const row=this.shadowRoot.getElementById("insight-controller-soc");
    if(row){
      row.replaceChildren();
      const ctr=this.storageCoverage().details;
      const single=energyOverview.items.find(p=>p.short==="264");
      const ac=this.sf2400acPlusStack();
      ctr.forEach((dev,i)=>{
        const measured=energyOverview.groups?dev.soc:i===3?(single?.valid?single.soc:null):
          i===4?ac.average:dev.valid?dev.soc:null;
        const pill=document.createElement("div");
        pill.className="insight-controller-pill"+(measured===null?" offline":"");
        const label=document.createElement("strong");
        label.textContent=i<3?"H"+(i+1):i===3?"H4":"AC+";
        const value=document.createElement("span");
        value.textContent=measured===null?"—":this.fmt(measured,"%");
        const info=document.createElement("small");
        info.textContent=i===3?"AB3000X":i===4?"4 packs":"Hyper 2000";
        info.style.fontSize="9px";
        pill.title=dev.name+(!energyOverview.groups&&i>=3?" · SOC individuel":" · SOC contrôleur");
        pill.append(label,value,info);row.append(pill);
      });
    }
    const groupFor=(title)=>{
      if(title.startsWith("Tempo ·")||title.startsWith("Tarifs Tempo"))return "tempo";
      if(["Économies · solaire produit suivi","Économies · injection mesurée",
           "Valorisation · production 2026"].includes(title))return "solar-overview";
      if(title.startsWith("Valorisation ·")||title.startsWith("Économies · potentiel"))return "solar-potential";
      if(title.startsWith("Stockage solaire ·"))return "solar-battery";
      if(title==="Économies · non injecté (indicateur)")return "solar-measured";
      if(title.startsWith("Économies ·"))return "solar-verified";
      if(title.startsWith("Finances ·"))return "finance";
      if(title.startsWith("Compteur ·"))return "meters";
      if(title.startsWith("Surveillance des"))return "monitor";
      if(title.startsWith("Diagnostic SOC")||title.startsWith("SOC global")||
         title.startsWith("Énergie nominale"))return "diagnostics";
      if(title.startsWith("Solaire prévu")||title.startsWith("Recharge Zendure"))return "solar";
      if(title.startsWith("Calibration ·")||title.startsWith("Préparation batteries")||title.startsWith("Préparer une réserve")||
         title.startsWith("SolarFlow 2400 AC+")||title.startsWith("H4 ·"))return "storage";
      return "analysis";
    };
    const add=(icon,title,value,notes,warning=false,tone=null)=>{
      const card=document.createElement("article");
      card.className="insight-card"+(warning?" insight-alert":"")+(tone?" tempo-"+tone:"");
      if(title==="Tempo · aujourd’hui")card.classList.add("sv-tempo-status","sv-tempo-today");
      else if(title==="Tempo · demain")card.classList.add("sv-tempo-status","sv-tempo-tomorrow");
      else if(title.startsWith("Tarifs Tempo"))card.classList.add("sv-tempo-rates");
      const head=document.createElement("div");head.className="insight-head";
      const ha=document.createElement("ha-icon");ha.setAttribute("icon",icon);
      const h=document.createElement("span");h.textContent=title;head.append(ha,h);
      const v=document.createElement("div");v.className="insight-value";v.textContent=value;
      const p=document.createElement("p");p.className="insight-note";p.textContent=notes;
      card.append(head,v,p);
      if(groupFor(title).startsWith("solar-")){
        card.title=notes;
        const expand=document.createElement("button");expand.type="button";
        expand.className="sv-solar-explain";
        expand.textContent="Voir l’explication";
        expand.setAttribute("aria-expanded","false");
        expand.addEventListener("click",()=>{
          const isExpanded=card.classList.toggle("sv-solar-card-expanded");
          expand.textContent=isExpanded?"Masquer l’explication":"Voir l’explication";
          expand.setAttribute("aria-expanded",String(isExpanded));
        });
        card.append(expand);
      }
      const group=host.querySelector('[data-insights-group="'+groupFor(title)+'"]');
      (group||host).append(card);
    };
    const t=this.tempoStatus(),color=t.color||"Non renseignée";
    const hc=t.hc===null?"Période HC/HP inconnue":t.hc?"Heures creuses":"Heures pleines";
    const tone=c=>{
      const normalized=String(c||"").toLowerCase();
      return normalized.includes("bleu")?"blue":normalized.includes("blanc")?"white":
        normalized.includes("rouge")?"red":"unknown";
    };
    add("mdi:calendar-clock","Tempo · aujourd’hui",tone(color)==="unknown"?
      "INCONNU · "+(t.hc===null?"Période inconnue":t.hc?"HC":"HP"):
      String(color).toUpperCase()+" · "+(t.hc===null?"HC/HP inconnu":t.hc?"HC":"HP"),
      "Données fournies par RTE Tempo via Home Assistant.",t.hc===null,tone(color));
    const tomorrow=this.tempoTomorrow();
    add("mdi:calendar-arrow-right","Tempo · demain",
      tomorrow.color?String(tomorrow.color).toUpperCase():"Couleur inconnue",
      tomorrow.color==="Rouge"?
        "Attention : prochain jour Tempo rouge confirmé par "+tomorrow.id+". Anticiper les consommations en HP.":
        tomorrow.color?"Couleur annoncée par "+tomorrow.id:
        "Capteur RTE de demain absent ou indisponible : aucune couleur supposée.",!tomorrow.valid,tone(tomorrow.color));
    const todayRates=this.tempoTariffs(color);
    const tomorrowRates=this.tempoTariffs(tomorrow.color);
    add("mdi:currency-eur","Tarifs Tempo · aujourd’hui",
      todayRates?.hc!==null&&todayRates?.hc!==undefined&&todayRates?.hp!==null&&todayRates?.hp!==undefined?
        "HC "+this.tariffDisplay(todayRates.hc)+" · HP "+this.tariffDisplay(todayRates.hp):
        "Tarifs indisponibles",
      "Tarifs TTC lus directement dans les capteurs de votre contrat EDF Tempo 9 kVA.",!todayRates||todayRates.hc===null||todayRates.hp===null,tone(color));
    add("mdi:cash-clock","Tarifs Tempo · demain",
      tomorrow.color&&tomorrowRates?.hc!==null&&tomorrowRates?.hc!==undefined&&tomorrowRates?.hp!==null&&tomorrowRates?.hp!==undefined?
        "HC "+this.tariffDisplay(tomorrowRates.hc)+" · HP "+this.tariffDisplay(tomorrowRates.hp):
        "Tarifs à confirmer",
      tomorrow.color?"Couleur "+tomorrow.color+" annoncée par RTE. Montants TTC issus des capteurs tarifaires Home Assistant.":
        "Pas de couleur Tempo fiable pour demain.",!tomorrow.color||!tomorrowRates||tomorrowRates.hc===null||tomorrowRates.hp===null,tone(tomorrow.color));
    const coverage=this.storageCoverage(),charging=this.batteryCharging();
    // Use one complete measurement set, never add controller and pack capacities.
    const energy=this.storageEnergy();
    const soc=energy.accounted>0?100*energy.stored/energy.accounted:null;
    const completeSoc=energy.complete;
    const advice=soc===null?"SOC Zendure indisponible : conseil suspendu.":
      t.hc===null?"SOC disponible, mais état heures creuses inconnu : pas de conseil horaire.":
      t.hc&&soc<80?"En heures creuses, envisager une recharge selon le tarif Tempo, les besoins de demain et le soleil prévu.":
      t.hc?"Heures creuses : vérifier le besoin avant une recharge réseau.":
      "Heures pleines : privilégier l'évaluation du solaire et des besoins avant une recharge.";
    const individualSoc=this.individualSocCoverage();
    const missingControllers=coverage.details.filter(d=>!d.valid);
    add("mdi:battery-clock","SOC global · 14 batteries",
      soc===null?"SOC global indisponible":
        (completeSoc?"":"Partiel · ")+this.fmt(soc,"%")+
        " · "+energy.known+"/"+energy.expected+" batteries",
      "SOC pondéré par capacité nominale = énergie nominale théorique stockée / capacité nominale suivie. "+
      this.fmt(energy.stored,"kWh")+" sur "+this.fmt(energy.accounted,"kWh")+
      (energy.groups?". Calcul par contrôleur.":". Calcul par batterie."),!completeSoc);
    add("mdi:battery-check","Préparation batteries · Tempo",
      completeSoc?this.fmt(soc,"%")+" · SOC global":"Mesures batteries à vérifier",
      advice+" Lecture seule : aucun ordre de recharge.",!completeSoc);
    add("mdi:battery-alert-variant-outline","Diagnostic SOC contrôleurs",
      missingControllers.length?
        missingControllers.map(d=>d.name+" : SOC indisponible").join(" · "):
        "Cinq contrôleurs renseignés",
      missingControllers.length?
        "SOC absent sur un contrôleur ne signifie pas une batterie débranchée. Les mesures individuelles restent indépendantes.":
        "Les cinq contrôleurs transmettent leur SOC. Le détail des batteries est présenté séparément.",
      missingControllers.length>0);
    const sfStack=this.sf2400acPlusStack();
    add("mdi:battery-unknown","SolarFlow 2400 AC+ · groupe",
      sfStack.good+"/4 SOC · "+(sfStack.average===null?"SOC incomplet":this.fmt(sfStack.average,"%")+" de moyenne"),
      "I2400 00326 et AB3000L 00071, 01950 et 02279. Moyenne indicative, sans ajout à la capacité déclarée.",sfStack.good!==4);
    for(const dev of this.zendureControllers()){
      const stamp=this.calibration59(dev);
      add("mdi:calendar-clock","Calibration · "+dev.name,stamp??"Non renseignée","Heure de Paris · prochaine calibration annoncée par Zendure",!stamp);
    }
    const h4Pack=energy.items.find(p=>p.short==="264");
    if(!energy.groups)add("mdi:battery-check","H4 · SolarFlow 2400 AC",
      h4Pack?.valid?this.fmt(h4Pack.soc,"%")+" · AB3000X":"SOC batterie 264 indisponible",
      "Batterie externe unique 264 confirmée · 2,88 kWh de capacité nominale. "+
      "Aucune batterie ajoutée en double.",!h4Pack?.valid);
    const targetRaw=Number(this.cfg?.tempo_soc_target??80);
    const targetSoc=Number.isFinite(targetRaw)?Math.min(100,Math.max(0,targetRaw)):80;
    const required=(energy.groups??energy.items).filter(p=>p.valid).reduce((sum,p)=>
      sum+p.capacity*Math.max(0,targetSoc-p.soc)/100,0);
    add("mdi:battery-high","Énergie nominale stockée",
      (energy.complete?"":"Partiel · ")+this.fmt(energy.stored,"kWh"),
      energy.known+"/"+energy.expected+" batteries représentées · "+
      this.fmt(energy.accounted,"kWh")+" nominaux suivis. "+
      "Énergie théorique DC, non garantie disponible sur le réseau AC ; aucune capacité ajoutée séparément.",
      !energy.complete);
    add("mdi:battery-arrow-up","Préparer une réserve Tempo",
      energy.complete?this.fmt(required,"kWh")+" pour "+this.fmt(targetSoc,"%"):
        "Calcul complet indisponible",
      "Calcul nominal indicatif de l'énergie à ajouter jusqu'à "+this.fmt(targetSoc,"%")+
      (energy.complete?" pour les groupes mesurés. ":" ; partiel sur "+energy.known+"/"+energy.expected+" packs ("+this.fmt(required,"kWh")+" connus). ")+
      "Pertes, réserve basse, limites de charge et rendement AC non modélisés. Ne déclenche aucune charge.",
      !energy.complete);
    const chargeValid=charging.charge!==null;
    add("mdi:battery-charging","Recharge Zendure",
      !chargeValid?"Mesure partielle":charging.charge>=10?this.fmt(charging.charge,"W")+" en charge":"Pas de charge détectée",
      "Mesures disponibles sur "+charging.chargeAvailable+"/"+charging.devices.length+
      " contrôleurs. L’origine PV ou réseau n’est pas identifiée.",!chargeValid);
    const forecast=this.solarForecastTomorrow();
    const forecastKwh=forecast.kwh;
    const forecastDetails=forecast.parts.map(p=>p.id+" : "+(p.kwh===null?"indisponible":this.fmt(p.kwh,"kWh"))).join(" · ");
    add("mdi:weather-sunny","Solaire prévu demain",
      forecastKwh===null?"Prévision incomplète ("+forecast.available+"/"+forecast.expected+")":this.fmt(forecastKwh,"kWh")+" au total",
      "Somme de "+forecast.expected+" groupe(s) PV distinct(s). "+forecastDetails+
      ". Aucune prévision manquante assimilée à 0 kWh.",forecastKwh===null);
    // The scenario above is advisory only. No device setpoint is written.
    const allSoc=completeSoc;
    const redTomorrow=tomorrow.color==="Rouge";
    const lowForecast=forecastKwh!==null&&forecastKwh<4;
    const priority=!tomorrow.valid?"Couleur Tempo de demain à renseigner":
      !allSoc?"Mesures SOC incomplètes":
      redTomorrow&&lowForecast?"Anticipation importante":
      redTomorrow?"Préparer la journée rouge":
      "Surveillance normale";
    const recommendation=!tomorrow.valid?
      "Aucune recommandation spécifique au jour rouge sans couleur fiable pour demain.":
      !allSoc?"Vérifier les niveaux et les capacités Zendure avant toute décision de charge.":
      redTomorrow?
        ((t.hc===true?"Période HC détectée. ":"Attendre / vérifier les prochaines heures creuses. ")+
          (lowForecast?"Peu de solaire prévu demain (< 4 kWh). ":"Comparer la production prévue demain avec vos besoins. ")+
          "Envisager de préparer les batteries et de décaler les usages énergivores. Vérifier les tarifs EDF, la capacité utile et la réserve souhaitée.") :
      "Pas de jour rouge annoncé par le capteur. Optimiser selon la production solaire et les usages habituels.";
    add("mdi:shield-sun","Plan demain · Tempo & solaire",priority,
      recommendation+" Conseil seulement : aucune consigne de charge ni programmation envoyée.",redTomorrow||!tomorrow.valid||!allSoc,tone(tomorrow.color));
    // Three genuine utility_meter daily counters. Forecast.Solar's
    // energy_production_today is a prediction, NOT metered production.
    // These are cumulative daily kWh, not power readings or euros saved.
    const dailyMetrics=[
      ["mdi:transmission-tower-import","Compteur · achat réseau",
        "sensor.solvya_achat_edf_jour","Énergie soutirée au réseau Enedis."],
      ["mdi:transmission-tower-export","Compteur · injection réseau",
        "sensor.solvya_injection_edf_jour","Énergie réellement renvoyée vers Enedis."],
      ["mdi:solar-power","Compteur · production solaire",
        "sensor.solvya_production_solaire_jour",
        "Index Shelly solaire (énergie retournée) : sens physique à confirmer."]
    ];
    const dailyValues={};
    for(const [icon,title,id,description] of dailyMetrics){
      const metric=this.metricFromEntity(id,["kWh","Wh"]);
      const amount=metric?metric.value*(metric.unit==="Wh"?0.001:1):null;
      dailyValues[id]=amount;
      add(icon,title,amount===null?"Mesure indisponible":
        amount.toLocaleString("fr-FR",{minimumFractionDigits:3,maximumFractionDigits:3})+" kWh",
        description+" Compteur actif depuis son dernier reset ; le premier jour peut être partiel.",
        amount===null);
    }
    // Financial V0.12: variable TTC import cost only when HC/HP
    // energy counters exist. Otherwise use bounded estimates, not savings.
    const buyKwh=dailyValues["sensor.solvya_achat_edf_jour"];
    const toKwh=id=>{
      const metric=this.metricFromEntity(id,["kWh","Wh"]);
      return metric?metric.value*(metric.unit==="Wh"?0.001:1):null;
    };
    // Seven native Utility Meter tariffs: six Tempo combinations and an
    // unclassified bucket that prevents falsely charging unknown intervals.
    // The total must approximately reconcile against the original daily meter.
    const tempoPairs=["bleu_hc","bleu_hp","blanc_hc","blanc_hp","rouge_hc","rouge_hp"];
    const tempoKwh=Object.fromEntries(tempoPairs.map(x=>
      [x,toKwh("sensor.solvya_tempo_achat_jour_"+x)]));
    const unknownKwh=toKwh("sensor.solvya_tempo_achat_jour_inconnu");
    const bucketsComplete=unknownKwh!==null&&tempoPairs.every(x=>tempoKwh[x]!==null);
    const ratesByColor={
      bleu:this.tempoTariffs("Bleu"),
      blanc:this.tempoTariffs("Blanc"),
      rouge:this.tempoTariffs("Rouge")
    };
    const totalTempoKwh=bucketsComplete?
      unknownKwh+tempoPairs.reduce((sum,key)=>sum+tempoKwh[key],0):null;
    const dailyMatched=bucketsComplete&&buyKwh!==null&&
      Math.abs(totalTempoKwh-buyKwh)<=0.005+buyKwh*0.02;
    const pricedTempo=bucketsComplete&&tempoPairs.every(key=>{
      const [c,p]=key.split("_");
      return tempoKwh[key]===0||Number.isFinite(ratesByColor[c]?.[p]);
    });
    const fullTempoCost=dailyMatched&&pricedTempo&&unknownKwh<=0.00001?
      tempoPairs.reduce((sum,key)=>{
        const [c,p]=key.split("_");
        return sum+tempoKwh[key]*(ratesByColor[c]?.[p]||0);
      },0):null;
    const hcKwh=toKwh("sensor.solvya_achat_edf_hc_jour");
    const hpKwh=toKwh("sensor.solvya_achat_edf_hp_jour");
    const validRates=Number.isFinite(todayRates?.hc)&&Number.isFinite(todayRates?.hp);
    // Legacy two-bucket sensors are only a rough current-color approximation.
    const legacyCost=validRates&&hcKwh!==null&&hpKwh!==null?
      hcKwh*todayRates.hc+hpKwh*todayRates.hp:null;
    const minCost=buyKwh!==null&&validRates?
      buyKwh*Math.min(todayRates.hc,todayRates.hp):null;
    const maxCost=buyKwh!==null&&validRates?
      buyKwh*Math.max(todayRates.hc,todayRates.hp):null;
    // Preserve precision below one cent instead of displaying 0,00 €.
    const euros=v=>v>0&&v<0.01?"Moins de 0,01 €":
      v.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
    const costDisplay=fullTempoCost!==null?euros(fullTempoCost):
      legacyCost!==null?euros(legacyCost)+" (indicatif)":
      minCost!==null?(minCost>0&&maxCost<0.01?"Moins de 0,01 €":
        euros(minCost)+" à "+euros(maxCost)):"Indisponible";
    add("mdi:cash","Finances · coût d'achat EDF",
      costDisplay,
      fullTempoCost!==null?
      "Coût variable TTC estimé avec les six compteurs journaliers Bleu/Blanc/Rouge × HC/HP, leurs tarifs capteurs et une vérification contre l'index réseau. Hors abonnement et taxes fixes.":
      legacyCost!==null?
      "Estimation HC/HP sans historique des couleurs : la couleur du jour peut ne pas couvrir toute la période. Installer le compteur à six tarifs pour davantage de précision.":
      minCost!==null?
      "Fourchette indicative : kWh achetés aujourd'hui × tarifs Tempo HC/HP du jour. Installer les compteurs tarifaires et leur automatisation pour répartir les périodes ; hors abonnement.":
      "Il manque le compteur d'achat journalier et/ou les tarifs Tempo HC/HP.",
      fullTempoCost===null);
    const tempoAssigned=bucketsComplete?
      tempoPairs.reduce((sum,key)=>sum+tempoKwh[key],0):null;
    add("mdi:chart-bar","Finances · suivi Tempo HC/HP",
      tempoAssigned===null?"Compteurs à activer":
      tempoAssigned.toLocaleString("fr-FR",{minimumFractionDigits:3,maximumFractionDigits:3})+" kWh suivis",
      tempoAssigned===null?
      "Ajouter le compteur journalier Solvya à sept catégories (6 couleurs/périodes et inconnu) et l'automatisation de sélection tarifaire.":
      "Énergie classée dans les six tarifs : "+
      tempoPairs.map(x=>x.replace("_"," ").toUpperCase()+": "+
      tempoKwh[x].toLocaleString("fr-FR",{maximumFractionDigits:3})+" kWh").join(" · ")+
      ". Non classée : "+unknownKwh.toLocaleString("fr-FR",{maximumFractionDigits:3})+
      " kWh."+
      (dailyMatched?" Compteurs cohérents.":" Comptages encore non réconciliés ; montant détaillé suspendu."),
      !bucketsComplete||!dailyMatched||unknownKwh>0.00001);
    add("mdi:clock-outline","Finances · prix Tempo aujourd'hui",
      validRates?"HC "+this.tariffDisplay(todayRates.hc)+" · HP "+this.tariffDisplay(todayRates.hp):
      "Tarifs indisponibles",
      "Tarifs TTC du jour lus depuis les capteurs. Le coût quotidien exact nécessite les kWh répartis par période HC/HP.",!validRates);
    // With AC-coupled Zendure, PV minus export is not direct self-consumption.
    // Avoid assigning a monetary saving without validated PV-origin kWh.
    const solarKwh=dailyValues["sensor.solvya_production_solaire_jour"];
    const injectKwh=dailyValues["sensor.solvya_injection_edf_jour"];
    const nonExport=solarKwh!==null&&injectKwh!==null&&solarKwh+.001>=injectKwh?
      solarKwh-injectKwh:null;
    const fmtEnergy=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    const fmtEuro=n=>n.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
    const todayDate=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris"}).format(new Date());
    const dailySavings=todayDate.startsWith("2026-")?this.calculateSolarSavings2026(todayDate):null;
    const monthSavings=this.aggregateSolarSavings2026(todayDate.slice(0,7));
    const yearSavings=this.aggregateSolarSavings2026("2026-");
    const savingsSourceNode=this.shadowRoot.getElementById("sv-savings-source");
    if(savingsSourceNode)savingsSourceNode.textContent=this.solarSavingsMessage+
      " Flux directs et batterie solaire distincts, sans double comptage.";
    const verifiedEmpty=yearSavings.days===0;
    const verifiedGroup=this.shadowRoot.getElementById("sv-solar-verified")?.querySelector('[data-insights-group="solar-verified"]');
    if(verifiedGroup)verifiedGroup.hidden=verifiedEmpty;
    const verifiedLabel=this.shadowRoot.getElementById("sv-verified-summary");
    if(verifiedLabel)verifiedLabel.textContent=verifiedEmpty?
      "· en attente de mesures confirmées":"· "+yearSavings.days+" jour(s) validé(s)";
    if(savingsSourceNode&&verifiedEmpty)savingsSourceNode.textContent=
      "Aucun gain confirmé à ce jour. La provenance solaire des kWh restitués par Zendure reste à établir. "+
      "Le suivi Deye et EDF fonctionne, mais il ne permet pas de déduire une économie certaine.";
    add("mdi:solar-power","Économies · solaire produit suivi",
      solarKwh===null?"Indisponible":fmtEnergy(solarKwh),
      "Compteur Shelly solaire du jour ; couverture totale des panneaux à confirmer. Ce n'est pas un gain financier.",
      solarKwh===null);
    add("mdi:transmission-tower-export","Économies · injection mesurée",
      injectKwh===null?"Indisponible":fmtEnergy(injectKwh),
      "Export réseau ; sa rémunération éventuelle nécessite un contrat d'achat confirmé.",
      injectKwh===null);
    add("mdi:solar-power-variant","Économies · non injecté (indicateur)",
      nonExport===null?"Non calculable":fmtEnergy(nonExport),
      nonExport===null?"Couverture solaire incomplète ou injection supérieure à la production suivie.":
      "Production suivie − injection. Avec Zendure AC, ce n'est pas une mesure de solaire consommé directement ni un gain en euros.",
      true);
    this.renderSolarBalanceBars(solarKwh,injectKwh,nonExport);
    add("mdi:battery-charging","Stockage solaire · puissance de charge",
      charging.charge===null?"Non mesurée":Math.round(charging.charge).toLocaleString("fr-FR")+" W",
      "Puissance instantanée mesurée par les contrôleurs Zendure ; une partie peut provenir d'EDF. "+
      charging.chargeAvailable+"/"+charging.devices.length+" contrôleurs disponibles.",charging.charge===null);
    add("mdi:battery-arrow-down","Stockage solaire · puissance de décharge",
      charging.discharge===null?"Non mesurée":Math.round(charging.discharge).toLocaleString("fr-FR")+" W",
      "Puissance instantanée de décharge Zendure, non une énergie en kWh ni un gain en euros. "+
      charging.dischargeAvailable+"/"+charging.devices.length+" contrôleurs disponibles.",charging.discharge===null);
    add("mdi:home-lightning-bolt","Stockage solaire · sortie vers la maison",
      this.fmt(charging.home,"W"),"Sortie des cinq contrôleurs, solaire éventuel compris. Non additionnée à la décharge.",charging.home===null);
    add("mdi:help-circle-outline","Stockage solaire · origine de l'énergie",
      "Non déterminée",
      "Les mesures ne séparent pas de façon vérifiée les kWh Zendure issus du solaire de ceux achetés à EDF. "+
      "Économies de stockage non calculées sans historique validé.",true);
    // These are illustrative gross generation valuations, not savings:
    // no historical export, solar direct load or grid-charged Zendure
    // attribution is available from the Deye file alone.
    const refRate=0.1654;
    const solarPotentialMonth=this.solarPotential2026(todayDate.slice(0,7));
    const solarPotentialYear=this.solarPotential2026(null);
    this.renderSolarPotentialChart2026();
    const refNote="Hypothèse conventionnelle : 1 kWh produit = 0,1654 € (référence Bleu HP), sans affirmer qu'il évite un achat EDF. Ne tient compte ni de l'injection ni de l'origine de l'énergie Zendure.";
    add("mdi:cash-plus","Valorisation · indicateur jour",
      nonExport===null?"Non calculable":"≈ "+fmtEuro(nonExport*refRate),
      nonExport===null?
        "Production solaire suivie et injection non réconciliables. Aucun euro indicatif.":
        fmtEnergy(nonExport)+" (production suivie − injection réseau) × 0,1654 €/kWh. Indicateur fragile avec batteries AC et couverture PV incomplète ; CE N'EST PAS un gain mesuré. "+
        refNote,true);
    add("mdi:calendar-month-outline","Valorisation · production du mois",
      solarPotentialMonth.coveredMonths?"≈ "+fmtEuro(solarPotentialMonth.eur):"Historique Deye absent",
      solarPotentialMonth.coveredMonths?
        fmtEnergy(solarPotentialMonth.kwh)+" de production Deye documentée en "+todayDate.slice(0,7)+
        (solarPotentialMonth.days?" · "+solarPotentialMonth.days+" jour(s) d'export quotidien seulement":" · export mensuel Deye")+
        ". "+refNote:
        "Aucune production Deye historisée pour ce mois ; pas de montant extrapolé.",true);
    add("mdi:calendar-check-outline","Valorisation · production 2026",
      solarPotentialYear.coveredMonths?"≈ "+fmtEuro(solarPotentialYear.eur):"Historique Deye absent",
      solarPotentialYear.coveredMonths?
        fmtEnergy(solarPotentialYear.kwh)+" de production Deye documentée sur "+
        solarPotentialYear.coveredMonths+"/12 mois (incomplets possibles). "+
        "Ne pas ajouter SolarMan aux mêmes kWh Deye. "+refNote:
        "Aucune production Deye mensuelle ou quotidienne importée ; pas de total fictif.",true);
    add("mdi:piggy-bank-outline","Économies · aujourd'hui",
      dailySavings?fmtEuro(dailySavings.totalEuro):"Origine énergie à confirmer",
      dailySavings?
      "Solaire direct "+fmtEnergy(dailySavings.directKwh)+" ("+fmtEuro(dailySavings.directEuro)+
      ") · batteries alimentées au solaire "+fmtEnergy(dailySavings.batteryKwh)+
      " ("+fmtEuro(dailySavings.batteryEuro)+"). Source : "+dailySavings.source+
      ". Hors abonnement ; source non contrôlée automatiquement par Linky.":
      "Pas de flux direct et batteries solaire certifiés par période Tempo. Aucun gain calculé à partir du seul solaire produit.",
      !dailySavings);
    add("mdi:calendar-month-outline","Économies · ce mois",
      monthSavings.days?fmtEuro(monthSavings.totalEuro):"Aucun gain validé",
      monthSavings.days?
      monthSavings.days+" jour(s) de mesures ; direct "+fmtEuro(monthSavings.directEuro)+
      " · batteries "+fmtEuro(monthSavings.batteryEuro)+
      " · total "+fmtEnergy(monthSavings.totalKwh)+". Jours sans mesure exclus.":
      "Aucune journée de flux validée pour ce mois ; pas d'estimation inventée.",monthSavings.days===0);
    add("mdi:calendar-check-outline","Économies · cette année",
      yearSavings.days?fmtEuro(yearSavings.totalEuro):"Aucun gain validé",
      yearSavings.days?
      yearSavings.days+" jour(s) documenté(s) en 2026 ; direct "+fmtEuro(yearSavings.directEuro)+
      " · batteries "+fmtEuro(yearSavings.batteryEuro)+
      " · total "+fmtEnergy(yearSavings.totalKwh)+". Année partielle si historique incomplet.":
      "Historique solaire direct et décharge d'origine solaire non disponible : gain annuel non chiffré.",yearSavings.days===0);
    add("mdi:solar-power","Finances · injection valorisable",
      injectKwh===null?"Indisponible":
        injectKwh.toLocaleString("fr-FR",{minimumFractionDigits:3,maximumFractionDigits:3})+" kWh",
      "Volume injecté mesuré, pas un gain en euros. Un contrat de vente et son tarif de rachat confirmé seraient nécessaires pour calculer sa rémunération.",injectKwh===null);
    const warnings=[];
    if(Object.values(dailyValues).some(v=>v===null))
      warnings.push("Au moins un compteur journalier Solvya est indisponible");
    if(t.hc===null)warnings.push("Heures creuses Tempo non détectées");
    if(!t.color)warnings.push("Couleur Tempo absente");
    // A controller SOC can drop out even when every individual battery reports
    // valid SOC. Keep that in the diagnostic card, not a blocking warning.
    if(!completeSoc&&coverage.covered<coverage.total){
      const absent=coverage.details.filter(d=>!d.valid).map(d=>d.name).join(", ");
      warnings.push("Mesure SOC contrôleur absente : "+absent);
    }
    if(!energy.groups&&!individualSoc.complete)warnings.push("SOC individuels disponibles : "+individualSoc.available+"/"+individualSoc.expected);
    if(!energy.complete)warnings.push("Capacité nominale partielle ("+energy.known+"/"+energy.expected+" batteries identifiées)");
    if(charging.chargeAvailable<charging.devices.length)warnings.push("Recharge partiellement mesurée");
    if(forecastKwh===null)warnings.push("Prévision solaire incomplète ("+forecast.available+"/"+forecast.expected+")");
    if(!tomorrow.valid)warnings.push("Couleur Tempo de demain non configurée");
    if(redTomorrow)warnings.push("Jour rouge demain : anticiper les usages");
    add("mdi:bell-check","Surveillance des données",
      warnings.length?warnings.length+" point(s) à vérifier":"Mesures principales disponibles",
      warnings.length?warnings.join(" · "):
      "Indicateurs présents. Ce panneau n'envoie aucune notification.",warnings.length>0);
  }
  applianceWatts(switchId,configuredSensor){
    // Use an explicitly configured sensor, or an exact power suffix on the
    // same plug ID. Never guess based only on "washing" or "dryer" names.
    const stem=switchId?.startsWith("switch.")?switchId.slice(7):"";
    const candidates=[configuredSensor,
      ...["_power","_puissance","_active_power","_puissance_active",
          "_current_power","_consommation_electrique"].map(suffix=>"sensor."+stem+suffix)
    ].filter(Boolean);
    for(const id of [...new Set(candidates)]){
      const entity=this._hass?.states?.[id];
      const unit=entity?.attributes?.unit_of_measurement;
      const raw=entity?.state;
      if(!entity||["unknown","unavailable",""].includes(raw))continue;
      const value=Number(raw);
      if(!Number.isFinite(value)||!["W","kW"].includes(unit))continue;
      return {id,watts:value*(unit==="kW"?1000:1)};
    }
    return null;
  }

  applianceSources(){
    const specs=[
      {label:"Lave-linge",key:"laundry_plug",powerKey:"laundry_power",icon:"mdi:washing-machine",
        fallback:"switch.maison_villers_shellyplusplugs_a0a3b3e83f3c",
        powerFallback:"sensor.maison_villers_shellyplusplugs_a0a3b3e83f3c_puissance",
        energyFallback:"sensor.maison_villers_shellyplusplugs_a0a3b3e83f3c_energie",
        dailyFallback:"sensor.solvya_lave_linge_energie_jour",color:"#38bdf8"},
      {label:"Sèche-linge",key:"dryer_plug",powerKey:"dryer_power",icon:"mdi:tumble-dryer",
        fallback:"switch.maison_villers_shellyplusplugs_d48afc589048",
        powerFallback:"sensor.maison_villers_shellyplusplugs_d48afc589048_puissance",
        energyFallback:"sensor.maison_villers_shellyplusplugs_d48afc589048_energie",
        dailyFallback:"sensor.solvya_seche_linge_energie_jour",
         runtimeSensor:"sensor.shellyplusplugs_d48afc589048_temps_de_fonctionnement",color:"#fbbf24"},
      {label:"Machine à café",key:"coffee_plug",powerKey:"coffee_power",icon:"mdi:coffee-maker",
        fallback:"switch.maison_villers_prise_machine_cafe",
        powerFallback:"sensor.maison_villers_prise_machine_cafe_puissance",
        energyFallback:"sensor.maison_villers_prise_machine_cafe_energie",
        dailyFallback:"sensor.solvya_cafe_energie_jour",color:"#34d399"}
    ];
    return specs.map(d=>{
      let switchId=this.cfg?.[d.key]||d.fallback;
      if(d.key==="dryer_plug"&&switchId==="switch.lampe_bureau_prise_1")switchId=d.fallback;
      if(d.key==="laundry_plug"&&switchId==="switch.machine_a_laver_prise_1")switchId=d.fallback;
      const selectedPower=this.cfg?.[d.powerKey];
      const power=this.applianceWatts(switchId,selectedPower||d.powerFallback);
      // A stale configured sensor must not hide a confirmed Shelly power sensor.
      const watts=power||this.applianceWatts(switchId,d.powerFallback);
      const dailyId=this.cfg?.[d.key.replace("_plug","_energy_today")]||d.dailyFallback;
      const dailyEntity=(dailyId?this.metricFromEntity(dailyId,["kWh","Wh"]):null)||
        (d.dailyFallback?this.metricFromEntity(d.dailyFallback,["kWh","Wh"]):null);
      const indexCandidates=[
        this.cfg?.[d.key.replace("_plug","_energy_total")],d.energyFallback,
        "sensor."+switchId.replace(/^switch\./,"")+"_energie",
        "sensor."+switchId.replace(/^switch\./,"")+"_energy"
      ].filter(Boolean);
      let index=null;
      for(const id of indexCandidates){index=this.metricFromEntity(id,["kWh","Wh"]);if(index)break;}
      return {...d,switchId,watts,dailyEntity,index};
    });
  }
  async loadApplianceHistory(force=false){
    if(!this._hass?.callApi||this.applianceHistoryBusy)return;
    if(this.applianceHistory&&!force){this.drawApplianceHistory();return;}
    const specs=this.applianceSources().filter(x=>x.watts?.id);
    this.applianceHistoryBusy=true;
    this.applianceHistoryMessage="Chargement des courbes depuis l'historique Home Assistant…";
    this.drawApplianceHistory();
    try{
      if(!specs.length)throw Error("Aucun capteur de puissance W/kW accessible");
      // 48 h permits finding a completed cycle which began yesterday,
      // but prices are calculated only for today's confirmed Tempo color.
      const end=new Date(),start=new Date(end.getTime()-48*3600*1000);
      const ids=[...new Set(specs.flatMap(x=>[x.watts.id,x.index?.id]).filter(Boolean))];
      const data=await this._hass.callApi("GET",
        "history/period/"+encodeURIComponent(start.toISOString())+
        "?filter_entity_id="+encodeURIComponent(ids.join(","))+
        "&end_time="+encodeURIComponent(end.toISOString())+
        "&minimal_response=0&no_attributes=1&significant_changes_only=0");
      this.applianceHistory=specs.map(x=>{
        const entries=this.extractHistoryEntries(data,x.watts.id);
        const unit=this._hass.states[x.watts.id]?.attributes?.unit_of_measurement;
        const points=entries.map(e=>{
          const raw=e.state??e.s;
          const time=e.last_changed??e.last_updated??e.lc??e.lu;
          const t=typeof time==="number"?(time>1e11?time:time*1000):Date.parse(time);
          const y=Number(raw)*(unit==="kW"?1000:1);
          return {t,y};
        }).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.t>=start.getTime()&&p.t<=end.getTime())
          .sort((a,b)=>a.t-b.t);
        return {...x,points};
      });
      this.applianceCycles={};
      for(const device of this.applianceHistory.filter(x=>x.key==="laundry_plug"||x.key==="dryer_plug")){
        const unit=device.index?.unit;
        const entries=device.index?.id?this.extractHistoryEntries(data,device.index.id):[];
        const indexPoints=entries.map(e=>{
          const raw=e.state??e.s,time=e.last_changed??e.last_updated??e.lc??e.lu;
          const t=typeof time==="number"?(time>1e11?time:time*1000):Date.parse(time);
          const n=Number(raw);
          return {t,y:n*(unit==="Wh"?0.001:1)};
        }).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.y>=0)
          .sort((a,b)=>a.t-b.t);
        this.applianceCycles[device.key]=this.applianceLastCycle(device.points,indexPoints);
      }
      const n=this.applianceHistory.reduce((total,x)=>total+x.points.length,0);
      this.applianceCycleMessage=n?
        "Dernier cycle détecté sur 48 h · coût électrique théorique aux tarifs Tempo, sans déduction de l'autoconsommation solaire.":
        "Aucun historique de cycle exploitable · vérifier Recorder et les index énergie Shelly.";
      this.applianceHistoryMessage=n?
        "Mesures enregistrées sur 24 heures · pas de données fictives. Les courbes suivent les puissances (W), pas les kWh.":
        "Aucun historique de puissance trouvé sur cette période. Vérifier Recorder et les capteurs.";
    }catch(error){
      this.applianceHistory=null;
      this.applianceCycles={};
      this.applianceCycleMessage="Coût des cycles indisponible : "+(error?.message||"erreur inconnue");
      this.applianceHistoryMessage="Historique indisponible : "+(error?.message||"erreur inconnue");
    }finally{
      this.applianceHistoryBusy=false;this.drawApplianceHistory();this.renderAppliances();
    }
  }
  // This is a read-only, on-demand report. The API history depends on the
  // user's Recorder retention; missing data is never imputed or cached as 0.
  async loadApplianceMonth(force=false){
    if(this.applianceMonthBusy||!this._hass?.callApi)return;
    const month=this.applianceMonth;
    if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||month<"2026-01"||
      month>this.parisToday().slice(0,7)){
      this.applianceMonthMessage="Sélectionner un mois valide entre janvier 2026 et aujourd'hui.";
      this.renderApplianceMonth();return;
    }
    if(this.applianceMonthLoaded===month&&!force){this.renderApplianceMonth();return;}
    this.applianceMonthBusy=true;
    this.applianceMonthMessage="Chargement des relevés Home Assistant du mois sélectionné…";
    this.renderApplianceMonth();
    const [year,num]=month.split("-").map(Number);
    const monthStart=Date.UTC(year,num-1,1);
    const monthEnd=Date.UTC(year,num,1);
    // Include 2 days before the month to find cycles spanning the boundary.
    // 3h after month boundary accommodates Europe/Paris DST offsets.
    const fetchStart=monthStart-2*86400000;
    const fetchEnd=Math.min(Date.now(),monthEnd+3*3600000);
    const specs=this.applianceSources().filter(x=>
      (x.key==="laundry_plug"||x.key==="dryer_plug")&&x.watts?.id);
    const colorId=this.tempoStatus().colorId;
    const ids=[...new Set([...specs.flatMap(x=>[x.watts.id,x.index?.id]),colorId].filter(Boolean))];
    try{
      if(!specs.length)throw Error("Puissance Shelly du lave-linge et du sèche-linge indisponible");
      if(fetchEnd<=fetchStart)throw Error("Période future : pas de relevés enregistrés");
      const entries=new Map(ids.map(id=>[id,[]]));
      // Chunk the query to avoid a single very large recorder response.
      for(let start=fetchStart;start<fetchEnd;start+=5*86400000){
        const end=Math.min(fetchEnd,start+5*86400000);
        const data=await this._hass.callApi("GET",
          "history/period/"+encodeURIComponent(new Date(start).toISOString())+
          "?filter_entity_id="+encodeURIComponent(ids.join(","))+
          "&end_time="+encodeURIComponent(new Date(end).toISOString())+
          "&minimal_response=0&no_attributes=1&significant_changes_only=0");
        for(const id of ids)entries.get(id).push(...this.extractHistoryEntries(data,id));
      }
      const parseTime=e=>{
        const raw=e.last_changed??e.last_updated??e.lc??e.lu;
        return typeof raw==="number"?(raw>1e11?raw:raw*1000):Date.parse(raw);
      };
      const getNumeric=(id,unit)=>{
        if(!id)return [];
        return (entries.get(id)||[]).map(e=>{
          const t=parseTime(e),raw=e.state??e.s;
          if(raw===""||raw===null||raw===undefined||["unknown","unavailable"].includes(raw))
            return {t,y:NaN};
          const value=Number(raw);
          return {t,y:value*(unit==="Wh"?0.001:unit==="kW"?1000:1)};
        }).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.y>=0)
          .sort((a,b)=>a.t-b.t).filter((p,i,arr)=>!i||p.t!==arr[i-1].t);
      };
      const colors=(entries.get(colorId)||[]).map(e=>
        ({t:parseTime(e),value:String(e.state??e.s??"")}))
        .filter(p=>Number.isFinite(p.t)).sort((a,b)=>a.t-b.t);
      const timezoneDate=t=>new Intl.DateTimeFormat("sv-SE",
        {timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(t));
      const records=[];
      for(const spec of specs){
        const unit=spec.watts&&this._hass.states[spec.watts.id]?.attributes?.unit_of_measurement;
        const power=getNumeric(spec.watts.id,unit);
        const index=getNumeric(spec.index?.id,spec.index?.unit);
        const cycles=this.applianceDetectedCycles(power,index,fetchStart,fetchEnd);
        for(const cycle of cycles){
          if(timezoneDate(cycle.end).slice(0,7)!==month)continue;
          records.push({...cycle,key:spec.key,label:spec.label,
            tempo:this.applianceMonthlyTempo(cycle,colors)});
        }
      }
      this.applianceMonthRecords=records.sort((a,b)=>b.end-a.end);
      this.applianceMonthLoaded=month;
      this.applianceMonthMessage=records.length+
        " cycle(s) détecté(s) sur les données Recorder disponibles. "+
        "Les programmes terminés sans traces exploitables peuvent manquer."+
        (colorId?" Couleur Tempo passée vérifiée seulement lorsqu'un relevé daté est disponible.":
          " Aucun capteur Tempo historique repéré : coûts passés non chiffrés.");
    }catch(error){
      this.applianceMonthRecords=[];
      this.applianceMonthLoaded=null;
      this.applianceMonthMessage="Historique mensuel indisponible : "+(error?.message||"erreur");
    }finally{
      this.applianceMonthBusy=false;
      this.renderApplianceMonth();
      this.renderAppliances();
      // The user may have picked a different month during the previous fetch.
      if(this.applianceMonth!==month)this.loadApplianceMonth(true);
    }
  }
  applianceMonthlyTempo(cycle,colorEvents){
    if(!Number.isFinite(cycle?.kwh)||cycle.kwh<=0)
      return {reason:cycle?.reason||"Énergie du cycle indisponible"};
    const date=ms=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris",
      year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ms));
    const day=date(cycle.start);
    if(date(cycle.end)!==day)
      return {reason:"Cycle sur deux jours : coût non calculé sans ventilation Tempo"};
    const normalize=raw=>{
      const v=String(raw||"").toLowerCase();
      return v.includes("bleu")?"Bleu":v.includes("blanc")?"Blanc":
        v.includes("rouge")?"Rouge":null;
    };
    let color=null;
    const previous=[...colorEvents].reverse().find(e=>e.t<=cycle.start&&date(e.t)===day);
    if(previous)color=normalize(previous.value);
    if(day===this.parisToday()){
      // Today's actual Home Assistant state is authoritative for the day.
      color=normalize(this.tempoStatus().color)||color;
    }
    if(!color)return {reason:"Couleur Tempo de cette journée non confirmée dans Recorder"};
    const rateData=this.tempoHistoricRates(day);
    if(!rateData)return {reason:"Grille tarifaire historique indisponible"};
    const slot={Bleu:0,Blanc:2,Rouge:4}[color];
    const hc=rateData.prices[slot],hp=rateData.prices[slot+1];
    if(!Number.isFinite(hc)||!Number.isFinite(hp))
      return {reason:"Tarifs Tempo incomplets"};
    const hour=ms=>{
      const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",
        hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms));
      return Number(p.find(x=>x.type==="hour")?.value);
    };
    const isHC=ms=>{const h=hour(ms);return h<6||h>=22;};
    const buckets=new Set();
    for(let t=cycle.start;t<cycle.end;t+=5*60000)buckets.add(isHC(t)?"HC":"HP");
    buckets.add(isHC(cycle.end-1)?"HC":"HP");
    const lo=cycle.kwh*(buckets.size===1&&buckets.has("HC")?hc:
      buckets.size===1?hp:Math.min(hc,hp));
    const hi=cycle.kwh*(buckets.size===1&&buckets.has("HC")?hc:
      buckets.size===1?hp:Math.max(hc,hp));
    return {low:lo,high:hi,color,period:buckets.size===1?[...buckets][0]:"HC/HP",
      uncertain:buckets.size!==1,rateSource:rateData.effective};
  }
  renderApplianceMonth(){
    const root=this.shadowRoot;if(!root)return;
    const status=root.getElementById("sv-cycle-month-status");
    const totals=root.getElementById("sv-cycle-month-totals");
    const list=root.getElementById("sv-cycle-month-list");
    const bars=root.getElementById("sv-cycle-cost-bars");
    const coverage=root.getElementById("sv-cycle-cost-coverage");
    const monthPicker=root.getElementById("sv-cycle-month");
    if(monthPicker&&monthPicker.value!==this.applianceMonth)
      monthPicker.value=this.applianceMonth;
    if(status)status.textContent=this.applianceMonthMessage;
    if(!totals||!list)return;
    totals.replaceChildren();list.replaceChildren();
    if(bars)bars.replaceChildren();
    if(coverage)coverage.textContent="";
    const records=this.applianceMonthLoaded===this.applianceMonth?
      this.applianceMonthRecords:[];
    const money=n=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
    const kwh=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh";
    const comparison=[];
    const overview=root.getElementById("sv-appliance-overview");
    const pricedRecords=records.filter(c=>Number.isFinite(c.tempo?.low));
    const energyRecords=records.filter(c=>Number.isFinite(c.kwh));
    const overviewEnergy=energyRecords.reduce((sum,c)=>sum+c.kwh,0);
    const overviewLow=pricedRecords.reduce((sum,c)=>sum+c.tempo.low,0);
    const overviewHigh=pricedRecords.reduce((sum,c)=>sum+c.tempo.high,0);
    const estimatedRecords=energyRecords.filter(c=>c.estimate);
    const measuredRecords=energyRecords.filter(c=>!c.estimate);
    if(overview){
      const price=pricedRecords.length?
        (Math.abs(overviewHigh-overviewLow)<.005?money(overviewLow):money(overviewLow)+" – "+money(overviewHigh)):"—";
      overview.replaceChildren();
      const metrics=[
        {label:"Cycles détectés",value:String(records.length),detail:"Lavage et séchage"},
        {label:"Consommation",value:energyRecords.length?kwh(overviewEnergy):"—",
          detail:measuredRecords.length+" mesuré(s) · "+estimatedRecords.length+" estimé(s) · "+(records.length-energyRecords.length)+" sans énergie"},
        {label:"Coût EDF Tempo",value:price,
          detail:pricedRecords.length+"/"+records.length+" cycles chiffrés · coût théorique partiel, hors solaire et abonnement"}
      ];
      for(const metric of metrics){
        const item=document.createElement("div");item.className="sv-appliance-kpi";
        const label=document.createElement("span");label.textContent=metric.label;
        const value=document.createElement("strong");value.textContent=metric.value;
        const detail=document.createElement("small");detail.textContent=metric.detail;
        item.append(label,value,detail);overview.append(item);
      }
    }
    for(const device of [{key:"laundry_plug",name:"Lave-linge"},
                         {key:"dryer_plug",name:"Sèche-linge"}]){
      const chosen=records.filter(c=>c.key===device.key);
      const energy=chosen.filter(c=>Number.isFinite(c.kwh));
      const priced=energy.filter(c=>Number.isFinite(c.tempo?.low));
      const low=priced.reduce((t,c)=>t+c.tempo.low,0);
      const high=priced.reduce((t,c)=>t+c.tempo.high,0);
      const total=energy.reduce((t,c)=>t+c.kwh,0);
      const card=document.createElement("article");card.className="sv-cycle-month-total";
      const head=document.createElement("strong");head.textContent=device.name+
        " · "+chosen.length+" cycle(s) détecté(s)";
      const amount=document.createElement("b");
      amount.textContent=priced.length?
        (Math.abs(high-low)<.005?money(low):money(low)+" – "+money(high)):"—";
      const note=document.createElement("small");
      note.textContent=(energy.length?kwh(total):"kWh indisponibles")+
        " sur "+energy.length+"/"+chosen.length+" cycle(s) avec énergie · "+
        priced.length+"/"+chosen.length+" cycle(s) chiffré(s) · "+
        "total de prix partiel, hors solaire et abonnement.";
      card.append(head,amount,note);totals.append(card);
      comparison.push({key:device.key,name:device.name,count:chosen.length,
        priced:priced.length,low,high});
    }
    if(bars){
      const maximum=Math.max(.001,...comparison.map(x=>x.high));
      for(const row of comparison){
        const line=document.createElement("div");line.className="sv-cycle-cost-bar-row";
        const head=document.createElement("div");head.className="sv-cycle-cost-bar-head";
        const name=document.createElement("strong");name.textContent=row.name;
        const price=document.createElement("span");
        price.textContent=row.priced?
          (Math.abs(row.high-row.low)<.005?money(row.low):
            money(row.low)+" à "+money(row.high)):"Coût non disponible";
        head.append(name,price);
        const track=document.createElement("div");track.className="sv-cycle-cost-bar-track";
        const fill=document.createElement("div");
        fill.className="sv-cycle-cost-bar-fill "+(row.key==="dryer_plug"?"dryer":"washer");
        // Do not display a 0€ bar when no cycles were priced.
        fill.style.width=row.priced?Math.max(1,row.high/maximum*100).toFixed(1)+"%":"0%";
        track.append(fill);line.append(head,track);bars.append(line);
      }
    }
    if(coverage){
      const priced=comparison.reduce((n,x)=>n+x.priced,0);
      const counted=comparison.reduce((n,x)=>n+x.count,0);
      coverage.textContent=priced+"/"+counted+
        " cycles tarifés · barres calculées uniquement sur les montants disponibles. "+
        "Les cycles sans coût ne sont ni gratuits ni inclus dans les barres.";
    }
    if(!records.length){
      const empty=document.createElement("p");empty.className="sv-cycle-month-status";
      empty.textContent=this.applianceMonthBusy?"Analyse en cours…":
        "Aucun cycle identifiable dans les historiques disponibles pour ce mois.";
      list.append(empty);return;
    }
    for(const cycle of records){
      const line=document.createElement("article");line.className="sv-cycle-month-row";
      if(cycle.key==="dryer_plug")line.dataset.machine="dryer";
      const name=document.createElement("strong");name.textContent=cycle.label;
      const date=document.createElement("small");
      const display=new Date(cycle.start).toLocaleString("fr-FR",{
        timeZone:"Europe/Paris",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
      const duration=Math.round((cycle.end-cycle.start)/60000);
      date.textContent=display+" · "+duration+" min";
      const energy=document.createElement("small");
      energy.textContent=Number.isFinite(cycle.kwh)?
        (cycle.estimate?"≈ ":"")+kwh(cycle.kwh):"Énergie inconnue";
      const price=document.createElement("span");price.className="sv-cycle-month-price";
      price.textContent=Number.isFinite(cycle.tempo?.low)?
        (Math.abs(cycle.tempo.high-cycle.tempo.low)<.005?
          "≈ "+money(cycle.tempo.low):
          money(cycle.tempo.low)+" – "+money(cycle.tempo.high)):"—";
      line.title=(cycle.method||cycle.reason||"Mesures partielles")+
        " · "+(cycle.tempo?.reason||cycle.tempo?.color+" "+cycle.tempo?.period+
        " · tarifs "+cycle.tempo?.rateSource);
      if(Number.isFinite(cycle.kwh)){
        const quality=document.createElement("span");
        quality.className="sv-appliance-quality "+(cycle.estimate?"estimated":"measured");
        quality.textContent=cycle.estimate?"Estimée":"Mesurée";
        energy.append(document.createTextNode(" "),quality);
      }
      line.append(name,date,energy,price);list.append(line);
    }
  }
  drawApplianceHistory(){
    const root=this.shadowRoot,svg=root?.getElementById("appliance-chart");
    if(!svg)return;
    const message=root.getElementById("appliance-chart-status");
    if(message)message.textContent=this.applianceHistoryMessage;
    const legend=root.getElementById("appliance-chart-legend");
    if(legend)legend.replaceChildren();
    svg.replaceChildren();
    const NS="http://www.w3.org/2000/svg";
    const draw=(kind,attrs,text)=>{
      const el=document.createElementNS(NS,kind);
      for(const [key,val] of Object.entries(attrs))el.setAttribute(key,String(val));
      if(text!==undefined)el.textContent=text;
      svg.append(el);return el;
    };
    const series=(this.applianceHistory||[]).filter(x=>x.points.length);
    const L=58,R=15,T=23,B=37,W=760,H=240;
    const end=Date.now(),start=end-24*3600*1000;
    const all=series.flatMap(x=>x.points);
    const peak=Math.max(50,...all.map(x=>Math.max(0,x.y)));
    const min=Math.min(0,...all.map(x=>x.y));
    const max=Math.max(peak,1);
    const yFor=value=>T+(max-value)/Math.max(1,max-min)*(H-T-B);
    const xFor=time=>L+(time-start)/Math.max(1,end-start)*(W-L-R);
    for(let i=0;i<5;i++){
      const v=min+(max-min)*i/4,y=yFor(v);
      draw("line",{x1:L,x2:W-R,y1:y,y2:y,stroke:"#a3b8c2",opacity:".17"});
      draw("text",{x:5,y:y+4,fill:"#9eb5bf","font-size":11},
        Math.abs(v)>=1000?(v/1000).toFixed(1)+" kW":Math.round(v)+" W");
      const time=start+(end-start)*i/4;
      const label=new Date(time).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
      draw("text",{x:L+i*(W-L-R)/4,y:H-10,fill:"#9eb5bf","font-size":11,"text-anchor":"middle"},label);
    }
    for(const d of series){
      const samples=this.graphPoints(d.points,start,end);
      if(samples.length>=2){
        draw("polyline",{points:samples.map(p=>xFor(p.t).toFixed(1)+","+yFor(p.y).toFixed(1)).join(" "),
          class:"appliance-trace",stroke:d.color});
      }else if(samples.length===1){
        draw("circle",{cx:xFor(samples[0].t),cy:yFor(samples[0].y),r:3,fill:d.color});
      }
      if(legend){const label=document.createElement("span"),dot=document.createElement("i");
        dot.style.background=d.color;label.append(dot,document.createTextNode(d.label));legend.append(label);}
    }
    if(!series.length)draw("text",{x:W/2,y:H/2,fill:"#9eb5bf","font-size":15,"text-anchor":"middle"},
      this.applianceHistoryBusy?"Chargement…":"Aucune courbe disponible");
    this.drawIndividualApplianceCharts();
  }
  drawIndividualApplianceCharts(){
    const host=this.shadowRoot?.getElementById("appliance-individual-grid");
    if(!host)return;
    host.replaceChildren();
    const NS="http://www.w3.org/2000/svg";
    const end=Date.now(),start=end-24*3600*1000;
    const series=this.applianceHistory||[];
    const values=this.applianceSources();
    for(const device of values){
      const recorded=series.find(x=>x.key===device.key);
      const points=(recorded?.points||[]).filter(p=>
        Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.t>=start&&p.t<=end);
      const peak=points.length?Math.max(0,...points.map(p=>p.y)):0;
      const fullScale=Math.max(2,peak*1.08);
      const card=document.createElement("article");
      card.className="appliance-mini-card";
      const head=document.createElement("div");head.className="appliance-mini-head";
      const name=document.createElement("strong");name.textContent=device.label;
      name.style.color=device.color;
      const max=document.createElement("span");
      max.textContent=points.length?"Pic 24 h : "+(peak>=1000?
        (peak/1000).toLocaleString("fr-FR",{maximumFractionDigits:2})+" kW":
        peak.toLocaleString("fr-FR",{maximumFractionDigits:1})+" W"):"Aucune mesure";
      head.append(name,max);card.append(head);
      const svg=document.createElementNS(NS,"svg");
      svg.setAttribute("class","appliance-mini-chart");
      svg.setAttribute("viewBox","0 0 400 150");
      svg.setAttribute("role","img");
      svg.setAttribute("aria-label","Puissance sur 24 heures : "+device.label);
      const add=(tag,attrs,text)=>{
        const node=document.createElementNS(NS,tag);
        for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
        if(text!==undefined)node.textContent=text;
        svg.append(node);return node;
      };
      const L=44,R=10,T=13,B=25,W=400,H=150;
      const fx=t=>L+(t-start)/(end-start)*(W-L-R);
      const fy=y=>T+(fullScale-Math.max(0,y))/fullScale*(H-T-B);
      for(let j=0;j<=2;j++){
        const level=fullScale*j/2,y=fy(level);
        add("line",{x1:L,x2:W-R,y1:y,y2:y,stroke:"#a3b8c2",opacity:".17"});
        add("text",{x:3,y:y+4,fill:"#9eb5bf","font-size":10},
          level>=1000?(level/1000).toFixed(1)+" kW":Math.round(level)+" W");
      }
      for(let j=0;j<=2;j++){
        const x=L+(W-L-R)*j/2;
        const time=new Date(start+(end-start)*j/2);
        add("text",{x,y:H-7,fill:"#9eb5bf","font-size":10,"text-anchor":"middle"},
          time.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}));
      }
      const samples=points.length?this.graphPoints(points,start,end):[];
      if(samples.length>=2){
        // Step segments preserve appliance on/off cycles without faking intermediate readings.
        const poly=samples.map(p=>fx(p.t).toFixed(1)+","+fy(p.y).toFixed(1)).join(" ");
        add("polyline",{points:poly,fill:"none",stroke:device.color,
          "stroke-width":2.2,"stroke-linejoin":"round","stroke-linecap":"round"});
      }else if(samples.length===1){
        add("circle",{cx:fx(samples[0].t),cy:fy(samples[0].y),r:3,fill:device.color});
      }else add("text",{x:W/2,y:80,fill:"#b9c9cd","font-size":12,"text-anchor":"middle"},
        this.applianceHistoryBusy?"Chargement…":"Pas d'historique disponible");
      card.append(svg);
      const note=document.createElement("p");note.className="appliance-mini-foot";
      note.textContent="Échelle propre à cet appareil · dernières 24 h · puissance mesurée (W).";
      card.append(note);
      host.append(card);
    }
  }
  // A cycle requires a recorded low→high→low power pattern, a measured
  // cumulative energy delta, and a sufficiently close index reading on each
  // side. This reports an indicative cost, never an actual EDF invoice.
  applianceLastCycle(power,index){
    const limit=48*3600*1000,now=Date.now();
    const points=power.filter(p=>p.t>=now-limit&&p.t<=now&&p.y>=0)
      .sort((a,b)=>a.t-b.t);
    if(points.length<4)return {reason:"Historique de puissance insuffisant pour identifier un cycle"};
    let start=null,peak=0,idleStart=null,finished=[],seenLow=false;
    const finish=()=>{
      if(start!==null&&idleStart!==null&&idleStart-start>=15*60000&&peak>=120)
        finished.push({start,end:idleStart,peak});
      start=null;peak=0;idleStart=null;
    };
    for(const p of points){
      if(start===null){
        if(p.y<35){seenLow=true;continue;}
        // Require a known idle state before declaring the start of a cycle.
        if(seenLow){start=p.t;peak=p.y;idleStart=null;}
      }else if(p.y>=35){
        // Intermittent low-power phases are included in the same programme.
        peak=Math.max(peak,p.y);idleStart=null;
      }else if(idleStart===null){
        idleStart=p.t;
      }else if(p.t-idleStart>=12*60000){
        finish();seenLow=true;
      }
    }
    // Recorder may log only one transition to idle. Confirm that the current
    // plug reading remains below the threshold before accepting its end.
    const current=points.at(-1),lastObserved=power.at(-1);
    if(start!==null&&idleStart!==null&&now-idleStart>=12*60000&&
      current?.y<35&&lastObserved?.y<35&&now-current.t<2*3600*1000)finish();
    const cycle=finished.at(-1);
    if(!cycle)return {reason:"Aucun cycle terminé confirmé sur 48 h (pause ou cycle en cours possible)"};
    return this.applianceEnergyForDetectedCycle(cycle,points,index);
  }
  applianceEnergyForDetectedCycle(cycle,points,index){
    // Shelly can report its lifetime kWh less frequently than power.
    // Allow up to 90 min around boundaries only if the power trace proves
    // the plug remained idle outside the detected cycle.
    const nearestBefore=[...index].reverse().find(p=>p.t<=cycle.start&&cycle.start-p.t<=90*60000);
    const nearestAfter=index.find(p=>p.t>=cycle.end&&p.t-cycle.end<=90*60000);
    const idleOutside=(begin,end)=>{
      const observations=points.filter(p=>p.t>=begin&&p.t<=end);
      return observations.length>0&&observations.every(p=>p.y<35);
    };
    const before=nearestBefore&&(nearestBefore.t===cycle.start||
      idleOutside(nearestBefore.t,cycle.start-1))?nearestBefore:null;
    const after=nearestAfter&&(nearestAfter.t===cycle.end||
      idleOutside(cycle.end,nearestAfter.t))?nearestAfter:null;
    const delta=before&&after?after.y-before.y:null;
    if(delta!==null&&Number.isFinite(delta)&&delta>=0.08&&delta<=15){
      const extended=cycle.start-before.t>20*60000||after.t-cycle.end>20*60000;
      return {start:cycle.start,end:cycle.end,kwh:delta,peak:cycle.peak,
        estimate:extended,method:extended?"index Shelly encadrants (estimation élargie)":"index Shelly du cycle"};
    }
    // When the cumulative index has no safe boundary points, integrate only
    // a densely recorded power trace. This is an explicit approximation,
    // never a fabricated or billed energy value.
    const samples=points.filter(p=>p.t>=cycle.start&&p.t<=cycle.end);
    if(samples[0]?.t===cycle.start&&samples.length>=3){
      let wattMillis=0,covered=0,largestGap=0;
      for(let i=0;i<samples.length-1;i++){
        const duration=samples[i+1].t-samples[i].t;
        if(duration<=0)continue;
        largestGap=Math.max(largestGap,duration);
        if(duration<=15*60000){
          wattMillis+=Math.max(0,samples[i].y)*duration;
          covered+=duration;
        }
      }
      const span=cycle.end-cycle.start,ratio=covered/Math.max(1,span);
      const approx=wattMillis/3600000000;
      if(ratio>=0.85&&largestGap<=15*60000&&approx>=0.08&&approx<=15)
        return {start:cycle.start,end:cycle.end,kwh:approx,peak:cycle.peak,
          estimate:true,method:"intégration de la puissance (estimation)",coverage:ratio};
    }
    return {start:cycle.start,end:cycle.end,
      reason:"Index trop espacé et mesures de puissance insuffisantes pour estimer ce cycle"};
  }
  // Multi-cycle detector for Recorder historical data. An idle reading is
  // required BEFORE a start and a sustained idle interval AFTER a finish.
  applianceDetectedCycles(power,index,from,to){
    const points=power.filter(p=>p.t>=from&&p.t<=to&&Number.isFinite(p.y)&&p.y>=0)
      .sort((a,b)=>a.t-b.t);
    if(points.length<4)return [];
    let began=null,peak=0,idle=null,seenLow=false;
    const finished=[];
    const finish=()=>{
      if(began!==null&&idle!==null&&idle-began>=15*60000&&peak>=120){
        const c={start:began,end:idle,peak};
        finished.push(this.applianceEnergyForDetectedCycle(c,points,index));
      }
      began=null;idle=null;peak=0;
    };
    for(const point of points){
      if(began===null){
        if(point.y<35){seenLow=true;continue;}
        if(seenLow){began=point.t;peak=point.y;idle=null;}
      }else if(point.y>=35){
        peak=Math.max(peak,point.y);idle=null;
      }else if(idle===null){
        idle=point.t;
      }else if(point.t-idle>=12*60000){
        finish();seenLow=true;
      }
    }
    const last=points.at(-1);
    // In a completed historical month, do not claim a finish unless a
    // recorded idle point (rather than a browser clock) confirms it.
    if(began!==null&&idle!==null&&last?.y<35&&last.t-idle>=12*60000)
      finish();
    return finished.filter(c=>c.end>=from&&c.end<=to);
  }
  applianceCycleTempo(cycle){
    if(!cycle?.kwh)return null;
    const date=ms=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris"}).format(new Date(ms));
    const today=this.parisToday();
    if(date(cycle.start)!==today||date(cycle.end)!==today)
      return {reason:"Cycle antérieur ou à cheval sur minuit : tarif Tempo historique non garanti"};
    const raw=String(this.tempoStatus().color||"").toLowerCase();
    const color=raw.includes("bleu")?"Bleu":raw.includes("blanc")?"Blanc":raw.includes("rouge")?"Rouge":null;
    const prices=color?this.tempoTariffs(color):null;
    if(!prices||!Number.isFinite(prices.hc)||!Number.isFinite(prices.hp))
      return {reason:"Couleur ou tarifs Tempo du jour indisponibles"};
    const hour=ms=>{
      const parts=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",
        hourCycle:"h23"}).formatToParts(new Date(ms));
      return Number(parts.find(p=>p.type==="hour")?.value);
    };
    const hc=h=>h>=22||h<6;
    const startHc=hc(hour(cycle.start)),endHc=hc(hour(cycle.end-1));
    const samePeriod=startHc===endHc&&
      // Verify intermediate quarter-hours, too: long cycles can traverse
      // both 22 h and 06 h while starting and ending in the same tariff.
      Array.from({length:Math.ceil((cycle.end-cycle.start)/(15*60000))+1},
        (_,i)=>hc(hour(Math.min(cycle.end-1,cycle.start+i*15*60000))))
        .every(value=>value===startHc);
    const eur=n=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
    if(samePeriod){
      const rate=startHc?prices.hc:prices.hp;
      return {text:"≈ "+eur(cycle.kwh*rate),explain:color+" "+(startHc?"HC":"HP")+
        " · "+rate.toLocaleString("fr-FR",{maximumFractionDigits:4})+" €/kWh · estimation équivalente"};
    }
    const lo=cycle.kwh*Math.min(prices.hc,prices.hp),hi=cycle.kwh*Math.max(prices.hc,prices.hp);
    return {text:eur(lo)+" à "+eur(hi),explain:color+
      " · cycle passant potentiellement entre HC et HP · répartition kWh non disponible"};
  }
  // Match a recent cycle to a monthly recorder cycle with the same device
  // and start/end boundaries. This makes the top cards and month report use
  // the exact same historical Tempo computation when that history exists.
  applianceLatestDisplay(key){
    const live=this.applianceCycles?.[key];
    const records=this.applianceMonthLoaded===this.applianceMonth?
      this.applianceMonthRecords.filter(r=>r.key===key):[];
    const recent=records.filter(r=>r.end>=Date.now()-48*3600000&&r.end<=Date.now());
    const monthMatch=live?.start!==undefined?recent.find(r=>
      Math.abs(r.start-live.start)<=3*60000&&Math.abs(r.end-live.end)<=3*60000):null;
    const monthlyLast=recent.sort((a,b)=>b.end-a.end)[0];
    const cycle=monthMatch||(
      monthlyLast&&(!live?.end||monthlyLast.end>live.end+3*60000)?
        monthlyLast:live);
    if(!cycle)return {cycle:null,tempo:null};
    const money=n=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
    const historic=cycle.tempo||(monthMatch?.tempo||null);
    if(historic){
      if(Number.isFinite(historic.low)&&Number.isFinite(historic.high)){
        const equal=Math.abs(historic.high-historic.low)<.005;
        return {cycle,tempo:{
          text:equal?"≈ "+money(historic.low):
            money(historic.low)+" à "+money(historic.high),
          explain:historic.color+" "+historic.period+
            " · tarif historique "+historic.rateSource+
            (historic.uncertain?" · fourchette HC/HP":" · estimation équivalente")
        }};
      }
      return {cycle,tempo:{reason:historic.reason||"Prix historique inconnu"}};
    }
    return {cycle,tempo:this.applianceCycleTempo(cycle)};
  }
  async loadHeatingHistory(force=false){
    if(!this._hass?.callApi||this.heatingHistoryBusy)return;
    const age=Date.now()-(this.heatingHistoryFetched||0);
    if(!force&&this.heatingHistoryFetched&&age<5*60*1000&&this.heatingHistoryPeriod===(this.heatingPeriodHours||24)){this.drawHeatingHistory();return;}
    this.heatingHistoryBusy=true;
    this.heatingHistoryMessage="Chargement des relevés Home Assistant…";
    this.drawHeatingHistory();
    try{
      const hours=this.heatingPeriodHours||24;
      const end=new Date(),start=new Date(end.getTime()-hours*3600000);
      const defs=[
        {id:"sensor.ariston_ch_detected_temperature_zone1",label:"Intérieur",color:"#67c6ff"},
        {id:"sensor.ariston_outside_temperature",label:"Extérieur",color:"#62dfad"}
      ];
      const ids=defs.map(d=>d.id);
      const data=await this._hass.callApi("GET",
        "history/period/"+encodeURIComponent(start.toISOString())+
        "?filter_entity_id="+encodeURIComponent(ids.join(","))+
        "&end_time="+encodeURIComponent(end.toISOString())+
        "&minimal_response=0&no_attributes=1&significant_changes_only=0");
      this.heatingHistory=defs.map(d=>{
        const entries=this.extractHistoryEntries(data,d.id);
        const points=entries.map(e=>{
          const raw=e.state??e.s;
          const time=e.last_changed??e.last_updated??e.lc??e.lu;
          const t=typeof time==="number"?(time>1e11?time:time*1000):Date.parse(time);
          const y=raw===null||raw===undefined||raw===""?NaN:Number(raw);
          return {t,y};
        }).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y)&&p.y>=-40&&p.y<=70&&
          p.t>=start.getTime()&&p.t<=end.getTime())
          .sort((a,b)=>a.t-b.t);
        return {...d,points};
      });
      const n=this.heatingHistory.reduce((total,x)=>total+x.points.length,0);
      this.heatingHistoryMessage=n?"Mesures Recorder sur "+(hours===168?"7 jours":"24 h")+
        " · points = relevés ; paliers pointillés = valeurs connues maintenues au maximum "+(hours===168?"6 h":"90 min")+
        ". Au-delà, la courbe reste interrompue.":
        "Aucun historique de température disponible sur "+(hours===168?"7 jours":"24 h")+". Vérifier Recorder.";
      this.heatingHistoryPeriod=hours;
      this.heatingHistoryFetched=Date.now();
    }catch(error){
      this.heatingHistory=null;
      this.heatingHistoryMessage="Historique indisponible : "+(error?.message||"erreur");
      this.heatingHistoryFetched=0;
    }finally{
      this.heatingHistoryBusy=false;
      this.drawHeatingHistory();
    }
  }
  drawHeatingHistory(){
    const root=this.shadowRoot,svg=root?.getElementById("sv-heating-chart");
    if(!svg)return;
    const message=root.getElementById("sv-heating-chart-status");
    if(message)message.textContent=this.heatingHistoryMessage||
      (this.heatingHistoryBusy?"Chargement…":"Sélectionner Chauffage & confort pour charger l'historique.");
    svg.replaceChildren();
    const NS="http://www.w3.org/2000/svg";
    const add=(tag,attrs,content)=>{
      const node=document.createElementNS(NS,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
      if(content!==undefined)node.textContent=content;
      svg.append(node);return node;
    };
    const history=this.heatingHistory||[];
    const valid=history.flatMap(h=>h.points);
    if(!valid.length){
      add("text",{x:380,y:100,fill:"#c9dbe5","font-size":15,"text-anchor":"middle"},
        this.heatingHistoryBusy?"Chargement…":"Aucun relevé de température disponible");
      return;
    }
    const hours=this.heatingHistoryPeriod||this.heatingPeriodHours||24;
    const now=Date.now(),start=now-hours*3600000;
    const climate=this._hass?.states?.["climate.ariston_zone1"];
    const raw=climate?.attributes?.temperature;
    const target=raw===null||raw===undefined||raw===""?NaN:Number(raw);
    const hasTarget=Number.isFinite(target)&&target>=0&&target<=40;
    const values=valid.map(p=>p.y);
    if(hasTarget)values.push(target);
    const ymin=Math.floor(Math.min(...values)-1);
    const ymax=Math.ceil(Math.max(...values)+1);
    const lo=Math.min(ymin,ymax-1),hi=Math.max(ymax,lo+2);
    const L=53,R=20,T=14,B=32,W=760,H=210;
    const x=t=>L+(t-start)/(now-start)*(W-L-R);
    const y=n=>T+(hi-n)/(hi-lo)*(H-T-B);
    for(let i=0;i<5;i++){
      const level=lo+(hi-lo)*i/4,pos=y(level);
      add("line",{x1:L,x2:W-R,y1:pos,y2:pos,stroke:"#a9cedb",opacity:".2"});
      add("text",{x:5,y:pos+4,fill:"#b5d2e0","font-size":11},
        level.toLocaleString("fr-FR",{maximumFractionDigits:1})+"°");
      const time=start+(now-start)*i/4;
      const timeLabel=hours===168?
        new Date(time).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"}):
        new Date(time).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
      add("text",{x:L+i*(W-L-R)/4,y:H-8,fill:"#b5d2e0","font-size":11,"text-anchor":"middle"},timeLabel);
    }
    if(hasTarget){
      const targetY=y(target);
      add("line",{x1:L,x2:W-R,y1:targetY,y2:targetY,stroke:"#ffce80",
        "stroke-width":1.8,"stroke-dasharray":"7 5",opacity:".85"});
      add("text",{x:W-R-3,y:Math.max(T+12,targetY-6),fill:"#ffda9d",
        "font-size":12,"text-anchor":"end"},
        "Consigne actuelle "+target.toLocaleString("fr-FR",{maximumFractionDigits:1})+"°");
    }
    // Recorder logs state changes, not necessarily every minute. Show last-known values
    // as bounded dashed steps, never extrapolate past the limit or backfill outages.
    const maxHold=hours===168?6*3600000:90*60000;
    for(const series of history){
      const recent=series.points.filter(p=>p.t>=start&&p.t<=now);
      const skip=Math.max(1,Math.ceil(recent.length/260));
      for(let i=0;i<recent.length-1;i++){
        const a=recent[i],b=recent[i+1];
        const gap=b.t-a.t;
        if(gap<=0)continue;
        // The dotted horizontal segment is a visual hold, NOT an additional measurement.
        const heldUntil=Math.min(b.t,a.t+maxHold);
        if(heldUntil>a.t){
          add("line",{x1:x(a.t).toFixed(1),y1:y(a.y).toFixed(1),
            x2:x(heldUntil).toFixed(1),y2:y(a.y).toFixed(1),
            stroke:series.color,"stroke-width":2.2,"stroke-dasharray":"5 3",opacity:".8"});
        }
        // Only step to the next measured value when the observations are close enough.
        // Over long gaps, keep a visible break rather than inventing a transition.
        if(gap<=maxHold){
          add("line",{x1:x(b.t).toFixed(1),y1:y(a.y).toFixed(1),
            x2:x(b.t).toFixed(1),y2:y(b.y).toFixed(1),
            stroke:series.color,"stroke-width":1.5,opacity:".65"});
        }
      }
      // Never extend a last measurement to 'now' without a fresh observation.
      for(let i=0;i<recent.length;i+=skip){
        const p=recent[i];
        add("circle",{cx:x(p.t).toFixed(1),cy:y(p.y).toFixed(1),
          r:hours===168?2.5:3.1,fill:series.color,opacity:".98"});
      }
    }
  }
  renderGas(){
    const root=this.shadowRoot,host=root?.getElementById("sv-gas-kpis");
    if(!host)return;
    const attrs=this._hass?.states?.["sensor.gazpar_card"]?.attributes||{};
    const valid=v=>{
      if(v===null||v===undefined||v==="")return null;
      const n=Number(v);
      return Number.isFinite(n)&&n>=0?n:null;
    };
    const number=(n,d=2)=>n===null?"—":n.toLocaleString("fr-FR",{maximumFractionDigits:d});
    const euro=n=>n===null?"—":number(n)+" €";
    const kwh=n=>n===null?"—":number(n)+" kWh";
    const rate=0.1011,subscription=29.39; // Reference provided by user; no HA settings changed.
    const allDaily=Array.isArray(attrs.daily)?attrs.daily:[];
    const allMonthly=Array.isArray(attrs.monthly)?attrs.monthly:[];
    const daily=allDaily.filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.start_date||"")&&
      valid(r.energy_kwh)!==null).sort((a,b)=>a.start_date.localeCompare(b.start_date));
    const monthly=allMonthly.filter(r=>/^\d{4}-\d{2}-01$/.test(r.start_date||"")&&
      valid(r.energy_kwh)!==null).sort((a,b)=>a.start_date.localeCompare(b.start_date));
    const picker=root.getElementById("sv-gas-period");
    const keys=[...new Set(monthly.map(r=>r.start_date.slice(0,7)))].sort().reverse();
    if(!keys.length&&daily.length)keys.push(...new Set(daily.map(r=>r.start_date.slice(0,7))).values());
    const yearKeys=[...new Set(keys.map(k=>k.slice(0,4)))].sort().reverse();
    const options=[...yearKeys.map(k=>({value:"year:"+k,label:"Année "+k})),
      ...keys.map(k=>({value:"month:"+k,label:new Date(k+"-01T12:00:00").toLocaleDateString("fr-FR",
        {month:"long",year:"numeric"})}))];
    if(picker){
      const sig=options.map(o=>o.value).join("|");
      if(picker.dataset.signature!==sig){
        picker.replaceChildren();
        for(const entry of options){
          const opt=document.createElement("option");opt.value=entry.value;opt.textContent=entry.label;
          picker.append(opt);
        }
        picker.dataset.signature=sig;
      }
    }
    const selected=options.some(o=>o.value===this.gasSelectedPeriod)?
      this.gasSelectedPeriod:(keys.length?"month:"+keys[0]:(yearKeys.length?"year:"+yearKeys[0]:null));
    this.gasSelectedPeriod=selected;
    if(picker&&selected)picker.value=selected;
    const isYear=Boolean(selected?.startsWith("year:"));
    const periodKey=selected?.split(":")[1]||"";
    const periodRecords=isYear?
      monthly.filter(r=>r.start_date.startsWith(periodKey+"-")):
      daily.filter(r=>r.start_date.startsWith(periodKey+"-"));
    const summaryMonth=!isYear?monthly.find(r=>r.start_date.startsWith(periodKey+"-")):null;
    const summaryYear=isYear?
      (Array.isArray(attrs.yearly)?attrs.yearly:[]).find(r=>r.start_date===periodKey+"-01-01"):null;
    const selectedEnergy=valid(isYear?summaryYear?.energy_kwh:summaryMonth?.energy_kwh) ??
      (periodRecords.length?periodRecords.reduce((sum,r)=>sum+Number(r.energy_kwh),0):null);
    const last=daily[daily.length-1]||null;
    const nowMonth=this.parisToday().slice(0,7);
    const currentYear=this.parisToday().slice(0,4);
    const monthDays=key=>new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).getUTCDate();
    // Only prorate when the dated GRDF readings reconcile with the month's energy.
    // For closed months with monthly totals but no daily data, use the whole month.
    const billingMonth=key=>{
      const record=monthly.find(r=>r.start_date.startsWith(key+"-"));
      const rows=daily.filter(r=>r.start_date.startsWith(key+"-"));
      const energy=valid(record?.energy_kwh) ?? (rows.length?
        rows.reduce((sum,r)=>sum+Number(r.energy_kwh),0):null);
      if(energy===null)return {energy:null,days:null,cost:null,covered:false};
      const unique=new Set(rows.map(r=>r.start_date)).size;
      const sum=rows.reduce((total,r)=>total+Number(r.energy_kwh),0);
      const matches=rows.length>0&&Math.abs(sum-energy)<0.25;
      let days=matches?unique:null;
      // Gazpar's daily attribute may only retain the most recent dates, while
      // its monthly total begins on day 1. Verify the last day via the same
      // end index on the daily record and on the monthly aggregate.
      if(key===nowMonth&&!matches&&record&&rows.length){
        const latest=[...rows].sort((a,b)=>a.start_date.localeCompare(b.start_date)).at(-1);
        const first=Date.parse(record.start_date+"T00:00:00Z");
        const end=Date.parse((latest.end_date||"")+"T00:00:00Z");
        const indexMatches=Number.isFinite(Number(record.end_index_m3))&&
          Number.isFinite(Number(latest.end_index_m3))&&
          Number(record.end_index_m3)===Number(latest.end_index_m3);
        const knownStart=record.start_date===key+"-01";
        const withinMonth=Number.isFinite(end)&&Number.isFinite(first)&&
          end>first&&end<=Date.parse(record.end_date+"T00:00:00Z");
        if(indexMatches&&knownStart&&withinMonth){
          const elapsed=Math.round((end-first)/86400000);
          if(elapsed>=unique&&elapsed<=monthDays(key))days=elapsed;
        }
      }
      if(days===null&&key<nowMonth)days=monthDays(key);
      const cost=days===null?null:energy*rate+subscription*days/monthDays(key);
      return {energy,days,cost,covered:days!==null};
    };
    const periods=isYear?monthly.filter(r=>r.start_date.startsWith(periodKey+"-"))
      .map(r=>r.start_date.slice(0,7)):[periodKey];
    const billings=periods.filter(Boolean).map(billingMonth);
    const allBilled=billings.length>0&&billings.every(b=>b.covered);
    const selectedCost=allBilled?billings.reduce((sum,b)=>sum+b.cost,0):null;
    const coverage=isYear?billings.reduce((sum,b)=>sum+(b.days||0),0):
      billings[0]?.days??null;
    // Keep an independently knowable variable-price estimate available when
    // incomplete GRDF coverage prevents a reliable subscription allocation.
    const variableCost=selectedEnergy===null?null:selectedEnergy*rate;
    const hasFullCost=selectedCost!==null;
    const seasonalTotal=months=>monthly.filter(r=>
      r.start_date.startsWith(periodKey+"-")&&months.includes(Number(r.start_date.slice(5,7))))
      .reduce((sum,r)=>sum+Number(r.energy_kwh),0);
    const winterEnergy=isYear?seasonalTotal([1,2,12]):null;
    const summerEnergy=isYear?seasonalTotal([6,7,8]):null;
    host.replaceChildren();
    const tiles=[
      ["Dernier jour connu",kwh(valid(last?.energy_kwh)),
        last?"GRDF · "+new Date(last.start_date+"T12:00:00").toLocaleDateString("fr-FR"):"Donnée indisponible"],
      ["Consommation de la période",kwh(selectedEnergy),
        isYear?"Année "+periodKey+(periodKey===currentYear?" · données provisoires":" · année terminée") :periodKey+" · données GRDF"],
      [hasFullCost?"Coût estimatif TTC":"Coût du gaz hors abonnement",
        euro(hasFullCost?selectedCost:variableCost),
        hasFullCost?"Gaz + abonnement proratisé · "+coverage+" jour(s) couverts":
          "Coût variable estimé · couverture GRDF à vérifier · abonnement non ajouté"],
      ...(isYear?[["Hiver / été · consommation",
        kwh(winterEnergy)+" / "+kwh(summerEnergy),
        "Hiver = janvier, février, décembre"+(periodKey===currentYear?" (décembre en cours)":"")+" · été = juin à août"]]:[])
    ];
    for(const [label,value,detail] of tiles){
      const el=document.createElement("article");el.className="sv-gas-kpi";
      const head=document.createElement("span");head.textContent=label;
      const strong=document.createElement("strong");strong.textContent=value;
      const small=document.createElement("small");small.textContent=detail;
      el.append(head,strong,small);host.append(el);
    }
    const tariff=root.getElementById("sv-gas-tariff");tariff.replaceChildren();
    const subscriptionCost=allBilled?selectedCost-variableCost:null;
    for(const [label,value] of [
      ["Référence prix EDF déclarée",number(rate,4)+" € TTC/kWh"],
      ["Abonnement",number(subscription)+" € TTC/mois"],
      ["Coût variable de la période",euro(variableCost)],
      ["Abonnement sur jours couverts",euro(subscriptionCost)],
      ["Total indicatif",euro(selectedCost)]
    ]){
      const el=document.createElement("div");el.className="sv-gas-tariff-row";
      const left=document.createElement("span");left.textContent=label;
      const right=document.createElement("strong");right.textContent=value;
      el.append(left,right);tariff.append(el);
    }
    const old=this._hass?.states?.["select.gaz_villers"]?.state;
    const oldRate=old&&/^\d+(?:[.,]\d+)?$/.test(old.trim())?Number(old.replace(",",".")):null;
    const note=root.getElementById("sv-gas-notice");
    note.textContent="Tarifs EDF communiqués via Hello Watt, à confirmer sur facture. "+
      "GRDF fournit des relevés différés. Les mois sans données journalières complètes et les périodes ouvertes "+
      "ne sont pas assimilés à des consommations instantanées. "+
      (!hasFullCost&&variableCost!==null?"Le coût variable affiché exclut l'abonnement, faute de couverture vérifiable. ":"")+
      (oldRate!==null&&Math.abs(oldRate-rate)>0.00001?
        "Le tarif du sélecteur Home Assistant ("+number(oldRate,4)+" €/kWh) reste inchangé. ":"")+
      "La consommation concerne tout le logement, pas uniquement la chaudière.";
    const detail=root.getElementById("sv-gas-daily");detail.replaceChildren();
    const showRows=isYear?periodRecords:periodRecords.slice().reverse();
    for(const record of showRows){
      const line=document.createElement("div");line.className="sv-gas-daily-row";
      const date=document.createElement("strong");
      date.textContent=isYear?
        new Date(record.start_date+"T12:00:00").toLocaleDateString("fr-FR",{month:"short",year:"numeric"}):
        new Date(record.start_date+"T12:00:00").toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"});
      const amount=document.createElement("span");amount.textContent=kwh(valid(record.energy_kwh))+
        " · "+(valid(record.volume_m3)===null?"m³ —":number(valid(record.volume_m3))+" m³");
      const temperature=document.createElement("span");
      const temp=record.temperature_degC;
      temperature.textContent=!isYear&&temp!==null&&temp!==undefined&&Number.isFinite(Number(temp))?
        Number(temp).toLocaleString("fr-FR",{maximumFractionDigits:1})+" °C GRDF":"—";
      const price=document.createElement("strong");price.textContent=euro(Number(record.energy_kwh)*rate);
      line.append(date,amount,temperature,price);detail.append(line);
    }
    if(!showRows.length){
      const p=document.createElement("p");p.textContent="Aucun relevé détaillé disponible pour cette période.";
      detail.append(p);
    }
    this.drawGasChart(periodRecords,isYear,periodKey);
    this.drawGasAnnualCosts(isYear,periodKey,monthly,billingMonth);
  }
  drawGasAnnualCosts(isYear,periodKey,monthly,billingMonth){
    const root=this.shadowRoot,section=root?.getElementById("sv-gas-annual-costs");
    if(!section)return;
    section.hidden=!isYear;
    if(!isYear)return;
    const svg=root.getElementById("sv-gas-cost-chart");
    const compare=root.getElementById("sv-gas-year-comparison");
    svg.replaceChildren();compare.replaceChildren();
    const NS="http://www.w3.org/2000/svg";
    const add=(tag,attrs,content)=>{
      const el=document.createElementNS(NS,tag);
      for(const [name,value] of Object.entries(attrs))el.setAttribute(name,String(value));
      if(content!==undefined)el.textContent=content;
      svg.append(el);return el;
    };
    const rate=0.1011,sub=29.39,W=760,H=228,L=52,R=18,T=12,B=35;
    const monthLabels=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
    const data=Array.from({length:12},(_,i)=>{
      const key=periodKey+"-"+String(i+1).padStart(2,"0");
      const record=monthly.find(r=>r.start_date.startsWith(key+"-"));
      if(!record)return null;
      const energy=Number(record.energy_kwh);
      if(!Number.isFinite(energy)||energy<0)return null;
      const bill=billingMonth(key);
      const daysInMonth=new Date(Date.UTC(+periodKey,i+1,0)).getUTCDate();
      return {energy,cost:energy*rate,fee:bill.days===null?null:sub*bill.days/daysInMonth};
    });
    if(data.every(d=>!d)){
      add("text",{x:W/2,y:H/2,fill:"#c9dce6","text-anchor":"middle"},"Aucune donnée mensuelle disponible");
    }else{
      const max=Math.max(1,...data.filter(Boolean).map(d=>d.cost+(d.fee||0)));
      const plotH=H-T-B,dx=(W-L-R)/12;
      const x=i=>L+(i+.5)*dx,y=v=>H-B-v/max*plotH;
      for(let j=0;j<=4;j++){
        const level=max*j/4,yy=y(level);
        add("line",{x1:L,x2:W-R,y1:yy,y2:yy,stroke:"#a9c5d5",opacity:".17"});
        add("text",{x:3,y:yy+4,fill:"#b7d5e0","font-size":11},
          Math.round(level).toLocaleString("fr-FR")+" €");
      }
      data.forEach((d,i)=>{
        add("text",{x:x(i),y:H-11,fill:"#bad5e2","font-size":11,
          "text-anchor":"middle"},monthLabels[i]);
        if(!d)return;
        const width=dx*.62,base=H-B,variableHeight=base-y(d.cost);
        const bar=add("rect",{x:x(i)-width/2,y:base-variableHeight,
          width,height:variableHeight,rx:2,fill:"#e6a03d"});
        const title=document.createElementNS(NS,"title");
        title.textContent=monthLabels[i]+" : "+d.cost.toLocaleString("fr-FR",{maximumFractionDigits:2})+" € consommation";
        bar.append(title);
        if(d.fee!==null){
          const extra=d.fee/max*plotH;
          const fee=add("rect",{x:x(i)-width/2,y:base-variableHeight-extra,
            width,height:extra,fill:"#9a7447",rx:1});
          const tip=document.createElementNS(NS,"title");
          tip.textContent="Abonnement estimé : "+d.fee.toLocaleString("fr-FR",{maximumFractionDigits:2})+" €";
          fee.append(tip);
        }
      });
    }
    const label=document.createElement("p");
    label.textContent="Comparaison des mois réellement mesurés par GRDF. 2026 est encore en cours : décembre est partiel et n'entre pas dans le bilan comparable janvier–novembre.";
    compare.append(label);
    const pairs=[];
    for(let i=1;i<=12;i++){
      const suffix="-"+String(i).padStart(2,"0")+"-";
      const r25=monthly.find(r=>r.start_date.startsWith("2025"+suffix));
      const r26=monthly.find(r=>r.start_date.startsWith("2026"+suffix));
      const a=Number(r25?.energy_kwh),b=Number(r26?.energy_kwh);
      if(r25&&r26&&Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0)
        pairs.push({month:i,a,b,partial:"2026"+suffix.slice(0,3)===this.parisToday().slice(0,7)});
    }
    if(!pairs.length){
      const p=document.createElement("p");
      p.textContent="Aucun mois commun 2025/2026 dans les historiques mensuels Gazpar actuellement disponibles.";
      compare.append(p);
    }else{
      const eligible=pairs.filter(r=>!r.partial);
      const totalA=eligible.reduce((sum,r)=>sum+r.a,0);
      const totalB=eligible.reduce((sum,r)=>sum+r.b,0);
      const delta=totalB-totalA;
      const summary=document.createElement("p");
      summary.className="sv-gas-comparison-summary";
      summary.textContent="Mois complets comparables : "+
        totalA.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh (2025) contre "+
        totalB.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh (2026) · "+
        (delta>0?"+":"")+delta.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh"+
        (totalA>0?" ("+(delta/totalA*100>0?"+":"")+
          (delta/totalA*100).toLocaleString("fr-FR",{maximumFractionDigits:1})+" %)":"")+
        ". Les écarts ne sont pas corrigés des variations météorologiques.";
      compare.append(summary);
      const NS="http://www.w3.org/2000/svg";
      const chart=document.createElementNS(NS,"svg");
      chart.setAttribute("viewBox","0 0 760 242");
      chart.setAttribute("role","img");
      chart.setAttribute("aria-label","Comparaison des consommations mensuelles de gaz 2025 et 2026");
      chart.classList.add("sv-gas-comparison-chart");
      const draw=(name,attrs,content)=>{
        const el=document.createElementNS(NS,name);
        for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
        if(content!==undefined)el.textContent=content;
        chart.append(el);return el;
      };
      const max=Math.max(1,...pairs.map(r=>Math.max(r.a,r.b)));
      const L=51,R=12,T=16,B=43,H=242,W=760,plot=H-T-B;
      const x=i=>L+(i+.5)*(W-L-R)/12;
      const y=n=>H-B-n/max*plot;
      for(let j=0;j<=4;j++){
        const level=max*j/4,yy=y(level);
        draw("line",{x1:L,x2:W-R,y1:yy,y2:yy,stroke:"#a1c7d7",opacity:".17"});
        draw("text",{x:2,y:yy+4,fill:"#c3dbe7","font-size":11},
          Math.round(level).toLocaleString("fr-FR"));
      }
      for(let i=0;i<12;i++)
        draw("text",{x:x(i),y:H-11,fill:"#c0dae4","text-anchor":"middle",
          "font-size":11},monthLabels[i]);
      const width=(W-L-R)/12*.27;
      for(const row of pairs){
        const i=row.month-1;
        for(const [year,value,offset,color] of [
          ["2025",row.a,-.57,"#39c9df"],
          ["2026",row.b,.57,row.partial?"#e8a047":"#ad8df4"]
        ]){
          const h=value/max*plot;
          const bar=draw("rect",{x:x(i)+offset*width-width/2,y:H-B-h,
            height:Math.max(h,1),width,rx:2,fill:color,
            opacity:row.partial&&year==="2026"?".65":"1"});
          const tip=document.createElementNS(NS,"title");
          tip.textContent=monthLabels[i]+" "+year+" : "+
            value.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh"+
            (row.partial&&year==="2026"?" (mois incomplet)":"");
          bar.append(tip);
        }
      }
      compare.append(chart);
      const legend=document.createElement("div");legend.className="sv-gas-comparison-legend";
      for(const [label,color] of [["2025","#39c9df"],["2026","#ad8df4"],
        ["2026 incomplet","#e8a047"]]){
        const chip=document.createElement("span");chip.textContent="■ "+label;chip.style.color=color;
        legend.append(chip);
      }
      compare.append(legend);
      const table=document.createElement("div");table.className="sv-gas-year-table";
      const header=document.createElement("div");header.className="sv-gas-year-row sv-gas-year-header";
      for(const title of ["Mois","2025","2026","Différence"]){
        const el=document.createElement("strong");el.textContent=title;header.append(el);
      }
      table.append(header);
      for(const entry of pairs){
        const row=document.createElement("div");
        row.className="sv-gas-year-row"+(entry.partial?" sv-gas-year-partial":"");
        const difference=entry.b-entry.a;
        const values=[monthLabels[entry.month-1]+(entry.partial?" *":""),
          entry.a.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh",
          entry.b.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh",
          (difference>0?"+":"")+difference.toLocaleString("fr-FR",{maximumFractionDigits:2})+" kWh"];
        for(let i=0;i<values.length;i++){
          const el=document.createElement("span");el.textContent=values[i];
          if(i===3)el.className=entry.partial?"sv-gas-delta-partial":
            difference<0?"sv-gas-delta-down":difference>0?"sv-gas-delta-up":"";
          row.append(el);
        }
        table.append(row);
      }
      compare.append(table);
      if(pairs.some(r=>r.partial)){
        const foot=document.createElement("p");foot.className="sv-focus-note";
        foot.textContent="* Mois 2026 en cours : écart affiché uniquement à titre informatif, exclu du total comparatif.";
        compare.append(foot);
      }
    }
  }
  drawGasChart(records,isYear,periodKey){
    const root=this.shadowRoot,svg=root?.getElementById("sv-gas-chart");
    if(!svg)return;
    svg.replaceChildren();
    const note=root.getElementById("sv-gas-chart-note");
    note.textContent=isYear?
      "Consommations mensuelles GRDF · hiver (janv., fév., déc.) et été (juin à août) comparables en kWh. "+
      (periodKey===this.parisToday().slice(0,4)?"Année en cours : le dernier mois peut être partiel. ":"")+ 
      "Aucune température mensuelle inventée.":
      "Barres journalières GRDF (kWh) et courbe des températures disponibles. "+
      "Les jours sans relevé restent vides ; les jours futurs sont grisés.";
    const NS="http://www.w3.org/2000/svg";
    const add=(tag,attrs,text)=>{
      const el=document.createElementNS(NS,tag);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
      if(text!==undefined)el.textContent=text;
      svg.append(el);return el;
    };
    const W=760,H=244,L=48,R=51,T=20,B=40;
    const monthDays=new Date(Date.UTC(Number(periodKey.slice(0,4)),
      Number(periodKey.slice(5,7)),0)).getUTCDate();
    const slots=isYear?12:monthDays;
    const values=Array(slots).fill(null),temps=Array(slots).fill(null);
    const today=this.parisToday();
    const currentPeriod=isYear?today.slice(0,4)===periodKey:today.slice(0,7)===periodKey;
    const currentSlot=isYear?Number(today.slice(5,7))-1:Number(today.slice(8,10))-1;
    for(const r of records){
      const idx=(isYear?Number(r.start_date.slice(5,7)):Number(r.start_date.slice(8,10)))-1;
      if(idx>=0&&idx<slots){
        const n=Number(r.energy_kwh);
        if(Number.isFinite(n)&&n>=0)values[idx]=n;
        if(!isYear&&r.temperature_degC!==null&&r.temperature_degC!==undefined&&
          Number.isFinite(Number(r.temperature_degC)))temps[idx]=Number(r.temperature_degC);
      }
    }
    if(values.every(v=>v===null)){
      add("text",{x:W/2,y:H/2,fill:"#c9dbe5","font-size":15,"text-anchor":"middle"},
        "Aucune donnée GRDF disponible pour cette période");
      return;
    }
    const max=Math.max(1,...values.filter(v=>v!==null));
    const tvals=temps.filter(v=>v!==null);
    const tmin=tvals.length?Math.floor(Math.min(...tvals)-2):0;
    const tmax=tvals.length?Math.ceil(Math.max(...tvals)+2):20;
    const tw=Math.max(1,tmax-tmin),plotW=W-L-R,plotH=H-T-B;
    const x=i=>L+(i+.5)*plotW/slots;
    const y=n=>T+plotH*(1-n/max);
    const yt=n=>T+plotH*(1-(n-tmin)/tw);
    for(let i=0;i<=4;i++){
      const n=max*i/4,yy=y(n);
      add("line",{x1:L,x2:W-R,y1:yy,y2:yy,stroke:"#bdd8e0",opacity:".14"});
      add("text",{x:4,y:yy+4,fill:"#a9c9d9","font-size":11},
        Math.round(n).toLocaleString("fr-FR"));
      if(tvals.length)add("text",{x:W-5,y:yy+4,fill:"#b8a4ff","font-size":11,
        "text-anchor":"end"},(tmin+tw*i/4).toFixed(0)+"°");
    }
    if(currentPeriod&&currentSlot<slots-1){
      const shadeX=L+(currentSlot+1)*plotW/slots;
      add("rect",{x:shadeX,y:T,width:Math.max(0,W-R-shadeX),height:plotH,
        fill:"#9ab3bf",opacity:".055"});
    }
    const barWidth=Math.max(3,plotW/slots*.63);
    for(let i=0;i<slots;i++){
      const v=values[i];
      if(v!==null){
        const h=Math.max(1,H-B-y(v));
        const el=add("rect",{x:x(i)-barWidth/2,y:y(v),width:barWidth,height:h,
          rx:2,fill:isYear&&currentPeriod&&i===currentSlot?"#e6a03d99":"#e6a03d"});
        const title=document.createElementNS(NS,"title");
        title.textContent=(isYear?"Mois "+(i+1):"Jour "+(i+1))+" : "+v.toLocaleString("fr-FR")+" kWh";
        el.append(title);
      }
    }
    for(let i=0;i<slots;i++){
      if(isYear||i%Math.max(1,Math.ceil(slots/8))===0||i===slots-1){
        const label=isYear?["janv.","févr.","mars","avr.","mai","juin",
          "juil.","août","sept.","oct.","nov.","déc."][i]:String(i+1);
        add("text",{x:x(i),y:H-11,fill:"#bad5e2","font-size":11,
          "text-anchor":"middle"},label);
      }
    }
    // Temperature points are joined only across adjacent days with measurements.
    for(let i=0;i<slots;i++){
      if(temps[i]===null)continue;
      if(i>0&&temps[i-1]!==null)
        add("line",{x1:x(i-1),y1:yt(temps[i-1]),x2:x(i),y2:yt(temps[i]),
          stroke:"#ab86ff","stroke-width":2.3});
      add("circle",{cx:x(i),cy:yt(temps[i]),r:3.3,fill:"#bba2ff"});
    }
  }
  renderHeating(){
    const root=this.shadowRoot,grid=root?.getElementById("sv-heating-grid");
    if(!grid)return;
    const state=id=>this._hass?.states?.[id];
    const valid=id=>{
      const e=state(id);
      return e&&!["unknown","unavailable",""].includes(String(e.state).toLowerCase())?e:null;
    };
    const number=(id,attr)=>{
      const e=valid(id);
      if(!e)return null;
      const raw=attr?e.attributes?.[attr]:e.state;
      const n=Number(raw);
      return raw!==null&&raw!==undefined&&raw!==""&&Number.isFinite(n)&&n>-100&&n<200?n:null;
    };
    const temp=n=>n===null?"—":n.toLocaleString("fr-FR",{maximumFractionDigits:1})+" °C";
    const cell=(tag,cls,label,value,source)=>{
      const card=document.createElement("article");card.className="sv-focus-card "+cls;
      const h=document.createElement("span");h.textContent=label;
      const v=document.createElement("strong");v.textContent=value;
      const info=document.createElement("small");info.textContent=source;
      card.append(h,v,info);return card;
    };
    grid.replaceChildren(
      cell("article","blue","Température intérieure",temp(number("sensor.ariston_ch_detected_temperature_zone1")),"Mesure chaudière · zone 1"),
      cell("article","teal","Température extérieure",temp(number("sensor.ariston_outside_temperature")),"Mesure transmise par Ariston"),
      cell("article","solar","Consigne de chauffage",temp(number("climate.ariston_zone1","temperature")),"Consigne active indiquée par le thermostat"),
      cell("article","blue","Consigne eau chaude",temp(number("sensor.ariston_dhw_set_temperature")),"Consigne, pas température réelle du ballon")
    );
    const online=valid("binary_sensor.ariston_online")?.state;
    const status=root.getElementById("sv-heating-status");
    status.textContent=online==="on"?"● Ariston connectée · lecture seule":
      online==="off"?"● Ariston déconnectée · dernières données potentiellement obsolètes":
      "● Connexion Ariston inconnue · lecture seule";
    status.dataset.status=online==="on"?"online":online==="off"?"offline":"unknown";
    const climate=valid("climate.ariston_zone1");
    const mode=valid("select.ariston_boiler_mode")?.state||"—";
    const heatingAction=climate?.attributes?.hvac_action;
    const actionLabels={idle:"Au repos",heating:"Chauffe en cours",off:"Arrêt",cooling:"Refroidissement"};
    const dhw=valid("water_heater.ariston")?.state||"—";
    const translate=value=>{
      const names={Winter:"Hiver",Summer:"Été",OFF:"Arrêt",
        "Time program":"Programmation horaire",Manual:"Manuel",
        Disabled:"Désactivé","Time Based":"Selon programmation",
        "Always active":"Toujours actif",auto:"Automatique",heat:"Chauffage"};
      return names[value]||value;
    };
    const inside=number("sensor.ariston_ch_detected_temperature_zone1");
    const target=number("climate.ariston_zone1","temperature");
    const gap=root.getElementById("sv-heating-gap");
    if(gap){
      if(inside===null||target===null){gap.textContent="Écart à la consigne : données indisponibles";gap.dataset.gap="unknown";}
      else{
        const delta=Math.round((inside-target)*10)/10;
        gap.dataset.gap=Math.abs(delta)<.05?"equal":delta>0?"above":"below";
        gap.textContent="Écart à la consigne : "+(delta>0?"+":"")+
          delta.toLocaleString("fr-FR",{maximumFractionDigits:1})+
          " °C · "+(delta>0?"température intérieure au-dessus de la consigne":
            delta<0?"température intérieure sous la consigne":"température à la consigne");
      }
    }
    const errors=number("sensor.ariston_active_errors");
    const entries=[
      ["Mode chaudière",translate(mode)],
      ["Chauffage",heatingAction?(actionLabels[heatingAction]||heatingAction):"—"],
      ["Programme chauffage",translate(valid("select.ariston_ch_mode_zone1")?.state||"—")],
      ["Mode eau chaude",translate(dhw)],
      ["Défauts signalés",errors===null?"—":String(errors)]
    ];
    const info=root.getElementById("sv-heating-info");info.replaceChildren();
    for(const [label,value] of entries){
      const line=document.createElement("div");line.className="sv-heating-line";
      const title=document.createElement("span");title.textContent=label;
      const val=document.createElement("strong");val.textContent=value;
      line.append(title,val);info.append(line);
    }
    const detail=root.getElementById("sv-heating-entities");detail.replaceChildren();
    for(const id of ["binary_sensor.ariston_online","climate.ariston_zone1",
      "sensor.ariston_ch_detected_temperature_zone1","sensor.ariston_outside_temperature",
      "sensor.ariston_dhw_set_temperature","select.ariston_boiler_mode",
      "select.ariston_ch_mode_zone1","water_heater.ariston","sensor.ariston_active_errors"]){
      const line=document.createElement("div");line.className="sv-heating-entity";
      const name=document.createElement("code");name.textContent=id;
      const value=document.createElement("span");value.textContent=valid(id)?.state||"Indisponible";
      line.append(name,value);detail.append(line);
    }
  }
  renderAppliances(){
    const root=this.shadowRoot,container=root.querySelector(".appliance-grid");
    if(!container)return;
    container.replaceChildren();
    const cycleStatus=root.getElementById("sv-appliance-cycle-note");
    if(cycleStatus)cycleStatus.textContent=this.applianceHistoryBusy?
      "Calcul des cycles en cours depuis les index et puissances Shelly…":
      this.applianceCycleMessage;
    for(const spec of this.applianceSources()){
      const entity=this._hass?.states?.[spec.switchId];
      const available=Boolean(entity&&["on","off"].includes(entity.state));
      const active=available&&entity.state==="on";
      const card=document.createElement("article");
      card.className="storage-card appliance-card appliance-"+spec.key+(!available?" offline":"")+
        (active?" appliance-active":"");
      const head=document.createElement("div");head.className="appliance-head";
      const iconBox=document.createElement("span");iconBox.className="appliance-icon";
      const icon=document.createElement("ha-icon");icon.setAttribute("icon",spec.icon);
      iconBox.append(icon);
      const heading=document.createElement("div");heading.className="appliance-heading";
      const h=document.createElement("h4");h.textContent=spec.label;
      const status=document.createElement("span");status.className="appliance-status";
      status.textContent=!available?"● Prise indisponible":active?"● Prise allumée":"● Prise éteinte";
      heading.append(h,status);head.append(iconBox,heading);card.append(head);
      const power=document.createElement("div");power.className="appliance-power";
      power.textContent=spec.watts?this.fmt(spec.watts.watts,"W"):"— W";
      card.append(power);
      const energy=document.createElement("div");energy.className="appliance-cumulative";
      const normalized=metric=>metric.value*(metric.unit==="Wh"?0.001:1);
      const parts=[];
      if(spec.dailyEntity)parts.push("Aujourd'hui : "+this.fmt(normalized(spec.dailyEntity),"kWh"));
      if(spec.index)parts.push("Index total : "+this.fmt(normalized(spec.index),"kWh"));
      energy.textContent=parts.join(" · ")||
        "Consommation du jour : compteur non configuré. Aucun chiffre estimé.";
      card.append(energy);
      if(spec.key==="laundry_plug"||spec.key==="dryer_plug"){
        const display=this.applianceLatestDisplay(spec.key);
        const cycle=display.cycle;
        const widget=document.createElement("section");widget.className="sv-appliance-cycle";
        const title=document.createElement("strong");
        title.textContent="Dernier cycle terminé · coût Tempo";
        const number=document.createElement("div");number.className="sv-appliance-cycle-price";
        const tempo=display.tempo;
        number.textContent=tempo?.text||"—";
        const quality=document.createElement("span");
        quality.className="sv-appliance-quality "+(cycle?.kwh?(cycle.estimate?"estimated":"measured"):"unknown");
        quality.textContent=cycle?.kwh?(cycle.estimate?"Énergie estimée":"Énergie mesurée"):"Énergie indisponible";
        const info=document.createElement("small");
        const fmtTime=ms=>new Date(ms).toLocaleString("fr-FR",{timeZone:"Europe/Paris",
          day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
        info.textContent=cycle?.kwh?
          (cycle.estimate?"Énergie estimée : ":"Énergie mesurée : ")+
          cycle.kwh.toLocaleString("fr-FR",{maximumFractionDigits:3})+" kWh · "+
          fmtTime(cycle.start)+" → "+fmtTime(cycle.end)+" · "+
          (cycle.method||"index Shelly")+" · "+
          (tempo?.explain||tempo?.reason||"Tarif non déterminé"):
          (cycle?.reason||"Actualiser pour identifier un cycle");
        widget.append(title,number,quality,info);card.append(widget);
      }
      if(spec.key==="coffee_plug"){
        const stem="binary_sensor.maison_villers_prise_machine_cafe_";
        const alerts=["surcharge","surchauffe","surintensite","surtension"];
        const bad=alerts.filter(x=>this._hass?.states?.[stem+x]?.state==="on");
        const safety=document.createElement("div");safety.className="appliance-safety";
        safety.textContent=bad.length?"⚠ Protection Shelly : "+bad.join(", "):
          alerts.every(x=>this._hass?.states?.[stem+x]?.state==="off")?
          "✓ Protections Shelly : aucun défaut signalé":"Protections Shelly : état à vérifier";
        card.append(safety);
      }
      const details=document.createElement("details");details.className="appliance-details";
      const summary=document.createElement("summary");summary.textContent="Détails des capteurs";
      const ids=document.createElement("p");ids.textContent="Prise : "+spec.switchId;
      const source=document.createElement("p");source.textContent="Puissance : "+(spec.watts?.id||"Indisponible");
      const note=document.createElement("p");note.textContent="Lecture seule : aucun ordre envoyé aux prises.";
      details.append(summary,ids,source,note);
      if(spec.runtimeSensor){
        const runtime=this._hass?.states?.[spec.runtimeSensor];
        const runtimeLine=document.createElement("p");
        const valid=runtime&&!["unavailable","unknown",""].includes(runtime.state);
        runtimeLine.textContent="Temps de fonctionnement Shelly : "+
          (valid?runtime.state+
          (runtime.attributes?.unit_of_measurement?" "+runtime.attributes.unit_of_measurement:" (unité non indiquée)"):
          "indisponible")+
          ". Indicateur complémentaire, pas une mesure de kWh ni une preuve de fin de cycle.";
        details.append(runtimeLine);
      }
      card.append(details);
      container.append(card);
    }
    this.drawApplianceHistory();
  }
  draw() {
    // Layered vector architecture (not photorealistic 3D). All facets rotate
    // using the same camera projection, including the windows, doors and PV.
    const root=this.shadowRoot;
    const svg=root.querySelector(".hero svg");
    const mesh=root.getElementById("mesh"),flows=root.getElementById("flows");
    const labels=root.getElementById("labels");
    if(!mesh||!flows||!labels)return;
    const a=this.angle*Math.PI/180;
    const c=Math.cos(a),s=Math.sin(a);
    const project=p=>[320+2.42*(p[0]*c-p[2]*s),
      232+1.12*(p[0]*s+p[2]*c)-2.38*p[1]];
    const depth=p=>p[0]*s+p[2]*c;
    const faces=[];
    const face=(points,fill,stroke="#263b49",width=.7,extra={})=>{
      faces.push({points,fill,stroke,width,extra,
        depth:points.reduce((sum,p)=>sum+depth(p),0)/points.length});
    };
    const rect=(x1,y1,z1,x2,y2,z2,color)=>{
      // Front plane, parallel to x axis
      face([[x1,y1,z1],[x2,y1,z1],[x2,y2,z2],[x1,y2,z2]],color);
    };
    const box=(x,y,z,w,h,d,cols)=>{
      const A=[x,y,z],B=[x+w,y,z],C=[x+w,y,z+d],D=[x,y,z+d],
        E=[x,y+h,z],F=[x+w,y+h,z],G=[x+w,y+h,z+d],H=[x,y+h,z+d];
      face([A,B,F,E],cols[0]);face([B,C,G,F],cols[1]);
      face([C,D,H,G],cols[0]);face([D,A,E,H],cols[1]);
      face([E,F,G,H],cols[2]);
    };
    const wall=this.night?["#bfc9c8","#a0b0b3","#d0d5d3"]:["#e6e5dc","#c5c6bf","#f4f0e5"];
    const roof=this.night?["#455464","#394a5d"]:["#536a79","#435665"];
    // Ground, driveway, landscape and soft projected foundations
    box(-96,-5,-79,192,4,162,["#3a655d","#2b4c48","#5c806c"]);
    face([[30,-.8,35],[96,-.8,35],[96,-.8,75],[30,-.8,75]],
      this.night?"#5c6872":"#adb3a6","#607375",0.5);
    face([[-91,-.6,35],[-50,-.6,35],[-50,-.6,72],[-91,-.6,72]],
      this.night?"#405e57":"#75956f","#6e9470",0.4);
    face([[-50,0,-49],[43,0,-49],[43,0,45],[-50,0,45]],
      "#132d36","none",0,{opacity:".14"});
    // Main living house: pitched roof with continuous ridge running along z
    const xl=-46,xr=36,zf=-40,zb=38,h=44,r=69,mid=-5;
    box(xl,0,zf,xr-xl,h,zb-zf,wall);
    // Two gables (front and back) are proper triangles
    face([[xl,h,zf],[xr,h,zf],[mid,r,zf]],wall[0]);
    face([[xl,h,zb],[xr,h,zb],[mid,r,zb]],wall[0]);
    // Roof overhang, ridge cap and both large slopes
    face([[xl-5,h-2,zf-5],[mid,r+2,zf-5],[mid,r+2,zb+5],[xl-5,h-2,zb+5]],roof[0]);
    face([[mid,r+2,zf-5],[xr+5,h-2,zf-5],[xr+5,h-2,zb+5],[mid,r+2,zb+5]],roof[1]);
    face([[mid,r+3,zf-5],[mid,r+3,zb+5],[mid,r+1,zb+5],[mid,r+1,zf-5]],
      "#9eaeb7","#9eaeb7");
    // Slate divisions, trim and true PV strips on both roof planes.
    for(let i=0;i<5;i++){
      const zz=zf-2+i*19;
      const roofY=x=>h-2+(x-(xl-5))/(mid-(xl-5))*(r-h+4);
      face([[xl-4,roofY(xl-4)+.2,zz],[mid-1,r+2.1,zz],
        [mid-1,r+2.1,zz+.38],[xl-4,roofY(xl-4)+.2,zz+.38]],
        "#8398a4","none",0,{opacity:".5"});
    }
    const pv=(x1,x2,z1,z2,top)=>{
      const yy=x=>top==="left"?h-2+(x-(xl-5))/(mid-(xl-5))*(r-h+4)+1.2:
        r+2-(x-mid)/(xr+5-mid)*(r-h+4)+1.2;
      face([[x1,yy(x1),z1],[x2,yy(x2),z1],[x2,yy(x2),z2],
        [x1,yy(x1),z2]],"#133e60","#6d9bb5",1.3);
      for(let k=1;k<3;k++){
        const xx=x1+(x2-x1)*k/3;
        face([[xx,yy(xx)+.12,z1],[xx+.25,yy(xx+.25)+.12,z1],
          [xx+.25,yy(xx+.25)+.12,z2],[xx,yy(xx)+.12,z2]],
          "#6e9db5","none",0);
      }
      const zmid=(z1+z2)/2;
      face([[x1,yy(x1)+.1,zmid-.2],[x2,yy(x2)+.1,zmid-.2],
        [x2,yy(x2)+.1,zmid+.2],[x1,yy(x1)+.1,zmid+.2]],
        "#6e9db5","none",0);
    };
    pv(-42,-9,-30,-7,"left");pv(-42,-9,-5,18,"left");pv(0,30,0,24,"right");
    // Stone lintels, painted window frames, glass and an entrance.
    const windowFront=(x,y,z,w=15,hg=19)=>{
      face([[x-1,y-1,z+.8],[x+w+1,y-1,z+.8],[x+w+1,y+hg+1,z+.8],
        [x-1,y+hg+1,z+.8]],"#e8edf0","#bdc4c6",1);
      face([[x,y,z+1],[x+w,y,z+1],[x+w,y+hg,z+1],[x,y+hg,z+1]],
        this.night?"#e1b977":"#477f94","#304e60",1);
      face([[x+w/2-.65,y,z+1.3],[x+w/2+.65,y,z+1.3],
        [x+w/2+.65,y+hg,z+1.3],[x+w/2-.65,y+hg,z+1.3]],"#d2dae0","none",0);
      face([[x,y+hg/2-.6,z+1.3],[x+w,y+hg/2-.6,z+1.3],
        [x+w,y+hg/2+.6,z+1.3],[x,y+hg/2+.6,z+1.3]],"#d2dae0","none",0);
    };
    windowFront(-35,14,zb,16,19);windowFront(12,14,zb,15,19);
    face([[-5,0,zb+1],[8,0,zb+1],[8,27,zb+1],[-5,27,zb+1]],
      "#687580","#dbe0de",1);
    face([[-4,1,zb+1.6],[7,1,zb+1.6],[7,26,zb+1.6],[-4,26,zb+1.6]],
      "#536c76","#9faeb0",.5);
    box(4,12,zb+2,1.2,1.2,.7,["#ead6a9","#ead6a9","#ead6a9"]);
    // Side window on the right-hand gable.
    face([[xr+.9,13,-24],[xr+.9,13,-4],[xr+.9,31,-4],[xr+.9,31,-24]],
      this.night?"#dcb973":"#5f91a4","#b5c3c6",1.5);
    // Garage is attached but lower than the main roof
    box(38,0,0,42,29,44,["#d7d9d4","#b0b8b8","#a5b3b7"]);
    // Garage slope pitched toward the driveway
    face([[35,30,-4],[83,30,-4],[83,23,48],[35,23,48]],
      "#506777","#8a9daa",1);
    face([[41,2,44.9],[78,2,44.9],[78,21,44.9],[41,21,44.9]],
      "#7e949b","#d4dfe2",1);
    for(let n=0;n<4;n++){
      const y=5+n*4;
      face([[42,y,45.2],[77,y,45.2],[77,y+.38,45.2],[42,y+.38,45.2]],
        "#aec0c6","none",0);
    }
    // Separate technical shed behind the house, door and facade trim
    box(-83,0,-28,28,30,35,["#70848a","#526670","#78878b"]);
    face([[-87,32,-32],[-52,32,-32],[-52,26,12],[-87,26,12]],
      "#334b56","#647982",1);
    face([[-76,1,7.8],[-62,1,7.8],[-62,23,7.8],[-76,23,7.8]],
      "#244a50","#8bafb0",.8);
    // Visible rack of 5 energy controllers (symbolic, not battery count)
    for(let k=0;k<5;k++)box(-90+k*5,1,15,4,15,7,
      ["#345c61","#244954","#48aa94"]);
    // Vehicle with two visible wheels and dark windshield
    box(51,1,55,34,8,18,["#e6edf2","#c4d2d9","#e9f2f4"]);
    box(58,9,57,20,9,16,["#6d879b","#45647b","#8eb2c5"]);
    for(const z of [57,70])box(55,0,z,5,7,5,["#1b2b35","#131f29","#2e424a"]);
    box(78,0,58,5,7,5,["#1b2b35","#131f29","#2e424a"]);
    // EV charger post, visible but only as an illustration
    box(88,0,48,5,22,6,["#f0f3f1","#c7d1d1","#d7dedb"]);
    face([[88,14,54.2],[93,14,54.2],[93,19,54.2],[88,19,54.2]],
      "#24a6a8","#5dc7c7",.5);
    // Shrubs, a few trees and paving add residential context.
    for(const [x,z,radius] of [[-89,62,7],[-68,69,6],[12,-70,8],[82,-67,6]]){
      box(x-radius/4,0,z-radius/4,radius/2,7,radius/2,
        ["#7d695b","#6d5f55","#856a59"]);
      const top=7+radius*2.1;
      face([[x-radius,6,z],[x,top,z],[x+radius,6,z]],
        this.night?"#345f50":"#508d69","#3c6656",1);
      face([[x,6,z-radius],[x,top,z],[x,6,z+radius]],
        this.night?"#2d594d":"#397b5d","#3c6656",1);
    }
    const svgNS="http://www.w3.org/2000/svg";
    mesh.replaceChildren();
    // Shadows and a thin crisp edge, with back-to-front sorting
    for(const f of faces.sort((a,b)=>a.depth-b.depth)){
      const poly=document.createElementNS(svgNS,"polygon");
      poly.setAttribute("points",f.points.map(v=>project(v).map(n=>n.toFixed(2)).join(",")).join(" "));
      poly.setAttribute("fill",f.fill);
      poly.setAttribute("stroke",f.stroke);
      poly.setAttribute("stroke-width",String(f.width));
      if(f.extra.opacity)poly.setAttribute("opacity",String(f.extra.opacity));
      mesh.append(poly);
    }
    // Flows stay attached to the rotated 3D objects.
    const nodes={
      solar:[-25,63,8],grid:[88,12,-59],battery:[-76,20,18],
      ev:[90,22,48],house:[-5,16,39],water:[27,10,37]
    };
    flows.replaceChildren();
    const balance24=this.houseBalance();
    const flowDefs=[
      ["solar",this.power("solar"),"#facc57",false],
      ["grid",this.gridPositiveExport!==null?this.power("grid"):null,"#71b8fc",true],
      ["battery",balance24?balance24.discharge-balance24.charge:null,"#4ce1ac",true],
      ["ev",this.power("ev"),"#6fe0e7",false],
      ["water",this.power("water"),"#ffa45d",false]
    ];
    for(const [key,watts,color,bidirectional] of flowDefs){
      if(watts===null||!Number.isFinite(watts)||Math.abs(watts)<10)continue;
      if(key==="solar"&&watts<0)continue;
      let reverse=key==="ev"||key==="water";
      if(bidirectional){
        const positive=key==="grid"?root.getElementById("gridSign").checked:
          root.getElementById("batSign").checked;
        reverse=key==="battery"?watts<0:(watts>0)===positive;
      }
      const from=project(nodes[key]),to=project(nodes.house);
      const path=document.createElementNS(svgNS,"path");
      path.setAttribute("d","M"+from.map(n=>n.toFixed(2)).join(" ")+
        " Q "+((from[0]+to[0])/2).toFixed(2)+" "+
        (Math.min(from[1],to[1])-18).toFixed(2)+" "+to.map(n=>n.toFixed(2)).join(" "));
      path.setAttribute("stroke",color);
      path.setAttribute("class","flow"+(reverse?" reverse":""));
      path.setAttribute("stroke-linecap","round");
      path.setAttribute("opacity",".88");
      flows.append(path);
    }
    labels.replaceChildren();
    const entries=[
      ["solar",17,25,"☀ Solaire"],["grid",470,25,"⚡ Réseau"],
      ["battery",17,357,"▣ Batteries"],["ev",470,357,"↯ Voiture"]
    ];
    for(const [key,x,y,name] of entries){
      const label=document.createElementNS(svgNS,"text");
      label.setAttribute("x",x);label.setAttribute("y",y);
      label.setAttribute("fill","#f8fbff");
      label.setAttribute("font-size","13");
      label.setAttribute("font-weight","600");
      label.textContent=name+" · "+(key==="battery"?(balance24?Math.round(balance24.discharge-balance24.charge)+" W":"—"):this.value(key));
      labels.append(label);
    }
    if(svg)svg.setAttribute("aria-label",
      "Vue isométrique d'une maison avec toiture solaire, garage, cabanon technique, voiture et flux d'énergie");
  }
}
if(!customElements.get("solvya-home-panel"))customElements.define("solvya-home-panel",SolvyaHomePanel);
