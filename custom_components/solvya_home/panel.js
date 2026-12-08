class SolvyaHomePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.angle = 35;
    this.cfg = null;
    this.loading = false;
    this.night = false;
    this.period = "day";
    this.historyData = [];
    this.historyError = "";
    this.historyBusy = false;
    this.section = "home";
  }
  set hass(hass) {
    this._hass = hass;
    if (!this.cfg && !this.loading) {
      this.loading = true;
      hass.callWS({type:"solvya_home/config"}).then((config)=>{
        this.cfg = config;
        this.render();
        this.loadHistory();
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
  grouped(key,extra) {
    const ids = [];
    if(this.cfg?.[key]) ids.push(this.cfg[key]);
    for(const id of this.cfg?.[extra] || []) if(!ids.includes(id)) ids.push(id);
    let sum=0,count=0;
    for(const id of ids) {
      const state=this._hass?.states?.[id];
      const n=Number(state?.state);
      if(!state || !Number.isFinite(n) || ["unknown","unavailable",""].includes(state.state))continue;
      if(state.attributes.unit_of_measurement === "W") {sum+=n;count++;}
      if(state.attributes.unit_of_measurement === "kW") {sum+=n*1000;count++;}
    }
    return count ? sum : null;
  }
  power(key) {
    if(key==="solar")return this.grouped("solar","solar_sources");
    if(key==="battery")return this.grouped("battery","battery_sources");
    return this.watts(key);
  }
  socValue() {
    const ids = [this.cfg?.soc,...(this.cfg?.battery_levels||[])].filter(Boolean);
    const readings=[];
    for(const id of new Set(ids)){
      const state=this._hass?.states?.[id];
      const n=Number(state?.state);
      if(state && state.attributes.unit_of_measurement==="%" && Number.isFinite(n)
        && state.state!=="unknown" && state.state!=="unavailable" && n>=0 && n<=100) readings.push(n);
    }
    return readings.length ? readings.reduce((a,b)=>a+b,0)/readings.length : null;
  }
  value(key) {
    if(key==="soc"){
      const v=this.socValue();
      return v===null ? "—" : v.toLocaleString("fr-FR",{maximumFractionDigits:0})+" %";
    }
    const val=this.power(key);
    return val===null?"—":Math.round(val).toLocaleString("fr-FR")+" W";
  }
  issue(key){
    const ids=key==="solar"?[this.cfg?.solar,...(this.cfg?.solar_sources||[])]:
      key==="battery"?[this.cfg?.battery,...(this.cfg?.battery_sources||[])]:
      key==="soc"?[this.cfg?.soc,...(this.cfg?.battery_levels||[])]:[this.cfg?.[key]];
    const wrong=ids.filter(id=>{
      const ent=this._hass?.states?.[id];
      if(!ent) return false;
      const unit=ent.attributes.unit_of_measurement;
      return key==="soc"?unit!=="%":unit!=="W" && unit!=="kW";
    });
    if(wrong.length)return "⚠ Unité incorrecte ("+wrong.map(id=>this._hass.states[id].attributes.unit_of_measurement||"sans unité").join(", ")+"). Sélectionnez un capteur de puissance.";
    if(!ids.filter(Boolean).length)return "Capteur non configuré.";
    if(this.power(key)===null && key!=="soc")return "Mesure indisponible.";
    if(key==="soc" && this.socValue()===null)return "Pourcentage indisponible.";
    return "";
  }
  async loadHistory(){
    if(!this.cfg || !this._hass || this.historyBusy)return;
    const entity=this.cfg.solar || (this.cfg.solar_sources||[])[0] || this.cfg.grid;
    if(!entity){this.historyError="Aucun capteur disponible.";this.drawHistory();return;}
    this.historyBusy=true;
    this.historyError="";
    this.drawHistory();
    const end=new Date(),start=new Date(end);
    const days={day:1,week:7,month:30,year:365}[this.period]||1;
    start.setDate(start.getDate()-days);
    try {
      let samples=[];
      if(days<=7){
        const result=await this._hass.callWS({
          type:"history/history_during_period",start_time:start.toISOString(),
          end_time:end.toISOString(),entity_ids:[entity],minimal_response:false,
          no_attributes:false,significant_changes_only:true
        });
        samples=(result?.[entity]||[]).map(p=>({
          t:new Date(p.last_changed||p.last_updated).getTime(),
          y:Number(p.state)
        }));
      } else {
        const result=await this._hass.callWS({
          type:"recorder/statistics_during_period",
          start_time:start.toISOString(),end_time:end.toISOString(),
          statistic_ids:[entity],period:days===30?"day":"month",types:["mean"]
        });
        samples=(result?.[entity]||[]).map(p=>({t:p.start*1000,y:Number(p.mean)}));
      }
      const unit=this.entity("solar")?.attributes?.unit_of_measurement||
        this._hass.states[entity]?.attributes?.unit_of_measurement;
      this.historyData=samples.filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.y))
        .map(p=>({...p,y:unit==="kW"?p.y*1000:p.y})).sort((a,b)=>a.t-b.t);
      if(!this.historyData.length)this.historyError="Aucun historique exploitable. Pour le mois et l'année, le capteur doit disposer de statistiques Home Assistant.";
    }catch(error){
      this.historyData=[];
      this.historyError="Historique indisponible (Recorder/History requis).";
    }finally{this.historyBusy=false;this.drawHistory();}
  }
  drawHistory(){
    const graph=this.shadowRoot.getElementById("historygraph");
    if(!graph)return;
    const notice=this.shadowRoot.getElementById("historynotice");
    if(notice)notice.textContent=this.historyBusy?"Chargement...":this.historyError||
      "Historique de puissance solaire (W), pas un total d'énergie en kWh.";
    graph.replaceChildren();
    const pts=this.historyData;
    if(pts.length<2)return;
    const min=Math.min(...pts.map(p=>p.y),0),max=Math.max(...pts.map(p=>p.y),1);
    const t0=pts[0].t,t1=pts[pts.length-1].t;
    const coords=pts.map(p=>[
      36+(p.t-t0)/Math.max(1,t1-t0)*600,
      160-(p.y-min)/Math.max(1,max-min)*138
    ]);
    const path=document.createElementNS("http://www.w3.org/2000/svg","polyline");
    path.setAttribute("points",coords.map(p=>p.join(",")).join(" "));
    path.setAttribute("stroke","#34d399");path.setAttribute("stroke-width","3");
    path.setAttribute("fill","none");path.setAttribute("stroke-linejoin","round");
    graph.append(path);
    for(const [x,y,content] of [[5,25,Math.round(max)+" W"],[5,162,Math.round(min)+" W"]]){
      const txt=document.createElementNS("http://www.w3.org/2000/svg","text");
      txt.setAttribute("x",x);txt.setAttribute("y",y);txt.setAttribute("fill","currentColor");
      txt.setAttribute("font-size","12");txt.textContent=content;graph.append(txt);
    }
  }
  render() {
    const root = this.shadowRoot;
    if (!root.querySelector("main")) {
      root.innerHTML = `<style>
        :host{display:block;color:var(--primary-text-color);background:var(--primary-background-color);min-height:100vh;font-family:system-ui}
        main{max-width:1080px;margin:auto;padding:20px}
        header{display:flex;align-items:center;gap:12px}
        h1{font-size:27px;letter-spacing:3px;margin:0}
        small,.note{opacity:.75}
        .hero{border-radius:22px;background:radial-gradient(ellipse at 50% 20%,#265e60,#101a2d);color:white;margin-top:18px;padding:20px}
        svg{width:100%;height:auto;max-height:390px}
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
      </style>
      <main>
        <header><span style="font-size:36px">☀️</span><div><h1>SOLVYA HOME</h1><small>Votre énergie. Votre autonomie. — Bêta V0.4.1</small></div></header>
        <nav class="tabs" aria-label="Sections Solvya"><button id="tab-home" class="selected" type="button">⌂ Maison</button><button id="tab-storage" type="button">▣ Stockage Zendure</button><button id="tab-appliances" type="button">♧ Appareils</button></nav>
        <div id="home-section">
        <div class="hero">
          <div class="controls">
            <strong>Ma maison · Vue 3D interactive</strong>
            <button id="left">↶</button>
            <input id="angle" aria-label="Angle de la maison" type="range" min="0" max="360" value="35">
            <button id="right">↷</button>
            <button id="night">Jour / nuit</button>
          </div>
          <svg viewBox="0 0 640 390" role="img" aria-label="Visualisation de la maison et des flux énergétiques">
            <g id="mesh"></g><g id="flows" fill="none" stroke-width="3"></g><g id="labels" fill="white" font-size="13"></g>
          </svg>
          <div class="controls">
            <label><input id="gridSign" type="checkbox"> Réseau positif = injection</label>
            <label><input id="batSign" type="checkbox"> Batterie positive = charge</label>
          </div>
          <p class="note">Lecture seule : aucune commande envoyée aux appareils. Projection 3D SVG interactive (pas un moteur 3D photoréaliste).</p>
        </div>
        <div class="tiles"></div>
        <section class="tile" style="margin-top:16px"><div class="controls"><strong>Historique solaire</strong><select id="period" aria-label="Période de graphique"><option value="day">24 h</option><option value="week">7 jours</option><option value="month">30 jours</option><option value="year">12 mois</option></select><a style="color:#10b981" href="/config/integrations/integration/solvya_home">⚙ Modifier les capteurs</a></div><svg id="historygraph" style="width:100%;height:auto;max-height:210px;color:var(--primary-text-color)" viewBox="0 0 655 180"></svg><p class="note" id="historynotice"></p></section>
        <p class="note">Les données proviennent directement de vos capteurs Home Assistant. « — » signifie donnée absente.</p>
        </div>
        <section id="storage-section" hidden>
          <div class="tile" style="margin-top:16px">
            <h2>Stockage Zendure</h2>
            <p class="note">Découverte locale des capteurs Zendure Home Assistant • lecture seule • aucune commande envoyée</p>
            <div class="storage-summary"></div>
            <h3>Onduleurs et unités de stockage</h3>
            <div class="storage-controllers"></div>
            <h3>Batteries individuelles</h3>
            <p class="note">Les batteries sont regroupées par famille détectée, sans attribution automatique à H1/H2/H3/H4. Le raccordement physique individuel reste à confirmer.</p>
            <div class="storage-packs"></div>
          </div>
        </section>
        <section id="appliances-section" hidden>
          <div class="tile" style="margin-top:16px">
            <h2>Appareils · Buanderie</h2>
            <p class="note">États des prises connectées. Lecture seule : aucun allumage ni arrêt automatique.</p>
            <div class="storage-summary appliance-grid"></div>
            <p class="note">Les deux entités portent des noms proches : vérifiez qu'elles correspondent bien à deux prises distinctes dans Home Assistant.</p>
          </div>
        </section>
      </main>`;
      const showSection=(section)=>{
        this.section=section;
        root.getElementById("home-section").hidden=section!=="home";
        root.getElementById("storage-section").hidden=section!=="storage";
        root.getElementById("appliances-section").hidden=section!=="appliances";
        for(const name of ["home","storage","appliances"]){
          const button=root.getElementById("tab-"+name);
          button.classList.toggle("selected",name===section);
          button.setAttribute("aria-pressed",String(name===section));
        }
      };
      root.getElementById("tab-home").onclick=()=>showSection("home");
      root.getElementById("tab-storage").onclick=()=>{showSection("storage");this.renderStorage();};
      root.getElementById("tab-appliances").onclick=()=>{showSection("appliances");this.renderAppliances();};
      showSection(this.section);
      const slider=root.getElementById("angle");
      slider.oninput=()=>{this.angle=Number(slider.value);this.draw();};
      root.getElementById("left").onclick=()=>{this.angle=(this.angle+345)%360;slider.value=this.angle;this.draw();};
      root.getElementById("right").onclick=()=>{this.angle=(this.angle+15)%360;slider.value=this.angle;this.draw();};
      root.getElementById("night").onclick=()=>{
        this.night=!this.night;
        root.querySelector(".hero").style.background=this.night?"#080f22":"";
        this.draw();
      };
      root.getElementById("gridSign").checked=Boolean(this.cfg?.grid_positive_export);
      root.getElementById("batSign").checked=Boolean(this.cfg?.battery_positive_charge);
      for(const id of ["gridSign","batSign"]) root.getElementById(id).onchange=()=>this.draw();
      root.getElementById("period").onchange=(e)=>{this.period=e.target.value;this.loadHistory();};
      const names={solar:"☀ Production solaire",grid:"⚡ Réseau",house:"⌂ Maison",battery:"▣ Batteries",soc:"% Niveau de charge",ev:"↯ Véhicule électrique",water:"♨ Chauffe-eau"};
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
      val.textContent=this.value(val.dataset.key);
      const message=this.issue(val.dataset.key);
      val.parentElement.title=message||"Mesure instantanée";
      const warning=val.parentElement.querySelector("[data-warning]");
      if(warning)warning.textContent=message;
      val.style.color=message&&message.startsWith("⚠")?"#f59e0b":"";
    }
    this.drawHistory();
    this.draw();
    this.renderStorage();
  }
  // Zendure unit labels are user-confirmed. Battery-to-controller mapping is
  // intentionally not inferred from entity IDs: those IDs do not encode a link.
  zendureControllers(){
    return [
      {name:"H1 · Hyper 2000",prefix:"hyper2000_672",expected:3},
      {name:"H2 · Hyper 2000",prefix:"hyper2000_699",expected:3},
      {name:"H3 · Hyper 2000",prefix:"hyper2000_148",expected:3},
      {name:"H4 · SolarFlow 2400 AC",prefix:"sf2400ac_112",expected:1},
      {name:"SolarFlow 2400 AC+",prefix:"sf2400ac_699",expected:4}
    ];
  }
  observed(id,unit){
    const state=this._hass?.states?.[id];
    if(!state||["unknown","unavailable",""].includes(state.state))return null;
    const value=Number(state.state);
    if(!Number.isFinite(value))return null;
    if(unit && state.attributes?.unit_of_measurement!==unit)return null;
    return value;
  }
  packList(){
    const states=this._hass?.states||{};
    const accepted=[
      /^sensor\.ab2000_[a-z0-9]+_soc_level$/,
      /^sensor\.ab2000s_[a-z0-9]+_soc_level$/,
      /^sensor\.ab3000_[a-z0-9]+_soc_level$/,
      /^sensor\.ab3000l_[a-z0-9]+_soc_level$/,
      /^sensor\.unknown_(071|279|950)_soc_level$/
    ];
    return Object.keys(states).filter(id=>accepted.some(re=>re.test(id))).sort().map(id=>{
      const base=id.slice(0,-"_soc_level".length);
      const family=base.startsWith("sensor.ab2000s_")?"AB2000S":
        base.startsWith("sensor.ab2000_")?"AB2000":
        base.startsWith("sensor.ab3000l_")||base.startsWith("sensor.unknown_")?"AB3000L (à vérifier)":"AB3000 (modèle à vérifier)";
      const soc=this.observed(id,"%");
      const temp=this.observed(base+"_max_temp","°C");
      const watts=this.observed(base+"_power","W");
      const current=this.observed(base+"_batcur","A");
      const volts=this.observed(base+"_total_vol","V");
      return {id,base,family,soc,temp,watts,current,volts,available:soc!==null,short:base.split("_").at(-1)};
    });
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
    const root=this.shadowRoot;
    const cards=root.querySelector(".storage-controllers");
    const packsContainer=root.querySelector(".storage-packs");
    const summary=root.querySelector(".storage-summary");
    if(!cards||!packsContainer||!summary)return;
    const packs=this.packList();
    const online=packs.filter(p=>p.available);
    const soc=online.length?online.reduce((s,p)=>s+p.soc,0)/online.length:null;
    const controllers=this.zendureControllers();
    const measuredCharge=[],measuredDischarge=[];
    cards.replaceChildren();packsContainer.replaceChildren();summary.replaceChildren();
    for(const dev of controllers){
      const p="sensor."+dev.prefix;
      const charge=this.observed(p+"_output_pack_power","W");
      const discharge=this.observed(p+"_pack_input_power","W");
      const count=this.observed(p+"_pack_num");
      if(charge!==null)measuredCharge.push(charge);
      if(discharge!==null)measuredDischarge.push(discharge);
      this.storageCard(cards,dev.name,[
        ["Batteries attendues",String(dev.expected)],
        ["Batteries indiquées par le capteur",count===null?"Indisponible":String(count)],
        ["Charge indiquée",this.fmt(charge,"W")],
        ["Décharge indiquée",this.fmt(discharge,"W")],
        ["État",count===null?"Données partielles":"Mesures reçues"]
      ],count===null);
    }
    for(const pack of packs){
      const lines=[
        ["Niveau",this.fmt(pack.soc,"%")],
        ["Puissance",this.fmt(pack.watts,"W")],
        ["Température",this.fmt(pack.temp,"°C")],
        ["Intensité",this.fmt(pack.current,"A")],
        ["Tension",this.fmt(pack.volts,"V")],
        ["Statut",pack.available?"Mesures disponibles":"Indisponible"]
      ];
      const card=this.storageCard(packsContainer,pack.family+" · "+pack.short,lines,!pack.available);
      if(pack.available){
        const gauge=document.createElement("div");gauge.className="battery-gauge";
        const fill=document.createElement("span");
        fill.style.width=Math.max(0,Math.min(100,pack.soc))+"%";
        gauge.append(fill);
        card.insertBefore(gauge,card.children[2]||null);
      }
    }
    const chargeTotal=measuredCharge.length===controllers.length?
      measuredCharge.reduce((a,b)=>a+b,0):null;
    const dischargeTotal=measuredDischarge.length===controllers.length?
      measuredDischarge.reduce((a,b)=>a+b,0):null;
    this.storageCard(summary,"Batteries suivies",[
      ["Disponibles",online.length+" / "+packs.length],
      ["Configuration attendue","14 batteries / 5 appareils"]
    ]);
    this.storageCard(summary,"SOC moyen observé",[
      ["Moyenne non pondérée",this.fmt(soc,"%")],
      ["Énergie disponible","Non calculée (capacités à valider)"]
    ]);
    this.storageCard(summary,"Flux de stockage",[
      ["Charge mesurée",this.fmt(chargeTotal,"W")],
      ["Décharge mesurée",this.fmt(dischargeTotal,"W")],
      ["Périmètre","5 appareils, totaux masqués si valeur manquante"]
    ]);
    const warning=document.createElement("p");
    warning.className="note";
    warning.textContent="Les puissances individuelles de batteries et les puissances des onduleurs ne sont pas additionnées entre elles. Le sens charge/décharge repose sur les libellés de l'intégration Zendure et reste à confirmer. Les références AB3000/AB3000X sont à vérifier.";
    summary.after(warning);
    // Keep only one disclaimer as hass pushes frequent state updates.
    const all=[...root.querySelectorAll(".storage-summary ~ p.note")];
    all.slice(0,-1).forEach(el=>el.remove());
  }
  renderAppliances(){
    const root=this.shadowRoot;
    const container=root.querySelector(".appliance-grid");
    if(!container)return;
    container.replaceChildren();
    const plugs=[
      {label:"Prise lave-linge",key:"laundry_plug",fallback:"switch.machine_a_laver_prise_1"},
      {label:"Machine à laver",key:"washing_machine_plug",fallback:"switch.machine_a_laver_socket_1"}
    ];
    for(const plug of plugs){
      const id=this.cfg?.[plug.key]||plug.fallback;
      const entity=this._hass?.states?.[id];
      const available=entity && ["on","off"].includes(entity.state);
      const status=!entity?"Entité introuvable":!available?"Indisponible":entity.state==="on"?"Allumée":"Éteinte";
      const card=this.storageCard(container,plug.label,[
        ["État",status],
        ["Entité",id],
        ["Action","Aucune — lecture seule"]
      ],!available);
      if(!this.cfg?.[plug.key]){
        const note=document.createElement("p");
        note.className="note";
        note.textContent="Affectation provisoire : à confirmer dans Solvya Home > Configurer.";
        card.append(note);
      }
    }
  }
  draw() {
    const root=this.shadowRoot;
    const a=this.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const project=([x,y,z])=>[320+2.4*(x*c-z*s),235+1.15*(x*s+z*c)-2.4*y];
    const depth=([x,y,z])=>x*s+z*c;
    const faces=[];
    const face=(vertices,color)=>faces.push({vertices,color,depth:vertices.reduce((acc,p)=>acc+depth(p),0)/vertices.length});
    const box=(x,y,z,w,h,d,cols)=>{
      const A=[x,y,z],B=[x+w,y,z],C=[x+w,y,z+d],D=[x,y,z+d];
      const E=[x,y+h,z],F=[x+w,y+h,z],G=[x+w,y+h,z+d],H=[x,y+h,z+d];
      face([A,B,F,E],cols[0]);face([B,C,G,F],cols[1]);face([C,D,H,G],cols[0]);face([D,A,E,H],cols[1]);face([E,F,G,H],cols[2]);
    };
    box(-85,-4,-70,170,4,140,["#36584d","#29483f","#527b60"]);
    box(-40,0,-28,80,40,56,["#d6d5ca","#a9b3b0","#e7e6dc"]);
    face([[-44,40,-32],[44,40,-32],[0,66,-32]],"#bbc1be");
    face([[-44,40,32],[44,40,32],[0,66,32]],"#bbc1be");
    face([[-44,40,-32],[0,66,-32],[0,66,32],[-44,40,32]],"#526775");
    face([[44,40,-32],[0,66,-32],[0,66,32],[44,40,32]],"#405766");
    for(let i=0;i<3;i++)for(let j=0;j<2;j++){
      const x=-39+j*17,z=-26+i*18;
      const roof=(x,z)=>[x,40+(x+44)*26/44+.6,z];
      face([roof(x,z),roof(x+15,z),roof(x+15,z+16),roof(x,z+16)],"#17638a");
    }
    // Technical shed and independent storage modules
    box(-77,0,8,19,32,28,["#71818e","#586b75","#334b56"]);
    const modules=Math.min(6,1+new Set(this.cfg?.battery_sources||[]).size);
    for(let i=0;i<modules;i++)box(-75+i%3*5,1+Math.floor(i/3)*9,11,4,8,13,["#287f70","#236458","#4a9b88"]);
    // Windows, terrace and a garage next to the house
    box(42,0,-12,37,27,42,["#c1d3d5","#a0b7bc","#697e88"]);
    box(50,1,29,25,3,14,["#4d6779","#405c71","#698ea6"]);
    box(-32,13,-29,16,19,2,["#38768f","#27617b","#7bc9d9"]);
    box(9,13,-29,16,19,2,["#38768f","#27617b","#7bc9d9"]);
    box(48,0,25,26,10,38,["#dbe5ed","#9eb1c0","#dbe5ed"]);
    box(52,10,34,18,8,18,["#3d6078","#28495f","#6c9ab4"]);
    box(57,18,36,9,3,14,["#2b5671","#28495f","#96b7cc"]);
    const mesh=root.getElementById("mesh");
    mesh.replaceChildren();
    for(const f of faces.sort((a,b)=>a.depth-b.depth)){
      const polygon=document.createElementNS("http://www.w3.org/2000/svg","polygon");
      polygon.setAttribute("points",f.vertices.map(v=>project(v).join(",")).join(" "));
      polygon.setAttribute("fill",f.color);
      polygon.setAttribute("stroke","#152d36");
      polygon.setAttribute("stroke-width",".6");
      mesh.append(polygon);
    }
    const nodes={solar:[-22,57,0],grid:[67,45,-45],battery:[-65,28,19],ev:[61,18,43],house:[0,20,0]};
    const flows=root.getElementById("flows");
    flows.replaceChildren();
    for(const key of ["solar","grid","battery","ev"]){
      const watts=this.power(key);
      if(watts===null || Math.abs(watts)<10) continue;
      const reverse=key==="ev" || (key==="grid" && ((watts>0)===root.getElementById("gridSign").checked)) || (key==="battery" && ((watts>0)===root.getElementById("batSign").checked));
      const [x,y]=project(nodes[key]),[u,v]=project(nodes.house);
      const path=document.createElementNS("http://www.w3.org/2000/svg","path");
      path.setAttribute("d","M"+x+" "+y+" L"+u+" "+v);
      path.setAttribute("stroke",key==="grid"?"#60a5fa":"#34d399");
      path.setAttribute("class","flow"+(reverse?" reverse":""));
      flows.append(path);
    }
    const labels=root.getElementById("labels");
    labels.replaceChildren();
    for(const [key,x,y,name] of [["solar",12,22,"Solaire"],["grid",470,22,"Réseau"],["battery",12,350,"Batteries"],["ev",470,350,"Voiture"]]){
      const label=document.createElementNS("http://www.w3.org/2000/svg","text");
      label.setAttribute("x",x);label.setAttribute("y",y);
      label.textContent=name+": "+this.value(key);
      labels.append(label);
    }
  }
}
if(!customElements.get("solvya-home-panel"))customElements.define("solvya-home-panel",SolvyaHomePanel);
