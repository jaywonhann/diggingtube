export const validId = id => typeof id === "string" && /^[\w-]{11}$/.test(id);
export function videoId(raw) {
  try {
    const u = new URL(raw.trim());
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return;
    const path = u.pathname.replace(/\/$/, "");
    const id = u.hostname === "youtu.be" ? path.slice(1)
      : /^(?:www\.|m\.|music\.)?youtube\.com$/.test(u.hostname)
      ? path === "/watch" ? u.searchParams.get("v") : path.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1] : null;
    if (validId(id)) return id;
  } catch {}
}
export function checkout(s) {
  try {
    const u = new URL(s);
    if (/^https:\/\/[^/\s]/i.test(s) && !u.username && !u.password) return u.href;
  } catch {}
}
export const fallback = q => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q.trim());
export function youtube(key, request = fetch) {
  async function list(method, params) {
    if (!key.trim()) throw Error("API 키가 없어 자동 검색을 사용할 수 없어요.");
    let res, data;
    try {
      res = await request("https://www.googleapis.com/youtube/v3/" + method + "?" + new URLSearchParams(params),
        {headers: {"X-Goog-Api-Key": key.trim()}, signal: AbortSignal.timeout(12000)});
      data = await res.json();
    } catch { throw Error("연결을 확인하고 다시 시도해 주세요."); }
    if (res.status === 429 || /quota|dailyLimit|rateLimit|RESOURCE_EXHAUSTED/i.test(JSON.stringify(data.error)))
      throw Error("YouTube API 사용 한도에 도달했어요. 나중에 다시 시도해 주세요.");
    if ([400,401,403].includes(res.status)) throw Error("요청이 거부됐어요. API 키와 허용 도메인, 검색어를 확인해 주세요.");
    if (!res.ok || !Array.isArray(data.items)) throw Error("YouTube 응답에 문제가 있어요. 잠시 후 다시 시도해 주세요.");
    return data;
  }
  async function page(q,duration,current,pageToken) {
    const data = await list("search",{part:"snippet",type:"video",q,videoDuration:duration,
      videoEmbeddable:"true",relevanceLanguage:"ko",maxResults:10,...(pageToken ? {pageToken} : {})});
    const seen = new Set([current]);
    const items = data.items.filter(item => {
      const id = item?.id?.videoId;
      if (!validId(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return {items, next:data.nextPageToken};
  }
  return {
    page,
    async metadata(id) {
      return (await list("videos",{part:"snippet,status",id})).items[0];
    },
    async search(q, duration, current) {
      return (await page(q,duration,current)).items;
    }
  };
}

// Only infer an angle from explicit wording. Never infer a video's claims.
const angles = [
  ["배경",/역사|기원|배경|탄생|\b(history|origins?|background)\b/i],
  ["원리",/왜|원리|이유|과정|어떻게|원인|\b(why|explained|how .*works?)\b/i],
  ["사례",/실험|사례|관측|탐사|비교|만들기|방법|\b(test|experiment|example|tutorial|comparison)\b/i],
  ["확장",/영향|전망|미래|문제점|한계|\b(impact|future|risks?)\b/i],
  ["다큐",/다큐|강연|강의|\b(documentary|lecture)\b/i]
];
const angle = v => angles.find(([,pattern])=>pattern.test(v.title))?.[0];
const noise=new Set("does do did can could should would when which where who its these those during between difference facts fact top wow work works causes cause turn turns happen happens really just shocking watch shortsfeed 이게 진짜야 대박 놀라운 사실 보이는 보일까 이유는 차이 a an the is in it for of on and or to from with this that you your what how why are about total behind observing observation video shorts short youtube official viral trending amazing best new full part ep explained history documentary tutorial shortsfeed 4k 영상 유튜브 쇼츠 숏츠 추천 인기 진짜 정말 가장 이런 되는 하는 있는 이유 원리 방법 왜 어떻게 일어날까 관측 탐사 다큐 다큐멘터리 실험 비교 역사 영향 미래 배경".split(" "));
function words(text="") {
  const raw=String(text||"").normalize("NFKC").toLowerCase()
    .replace(/\beclipses\b/g,"eclipse").replace(/\bflares\b/g,"flare")
    .replace(/달(?:이|을|의|은|과)(?=\s|$)/g,"달")
    .replace(/(?:개기|부분|반영)?월식/g," 월식 ").replace(/(?:개기|부분)?일식/g," 일식 ").replace(/https?:\/\/\S+/g," ").match(/[\p{L}\d]+/gu)||[];
  return [...new Set(raw.map(t=>["고양이","강아지","종이","길이","아이"].includes(t)?t:t.replace(/^([가-힣]{2,}?)(?:에서|으로|에도|에는|의|을|를|이|가|은|는|과|와|에)$/,"$1"))
    .filter(t=>!noise.has(t)&&!/^\d+$/.test(t)&&(t.length>1||/^[달빛물불별꿈눈숲산꿀빵]$/.test(t))))];
}
export function anchors(v,q="") {
  if(v.subject) return v.subject.split(" ");
  if(v.topic==="") return [];
  const title=words(v.title.split(/\s+#/)[0]), context=words(q), extra=words(v.description);
  const shared=context.filter(t=>title.includes(t));
  const repeated=title.filter(t=>extra.includes(t));
  const specific=title.filter(t=>["월식","일식","eclipse","solar","lunar","flare"].includes(t));
  return [...new Set([...specific,...shared,...repeated,...title])].slice(0,4);
}
function signature(title) {
  return title.normalize("NFKC").toLowerCase()
    .replace(/#\S+|\b(shorts?|reupload|official|4k|hd|viral|full video)\b|재업로드|재업|쇼츠|숏츠/g,"")
    .replace(/[^\p{L}\d]/gu,"");
}
export function similar(a,b) {
  if(a.id===b.id) return true;
  const x=signature(a.title), y=signature(b.title);
  const sorted=t=>t.toLowerCase().replace(/#\S+/g,"").match(/[\p{L}\d]+/gu)?.sort().join(" ");
  if(sorted(a.title) && sorted(a.title)===sorted(b.title)) return true;
  if(!x||!y) return a.title===b.title;
  const keyTerms=v=>words(v.title).sort().join(" ");
  if(keyTerms(a) && keyTerms(a)===keyTerms(b) && angle(a)===angle(b)) return true;
  if(x===y) return true;
  const [s,l]=x.length<y.length?[x,y]:[y,x];
  if(s.length>=6 && l.includes(s) && s.length/l.length>=.65) return true;
  const grams=t=>new Set(Array.from({length:t.length-1},(_,i)=>t.slice(i,i+2)));
  const p=grams(s),r=grams(l);
  return s.length>=6 && 2*[...p].filter(t=>r.has(t)).length>=.8*(p.size+r.size);
}
// Greedy diversity within a page. Keep the initial subject and prefer a
// connection to the latest selection, even after several pivots.
export function journey(pool,root,visited) {
  const seed=visited.at(-1), latest=anchors(seed), previous=visited.map(angle);
  const stages=angles.map(([label])=>label);
  const target=stages.find(label=>!previous.includes(label));
  const ranked=[];
  for(const v of pool) {
    const title=words(v.title), desc=words(v.description);
    if(v.subject) title.push(...v.subject.split(" "));
    const match=root.filter(t=>title.includes(t)||v.topic===t);
    const support=root.filter(t=>desc.includes(t)&&!match.includes(t));
    const hits=match.length+support.length;
    if(!match.length && support.length<2 || hits<Math.min(2,root.length) || !hits) continue;
    if(visited.some(old=>similar(old,v))) continue;
    const focus=angle(v);
    const overlap=latest.filter(t=>title.includes(t)).length;
    const evidence=match.length?"제목":"설명";
    const reason=(v.example?"예시 주제":evidence)+" ‘"+(match[0]||support[0])+"’"+(focus?" · "+focus+" 단서":"");
    const score=match.length*3+support.length+overlap*2+(focus&&!previous.includes(focus)?4:0)
      +(focus===target?3:0)+(v.mode!==seed.mode?1:0);
    ranked.push({v,score,focus,reason});
  }
  const out=[],used=new Set();
  while(ranked.length) {
    const weight=row=>row.score-(row.focus&&used.has(row.focus)?5:0);
    ranked.sort((a,b)=>weight(b)-weight(a));
    const {v,focus,reason}=ranked.shift();
    if(out.some(old=>similar(old,v))) continue;
    out.push({...v,reason,focus});
    used.add(focus);
  }
  return out;
}

// Automatic steps need stronger evidence than viewer-directed search.
// The initial subject stays fixed. A new detail in the current title
// becomes a bridge, so another video on the umbrella topic cannot win.
const broad=new Set(["달","태양","우주","moon","sun","space","nasa","여행","풍경","뉴스","science","과학"]);
export function subject(v,q="") {
  const terms=anchors(v,q);
  if(v.subject) return terms;
  const specific=terms.filter(t=>!broad.has(t));
  const eclipse=specific.find(t=>t==="월식"||t==="일식");
  if(eclipse && eclipse==="월식") return [eclipse];
  if(eclipse && /개기일식|부분일식|금환일식/.test(v.title)) return ["일식"];
  if(terms.includes("solar") && terms.includes("eclipse")) return ["solar","eclipse"];
  if(terms.includes("eclipse") && terms.includes("lunar")) return ["lunar","eclipse"];
  if(terms.includes("solar") && terms.includes("flare")) return ["solar","flare"];
  if(terms.includes("태양") && terms.includes("플레어")) return ["태양","플레어"];
  return [...specific,...terms.filter(t=>broad.has(t))].slice(0,2);
}
export function bridge(v,root,seen=[]) {
  const details=anchors(v).filter(t=>!root.includes(t)&&!broad.has(t));
  return details.find(t=>!seen.some(old=>old.id!==v.id&&anchors(old).includes(t))) || details[0];
}
export function specificEnough(root) {
  return Boolean(root?.length && !root.every(t=>broad.has(t)) &&
    (root.length>1 || !["apple","mercury","jaguar","eclipse","일식","애플","수성","python","java","red","blue","today","오늘"].includes(root[0])));
}
export function continuation(pool,root,seen) {
  if(!specificEnough(root)) return [];
  const latest=seen.at(-1), detail=bridge(latest,root,seen);
  const prior=new Set(seen.map(angle));
  return journey(pool,root,seen).filter(v=>{
    const title=words(v.title.split(/\s+#/)[0]), tags=v.subject?.split(" ")||[];
    const has=t=>title.includes(t)||tags.includes(t);
    if(!root.every(has) || (detail&&!has(detail))) return false;
    const fresh=v.focus&&!prior.has(v.focus);
    const added=title.some(t=>!root.includes(t)&&!broad.has(t)&&!seen.some(old=>words(old.title).includes(t)));
    if(v.mode==="long" && latest.mode==="short" && !fresh) return false;
    return fresh || (added && Boolean(detail || root.length>1));
  }).map(v=>({...v,reason:(v.example?"예시":"제목")+" ‘"+[...root,detail].filter(Boolean).join(" ")+"’"+(v.focus?" · "+v.focus+" 단서":"")}));
}
