const $ = id => document.getElementById(id);
let model, webcam, on = false, mode = "assist";
let board = [], done = new Set(), state = "idle", t0 = 0, hold = {n:null, s:0}, lastSpoken = "", stableName = "", stableSince = 0;
let curHex = "", imgMode = false, hist = [];

function showErr(e){ $("msg").textContent = (e && e.message) ? e.message : String(e); $("camBtn").disabled = false; }
function shortName(n){ return n === "xanh dương, lam" ? "xanh dương" : n; }

/* ---------- Tiện ích màu ---------- */
function hexToRgb(h){ const n = parseInt(h.slice(1), 16); return [n>>16 & 255, n>>8 & 255, n & 255]; }
function rgbToHex(r,g,b){ return "#" + [r,g,b].map(v => Math.round(v).toString(16).padStart(2,"0")).join(""); }
function rgbToHsl(r,g,b){
    r/=255; g/=255; b/=255;
    const mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = (mx+mn)/2, d = mx-mn;
    let h = 0, s = 0;
    if(d){ s = d/(1-Math.abs(2*l-1)); h = mx===r ? ((g-b)/d)%6 : mx===g ? (b-r)/d+2 : (r-g)/d+4; h = (h*60+360)%360; }
    return [Math.round(h), Math.round(s*100), Math.round(l*100)];
}
function hslToHex(h,s,l){
    h = (h%360+360)%360; s/=100; l/=100;
    const k = n => (n+h/30)%12, a = s*Math.min(l,1-l);
    const f = n => l - a*Math.max(-1, Math.min(k(n)-3, 9-k(n), 1));
    return rgbToHex(f(0)*255, f(8)*255, f(4)*255);
}
function lum(hex){
    const [r,g,b] = hexToRgb(hex).map(v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); });
    return 0.2126*r + 0.7152*g + 0.0722*b;
}
function ratio(a,b){ const x = lum(a), y = lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); }
function textOn(hex){ return ratio(hex,"#ffffff") >= ratio(hex,"#111827") ? "#ffffff" : "#111827"; }

function toast(t){ const e = $("toast"); e.textContent = t; e.classList.add("show"); clearTimeout(toast.id); toast.id = setTimeout(()=>e.classList.remove("show"), 1400); }
function copyText(t){
    if(!t) return;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject())
        .then(()=>toast("Đã sao chép " + t), ()=>toast("Không sao chép được"));
}

