class SolvyaHomePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.angle = 35;
    this.cfg = null;
    this.loading = false;
    this.night = false;
  }
  set hass(hass) {
    this._hass = hass;
    if (!this.cfg && !this.loading) {
      this.loading = true;
      hass.callWS({type:"solvya_home/config"}).then((config)=>{
        this.cfg = config;
        this.render();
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
  value(key) {
    const value = this.number(key);
    const unit = this.entity(key)?.attributes?.unit_of_measurement || "";
    return value === null ? "—" : value.toLocaleString("fr-FR", {maximumFractionDigits:1}) + " " + unit;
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
        input{accent-color:#34d399}
        .flow{stroke-dasharray:6 9;animation:travel 1.4s linear infinite}
        .reverse{animation-direction:reverse}
        @keyframes travel{to{stroke-dashoffset:-30}}
        @media(prefers-reduced-motion:reduce){.flow{animation:none}}
        .note{font-size:12px;margin-top:12px}
      </style>
      <main>
        <header><span style="font-size:36px">☀️</span><div><h1>SOLVYA HOME</h1><small>Votre énergie. Votre autonomie. — Bêta V0.2.1</small></div></header>
        <div class="hero">
          <div class="controls">
            <strong>Ma maison isométrique</strong>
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
          <p class="note">Les conventions de signe ne sont pas encore enregistrées. Lecture seule : aucune commande n'est envoyée.</p>
        </div>
        <div class="tiles"></div>
        <p class="note">Les données proviennent directement de vos capteurs Home Assistant. « — » signifie donnée absente.</p>
      </main>`;
      const slider=root.getElementById("angle");
      slider.oninput=()=>{this.angle=Number(slider.value);this.draw();};
      root.getElementById("left").onclick=()=>{this.angle=(this.angle+345)%360;slider.value=this.angle;this.draw();};
      root.getElementById("right").onclick=()=>{this.angle=(this.angle+15)%360;slider.value=this.angle;this.draw();};
      root.getElementById("night").onclick=()=>{
        this.night=!this.night;
        root.querySelector(".hero").style.background=this.night?"#080f22":"";
        this.draw();
      };
      for(const id of ["gridSign","batSign"]) root.getElementById(id).onchange=()=>this.draw();
      const names={solar:"☀ Production solaire",grid:"⚡ Réseau",house:"⌂ Maison",battery:"▣ Batteries",soc:"% Niveau de charge",ev:"↯ Véhicule électrique",water:"♨ Chauffe-eau"};
      for(const [key,label] of Object.entries(names)) {
        const tile=document.createElement("div");
        tile.className="tile";
        const title=document.createElement("small");
        title.textContent=label;
        const val=document.createElement("div");
        val.className="val";
        val.dataset.key=key;
        tile.append(title,val);
        root.querySelector(".tiles").append(tile);
      }
    }
    for(const val of root.querySelectorAll(".val")) val.textContent=this.value(val.dataset.key);
    this.draw();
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
    box(-72,0,10,15,28,18,["#879da5","#607781","#34d399"]);
    box(48,0,25,26,10,38,["#dbe5ed","#9eb1c0","#dbe5ed"]);
    box(52,10,34,18,8,18,["#3d6078","#28495f","#6c9ab4"]);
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
      const watts=this.watts(key);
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
