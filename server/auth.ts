import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { APP_NAME } from "./brand";
import type { Env } from "./env";
import { notifyNewTeacher } from "./notify";

/** 카카오 가입자의 대신 쓰는 이메일 끝부분. 메일이 갈 수 없는 주소다. */
export const KAKAO_EMAIL = "@users.kakao.invalid";

/**
 * 카카오, 이메일과 비밀번호 로그인. 계정과 세션은 D1에 있다.
 * 웹은 쿠키로, iOS·Android 앱은 토큰(bearer)으로 로그인을 유지한다.
 */
const cache = new WeakMap<Env, ReturnType<typeof makeAuth>>();

export function auth(env: Env) {
  let a = cache.get(env);
  if (!a) cache.set(env, (a = makeAuth(env)));
  return a;
}

function makeAuth(env: Env) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    basePath: "/api/auth",
    baseURL: { allowedHosts: env.AUTH_HOSTS.split(",").map((h) => h.trim()).filter(Boolean) },
    session: {
      expiresIn: 60 * 60 * 24 * 60, // 60일 동안 로그인 유지
      updateAge: 60 * 60 * 24,
    },
    emailAndPassword: { enabled: true, requireEmailVerification: true, minPasswordLength: 8 },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true, // 인증 전에 로그인하면 메일을 다시 보낸다
      expiresIn: 60 * 60 * 24,
      // 이메일로 가입한 강사는 인증을 마쳐야 관리자에게 보인다. 알림도 그때 보낸다.
      afterEmailVerification: async (user) => {
        const p = await env.DB.prepare(
          "select name, instructor_agency as agency from profiles where id = ? and role = 'teacher' and instructor_verification_status = 'pending'",
        )
          .bind(user.id)
          .first<{ name: string | null; agency: string | null }>();
        if (p) await notifyNewTeacher(env, p).catch((e) => console.warn("notify failed", e));
      },
      sendVerificationEmail: async ({ user, url }) => sendVerification(env, user.email, url),
    },
    // 계정은 로그인 방법마다 따로다. 이메일이 같다고 합치면 남의 계정에 들어갈 길이 생긴다.
    account: { accountLinking: { enabled: false } },
    socialProviders: {
      ...(env.KAKAO_CLIENT_ID && {
        kakao: {
          clientId: env.KAKAO_CLIENT_ID,
          clientSecret: env.KAKAO_CLIENT_SECRET ?? "",
          // 카카오 앱에서 켜지 않은 항목을 요청하면 로그인이 실패하므로 아무것도 더 요청하지 않는다.
          disableDefaultScope: true,
          // 비즈 앱이 아니면 카카오가 이메일을 주지 않는다. 대신 쓰는 주소이고 화면에는 보여주지 않는다.
          mapProfileToUser: (p: { id: number | string }) => ({ email: `kakao-${p.id}${KAKAO_EMAIL}`, emailVerified: false }),
        },
      }),
    },
    // Worker는 여러 곳에서 동시에 돌기 때문에 시도 횟수를 메모리가 아니라 D1에 센다.
    rateLimit: {
      enabled: true,
      storage: "database",
      // 비밀번호를 맞혀 보는 길이 아니고, 수영장 와이파이처럼 여럿이 한 주소를 쓸 수 있어 넉넉하게 둔다.
      customRules: { "/sign-in/social": { window: 10, max: 30 }, "/callback/*": { window: 10, max: 30 } },
    },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    plugins: [bearer()],
  });
}

export const canEmail = (env: Env) => !!(env.RESEND_API_KEY && env.EMAIL_FROM) || env.DEV_EMAIL_LOG === "1";

async function sendVerification(env: Env, to: string, url: string) {
  if (to.endsWith(KAKAO_EMAIL)) return; // 카카오 가입자: 받을 수 없는 주소
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    if (env.DEV_EMAIL_LOG !== "1") throw new Error("email isn't set up");
    console.log(`\n[인증 메일] ${to}\n${url}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to,
      subject: `${APP_NAME} 이메일 인증`,
      html: `<p>아래 버튼을 누르면 이메일 인증이 끝나요. 24시간 동안 쓸 수 있어요.</p>
<p><a href="${url.replace(/&/g, "&amp;")}" style="display:inline-block;padding:12px 20px;background:#00A8E8;color:#fff;border-radius:10px;text-decoration:none">이메일 인증하기</a></p>
<p style="color:#888;font-size:13px">직접 가입하지 않았다면 이 메일은 무시해도 괜찮아요.</p>`,
    }),
  });
  if (!res.ok) throw new Error(`verification email failed: ${res.status} ${await res.text()}`);
}
