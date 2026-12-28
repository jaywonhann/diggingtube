import { apiKey } from "./config.mjs";
import { youtube, videoId, fallback } from "./core.mjs";
const $ = id => document.getElementById(id);
const enabled = Boolean(apiKey.trim()), api = youtube(apiKey);
const feed = $("feed"), term = $("term");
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
  ["qj1hvYi-hmA","웃고 있는 태양의 비밀","태양"],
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
let state = starter("short"), revision = 0, mount = 0, active, instance, timer, attempt;
const trail = [];
const current = () => state.items[state.index];
const keyword = v => v.topic ?? (v.title.replace(/#[^\s]+|\[[^\]]*\]|\([^)]*\)/g," ").trim() ||
  v.title.replaceAll("#","").trim()).split(/\s+/).slice(0,5).join(" ").slice(0,90);
function decode(text) {
  const box = document.createElement("textarea");
  box.innerHTML = text.replaceAll("<","&lt;");
  return box.value;
}
function clear() {
  revision++;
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
  feed.focus();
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
  el("small").textContent = last ? (state.next ? "다음 검색 결과" : "피드 끝 · 디깅으로 이어보기") : "영상 밖을 쓸어 올리거나 ↓";
  const queue = el(".queue");
  for (const [offset,next] of state.items.slice(i+1,i+3).entries()) {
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
  embed(article,current());
  $("live").textContent = (i+1)+"번째 영상, "+current().title;
  pendingMode=pendingSeed=null;
  if (hadFocus) feed.focus({preventScroll:true});
}
function show(next,remember=true,focus=true) {
  if (remember) trail.push(state);
  pendingMode=pendingSeed=null;
  state = next;
  term.value = state.q || "";
  feed.classList.toggle("wide",state.mode==="long");
  feed.replaceChildren(...state.items.map(slide));
  feed.scrollTop = state.index*feed.firstElementChild.offsetHeight;
  activate(state.index);
  if (focus) feed.focus({preventScroll:true});
}
function go(i) {
  if (!feed.children[i]) return;
  feed.scrollTop = i*feed.firstElementChild.offsetHeight;
  activate(i);
}
function step(delta) {
  const target = state.index+delta;
  if (target===state.items.length && state.next && !$("feedback").classList.contains("loading")) discover(state.q,state.mode,null,true);
  else go(target);
}
let raf;
feed.onscroll = () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(()=>activate(Math.round(feed.scrollTop/feed.firstElementChild.offsetHeight)));
};
new ResizeObserver(()=>{feed.scrollTop=state.index*feed.firstElementChild.offsetHeight;}).observe(feed);
document.addEventListener("keydown",event=>{
  if (event.target===term || $("tips").open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (["ArrowUp","ArrowDown","PageUp","PageDown"].includes(event.key)) {
    event.preventDefault();
    step(event.key.endsWith("Up")?-1:1);
  }
  if (event.key==="Escape" && !$("feedback").hidden) $("dismiss").click();
});
async function discover(q,mode,seed=null,more=false,exclude=seed?.id,origin=seed?.title) {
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
    notify("YouTube에서 영상을 찾고 있어요…",q,null,true);
    try {
      const page=await api.page(q,mode,omit,more ? state.next : undefined);
      if (ticket!==revision) return;
      const seen=new Set(more ? state.items.map(v=>v.id) : []);
      items=page.items.filter(row=>row.snippet?.title && !seen.has(row.id.videoId))
        .map(({id,snippet})=>({id:id.videoId,title:decode(snippet.title),channel:snippet.channelTitle,
          thumb:snippet.thumbnails?.medium?.url,mode}));
      next=page.next;
    } catch(error) {
      if (ticket===revision) notify(friendly(error),q,retry);
      return;
    }
  }
  if (!items.length) {
    if (more) {
      state.next=next;
      const down=active.querySelector(".down");
      down.disabled=!next;
      active.querySelector("small").textContent=next?"다음 검색 결과":"피드 끝";
    }
    notify(!enabled ? "예시 모음에 일치하는 영상이 없어요. 달 또는 태양을 검색해 보세요." :
      more ? "이 페이지에 새 영상이 없어요." : "검색 결과가 없어요. 더 짧은 검색어나 다른 길이를 선택하세요.",q);
    return;
  }
  if (more) {
    const index=state.items.length;
    show({...state,items:[...state.items,...items],index,next},false);
  } else show({items,index:0,q,mode,seed:source,exclude:omit,next});
}
async function openVideo(id,shortLink=false) {
  const known=library.find(v=>v.id===id);
  const video=known || {id,title:"YouTube 영상",topic:""};
  show({direct:true,mode:known?.mode || (shortLink?"short":"long"),items:[video],index:0},current().id!==id);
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
    refine(q);
    return notify("주제나 올바른 YouTube 영상 링크를 입력하세요.");
  }
  const mode=pendingMode || (state.direct ? "short" : state.mode);
  discover(q,mode,pendingSeed);
};
$("context").onclick=()=>refine(state.q,state.mode,state.seed ? {title:state.seed,id:state.exclude} : null);
$("back").onclick=()=>{if(trail.length) show(trail.pop(),false);};
$("home").onclick=()=>show(starter("short"));
function changeMode(mode) {
  if (state.q) discover(state.q,mode,null,false,state.exclude,state.seed);
  else show(starter(mode));
}
$("shorts").onclick=()=>changeMode("short");
$("longs").onclick=()=>changeMode("long");
show(state,false,false);