/* ---------- Hiển thị màu: khung, mã màu, bảng gợi ý ---------- */
function harmonies(hex){
    const [h,s,l] = rgbToHsl(...hexToRgb(hex));
    return [
        ["Bổ sung", [hslToHex(h+180,s,l)]],
        ["Tương tự", [hslToHex(h-30,s,l), hslToHex(h+30,s,l)]],
        ["Bộ ba", [hslToHex(h+120,s,l), hslToHex(h+240,s,l)]]
    ];
}
function showColor(name, hex){
    if(hex === curHex && $("cname").textContent === name) return;
    curHex = hex;
    const [r,g,b] = hexToRgb(hex), [h,s,l] = rgbToHsl(r,g,b);
    const vals = {hex: hex.toUpperCase(), rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${h}, ${s}%, ${l}%)`};
    $("cname").textContent = name;
    $("sw").style.background = hex;
    $("cam").style.setProperty("--frame", hex);
    document.querySelectorAll("#inspector .code").forEach(el => { el.dataset.v = vals[el.dataset.k]; el.querySelector("b").textContent = vals[el.dataset.k]; });
    const cw = ratio(hex,"#ffffff"), cb = ratio(hex,"#111827");
    $("contrast").textContent = (cw >= cb ? "Chữ trắng" : "Chữ đen") + " đọc rõ hơn trên màu này (tương phản " + Math.max(cw,cb).toFixed(1) + ":1)";
    $("harmony").innerHTML = harmonies(hex).map(([t,cs]) =>
        `<div class="hrow"><span>${t}</span><div>${cs.map(c=>`<button class="chip" style="background:${c};color:${textOn(c)}" onclick="copyText('${c.toUpperCase()}')" title="Sao chép ${c.toUpperCase()}">${c.toUpperCase()}</button>`).join("")}</div></div>`).join("");
}
function clearColor(msg, sub){
    curHex = ""; $("cname").textContent = msg; $("cconf").textContent = sub;
    $("sw").style.background = ""; $("cam").style.removeProperty("--frame");
}
function copyCss(){
    if(!curHex){ toast("Chưa có màu để xuất"); return; }
    const [a] = harmonies(curHex)[0][1], [b,c] = harmonies(curHex)[1][1], [d,e] = harmonies(curHex)[2][1];
    copyText(`:root{\n  --color-main: ${curHex};\n  --color-complementary: ${a};\n  --color-analogous-1: ${b};\n  --color-analogous-2: ${c};\n  --color-triadic-1: ${d};\n  --color-triadic-2: ${e};\n}`);
}

/* ---------- Lịch sử trong phiên (lưu localStorage) ---------- */
function loadHist(){ try{ hist = JSON.parse(localStorage.getItem("scsHist") || "[]"); }catch(e){ hist = []; } drawHist(); }
function addHist(n, hex){
    if(hist[0] && hist[0].hex === hex) return;
    hist = [{n, hex}, ...hist.filter(x => x.hex !== hex)].slice(0, 8);
    try{ localStorage.setItem("scsHist", JSON.stringify(hist)); }catch(e){}
    drawHist();
}
function clearHist(){ hist = []; try{ localStorage.removeItem("scsHist"); }catch(e){} drawHist(); }
function drawHist(){
    $("hist").innerHTML = hist.length
        ? hist.map((x,i)=>`<button onclick="showColor(hist[${i}].n, hist[${i}].hex)"><i style="background:${x.hex}"></i>${x.n}</button>`).join("")
        : `<span class="none">Chưa có màu nào. Bật camera hoặc tải ảnh để bắt đầu.</span>`;
}

/* ---------- Mô hình, camera, ảnh tải lên ---------- */
async function loadModel(){
    if(MODEL_URL.indexOf("DÁN") === 0) throw new Error("Chưa dán link mô hình vào biến MODEL_URL trong code.");
    if(!model) model = await tmImage.load(MODEL_URL + "model.json", MODEL_URL + "metadata.json");
}
async function startCam(){
    if(on) return;
    $("msg").textContent = "";
    $("camBtn").disabled = true; $("cam").textContent = "Đang tải mô hình…";
    await loadModel();
    webcam = new tmImage.Webcam(300, 300, false);
    await webcam.setup({facingMode:"environment"});
    await webcam.play();
    imgMode = false; $("cam").classList.remove("pick");
    $("cam").textContent = ""; $("cam").appendChild(webcam.canvas);
    on = true; $("camBtn").disabled = false; $("camBtn").classList.add("hide");
    requestAnimationFrame(loop);
}
function stopCam(){
    if(!on) return;
    on = false; try{ webcam.stop(); }catch(e){}
    $("camBtn").classList.remove("hide"); $("camBtn").textContent = "Bật lại camera";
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
async function loadFile(f){
    if(!f || !f.type.startsWith("image/")){ showErr("Hãy chọn một tệp ảnh (JPG, PNG, WebP…)."); return; }
    setMode("assist"); $("msg").textContent = "";
    stopCam();
    try{
        $("cam").textContent = "Đang phân tích ảnh…";
        await loadModel();
        const img = new Image(); img.src = URL.createObjectURL(f);
        await img.decode();
        const c = document.createElement("canvas"); c.width = c.height = 300;
        const k = Math.max(300/img.width, 300/img.height), w = img.width*k, h = img.height*k;
        c.getContext("2d").drawImage(img, (300-w)/2, (300-h)/2, w, h);
        c.addEventListener("click", ev => {
            const r = c.getBoundingClientRect(), x = Math.floor((ev.clientX-r.left)/r.width*300), y = Math.floor((ev.clientY-r.top)/r.height*300);
            const d = c.getContext("2d").getImageData(Math.max(0,x-1), Math.max(0,y-1), 3, 3).data;
            let R=0,G=0,B=0; for(let i=0;i<36;i+=4){ R+=d[i]; G+=d[i+1]; B+=d[i+2]; }
            showColor("Điểm đã chọn", rgbToHex(R/9,G/9,B/9)); $("cconf").textContent = "Màu lấy tại điểm bạn bấm";
        });
        imgMode = true; $("cam").classList.add("pick");
        $("cam").textContent = ""; $("cam").appendChild(c);
        doAssist(await model.predict(c), true);
    }catch(e){ showErr(e); }
}

/* ---------- Chế độ ---------- */
function setMode(m){
    mode = m; $("layout").dataset.mode = m;
    $("tA").classList.toggle("on", m==="assist"); $("tG").classList.toggle("on", m==="game");
    $("assist").classList.toggle("hide", m!=="assist"); $("game").classList.toggle("hide", m!=="game");
    $("src").classList.toggle("hide", m!=="assist"); $("pickTip").classList.toggle("hide", m!=="assist");
    if(m==="assist") resetGame(); else speechSynthesis.cancel();
}

/* ---------- Trợ lý màu ---------- */
function doAssist(p, once){
    const s = [...p].sort((a,b)=>b.probability-a.probability);
    const top = s[0], pct = Math.round(top.probability*100);
    $("top3").innerHTML = s.slice(0,3).map(x=>{const v=Math.round(x.probability*100);
        return `<div class="bar"><span>${shortName(x.className)}</span><i><b style="width:${v}%"></b></i><span>${v}%</span></div>`}).join("");
    if(top.probability < 0.6){
        clearColor("Chưa chắc chắn", imgMode ? "Thử ảnh khác, hoặc bấm vào một điểm trên ảnh" : "Thử đưa vật lại gần hơn hoặc ra chỗ sáng hơn");
        stableName = ""; return;
    }
    const n = shortName(top.className), hex = HEX[top.className] || "#f6f7f9";
    showColor(n, hex); $("cconf").textContent = "Độ chắc chắn " + pct + "%";
    const now = performance.now();
    if(once){ addHist(n, hex); return; }
    if(n !== stableName){ stableName = n; stableSince = now; }
    if(now - stableSince > 800 && n !== lastSpoken){
        lastSpoken = n; addHist(n, hex);
        if($("speak").checked){
            speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance("Màu " + n); u.lang = "vi-VN"; speechSynthesis.speak(u);
        }
    }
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

/* ---------- Khởi tạo ---------- */
$("room").value = String(Math.floor(1000 + Math.random()*9000));
$("file").addEventListener("change", e => { loadFile(e.target.files[0]); e.target.value = ""; });
const drop = $("drop");
drop.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); $("file").click(); } });
["dragenter","dragover"].forEach(t => $("cam").addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave","drop"].forEach(t => $("cam").addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
$("cam").addEventListener("drop", e => loadFile(e.dataTransfer.files[0]));
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); loadFile(e.dataTransfer.files[0]); });
showColor("Chưa có màu", "#f1f5f9"); clearColor("Chưa có màu", "Đưa vật vào giữa khung hình, hoặc tải ảnh lên");
loadHist();
