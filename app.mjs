import { apiKey, checkoutUrl } from "./config.mjs";
import { youtube, videoId, fallback, checkout } from "./core.mjs";
const $ = id => document.getElementById(id);
const api = youtube(apiKey);
const modes = document.querySelectorAll("[data-mode]");
let current, generation = 0, searchNumber = 0, queryRevision = 0;
const payment = checkout(checkoutUrl);
if (payment) {
  $("coffee").disabled = false;
  $("coffee").querySelector("small").remove();
  $("coffee").onclick = () => window.open(payment,"_blank","noopener,noreferrer");
}

let player, loading;
function embed(id, token) {
  player?.destroy();
  player = null;
  const frame = document.createElement("iframe");
  frame.title = "YouTube 동영상 플레이어";
  frame.allowFullscreen = true;
  frame.src = "https://www.youtube.com/embed/" + id + "?enablejsapi=1&origin=" + encodeURIComponent(location.origin);
  $("screen").replaceChildren(frame);
  const warn = () => {
    if (generation === token) $("warning").textContent = "여기서 재생할 수 없어요. YouTube에서 확인해 주세요.";
  };
  const timer = setTimeout(() => {
    if (generation === token && !$("warning").textContent)
      $("warning").textContent = "플레이어를 확인할 수 없어요. 재생되지 않으면 아래 링크를 이용해 주세요.";
  },12000);
  if (!loading) loading = new Promise(resolve => {
    window.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.append(script);
  });
  loading.then(() => {
    if (generation !== token) return;
    player = new window.YT.Player(frame,{events:{
      onReady: () => clearTimeout(timer),
      onError: warn
    }});
  }).catch(warn);
}

