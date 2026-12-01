const $ = id => document.getElementById(id);
let model, webcam, on = false, mode = "assist";
let board = [], done = new Set(), state = "idle", t0 = 0, hold = {n:null, s:0}, lastSpoken = "", stableName = "", stableSince = 0;

function showErr(e){ $("msg").textContent = (e && e.message) ? e.message : String(e); $("camBtn").disabled = false; }
function shortName(n){ return n === "xanh dương, lam" ? "xanh dương" : n; }

async function startCam(){
    if(on) return;
    $("msg").textContent = "";
    if(MODEL_URL.indexOf("DÁN") === 0) throw new Error("Chưa dán link mô hình vào biến MODEL_URL trong code.");
    $("camBtn").disabled = true; $("cam").textContent = "Đang tải mô hình…";
    model = await tmImage.load(MODEL_URL + "model.json", MODEL_URL + "metadata.json");
    webcam = new tmImage.Webcam(300, 300, false);
    await webcam.setup({facingMode:"environment"});
    await webcam.play();
    $("cam").textContent = ""; $("cam").appendChild(webcam.canvas);
    on = true; $("camBtn").classList.add("hide");
    requestAnimationFrame(loop);
}
async function loop(){
    if(!on) return;
    try{
    webcam.update();
    const p = await model.predict(webcam.canvas);
    mode === "assist" ? doAssist(p) : doGame(p);
    }catch(e){ showErr(e); }
    requestAnimationFrame(loop);
}
function setMode(m){
    mode = m; $("layout").dataset.mode = m;
    $("tA").classList.toggle("on", m==="assist"); $("tG").classList.toggle("on", m==="game");
    $("assist").classList.toggle("hide", m!=="assist"); $("game").classList.toggle("hide", m!=="game");
    if(m==="assist") resetGame(); else speechSynthesis.cancel();
}

/* ---------- Trợ lý màu ---------- */
function doAssist(p){
    const s = [...p].sort((a,b)=>b.probability-a.probability);
    const top = s[0], pct = Math.round(top.probability*100);
    $("top3").innerHTML = s.slice(0,3).map(x=>{const v=Math.round(x.probability*100);
    return `<div class="bar"><span>${shortName(x.className)}</span><i><b style="width:${v}%"></b></i><span>${v}%</span></div>`}).join("");
    if(top.probability < 0.6){
    $("cname").textContent = "Chưa chắc chắn"; $("cconf").textContent = "Thử đưa vật lại gần hơn hoặc ra chỗ sáng hơn";
    $("sw").style.background = ""; stableName = ""; return;
    }
    const n = shortName(top.className);
    $("cname").textContent = n; $("cconf").textContent = "Độ chắc chắn " + pct + "%";
    $("sw").style.background = HEX[top.className] || "#f6f7f9";
    const now = performance.now();
    if(n !== stableName){ stableName = n; stableSince = now; }
    if($("speak").checked && now - stableSince > 800 && n !== lastSpoken){
    lastSpoken = n; speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance("Màu " + n); u.lang = "vi-VN"; speechSynthesis.speak(u);
    }
    if(now - stableSince > 800 && n === lastSpoken) return;
}

/* ---------- Bingo ---------- */
function rng(seed){ return function(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } }
function makeBoard(code){
    let h = 0; for(const c of code) h = (h*31 + c.charCodeAt(0)) | 0;
    const r = rng(h), a = POOL.slice();
    for(let i=a.length-1;i>0;i--){ const j = Math.floor(r()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; }
    return a.slice(0,9);
}
function drawGrid(){
    $("grid").innerHTML = board.map((n,i)=>{
    const hex = HEX[n], dark = ["đen","nâu","tím","đỏ","xanh lá","xanh dương, lam"].includes(n);
    return `<div class="cell" id="c${i}" style="background:${hex};color:${dark?'#fff':'#1f2328'}">${shortName(n)}<div class="p"></div></div>`;
    }).join("");
}
async function startGame(){
    try{ await startCam(); }catch(e){ return showErr(e); }
    const code = ($("room").value || "").trim() || "0000";
    board = makeBoard(code); done = new Set(); hold = {n:null,s:0};
    drawGrid(); $("setup").classList.add("hide"); $("end").classList.add("hide"); $("play").classList.remove("hide");
    $("prog").textContent = "0/9 ô"; $("timer").textContent = GAME_SEC.toFixed(1); $("seeing").innerHTML = "&nbsp;";
    state = "count";
    let n = 3; const el = document.createElement("div"); el.className = "count"; el.textContent = n; $("cam").appendChild(el);
    const iv = setInterval(()=>{ n--; if(n>0){ el.textContent = n; } else { clearInterval(iv); el.remove(); state = "run"; t0 = performance.now(); tick(); } }, 1000);
}
function tick(){
    if(state !== "run") return;
    const left = GAME_SEC - (performance.now()-t0)/1000;
    if(left <= 0){ $("timer").textContent = "0.0"; return finish(false); }
    $("timer").textContent = left.toFixed(1);
    requestAnimationFrame(tick);
}
function doGame(p){
    if(state !== "run") return;
    const top = [...p].sort((a,b)=>b.probability-a.probability)[0];
    const i = board.indexOf(top.className);
    if(top.probability >= MIN_P && i >= 0 && !done.has(i)){
    const now = performance.now();
    if(hold.n !== i){ hold = {n:i, s:now}; }
    const f = Math.min(1,(now-hold.s)/HOLD_MS);
    $("c"+i).querySelector(".p").style.width = (f*100)+"%";
    $("seeing").textContent = "Đang nhận: " + shortName(top.className);
    if(f >= 1){ done.add(i); $("c"+i).classList.add("done"); hold = {n:null,s:0};
        $("prog").textContent = done.size + "/9 ô";
        const w = LINES.find(l => l.every(k => done.has(k)));
        if(w){ w.forEach(k => $("c"+k).classList.add("line")); finish(true); }
    }
    } else {
    if(hold.n !== null){ $("c"+hold.n).querySelector(".p").style.width = "0"; hold = {n:null,s:0}; }
    $("seeing").innerHTML = top.probability >= 0.6 ? "Đang thấy: " + shortName(top.className) : "&nbsp;";
    }
}
function finish(win){
    const sec = ((performance.now()-t0)/1000).toFixed(1);
    state = "over";
    setTimeout(()=>{
    $("play").classList.add("hide"); $("end").classList.remove("hide");
    $("endT").textContent = win ? "BINGO!" : "Hết giờ";
    $("endS").textContent = win ? "Bạn hoàn thành sau " + sec + " giây. Cho bạn của bạn xem để so thời gian, ai ít giây hơn thì thắng." : "Bạn mới được " + done.size + "/9 ô.";
    }, win ? 1200 : 0);
}
function resetGame(){
    state = "idle"; $("play").classList.add("hide"); $("end").classList.add("hide"); $("setup").classList.remove("hide");
    const c = document.querySelector("#cam .count"); if(c) c.remove();
}
$("room").value = String(Math.floor(1000 + Math.random()*9000));