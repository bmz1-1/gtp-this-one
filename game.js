(() => {
'use strict';
const canvas = document.getElementById('arena');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const MAX_UNITS = 10000;
const rand = (a,b) => Math.floor(Math.random()*(b-a+1))+a;
const pick = a => a[Math.floor(Math.random()*a.length)];
const traits = [
  {name:'Vampiric',color:'#4ade80',desc:'Heals for 10% of damage dealt.',life:true},
  {name:'Glass Cannon',color:'#fb5252',desc:'+50% damage, -50% health.',damage:1.5,hp:.5},
  {name:'Tank',color:'#60a5fa',desc:'+50% health, -20% movement speed.',hp:1.5,speed:.8},
  {name:'Sniper',color:'#c084fc',desc:'Attacks from further away.',range:2}
];
const upgradeDefs = [
  {id:'might',icon:'⚔',name:'Greater Might',desc:'All legion damage +15%.',base:12,scale:1.55,apply:g=>g.bonusDamage*=1.15},
  {id:'vitality',icon:'✚',name:'Vitality',desc:'All legion health +20%.',base:12,scale:1.55,apply:g=>g.bonusHealth*=1.2},
  {id:'haste',icon:'➤',name:'Quickened Strikes',desc:'Attack speed +12%.',base:16,scale:1.6,apply:g=>g.bonusRate*=1.12},
  {id:'fortune',icon:'✧',name:'Essence Harvest',desc:'Earn 25% more Essence.',base:20,scale:1.7,apply:g=>g.bonusXP*=1.25},
  {id:'reach',icon:'◎',name:'Hunter Instinct',desc:'Attack range +18%.',base:18,scale:1.6,apply:g=>g.bonusRange*=1.18},
  {id:'flame',icon:'♨',name:'Fire Magic',desc:'Attacks deal a bonus burst of damage.',base:35,scale:1.85,apply:g=>g.bonusFire+=5},
  {id:'income',icon:'◈',name:'Essence Refinery',desc:'Generate +0.5 Essence every second.',base:90,scale:1.7,apply:g=>g.passive+=.5}
];
class Pool {
  constructor(factory){this.factory=factory;this.free=[]}
  get(){return this.free.pop()||this.factory()}
  release(item){this.free.push(item)}
}
class GameManager {
  constructor(){
    this.units=[];this.enemies=[];this.particles=[];this.xp=50;this.kills=0;this.level=1;this.levelXP=0;this.wave=1;this.paused=false;this.passive=0;this.spawnClock=0;this.waveKills=0;
    this.bonusDamage=1;this.bonusHealth=1;this.bonusRate=1;this.bonusXP=1;this.bonusRange=1;this.bonusFire=0;
    this.upgrades=Object.fromEntries(upgradeDefs.map(x=>[x.id,0]));
    this.unitPool=new Pool(()=>({}));this.enemyPool=new Pool(()=>({}));
    this.last=performance.now();this.shake=0;this.spawnClock=0;
    this.resize();window.addEventListener('resize',()=>this.resize());
    this.loadSave();this.bind();this.renderUpgrades();this.updateUI();requestAnimationFrame(t=>this.loop(t));
  }
  resize(){
    const r=canvas.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.floor(r.width*d));canvas.height=Math.max(1,Math.floor(r.height*d));
    ctx.setTransform(d,0,0,d,0,0);this.w=r.width;this.h=r.height;
  }
  bind(){
    $('summonBtn').addEventListener('click',()=>this.summon());
    
    $('pauseBtn').addEventListener('click',()=>{this.paused=!this.paused;$('pauseBtn').textContent=this.paused?'▶ Resume':'Ⅱ Pause'});
  }
  loadSave(){try{const s=JSON.parse(localStorage.getItem('legion-one-save')||'{}');this.xp=s.xp??50;this.kills=s.kills??0;this.level=s.level??1;this.wave=s.wave??1;this.levelXP=s.levelXP??0;this.upgrades={...this.upgrades,...s.upgrades};for(const d of upgradeDefs)for(let i=0;i<(this.upgrades[d.id]||0);i++)d.apply(this)}catch(e){}}
  save(){try{localStorage.setItem('legion-one-save',JSON.stringify({xp:this.xp,kills:this.kills,level:this.level,wave:this.wave,levelXP:this.levelXP,upgrades:this.upgrades}))}catch(e){}}
  summonCost(){return Math.floor(50*Math.pow(1.16,Math.min(35,this.units.length)))}
  checkLevel(){while(this.levelXP>=this.level*25){this.levelXP-=this.level*25;this.level++;this.say('LEVEL UP! You reached level '+this.level+'.')}}
  clearWave(){this.wave++;this.xp+=10+this.wave*2;this.say('Wave '+(this.wave-1)+' cleared! Bonus Essence awarded.');this.updateUI();this.save();}
  summon(){
    const cost=this.summonCost();if(this.xp<cost){this.say('Not enough Essence. Defeat more enemies.');return}this.xp-=cost;
    if(this.units.length>=MAX_UNITS){this.say('Legion limit reached: 10,000 units.');return}
    const u=this.unitPool.get(),trait=pick(traits);
    Object.assign(u,{x:this.w*.5+rand(-75,75),y:this.h*.5+rand(-75,75),str:rand(10,100),agi:rand(10,100),int:rand(10,100),trait,hp:100*this.bonusHealth*(trait.hp||1),maxHp:100*this.bonusHealth*(trait.hp||1),attack:0,angle:0,radius:5+Math.random()*2});
    this.units.push(u);this.shake=Math.max(this.shake,3.5);this.burst(u.x,u.y,trait.color,9);$('hint').classList.add('hidden');
    if(!this.enemies.length)this.spawnEnemy();
    this.say('Recruited '+trait.name+' fighter.');this.save();
    this.updateUI();
  }
  spawnEnemy(){
    if(this.enemies.length>=180){this.say('The arena is already full of enemies.');return}
    const e=this.enemyPool.get(),edge=rand(0,3);
    const x=edge===0?12:edge===1?this.w-12:rand(12,Math.max(13,this.w-12));
    const y=edge===2?12:edge===3?this.h-12:rand(12,Math.max(13,this.h-12));
    Object.assign(e,{x,y,hp:90+this.level*12,maxHp:90+this.level*12,attack:0,radius:8,speed:20+this.level*.4});
    this.enemies.push(e);this.updateUI();
  }
  nearest(x,y){
    let best=null,dist=Infinity;
    for(const e of this.enemies){const dx=e.x-x,dy=e.y-y,d=dx*dx+dy*dy;if(d<dist){dist=d;best=e}}
    return best;
  }
  nearestUnit(x,y){
    let best=null,dist=Infinity;
    for(const u of this.units){const dx=u.x-x,dy=u.y-y,d=dx*dx+dy*dy;if(d<dist){dist=d;best=u}}
    return best;
  }
  damageEnemy(e,amount,u){
    e.hp-=amount;this.burst(e.x,e.y,u.trait.color,4);
    if(u.trait.life)u.hp=Math.min(u.maxHp,u.hp+amount*.10);
    if(e.hp<=0){const i=this.enemies.indexOf(e);if(i>=0)this.enemies.splice(i,1);this.enemyPool.release(e);this.kills++;const reward=Math.round((8+this.wave)*this.bonusXP);this.xp+=reward;this.levelXP+=reward;this.waveKills++;this.checkLevel();this.burst(e.x,e.y,'#f6c86b',12);this.shake=Math.max(this.shake,2.5);this.updateUI();if(!this.enemies.length)this.clearWave()}
  }
  burst(x,y,color,n){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=25+Math.random()*100;this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.25+Math.random()*.35,max:.6,color})}}
  update(dt){
    if(this.paused)return;
    // Enemy waves arrive automatically; no manual spawn control.
    this.xp+=this.passive*dt;this.spawnClock+=dt;if(this.spawnClock>1.8&&this.units.length&&this.enemies.length<Math.min(60,8+this.wave*2)){this.spawnClock=0;for(let n=0;n<Math.min(3+Math.floor(this.wave/2),8);n++)this.spawnEnemy()}
    for(const u of this.units){
      const e=this.nearest(u.x,u.y);if(!e)continue;
      const dx=e.x-u.x,dy=e.y-u.y,d=Math.hypot(dx,dy)||1,range=(24+u.agi*.16)*this.bonusRange*(u.trait.range||1);
      u.angle=Math.atan2(dy,dx);
      if(d>range){const speed=(25+u.agi*.55)*(u.trait.speed||1);u.x+=dx/d*speed*dt;u.y+=dy/d*speed*dt}
      else{u.attack-=dt;if(u.attack<=0){u.attack= Math.max(.22,1.25/(1+u.agi/85)/this.bonusRate)/(u.trait.speed||1);const dmg=(5+u.str*.23+u.int*.07)*this.bonusDamage*(u.trait.damage||1)+this.bonusFire;this.burst(e.x,e.y,u.trait.color,7);this.damageEnemy(e,dmg,u)}}
    }
    for(const e of this.enemies){
      const u=this.nearestUnit(e.x,e.y);if(!u)continue;
      const dx=u.x-e.x,dy=u.y-e.y,d=Math.hypot(dx,dy)||1;
      if(d>e.radius+u.radius+2){e.x+=dx/d*e.speed*dt;e.y+=dy/d*e.speed*dt}
      else{e.attack-=dt;if(e.attack<=0){e.attack=.9;e.hp-=0;u.hp-=7+this.level*.25;this.burst(u.x,u.y,'#fb7185',2);if(u.hp<=0){const i=this.units.indexOf(u);if(i>=0){this.units.splice(i,1);this.unitPool.release(u);this.burst(u.x,u.y,'#fb7185',10);this.shake=Math.max(this.shake,3);this.updateUI()}}}}
    }
    for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.97;p.vy*=.97;p.life-=dt;if(p.life<=0)this.particles.splice(i,1)}
    this.shake=Math.max(0,this.shake-dt*8);
  }
  draw(){
    const w=this.w,h=this.h;ctx.save();
    if(this.shake)ctx.translate((Math.random()-.5)*this.shake*2,(Math.random()-.5)*this.shake*2);
    ctx.clearRect(-10,-10,w+20,h+20);
    ctx.fillStyle='#0a1220';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#18253a';ctx.lineWidth=1;
    for(let x=0;x<w;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
    for(let y=0;y<h;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
    const grd=ctx.createRadialGradient(w/2,h/2,20,w/2,h/2,Math.max(w,h)*.7);grd.addColorStop(0,'#17274422');grd.addColorStop(1,'#03071299');ctx.fillStyle=grd;ctx.fillRect(0,0,w,h);
    // Enemies: bright little monsters with visible eyes and health bars.
    for(const e of this.enemies){
      ctx.save();ctx.shadowColor='#fb7185';ctx.shadowBlur=13;ctx.fillStyle='#fb7185';
      ctx.beginPath();ctx.arc(e.x,e.y,e.radius,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle='#451522';ctx.beginPath();ctx.arc(e.x-3,e.y-2,1.5,0,Math.PI*2);ctx.arc(e.x+3,e.y-2,1.5,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#25111b';ctx.fillRect(e.x-9,e.y-14,18,3);ctx.fillStyle='#fda4af';ctx.fillRect(e.x-9,e.y-14,18*Math.max(0,e.hp/e.maxHp),3);
      ctx.restore();
    }
    // Legion sprites: colorful bodies, eyes, a tiny sword, trait labels and health bars.
    for(const u of this.units){
      ctx.save();ctx.shadowColor=u.trait.color;ctx.shadowBlur=10;ctx.fillStyle=u.trait.color;
      ctx.beginPath();ctx.arc(u.x,u.y,u.radius+1,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.strokeStyle='#f8fafc';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#101827';ctx.beginPath();ctx.arc(u.x-2.5,u.y-1.5,1.15,0,Math.PI*2);ctx.arc(u.x+2.5,u.y-1.5,1.15,0,Math.PI*2);ctx.fill();
      // Tiny sword icon points in the direction of the current target.
      ctx.translate(u.x,u.y);ctx.rotate(u.angle||0);ctx.strokeStyle='#f8fafc';ctx.lineWidth=1.8;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(4,-4);ctx.lineTo(10,-10);ctx.moveTo(6,-6);ctx.lineTo(10,-6);ctx.moveTo(8,-8);ctx.lineTo(8,-12);ctx.stroke();
      ctx.restore();
      ctx.save();ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.fillStyle=u.trait.color;ctx.shadowColor='#000';ctx.shadowBlur=4;
      ctx.fillText(u.trait.name,u.x,u.y-u.radius-8);ctx.shadowBlur=0;
      if(u.hp<u.maxHp){ctx.fillStyle='#1c293a';ctx.fillRect(u.x-8,u.y-11,16,2.5);ctx.fillStyle='#6ee7a8';ctx.fillRect(u.x-8,u.y-11,16*Math.max(0,u.hp/u.maxHp),2.5)}
      ctx.restore();
    }
    for(const p of this.particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,2.2,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
    ctx.restore();
  }
  renderUpgrades(){
    $('upgradeList').innerHTML='';
    for(const d of upgradeDefs){const level=this.upgrades[d.id],cost=Math.floor(d.base*Math.pow(d.scale,level));const b=document.createElement('button');b.className='upgrade'+(level>=12?' maxed':'');b.innerHTML='<span class="upgrade-icon">'+d.icon+'</span><span class="upgrade-copy"><strong>'+d.name+' · Lv '+level+'</strong><small>'+d.desc+'</small></span><span class="upgrade-cost">'+(level>=12?'MAX':cost+' XP')+'</span>';b.disabled=level>=12||this.xp<cost;b.addEventListener('click',()=>this.buyUpgrade(d));$('upgradeList').appendChild(b)}
  }
  buyUpgrade(d){const level=this.upgrades[d.id],cost=Math.floor(d.base*Math.pow(d.scale,level));if(level>=12||this.xp<cost)return;this.xp-=cost;this.upgrades[d.id]++;d.apply(this);this.say(d.name+' upgraded to level '+(level+1)+'.');this.renderUpgrades();this.updateUI();this.save()}
  updateUI(){
    if($('stageName')){$('stageName').textContent=this.level<5?'THE OUTSKIRTS':this.level<10?'THE FORGOTTEN RUINS':this.level<20?'THE ASHEN WASTES':'THE VOID FRONTIER';$('levelFill').style.width=Math.min(100,this.levelXP/(this.level*25)*100)+'%';$('levelProgress').textContent=this.levelXP+' / '+(this.level*25)+' XP TO LEVEL '+(this.level+1);$('waveLabel').textContent='WAVE '+this.wave;$('waveStat').textContent=this.wave;}
    $('xp').textContent=Math.floor(this.xp).toLocaleString();if($('income'))$('income').textContent='+'+this.passive.toFixed(1)+' / sec';$('unitCount').textContent=this.units.length.toLocaleString()+' / 10,000';$('kills').textContent=this.kills.toLocaleString();$('enemyCount').textContent=this.enemies.length;$('level').textContent=this.level;
    const avg=this.units.length?this.units.reduce((s,u)=>s+u.str+u.agi+u.int,0)/(this.units.length*3):0;$('power').textContent=Math.round(avg*this.bonusDamage);
    $('strongest').textContent=this.units.length?Math.max(...this.units.map(u=>u.str+u.agi+u.int)):'—';$('skillPoints').textContent=Math.floor(this.xp)+' XP';
    $('summonBtn').disabled=this.units.length>=MAX_UNITS||this.xp<this.summonCost();$('summonBtn').innerHTML='✦ Summon unit <span>'+this.summonCost()+' ESSENCE</span>';this.renderUpgrades();this.save();
  }
  say(msg){$('feed').innerHTML='<span class="feed-dot"></span> '+msg}
  loop(now){const dt=Math.min((now-this.last)/1000,.04);this.last=now;this.update(dt);this.draw();requestAnimationFrame(t=>this.loop(t))}
}
new GameManager();
})();