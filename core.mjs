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