const enabled = Boolean(apiKey.trim());
const trail = [];
let displayed, metadataReady = false;
$("skip").onclick = () => $("query").focus();
$("refine").onclick = () => { $("query").focus(); $("query").select(); };
let duration = "short", metaNumber = 0;
if (!enabled) {
  document.body.classList.add("noKey");
  $("lead").textContent = "링크를 붙여넣으면 바로 열려요. 궁금한 주제는 YouTube에서 찾아보세요.";
  $("guideText").textContent = "지금은 직접 검색만 가능해요. 검색 결과는 YouTube에서 새 탭으로 열려요.";
}
function resetResults() {
  searchNumber++;
  displayed = null;
  $("refine").hidden = true;
  $("results").replaceChildren();
  $("status").textContent = "";
  $("retry").hidden = true;
  $("results").removeAttribute("aria-busy");
  modes.forEach(button => button.setAttribute("aria-pressed",String(button.dataset.mode === duration)));
}
function keywords(title) {
  return title.replace(/#(?:shorts?\b|쇼츠)/gi,"").trim().slice(0,100);
}
$("help").onclick = () => $("tips").showModal();
$("back").onclick = () => {
  const previous = trail.pop();
  if (previous) dig(previous.id, previous.title, previous);
};
function dig(id, title = "", previous, selectedId) {
  if (!previous && current && current !== id)
    trail.push({id:current,title:$("title").textContent,q:$("query").value,duration,
      selectedId, info:$("info").textContent, items:metadataReady ? displayed : null});
  // A restored list must also invalidate requests for the video we just left.
  metaNumber++;
  metadataReady = false;
  $("info").classList.remove("pending");
  $("retryMeta").hidden = true;
  document.body.classList.add("digging");
  $("back").hidden = !trail.length;
  current = id;
  duration = previous?.duration ?? duration;
  resetResults();
  $("intro").hidden = true;
  $("explore").hidden = false;
  $("watch").href = "https://www.youtube.com/watch?v=" + id;
  $("url").value = "";
  $("url").placeholder = "다른 영상 링크 붙여넣기";
  $("invalid").textContent = $("warning").textContent = "";
  $("title").textContent = title || (enabled ? "제목을 불러오는 중…" : "어떤 주제가 궁금하세요?");
  $("query").value = previous?.q ?? keywords(title);
  $("cinema").focus({preventScroll:true});
  window.scrollTo(0,0);
  embed(id,++generation);
  if (previous?.items) {
    metadataReady = true;
    $("info").textContent = previous.info;
    renderResults(previous.items);
    const index = previous.items.findIndex(item => item.id.videoId === previous.selectedId);
    const selected = $("results").children[index];
    if (selected) {
      selected.focus({preventScroll:true});
      selected.scrollIntoView({block:"nearest"});
    }
  } else if (enabled) loadTitle(id,previous);
  else $("info").textContent = $("guideText").textContent;
}
async function loadTitle(id,previous) {
  const token = ++metaNumber, revision = queryRevision, initialSearch = searchNumber;
  $("retryMeta").hidden = true;
  $("info").textContent = "영상 정보를 확인하고 있어요…";
  $("info").classList.add("pending");
  try {
    const item = await api.metadata(id);
    if (token !== metaNumber) return;
    if (!item || item.status?.embeddable === false)
      $("warning").textContent = "외부 재생이 제한되었거나 공개되지 않은 영상일 수 있어요.";
    else if ($("warning").textContent.startsWith("외부 재생")) $("warning").textContent = "";
    if (!item?.snippet?.title) throw Error("제목을 찾지 못했어요. 검색어를 입력해 주세요.");
    $("title").textContent = item.snippet.title;
    metadataReady = true;
    $("info").textContent = item.snippet.channelTitle || "";
    if (revision !== queryRevision || initialSearch !== searchNumber) return;
    if (!previous) $("query").value = keywords(item.snippet.title);
    if ($("query").value.trim()) search();
    else $("status").textContent = "관심 있는 주제를 입력해 주세요.";
  } catch (error) {
    if (token !== metaNumber) return;
    if ($("title").textContent === "제목을 불러오는 중…") $("title").textContent = "영상에서 더 찾아보기";
    $("info").textContent = message(error);
    $("retryMeta").hidden = false;
  } finally {
    if (token === metaNumber) $("info").classList.remove("pending");
  }
}
function message(error) {
  if (/한도/.test(error.message)) return "검색 한도에 도달했어요. YouTube에서 바로 검색할 수 있어요.";
  if (/거부/.test(error.message)) return "지금은 자동 검색을 사용할 수 없어요. YouTube에서 검색해 보세요.";
  return error.message;
}
$("retryMeta").onclick = () => loadTitle(current,Boolean($("query").value.trim()));
function openLink() {
  const id = videoId($("url").value);
  if (id) dig(id);
  else {
    $("invalid").textContent = "YouTube에서 공유 링크를 복사해 다시 붙여넣어 주세요.";
    $("url").select();
  }
}
$("start").onsubmit = event => {event.preventDefault(); openLink();};
$("url").oninput = event => {
  $("invalid").textContent = "";
  if (event.inputType === "insertFromPaste" && $("url").value.trim()) openLink();
};
$("query").oninput = () => { queryRevision++; resetResults(); };
function query() {
  const q = $("query").value.trim();
  if (!q) {
    $("status").textContent = "검색어를 입력해 주세요.";
    $("query").focus();
  }
  return q;
}
$("external").onclick = () => {
  const q = query();
  if (q) window.open(fallback(q),"_blank","noopener");
};
$("find").onsubmit = event => {
  event.preventDefault();
  if (enabled) search(true);
  else $("external").click();
};
function card({id:{videoId:id},snippet}) {
  const button = document.createElement("button");
  const thumbnail = snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url;
  if (thumbnail) {
    const img = new Image();
    img.alt = "";
    img.onerror = () => img.remove();
    img.src = thumbnail;
    button.append(img);
  }
  const decoder = document.createElement("textarea");
  decoder.innerHTML = snippet.title.replaceAll("<","&lt;");
  const title = decoder.value;
  const action = document.createElement("span");
  action.textContent = snippet.channelTitle || "영상 열기";
  const name = document.createElement("strong");
  name.textContent = title;
  button.append(name,action);
  button.setAttribute("aria-label",title+" 영상 열고 더 탐색하기");
  button.onclick = () => dig(id,title,undefined,id);
  return button;
}
function renderResults(items) {
  $("results").replaceChildren(...items.map(card));
  displayed = items;
  $("refine").hidden = Boolean(items.length);
  $("status").textContent = items.length ? "검색 결과 " + items.length + "개" :
    "일치하는 영상이 없어요. 단어를 줄이거나 영상 길이를 바꿔 보세요.";
}
async function search(manual = false) {
  const q = query();
  if (!q || !enabled) return;
  resetResults();
  const token = searchNumber;
  $("status").textContent = "영상을 찾고 있어요…";
  $("results").setAttribute("aria-busy","true");
  if (manual) $("status").focus({preventScroll:true});
  try {
    const items = await api.search(q,duration,current);
    if (token !== searchNumber) return;
    renderResults(items);
  } catch (error) {
    if (token !== searchNumber) return;
    $("status").textContent = message(error);
    $("retry").hidden = false;
  } finally {
    if (token === searchNumber) {
      $("results").removeAttribute("aria-busy");
      if (manual && document.activeElement === $("status"))
        ($("results").firstElementChild || ($("retry").hidden ? $("refine") : $("retry"))).scrollIntoView({block:"nearest"});
    }
  }
}
$("retry").onclick = () => search(true);
modes.forEach(button => button.onclick = () => {
  duration = button.dataset.mode;
  if ($("query").value.trim()) search();
  else { modes.forEach(mode => mode.setAttribute("aria-pressed",String(mode===button))); query(); }
});

