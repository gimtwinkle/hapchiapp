import type { Env } from "./env";

/** 단체를 정하지 않았을 때의 앱 이름 (클라이언트: src/lib/brand.ts, public/manifest.json) */
export const APP_NAME = "hapch, Im ok!";

export interface Brand {
  code: string;
  name: string;
  /** 아이콘 주소. 직접 올리지 않았으면 null */
  icon: string | null;
}
type Row = { code: string; name: string; has_icon: number; updated_at: string };

const toBrand = (r: Row): Brand => ({
  code: r.code,
  name: r.name,
  // 바꾸면 주소가 달라지므로 브라우저가 오래 간직해도 된다.
  icon: r.has_icon ? `/api/brand/${r.code}/icon.png?v=${Date.parse(r.updated_at)}` : null,
});

export async function brandOf(env: Env, by: "teacher_id" | "code", value: string): Promise<Brand | null> {
  const row = await env.DB.prepare(`select code, name, icon is not null as has_icon, updated_at from brands b
     where ${by} = ? and exists (select 1 from profiles p where p.id = b.teacher_id and (p.role = 'teacher' or p.is_admin = 1))`)
    .bind(value)
    .first<Row>();
  return row && toBrand(row);
}

export const manifest = (b: Brand) => ({
  id: `/o/${b.code}`,
  name: b.name,
  short_name: b.name,
  lang: "ko",
  start_url: `/o/${b.code}`,
  scope: "/",
  display: "standalone",
  background_color: "#072E42",
  theme_color: "#072E42",
  icons: b.icon
    ? [{ src: b.icon, sizes: "512x512", type: "image/png" }]
    : [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
});

/** 올린 아이콘이 512x512 PNG인지 확인한다. 다른 파일을 PNG인 척 내보내지 않기 위해서다. */
export function readIcon(base64: string): Uint8Array | null {
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  const head = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
  if (bytes.length < 60 || head.some((v, i) => bytes[i] !== v)) return null;
  const view = new DataView(bytes.buffer);
  return view.getUint32(16) === 512 && view.getUint32(20) === 512 ? bytes : null;
}

/**
 * /o/<code>: 단체 앱을 설치하는 화면. 아이폰은 HTML에 적힌 이름과 아이콘으로 설치하므로
 * 미리 만들어 둔 HTML의 그 부분을 여기서 단체 것으로 바꿔 보낸다.
 */
export async function brandPage(env: Env, request: Request, code: string): Promise<Response> {
  const brand = await brandOf(env, "code", code);
  const page = await env.ASSETS.fetch(new URL("/o/[code]", request.url));
  const headers = new Headers(page.headers);
  headers.set("Cache-Control", "no-store");
  headers.delete("ETag");
  const res = new Response(page.body, { status: page.ok && !brand ? 404 : page.status, headers });
  if (!brand) return res;
  const set = (name: string, value: string) => ({ element: (e: Element) => void e.setAttribute(name, value) });
  return new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(brand.name) })
    .on('meta[name="apple-mobile-web-app-title"]', set("content", brand.name))
    .on('meta[property="og:title"]', set("content", brand.name))
    .on('meta[property="og:image"]', set("content", new URL(brand.icon ?? "/icon-512.png", request.url).href))
    .on('link[rel="manifest"]', set("href", `/api/brand/${brand.code}/manifest.json`))
    .on('link[rel="apple-touch-icon"]', set("href", brand.icon ?? "/apple-icon.png"))
    .transform(res);
}
