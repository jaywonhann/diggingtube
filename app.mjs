import { apiKey } from "./config.mjs";
import { youtube, videoId, fallback, validId } from "./core.mjs";
const $ = id => document.getElementById(id);
const enabled = Boolean(apiKey.trim()), api = youtube(apiKey);
const feed = $("feed"), term = $("term");
const icons = {
  menu:"M3 5h18M3 12h18M3 19h18",
  home:"M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  short:"M16 2 5 7q-4 3 1 6l2 1-3 2q-3 6 4 6l10-5q4-3-1-6l-2-1 3-2q3-6-3-6ZM10 10l4 2-4 2Z",
  wide:"M3 4h18v16H3ZM10 9l5 3-5 3Z",
  save:"M5 3h14v18l-7-5-7 5Z",
  history:"M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6",
  coffee:"M3 8h14v7q0 5-5 5H8q-5 0-5-5ZM17 9h2a3 3 0 0 1 0 6h-2M7 3v2m5-2v2",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1",
  back:"M20 12H4m7-7-7 7 7 7",up:"M5 15l7-7 7 7",down:"M5 9l7 7 7-7",
  share:"M3 20q0-12 11-12V3l8 8-8 8v-5q-7 0-11 6Z",
  remove:"M5 5l14 14M19 5 5 19"
};
function icon(name) {
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  const path=document.createElementNS(svg.namespaceURI,"path");
  path.setAttribute("d",icons[name]);
  svg.append(path);
  return svg;
}
function decorate(root) {
  root.querySelectorAll("[data-icon]").forEach(el=>el.prepend(icon(el.dataset.icon)));
}
decorate(document);
$("menu").onclick=()=>{
  const collapsed=document.body.classList.toggle("collapsed");
  $("menu").setAttribute("aria-expanded",String(!collapsed));
  $("menu").setAttribute("aria-label",collapsed?"메뉴 펼치기":"메뉴 접기");
};
const coffee = $("coffee");
coffee.replaceChildren(coffee.querySelector("svg"), "Ko-fi 후원 ↗");
coffee.title = "Ko-fi 후원 페이지 열기 (새 탭) · 기본 1회 US$3, 수량 변경 가능";
coffee.setAttribute("aria-label", "Ko-fi 후원 페이지 열기 (새 탭)");
coffee.onclick = () => window.open("https://ko-fi.com/diggingtube", "_blank", "noopener,noreferrer");
coffee.disabled = false;
$("scope").textContent = enabled
  ? "홈은 직접 고른 NASA 예시예요. 주제 검색과 디깅은 YouTube에서 제목이나 키워드로 찾습니다."
  : "현재는 NASA 예시 모음 안에서만 검색하고 디깅해요. 다른 영상도 YouTube 링크를 입력하면 볼 수 있어요.";
$("help").onclick = () => $("tips").showModal();
$("close").onclick = () => $("tips").close();
term.placeholder = enabled ? "YouTube 검색 또는 링크" : "예시 검색 (달, 태양) 또는 YouTube 링크";

