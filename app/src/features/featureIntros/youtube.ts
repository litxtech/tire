/** YouTube linkinden 11 karakterlik video kimliğini çıkarır. */
export function parseYouTubeId(input: string | null | undefined): string | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const match = raw.match(
    /(?:youtu\.be\/|\/watch\?(?:.*&)?v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/
  );
  return match?.[1] ?? null;
}

export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
}

function query(params: Record<string, string>): string {
  return Object.keys(params)
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
    .join('&');
}

export function youtubeEmbedUrl(
  id: string,
  options: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean } = {}
): string {
  const params: Record<string, string> = {
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
  };
  if (options.autoplay) params.autoplay = '1';
  if (options.muted) params.mute = '1';
  if (options.controls === false) params.controls = '0';
  if (options.loop) {
    params.loop = '1';
    params.playlist = id;
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(id)}?${query(params)}`;
}

/** WebView içinde YouTube'u tam kutuya yerleştiren minimal HTML. */
export function youtubeEmbedHtml(
  id: string,
  options: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean } = {}
): string {
  const src = youtubeEmbedUrl(id, options);
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
</style>
</head>
<body>
<iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen frameborder="0"></iframe>
</body>
</html>`;
}
