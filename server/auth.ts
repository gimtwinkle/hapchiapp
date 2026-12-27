import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import type { Env } from "./env";

/**
 * 이메일과 비밀번호 로그인. 계정과 세션은 D1에 있다.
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
      sendVerificationEmail: async ({ user, url }) => sendVerification(env, user.email, url),
    },
    // Worker는 여러 곳에서 동시에 돌기 때문에 시도 횟수를 메모리가 아니라 D1에 센다.
    rateLimit: { enabled: true, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    plugins: [bearer()],
  });
}

export const canEmail = (env: Env) => !!(env.RESEND_API_KEY && env.EMAIL_FROM) || env.DEV_EMAIL_LOG === "1";

async function sendVerification(env: Env, to: string, url: string) {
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
      subject: "DTOD Dive 이메일 인증",
      html: `<p>아래 버튼을 누르면 이메일 인증이 끝나요. 24시간 동안 쓸 수 있어요.</p>
<p><a href="${url.replace(/&/g, "&amp;")}" style="display:inline-block;padding:12px 20px;background:#00A8E8;color:#fff;border-radius:10px;text-decoration:none">이메일 인증하기</a></p>
<p style="color:#888;font-size:13px">직접 가입하지 않았다면 이 메일은 무시해도 괜찮아요.</p>`,
    }),
  });
  if (!res.ok) throw new Error(`verification email failed: ${res.status} ${await res.text()}`);
}