// Editorial Korean captions for public NASA Goddard videos, not API results.
const library = [

  ["TB64fBRlqK8","달에도 햇빛 자국이 남을까?","달"],
  ["3R7bIUov1nA","태양 폭발을 포착한 순간","태양"],
  ["2LS180A0Q_E","태양이 혜성의 꼬리를 끊는 순간","태양"],
  ["6RdAf06UnCg","개기월식은 어떻게 일어날까?","달"],
  ["RR2SlWUuH8s","처음 마주한 태양의 극지방","태양"],
  ["KBPc_zyJICE","아르테미스와 달의 남극 탐사","달"],
  ["1iC5hbDArXw","태양이 스스로를 재활용하는 방법","태양"],
  ["TseGuyuVWKM","달 근접 비행, 미리 보는 궤적","달"],
  ["6tmbeLTHC_0","4K로 보는 태양의 열핵 예술","태양","long"],
  ["nr5Pj6GQL2o","4K로 떠나는 달 표면 여행","달","long"],
  ["l3QQQu7QLoM","태양의 10년을 한 시간에","태양","long"],
  ["2iSZMv64wuU","NASA와 함께하는 달 여행","달","long"]
].map(([id,title,topic,mode="short"])=>({id,title,topic,mode,channel:"NASA Goddard",example:true}));
const starter = mode => ({mode,items:library.filter(v=>v.mode===mode),index:0,examples:true});
let pendingMode, pendingSeed;
let state = {view:"home",mode:"short",items:[]}, revision = 0, mount = 0, active, instance, timer, attempt;
const trail = [];
const current = () => state.items[state.index];
const keyword = v => v.topic ?? (v.title.replace(/#[^\s]+|\[[^\]]*\]|\([^)]*\)/g," ").trim() ||
  v.title.replaceAll("#","").trim()).split(/\s+/).slice(0,5).join(" ").slice(0,90);
const browse=$("browse");
const storeKey="diggingtube.library.v1:"+location.pathname.replace(/index\.html$/,"");
let local={saved:[],recent:[]}, temporary=false, toastTimer;
function toast(message) {
  clearTimeout(toastTimer);
  $("toast").textContent=message;
  $("toast").hidden=false;
  toastTimer=setTimeout(()=>$("toast").hidden=true,2700);
}
try {
  const data=JSON.parse(localStorage.getItem(storeKey)||"{}");
  for(const key of ["saved","recent"]) {
    if(Array.isArray(data[key])) local[key]=data[key].filter(v=>v && validId(v.id) &&
      ["short","long"].includes(v.mode) && typeof v.title==="string" && v.until>Date.now())
      .map(v=>library.find(x=>x.id===v.id) || {id:v.id,title:v.title,channel:String(v.channel||""),mode:v.mode,until:v.until,topic:v.topic===""?"":undefined});
  }
} catch { temporary=true; }
function persist() {
  try {
    if (temporary) throw Error();
    localStorage.setItem(storeKey,JSON.stringify({saved:local.saved.map(entry),recent:local.recent.map(entry)}));
    return true;
  } catch {
    temporary=true;
    toast("브라우저 저장소를 쓸 수 없어 이 탭에서만 유지돼요.");
    return false;
  }
}
function entry(v) {
  return {id:v.id,title:v.title,channel:v.channel,mode:v.mode,topic:v.topic,
    until:v.example || library.some(x=>x.id===v.id)?Number.MAX_SAFE_INTEGER:v.until || Date.now()+28*86400000};
}
function record(v) {
  local.recent=[entry(v),...local.recent.filter(x=>x.id!==v.id)].slice(0,60);
  persist();
}
const isSaved=v=>local.saved.some(x=>x.id===v.id);
function syncSave(button,v,compact=false) {
  const on=isSaved(v);
  button.setAttribute("aria-pressed",String(on));
  button.title=on?"저장 취소":"저장";
  button.setAttribute("aria-label",button.title+" · "+v.title);
  button.replaceChildren(icon("save"));
  if(!compact) button.append(on?"저장됨":"저장");
  button.onclick=()=>{
    local.saved=on?local.saved.filter(x=>x.id!==v.id):[entry(v),...local.saved];
    if(persist()) toast(on?"저장한 영상에서 삭제했어요.":"이 브라우저에 저장했어요.");
    syncSave(button,v,compact);
    if(state.view==="saved") renderBrowse();
  };
}
function share(v) {
  $("shareURL").value="https://www.youtube.com/watch?v="+v.id;
  $("copyStatus").textContent="";
  $("shareBox").showModal();
  $("shareURL").select();
}
$("copy").onclick=async()=>{
  try {
    await navigator.clipboard.writeText($("shareURL").value);
    $("copyStatus").textContent="링크를 복사했어요.";
  } catch {
    $("shareURL").select();
    $("copyStatus").textContent="선택된 주소를 직접 복사하세요.";
  }
};
function element(tag,cls,text) {
  const el=document.createElement(tag);
  el.className=cls;
  if(text) el.textContent=text;
  return el;
}
function thumb(v,portrait=false) {
  const image=new Image();
  image.alt="";
  image.loading="lazy";
  image.src="https://i.ytimg.com/vi/"+v.id+(portrait?"/hqdefault.jpg":"/mqdefault.jpg");
  image.onerror=()=>image.remove();
  return image;
}
function tile(v,items,portrait=false) {
  const box=element("div","tile");
  const open=element("button","open");
  const art=element("span","artwork");
  art.append(thumb(v,portrait));
  const label=element("span","cardText");
  label.append(element("strong","",v.title),element("small","",v.channel||"YouTube"));
  open.append(art,label);
  open.onclick=()=>{
    const group=items.filter(x=>x.mode===v.mode);
    show({items:group,index:group.indexOf(v),mode:v.mode,from:state.view,q:state.q,next:state.next});
  };
  const button=element("button","mark");
  if(state.view==="recent") {
    button.append(icon("remove"));
    button.setAttribute("aria-label","기록 삭제 · "+v.title);
    button.onclick=()=>{local.recent=local.recent.filter(x=>x.id!==v.id);persist();renderBrowse();};
  } else syncSave(button,v,true);
  box.append(open,button);
  return box;
}
function navigation(view) {
  for(const el of document.querySelectorAll("nav button")) {
    if(el.id===view) el.setAttribute("aria-current","page");
    else el.removeAttribute("aria-current");
  }
  $("back").hidden=!trail.length;
  $("filters").hidden=!state.view || state.view==="results";
  $("shorts").hidden=$("longs").hidden=Boolean(state.view && state.view!=="results");
  $("count").hidden=Boolean(state.view);
  $("context").hidden=!state.q;
}
function renderBrowse() {
  navigation(state.view);
  browse.replaceChildren();
  if(state.view==="results") {
    $("context").hidden=true;
    $("shorts").setAttribute("aria-pressed",state.mode==="short");
    $("longs").setAttribute("aria-pressed",state.mode==="long");
    const title=element("h1","sectionTitle","‘"+state.q+"’ 검색 결과");
    const note=element("p","note",enabled ?
      "YouTube 검색 · 짧은 영상에는 일반 영상도 포함돼요." : "직접 고른 예시 모음에서 검색한 결과입니다.");
    const grid=element("div",state.mode==="short"?"grid portraits":"grid");
    grid.append(...state.items.map(v=>tile(v,state.items,state.mode==="short")));
    browse.append(title,note,grid);
    if(state.next) {
      const more=element("button","more","더 보기");
      more.onclick=()=>discover(state.q,state.mode,null,true);
      browse.append(more);
    }
    const link=element("a","more","YouTube에서 검색 ↗");
    link.href=fallback(state.q);
    link.target="_blank";
    link.rel="noopener";
    browse.append(link);
    return;
  }
  const home=state.view==="home", list=home?library:local[state.view];
  const filters=$("filters");
  filters.replaceChildren();
  const options=home?["전체","달","태양","짧은 영상","긴 영상"]:["전체","짧은 영상","긴 영상"];
  for(const text of options) {
    const btn=element("button","",text);
    btn.setAttribute("aria-pressed",String(text===(state.filter||"전체")));
    btn.onclick=()=>{ state.filter=text;renderBrowse();browse.scrollTop=0;filters.children[options.indexOf(text)].focus(); };
    filters.append(btn);
  }
  const topic=state.filter;
  const visible=list.filter(v=>!topic||topic==="전체"||v.topic===topic||
    (topic==="짧은 영상"&&v.mode==="short")||(topic==="긴 영상"&&v.mode==="long"));
  const title=element("h1","sectionTitle",home?"NASA 우주 탐험":state.view==="recent"?"최근 열어 본 영상":"저장한 영상");
  title.append(element("small","",home?"직접 고른 예시":temporary?"이 탭에서만":"이 브라우저에만 저장"));
  browse.append(title);
  if(state.view==="recent" && list.length) {
    const clearAll=element("button","clearHistory","기록 모두 삭제");
    clearAll.onclick=()=>{
      if(!confirm("이 브라우저에서 최근 기록을 모두 삭제할까요?")) return;
      local.recent=[];
      persist();
      renderBrowse();
    };
    title.after(clearAll);
  }
  if(!visible.length) {
    browse.append(element("p","empty",topic&&topic!=="전체"?"이 분류에는 영상이 없어요. 전체를 선택해 보세요.":state.view==="recent"?"영상을 열면 여기에 표시돼요.":"영상의 북마크 버튼을 누르면 여기에 저장돼요."));
    return;
  }
  if(!home) {
    const grid=element("div","grid");
    grid.append(...visible.map(v=>tile(v,visible)));
    browse.append(grid);
    return;
  }
  for(const mode of ["long","short"]) {
    const rows=visible.filter(v=>v.mode===mode);
    if(!rows.length) continue;
    if(mode==="short") {
      const heading=element("h2","sectionTitle","짧은 영상");
      heading.prepend(icon("short"));
      const play=element("button","playAll","피드로 보기 →");
      play.onclick=()=>show({mode,items:rows,index:0});
      heading.append(play);
      browse.append(heading);
    }
    const grid=element("div",mode==="short"?"grid portraits":"grid");
    grid.append(...rows.map(v=>tile(v,rows,mode==="short")));
    browse.append(grid);
  }
}
function openBrowse(view) {
  show({view,items:[],mode:"short"},state.view!==view);
}
function decode(text) {
  const box = document.createElement("textarea");
  box.innerHTML = text.replaceAll("<","&lt;");
  return box.value;
}
function clear() {
  revision++;
  active?.querySelector(".actions [aria-busy]")?.removeAttribute("aria-busy");
  $("feedback").hidden = true;
  $("feedback").classList.remove("loading");
  $("retry").hidden = $("external").hidden = true;
  attempt = null;
}
function notify(text,q="",retry=null,loading=false) {
  $("feedback").hidden = false;
  $("feedback").classList.toggle("loading",loading);
  $("message").textContent = text;
  $("retry").hidden = !retry;
  $("edit").hidden = loading;
  $("external").hidden = !q || loading;
  if (q) $("external").href = fallback(q);
  attempt = retry;
}
function refine(q,mode=state.mode,seed=current()) {
  pendingMode=mode;
  pendingSeed=seed;
  clear();
  term.value = q;
  term.focus();
  term.select();
}
$("edit").onclick = () => refine(term.value,pendingMode || state.mode,pendingSeed || null);
$("retry").onclick = () => attempt?.();
$("dismiss").onclick = () => {
  clear();
  pendingMode=pendingSeed=null;
  term.value=state.q || "";
  (state.view?browse:feed).focus();
};
term.oninput = clear;
const friendly = error => /거부/.test(error.message) ? "지금은 YouTube 검색을 사용할 수 없어요." : error.message;

let ready;
function unmount() {
  mount++;
  clearTimeout(timer);
  instance?.destroy?.();
  instance = null;
  active?.querySelector(".screen").replaceChildren();
}
function embed(article,v) {
  const key = ++mount;
  const frame = document.createElement("iframe");
  frame.title = "YouTube · "+v.title;
  frame.allowFullscreen = true;
  frame.allow = "encrypted-media; picture-in-picture; fullscreen";
  frame.src = "https://www.youtube.com/embed/"+v.id+"?playsinline=1&enablejsapi=1&origin="+encodeURIComponent(location.origin);
  article.querySelector(".screen").replaceChildren(frame);
  const warn = () => {
    if (key !== mount) return;
    const area = article.querySelector(".warning");
    const retry = document.createElement("button");
    retry.textContent = "다시 열기";
    retry.onclick = () => { area.replaceChildren(); unmount(); embed(article,v); };
    area.replaceChildren("재생되지 않으면 YouTube에서 확인하세요. ",retry);
  };
  timer = setTimeout(warn,12000);
  if (!ready) ready = new Promise((resolve,reject)=>{
    window.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => { ready=null; reject(); };
    document.head.append(script);
  });
  ready.then(()=>{
    if (key !== mount) return;
    instance = new window.YT.Player(frame,{events:{
      onReady: () => { if (key===mount) clearTimeout(timer); },
      onError: warn
    }});
  }).catch(warn);
}
document.addEventListener("visibilitychange",()=>{
  if (document.hidden) instance?.pauseVideo?.();
});
function heading() {
  $("back").hidden = !trail.length;
  $("context").hidden = !state.q;
  $("context").textContent = state.q ? (state.seed ? "디깅 · " : "검색 · ")+state.q+" ✎" : "";
  $("context").title = state.seed || state.q || "";
  $("count").textContent = (state.index+1)+" / "+state.items.length;
  $("count").setAttribute("aria-label",state.items.length+"개 중 "+(state.index+1)+"번째 영상");
  $("shorts").setAttribute("aria-pressed",state.mode==="short");
  $("longs").setAttribute("aria-pressed",state.mode==="long");
}
function update(article,v) {
  article.querySelector("h1").textContent = v.title;
  article.querySelector(".by").textContent = v.channel || "YouTube";
  const topic = article.querySelector(".refine");
  topic.textContent = (keyword(v) || "주제 입력")+"  ✎";
  topic.setAttribute("aria-label","검색어 수정 "+keyword(v));
}
function slide(v,i) {
  const article = $("slide").content.firstElementChild.cloneNode(true);
  const el = selector => article.querySelector(selector);
  article.inert = true;
  decorate(article);
  syncSave(el(".save"),v);
  el(".share").onclick=()=>share(v);
  el(".source").textContent = v.example ? "직접 고른 예시" : state.direct ? "링크로 연 영상" :
    state.mode==="short" ? "짧은 영상 · 일반 영상 포함" : "긴 영상 · YouTube 검색";
  el("a").href = "https://www.youtube.com/watch?v="+v.id;
  update(article,v);
  el(".refine").onclick = () => refine(keyword(v),state.direct ? "short" : state.mode);
  for (const mode of ["short","long"]) {
    const button = el(mode==="short"?".digShort":".digLong");
    button.setAttribute("aria-label",button.textContent+" 디깅");
    button.onclick = () => {
      const q = keyword(v);
      if (!q) {
        refine("",mode);
        notify("주제를 입력한 뒤 검색하세요. 링크 영상은 제목을 자동으로 가져올 수 없어요.");
        return;
      }
      discover(q,mode,v);
    };
  }
  el(".up").disabled = !i;
  el(".up").onclick = () => step(-1);
  el(".down").onclick = () => step(1);
  const last = i===state.items.length-1;
  el(".down").disabled = last && !state.next;
  if (last && state.next) {
    el(".down").textContent = "더 보기";
    el(".down").setAttribute("aria-label","다음 검색 결과 더 보기");
  }
  el("small").textContent = last ? (state.next ? "다음 검색 결과" : "피드 끝 · 디깅으로 이어보기") : state.mode==="long"?"이전 / 다음":"영상 밖을 쓸어 올리거나 ↓";
  const queue = el(".queue");
  for (const [offset,next] of state.items.slice(i+1,i+6).entries()) {
    const button = document.createElement("button");
    const img = new Image();
    img.alt = "";
    img.loading="lazy";
    img.src = next.thumb || "https://i.ytimg.com/vi/"+next.id+"/mqdefault.jpg";
    img.onerror=()=>img.remove();
    const label=document.createElement("span");
    label.textContent=next.title;
    button.append(img,label);
    button.onclick = () => go(i+1+offset);
    queue.append(button);
  }
  if (queue.childElementCount) queue.prepend("이어서 보기");
  else queue.hidden=true;
  if (state.seed) {
    el(".source").textContent += " · "+state.seed;
    el(".source").title = state.seed;
  }
  return article;
}
function activate(i) {
  const article = feed.children[i];
  if (!article || article===active) return;
  const hadFocus = active?.contains(document.activeElement);
  clear();
  unmount();
  if (active) active.inert = true;
  active = article;
  active.inert = false;
  state.index = i;
  heading();
  syncSave(article.querySelector(".save"),current());
  record(current());
  embed(article,current());
  $("live").textContent = (state.seed ? state.q+" 디깅, " : "")+
    (state.mode==="short"?"짧은 영상":"긴 영상")+" "+(i+1)+" / "+state.items.length+", "+current().title;
  pendingMode=pendingSeed=null;
  if (hadFocus) feed.focus({preventScroll:true});
}
function show(next,remember=true,focus=true) {
  clear();
  cancelAnimationFrame(raf);
  clearTimeout(settleTimer);
  touching=false;
  if (state.view) state.scroll=browse.scrollTop;
  if (state.view && remember) {
    const focused=document.activeElement.closest(".tile");
    state.focusTile=focused ? [...browse.querySelectorAll(".tile")].indexOf(focused) : -1;
  }
  if (remember) trail.push(state);
  if (trail.length>60) trail.shift();
  unmount();
  active=null;
  pendingMode=pendingSeed=null;
  state = next;
  term.value = state.q || "";
  browse.hidden=!state.view;
  feed.hidden=Boolean(state.view);
  if(state.view) {
    feed.replaceChildren();
    renderBrowse();
    browse.scrollTop=state.scroll||0;
    if(focus) {
      const tile=browse.querySelectorAll(".open")[state.focusTile];
      (tile || browse).focus({preventScroll:true});
      tile?.scrollIntoView({block:"nearest",inline:"nearest"});
    }
    return;
  }
  navigation(state.mode==="long"?"movies":"quick");
  feed.classList.toggle("wide",state.mode==="long");
  feed.replaceChildren(...state.items.map(slide));
  if(state.mode==="long") [...feed.children].forEach((el,i)=>el.hidden=i!==state.index);
  feed.scrollTop = state.mode==="long"?0:slideTop(state.index);
  activate(state.index);
  if (focus) feed.focus({preventScroll:true});
}
function go(i) {
  if (!feed.children[i]) return;
  if(state.mode==="long") {
    feed.children[state.index].hidden=true;
    feed.children[i].hidden=false;
    feed.scrollTop=0;
    activate(i);
    return;
  }
  feed.scrollTop = slideTop(i);
  activate(i);
}
function step(delta) {
  const target = state.index+delta;
  if (target===state.items.length && state.next && !$("feedback").classList.contains("loading")) discover(state.q,state.mode,null,true);
  else go(target);
}
let raf, settleTimer, touching=false;
function slideTop(index) {
  return feed.children[index].offsetTop-feed.firstElementChild.offsetTop;
}
// Some wheel and embedded browser gestures stop between CSS snap points.
function settle() {
  clearTimeout(settleTimer);
  if (touching || state.view || state.mode!=="short") return;
  settleTimer=setTimeout(()=>{
    if (touching || state.view || state.mode!=="short" || !active) return;
    const top=slideTop(state.index);
    const bottom=top+active.offsetHeight-feed.clientHeight;
    const target=Math.max(top,Math.min(bottom,feed.scrollTop));
    if (Math.abs(target-feed.scrollTop)>1) feed.scrollTop=target;
  },160);
}
feed.addEventListener("touchstart",()=>{touching=true;},{passive:true});
for(const event of ["touchend","touchcancel"]) {
  feed.addEventListener(event,e=>{touching=Boolean(e.touches.length);settle();},{passive:true});
}
feed.onscroll = () => {
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(()=>{
    if(!state.view && state.mode==="short" && feed.firstElementChild) {
      const height=feed.firstElementChild.getBoundingClientRect().height;
      const index=Math.floor((feed.scrollTop+feed.clientHeight/2)/height);
      activate(Math.max(0,Math.min(state.items.length-1,index)));
      settle();
    }
  });
};
new ResizeObserver(()=>{if(!state.view && state.mode==="short" && feed.firstElementChild) feed.scrollTop=slideTop(state.index);}).observe(feed);
document.addEventListener("keydown",event=>{
  if ($("shareBox").open || $("tips").open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key==="Escape" && !$("feedback").hidden) { $("dismiss").click(); return; }
  if (event.target===term) return;
  if (event.key==="/") { event.preventDefault(); term.focus();term.select();return; }
  if (state.view || state.mode==="long" && event.key.startsWith("Page")) return;
  if (["ArrowUp","ArrowDown","PageUp","PageDown"].includes(event.key)) {
    event.preventDefault();
    step(event.key.endsWith("Up")?-1:1);
  }

});
async function discover(q,mode,seed=null,more=false,exclude=seed?.id,origin=seed?.title) {
  const trigger=seed && active?.querySelector(mode==="short"?".digShort":".digLong");
  if (trigger?.hasAttribute("aria-busy") && term.value===q) return;
  clear();
  const ticket = revision;
  term.value = q;
  pendingMode=mode;
  pendingSeed=seed;
  const retry = () => discover(q,mode,seed,more,exclude,origin);
  const source = more ? state.seed : origin;
  const omit = more ? state.exclude : exclude;
  let items, next;
  if (!enabled) {
    const words=q.toLowerCase().trim().split(/\s+/);
    items=library.filter(v=>v.mode===mode && v.id!==omit &&
      words.every(word=>(v.title+" "+v.topic+" "+v.channel+" 우주").toLowerCase().includes(word)));
  } else {
    trigger?.setAttribute("aria-busy","true");
    notify((mode==="short"?"짧은 영상":"긴 영상")+"을 찾고 있어요…",q,null,true);
    try {
      const page=await api.page(q,mode,omit,more ? state.next : undefined);
      if (ticket!==revision) return;
      trigger?.removeAttribute("aria-busy");
      const seen=new Set(more ? state.items.map(v=>v.id) : []);
      items=page.items.filter(row=>row.snippet?.title && !seen.has(row.id.videoId))
        .map(({id,snippet})=>({id:id.videoId,title:decode(snippet.title),channel:snippet.channelTitle,
          thumb:snippet.thumbnails?.medium?.url,mode}));
      next=page.next;
    } catch(error) {
      if (ticket===revision) {
        trigger?.removeAttribute("aria-busy");
        notify(friendly(error),q,retry);
      }
      return;
    }
  }
  if (!items.length) {
    if (more) {
      state.next=next;
      if(state.view) renderBrowse();
      else {
        const down=active.querySelector(".down");
        down.disabled=!next;
        active.querySelector("small").textContent=next?"다음 검색 결과":"피드 끝";
      }
    }
    notify(!enabled ? "예시 모음에 일치하는 영상이 없어요. 달 또는 태양을 검색해 보세요." :
      more ? "이 페이지에 새 영상이 없어요." : "검색 결과가 없어요. 더 짧은 검색어나 다른 길이를 선택하세요.",q);
    return;
  }
  if (more) {
    const index=state.items.length;
    show({...state,items:[...state.items,...items],index,next},false);
    if(state.view) browse.querySelectorAll(".open")[index]?.focus();
  } else {
    show({view:source?undefined:"results",items,index:0,q,mode,seed:source,exclude:omit,next});
    if (source) active.classList.add("dug");
  }
}
async function openVideo(id,shortLink=false) {
  const known=library.find(v=>v.id===id);
  const video=known || {id,title:"YouTube 영상",topic:"",mode:shortLink?"short":"long"};
  show({direct:true,mode:known?.mode || (shortLink?"short":"long"),items:[video],index:0},current()?.id!==id);
  if (!enabled || known) return;
  const ticket=revision;
  notify("영상 제목을 가져오고 있어요…","",null,true);
  try {
    const data=await api.metadata(id);
    if (ticket!==revision) return;
    if (!data?.snippet?.title) throw Error("영상 제목을 찾지 못했어요. 주제를 직접 검색하세요.");
    video.title=data.snippet.title;
    video.channel=data.snippet.channelTitle;
    delete video.topic;
    update(active,video);
    record(video);
    if(isSaved(video)) {
      local.saved=local.saved.map(x=>x.id===id?entry(video):x);
      persist();
    }
    syncSave(active.querySelector(".save"),video);
    clear();
    if (data.status?.embeddable===false) notify("외부 재생이 제한된 영상이에요. YouTube에서 확인하세요.");
  } catch(error) {
    if (ticket===revision) notify(friendly(error),"",()=>openVideo(id,shortLink));
  }
}
$("search").onsubmit = event => {
  event.preventDefault();
  const q=term.value.trim(), id=videoId(q);
  if (id) return openVideo(id,new URL(q).pathname.startsWith("/shorts/"));
  if (!q || /^(?:[a-z]+:|www\.|(?:m\.)?youtube\.com\/|youtu\.be\/)/i.test(q)) {
    refine(q,state.mode,null);
    return notify("주제나 올바른 YouTube 영상 링크를 입력하세요.");
  }
  const mode=pendingMode || (state.direct ? "short" : state.mode);
  discover(q,mode,pendingSeed);
};
$("context").onclick=()=>refine(state.q,state.mode,state.seed ? {title:state.seed,id:state.exclude} : null);
$("back").onclick=()=>{if(trail.length) show(trail.pop(),false);};
$("home").onclick=()=>openBrowse("home");
$("quick").onclick=()=>show(starter("short"));
$("movies").onclick=()=>show(starter("long"));
$("recent").onclick=()=>openBrowse("recent");
$("saved").onclick=()=>openBrowse("saved");
function changeMode(mode) {
  if (state.q) discover(state.q,mode,null,false,state.exclude,state.seed);
  else show(starter(mode));
}
$("shorts").onclick=()=>changeMode("short");
$("longs").onclick=()=>changeMode("long");
show(state,false,false);





