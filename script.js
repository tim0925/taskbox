(function(){
  "use strict";
  var STORE_KEY='flick.v3';
  var PER_BOX=30;

  var S={queue:[],done:[],total:0,days:{},lastDoneKey:null};
  var idSeq=1;

  function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify({S:S,idSeq:idSeq}));}catch(e){}}
  function load(){
    try{
      var raw=localStorage.getItem(STORE_KEY);if(!raw)return;
      var o=JSON.parse(raw);
      if(o&&o.S){S=Object.assign({queue:[],done:[],total:0,days:{},lastDoneKey:null},o.S);idSeq=o.idSeq||1;}
    }catch(e){}
  }
  function key(d){d=d||new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
  function todayKey(){return key();}
  function buzz(ms){if(navigator.vibrate){try{navigator.vibrate(ms);}catch(e){}}}
  function esc(s){return s.replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function $(id){return document.getElementById(id);}
  function reduceMotion(){return window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches;}

  // ---------- tabs ----------
  var tabs=Array.prototype.slice.call(document.querySelectorAll('.tab'));
  var panels={write:$('panel-write'),clear:$('panel-clear'),boxes:$('panel-boxes')};
  var order=['write','clear','boxes'];
  var tabInd=$('tabInd');
  function go(name){
    tabs.forEach(function(t){t.classList.toggle('active',t.dataset.tab===name);});
    order.forEach(function(n){panels[n].classList.toggle('active',n===name);});
    tabInd.style.transform='translateX('+(order.indexOf(name)*100)+'%)';
    if(name==='clear')renderClear();
    if(name==='boxes')renderBoxes();
  }
  tabs.forEach(function(t){t.addEventListener('click',function(){go(t.dataset.tab);});});

  // ---------- WRITE ----------
  var input=$('taskInput'),addBtn=$('addBtn'),queueEl=$('queue');
  input.addEventListener('input',function(){addBtn.disabled=input.value.trim()==='';});
  input.addEventListener('keydown',function(e){if(e.key==='Enter'&&input.value.trim())add();});
  addBtn.addEventListener('click',function(){if(input.value.trim())add();});
  function add(){
    var text=input.value.trim();if(!text)return;
    S.queue.push({id:idSeq++,text:text});
    input.value='';addBtn.disabled=true;buzz(8);
    renderQueue();updateBadges();save();input.focus();
  }
  function removeFromQueue(id){
    S.queue=S.queue.filter(function(q){return q.id!==id;});
    renderQueue();updateBadges();save();
  }
  function renderQueue(){
    $('queueCount').textContent=S.queue.length;
    if(S.queue.length===0){
      queueEl.innerHTML='<div class="empty"><span class="big">✎</span>Nothing yet.</div>';
      return;
    }
    queueEl.innerHTML=S.queue.map(function(q){
      return '<div class="qitem"><span class="grip"></span><span class="qtext">'+esc(q.text)+'</span><button class="del" data-id="'+q.id+'" aria-label="Remove">×</button></div>';
    }).join('');
    Array.prototype.forEach.call(queueEl.querySelectorAll('.del'),function(b){
      b.addEventListener('click',function(){removeFromQueue(+b.dataset.id);});
    });
  }

  // ---------- CLEAR ----------
  var clearlist=$('clearlist');
  function renderClear(){
    if(S.queue.length===0){
      clearlist.innerHTML='<div class="empty"><span class="big">✓</span>All clear.</div>';
      return;
    }
    clearlist.innerHTML=S.queue.map(function(q){
      return '<div class="titem" data-id="'+q.id+'">'+
        '<span class="ttext">'+esc(q.text)+'</span>'+
        '<button class="done-btn" aria-label="Done">'+
          '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 6"/></svg>Done'+
        '</button></div>';
    }).join('');
    Array.prototype.forEach.call(clearlist.querySelectorAll('.titem'),function(row){
      row.querySelector('.done-btn').addEventListener('click',function(){onComplete(row);});
    });
  }
  function onComplete(row){
    var id=+row.dataset.id;
    var item=S.queue.find(function(q){return q.id===id;});
    if(!item)return;
    var prev=S.total;
    var btn=row.querySelector('.done-btn');
    var r=btn.getBoundingClientRect();
    var ox=r.left+r.width/2, oy=r.top+r.height/2;

    S.queue=S.queue.filter(function(q){return q.id!==id;});
    recordDone(item.text);

    btn.classList.add('fire');
    var boxed=justCrossedBox(prev,S.total);
    if(boxed){
      window.__freshBox=true;
      buzz([20,40,20,40,20,60,30]);
      celebrate(ox,oy,true);
    }else{
      buzz([14,28,14]);
      celebrate(ox,oy,false);
    }
    flashToday();
    updateBadges();save();
    row.classList.add('clearing');
    setTimeout(function(){
      if(S.queue.length===0)renderClear();else row.remove();
    },340);
  }
  function recordDone(text){
    var k=todayKey();
    S.done.unshift({text:text,t:Date.now()});
    if(S.done.length>1000)S.done.pop();
    S.total++;
    S.days[k]=(S.days[k]||0)+1;
    S.lastDoneKey=k;
    $('todayCount').textContent=S.days[todayKey()]||0;
  }

  /* ============================================================
     REWARD FX  — canvas-confetti (smooth, GPU-friendly) + CSS pulses
     ============================================================ */
  var praise=['Nice','Yes','Boom','Clean','Sharp','Crisp','Done!','Snap'];
  var FX_COLORS=['#FF6B2C','#FFB02C','#7C9070','#E8D9BC','#E04E12','#FFD56B'];
  var GOLD=['#F4C76B','#FFE08A','#D8A765','#FFF0C2','#C8975A','#FFD56B'];

  // dedicated high-z canvas so confetti always sits above the UI
  var _confetti=null;
  function confettiFn(){
    if(_confetti)return _confetti;
    if(typeof confetti==='undefined')return null;
    var c=document.createElement('canvas');
    c.className='fx-canvas';
    document.body.appendChild(c);
    _confetti=confetti.create(c,{resize:true,useWorker:true});
    return _confetti;
  }

  function celebrate(x,y,big){
    screenFlash(big);
    shockwave(x,y,big);
    if(big)shockwave(x,y,big,1);
    popLabel(x,y,big);

    if(reduceMotion())return;
    var fire=confettiFn();
    if(!fire)return;

    if(big){
      bigFinale(fire);
      return;
    }

    // Keep the tactile ring/flash/pop at the tap point, but launch confetti
    // from a CENTERED origin pulled toward mid-screen so nothing flies off the
    // right edge where the Done button sits. Aim upward into the visible area.
    var raw=x/window.innerWidth;
    var ox=Math.min(0.7,Math.max(0.3,raw*0.35+0.4)); // clamp toward center
    var oy=0.62; // launch from lower-middle so the arc fills the screen

    // main upward fountain
    fire({
      particleCount:50, startVelocity:52, spread:70, angle:90,
      origin:{x:ox,y:oy}, colors:FX_COLORS,
      ticks:160, gravity:1.0, scalar:1.0, decay:0.92,
      shapes:['square','circle']
    });
    // two angled cannons fanning left and right, kept on-screen
    fire({
      particleCount:22, startVelocity:48, spread:55, angle:62,
      origin:{x:ox,y:oy}, colors:FX_COLORS,
      ticks:150, gravity:0.95, scalar:0.9
    });
    fire({
      particleCount:22, startVelocity:48, spread:55, angle:118,
      origin:{x:ox,y:oy}, colors:FX_COLORS,
      ticks:150, gravity:0.95, scalar:0.9
    });
    // tall streamer ribbons straight up
    fire({
      particleCount:14, startVelocity:62, spread:34, angle:90,
      origin:{x:ox,y:oy}, colors:FX_COLORS,
      ticks:180, gravity:0.8, scalar:1.4, decay:0.94, drift:0.3
    });
  }

  function bigFinale(fire){
    // 1) gold cannon burst from both lower corners
    var end=Date.now()+900;
    (function frame(){
      fire({particleCount:7,angle:60,spread:62,startVelocity:60,origin:{x:0,y:0.9},colors:GOLD,scalar:1.1,gravity:1});
      fire({particleCount:7,angle:120,spread:62,startVelocity:60,origin:{x:1,y:0.9},colors:GOLD,scalar:1.1,gravity:1});
      if(Date.now()<end)requestAnimationFrame(frame);
    })();
    // 2) center supernova
    fire({particleCount:120,spread:160,startVelocity:48,origin:{x:0.5,y:0.5},colors:GOLD,ticks:200,scalar:1.2,gravity:0.9,decay:0.93});
    // 3) staggered fireworks across the top
    var shots=[{x:0.25,d:180},{x:0.5,d:360},{x:0.75,d:540},{x:0.4,d:720},{x:0.6,d:880}];
    shots.forEach(function(s){
      setTimeout(function(){
        fire({particleCount:80,spread:360,startVelocity:32,origin:{x:s.x,y:0.35},colors:GOLD,ticks:160,scalar:1,gravity:0.8,decay:0.92,shapes:['circle','square']});
      },s.d);
    });
    // 4) ribbon downpour from the top edge
    setTimeout(function(){
      fire({particleCount:40,angle:270,spread:120,startVelocity:30,origin:{x:0.5,y:-0.1},colors:GOLD,ticks:260,scalar:1.4,gravity:0.6,decay:0.95,drift:0.6});
    },120);
  }

  // ---- CSS-driven accents (cheap, smooth) ----
  function screenFlash(big){
    var f=document.createElement('div');
    f.className='fx-flash'+(big?' gold':'');
    document.body.appendChild(f);
    f.animate(
      [{opacity:0},{opacity:big?.55:.30,offset:.12},{opacity:0}],
      {duration:big?560:300,easing:'ease-out'}
    ).onfinish=function(){f.remove();};
  }
  function shockwave(x,y,big,delayed){
    var s=big?(delayed?170:120):80;
    var w=document.createElement('div');
    w.className='fx-ring'+(big?' gold':'');
    w.style.left=x+'px';w.style.top=y+'px';
    document.body.appendChild(w);
    w.animate([
      {transform:'translate(-50%,-50%) scale(.2)',opacity:.95,borderWidth:'6px'},
      {transform:'translate(-50%,-50%) scale('+(s/20)+')',opacity:0,borderWidth:'1px'}
    ],{duration:big?760:520,delay:delayed?120:0,easing:'cubic-bezier(.15,.6,.3,1)'}).onfinish=function(){w.remove();};
  }
  function popLabel(x,y,big){
    var b=document.createElement('div');
    b.className='fx-pop'+(big?' gold':'');
    b.textContent=big?'BOX PACKED':(Math.random()<0.5?praise[Math.floor(Math.random()*praise.length)]:'＋1');
    // keep the label fully on-screen even when the tap is near the right edge
    var lx=Math.min(window.innerWidth-90,Math.max(90,x));
    b.style.left=lx+'px';b.style.top=(y-10)+'px';
    document.body.appendChild(b);
    b.animate([
      {transform:'translate(-50%,-50%) scale(.5)',opacity:0},
      {transform:'translate(-50%,-110%) scale('+(big?1.3:1.08)+')',opacity:1,offset:.25},
      {transform:'translate(-50%,-150%) scale(1)',opacity:1,offset:.7},
      {transform:'translate(-50%,-240%) scale(.95)',opacity:0}
    ],{duration:big?1300:950,easing:'cubic-bezier(.2,.7,.3,1)'}).onfinish=function(){b.remove();};
  }
  function flashToday(){
    var el=$('todayCount');
    el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');
  }

  // ---------- BOXES ----------
  function boxSVG(){
    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">'+
      '<defs><linearGradient id="bf" x1="0" y1="0" x2="0" y2="1">'+
      '<stop offset="0" stop-color="#D8A765"/><stop offset="1" stop-color="#B07E40"/></linearGradient>'+
      '<linearGradient id="bs" x1="0" y1="0" x2="0" y2="1">'+
      '<stop offset="0" stop-color="#B8853F"/><stop offset="1" stop-color="#8F6328"/></linearGradient></defs>'+
      '<path d="M10 18 L32 8 L54 18 L32 28 Z" fill="#E0B576"/>'+
      '<path d="M10 18 L32 28 L32 56 L10 46 Z" fill="url(#bs)"/>'+
      '<path d="M54 18 L32 28 L32 56 L54 46 Z" fill="url(#bf)"/>'+
      '<path d="M32 28 L32 56" stroke="#7A5320" stroke-width="1.4" opacity=".5"/>'+
      '<path d="M22 13 L44 23" stroke="#C99A56" stroke-width="2.4" opacity=".7"/>'+
      '<path d="M21 17.5 L43 28 L43 24.5 L21 14 Z" fill="#EBD4A6" opacity=".75"/>'+
      '</svg>';
  }
  function renderBoxes(){
    $('recTotal').textContent=S.total;
    var inProgress=S.total%PER_BOX;
    var boxes=Math.floor(S.total/PER_BOX);

    $('progNow').textContent=inProgress;
    var grid=$('progGrid');
    if(grid.children.length!==PER_BOX){
      grid.innerHTML='';
      for(var i=0;i<PER_BOX;i++){var c=document.createElement('div');c.className='cell';grid.appendChild(c);}
    }
    for(var j=0;j<PER_BOX;j++){
      grid.children[j].classList.toggle('fill',j<inProgress);
    }

    $('boxCount').textContent=boxes;
    var bg=$('boxGrid');
    if(boxes===0){
      bg.innerHTML='<div class="boxes-empty" style="grid-column:1/-1">Pack 30 tasks to seal your first box.</div>';
      return;
    }
    var html='';
    for(var b=0;b<boxes;b++){html+=boxSVG();}
    bg.innerHTML=html;
    if(window.__freshBox){
      var last=bg.lastElementChild;
      if(last)last.classList.add('fresh');
      window.__freshBox=false;
    }
  }
  function justCrossedBox(prevTotal,newTotal){
    return Math.floor(newTotal/PER_BOX)>Math.floor(prevTotal/PER_BOX);
  }

  // ---------- wipe ----------
  $('wipeBtn').addEventListener('click',function(){
    if(!confirm('Reset everything? This cannot be undone.'))return;
    S={queue:[],done:[],total:0,days:{},lastDoneKey:null};idSeq=1;
    $('todayCount').textContent='0';
    renderQueue();renderClear();renderBoxes();updateBadges();save();
  });

  // ---------- badges ----------
  function updateBadges(){
    var b=$('clearBadge');var n=S.queue.length;
    b.textContent=n;b.classList.toggle('hide',n===0);
  }

  // ---------- init ----------
  load();
  $('todayCount').textContent=S.days[todayKey()]||0;
  renderQueue();updateBadges();go('write');
})();
