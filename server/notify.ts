import type { Env } from "./env";
import { canPush, sendPush, type PushSub } from "./push";

export interface Message {
  title: string;
  body: string;
  /** 알림을 누르면 열 화면 */
  url: string;
}

/** 한 사람의 모든 기기(웹앱, iOS·Android 앱)에 알린다. 하나라도 보냈으면 true. 실패해도 던지지 않는다. */
export async function notify(env: Env, userId: string, message: Message): Promise<boolean> {
  try {
    const [web, native] = await Promise.all([toWeb(env, userId, message), toExpo(env, userId, message)]);
    return web || native;
  } catch (e) {
    console.warn("notify failed", e);
    return false;
  }
}

/** 승인할 일이 생겼다고 모든 관리자에게 알린다. */
export async function notifyAdmins(env: Env, title: string, body: string): Promise<void> {
  const { results } = await env.DB.prepare("select id from profiles where is_admin = 1").all<{ id: string }>();
  await Promise.all(results.map(({ id }) => notify(env, id, { title, body, url: "/admin" })));
}

export const notifyNewTeacher = (env: Env, teacher: { name: string | null; agency: string | null }) =>
  notifyAdmins(
    env,
    "강사 승인 요청이 왔어요 🧑‍🏫",
    `${teacher.name ?? "이름 없음"}님이 ${teacher.agency ?? "협회 없음"} 강사로 가입을 신청했어요.`,
  );

async function toWeb(env: Env, userId: string, message: Message): Promise<boolean> {
  if (!canPush(env)) return false;
  const { results } = await env.DB.prepare("select endpoint, p256dh, auth from push_subs where user_id = ? limit 20")
    .bind(userId)
    .all<PushSub>();
  const sent = await Promise.all(
    results.map(async (sub) => {
      const r = await sendPush(env, sub, message);
      if (r === "gone") await env.DB.prepare("delete from push_subs where endpoint = ?").bind(sub.endpoint).run();
      return r === "sent";
    }),
  );
  return sent.includes(true);
}

async function toExpo(env: Env, userId: string, { title, body, url }: Message): Promise<boolean> {
  const row = await env.DB.prepare("select push_token from profiles where id = ?")
    .bind(userId)
    .first<{ push_token: string | null }>();
  if (!row?.push_token) return false;
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ to: row.push_token, sound: "default", title, body, data: { url } }),
  });
  if (!res.ok) return false;
  const { data } = await res.json<{ data?: { status?: string } }>();
  return data?.status === "ok";
}
