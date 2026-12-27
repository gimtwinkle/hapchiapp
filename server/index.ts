import { Hono, type Context } from "hono";
import { auth, canEmail, KAKAO_EMAIL } from "./auth";
import { brandOf, brandPage, manifest, readIcon } from "./brand";
import type { Env } from "./env";
import { notify, notifyAdmins, notifyNewTeacher } from "./notify";
import { canPush, fromB64, isPushService } from "./push";

/**
 * 웹앱 서버: /api/* 전부. 나머지 주소는 dist의 정적 파일이 바로 나간다(wrangler.jsonc).
 * 누가 무엇을 보고 바꿀 수 있는지는 전부 여기서 확인한다. 클라이언트가 보낸 사용자 id는 믿지 않는다.
 */
type Role = "teacher" | "student";
type App = { Bindings: Env; Variables: { userId: string; name: string } };
type C = Context<App>;

const app = new Hono<App>();

class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 503,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message, code: err.code }, err.status);
  console.error(err);
  return c.json({ error: "서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요." }, 500);
});
app.notFound((c) => c.json({ error: "없는 주소예요." }, 404));

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();

// 다른 사이트에서 온 요청은 받지 않는다(쿠키가 딸려 올 수 있으므로).
app.use("/api/*", async (c, next) => {
  const origin = c.req.header("Origin");
  if (origin) {
    let host = "";
    try {
      host = new URL(origin).host;
    } catch {}
    if (host !== new URL(c.req.url).host) throw new HttpError(403, "다른 사이트에서 온 요청이에요.");
  }
  await next();
  if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
});

// ---------- 입력 확인 ----------

type Body = Record<string, unknown>;

async function body(c: C): Promise<Body> {
  const b = await c.req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new HttpError(400, "잘못된 요청이에요.");
  return b as Body;
}

/** 앞뒤 공백을 뺀 글자. 비어 있으면 "" */
function text(b: Body, key: string, max: number): string {
  const v = b[key];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string" || v.trim().length > max) throw new HttpError(400, `입력이 올바르지 않아요. (${key})`);
  return v.trim();
}

function required(b: Body, key: string, max: number): string {
  const v = text(b, key, max);
  if (!v) throw new HttpError(400, `입력이 빠졌어요. (${key})`);
  return v;
}

function decision(b: Body): boolean {
  if (typeof b.approve !== "boolean") throw new HttpError(400, "잘못된 요청이에요.");
  return b.approve;
}

// ---------- 로그인 ----------

// 이메일 가입은 아래 /api/signup으로만 한다. 쓰지 않는 Better Auth 주소는 열지 않는다.
const AUTH_PATHS = new Set(["sign-in/email", "sign-in/social", "callback/kakao", "sign-out", "verify-email"]);
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const path = new URL(c.req.url).pathname.slice("/api/auth/".length);
  if (!AUTH_PATHS.has(path)) throw new HttpError(404, "없는 주소예요.");
  return auth(c.env).handler(c.req.raw);
});

/** 이 서버에서 쓸 수 있는 로그인 방법 */
app.get("/api/providers", (c) => c.json({ email: canEmail(c.env), kakao: !!c.env.KAKAO_CLIENT_ID }));

/** JPEG의 base64를 확인해서 돌려준다. */
function readPhoto(v: unknown, max: number): Uint8Array {
  let bytes: Uint8Array | null = null;
  try {
    if (typeof v === "string" && v.length <= max) bytes = Uint8Array.from(atob(v), (x) => x.charCodeAt(0));
  } catch {}
  if (!bytes || bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new HttpError(400, "자격증으로 쓸 수 없는 사진이에요.");
  }
  return bytes;
}

const sendPhoto = (c: C, image: number[], cache: string) =>
  c.body(new Uint8Array(image), 200, {
    "Content-Type": "image/jpeg",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": cache,
    Vary: "Cookie",
  });

/** 협회별 강사번호와 자격증 사진. agency와 instructorNo는 화면에 보여줄 한 줄이다(src/lib/credentials.ts와 같은 모양). */
function instructor(b: Body, needPhoto = true) {
  const list = b.credentials;
  if (!Array.isArray(list) || !list.length || list.length > 4) {
    throw new HttpError(400, "협회와 강사번호를 입력해 주세요. 입력칸이 안 보이면 앱을 닫았다가 다시 열어 주세요.");
  }
  const credentials = list.map((v) => {
    const item = (v && typeof v === "object" ? v : {}) as Body;
    const agency = required(item, "agency", 40);
    const no = required(item, "no", 60);
    // 한 줄로 이을 때 쓰는 기호
    if (agency.includes(",") || no.includes(" / ")) throw new HttpError(400, "협회와 강사번호에 쉼표나 빗금을 빼 주세요.");
    if (needPhoto && !item.photo) throw new HttpError(400, `${agency} 자격증 사진을 올려 주세요.`);
    return { agency, no, image: needPhoto ? readPhoto(item.photo, 800_000) : null };
  });
  if (new Set(credentials.map((x) => x.agency)).size !== credentials.length) throw new HttpError(400, "같은 협회를 두 번 골랐어요.");
  return {
    credentials,
    agency: credentials.map((x) => x.agency).join(", "),
    instructorNo: credentials.length === 1 ? credentials[0].no : credentials.map((x) => `${x.agency} ${x.no}`).join(" / "),
  };
}
type Instructor = ReturnType<typeof instructor>;

/** 관리자가 확인할 자격을 저장한다. 바로 앞에서 저장한 신청이 받아들여졌을 때만 들어간다. */
const saveCredentials = (c: C, userId: string, p: Instructor) => {
  const at = now();
  return p.credentials.map((x) =>
    c.env.DB.prepare(
      `insert into credential_requests (user_id, agency, instructor_no, image, created_at)
       select id, ?, ?, ?, ? from profiles
       where id = ? and instructor_agency = ? and instructor_no = ? and (role_request = 'teacher' or (role = 'teacher' and instructor_verification_status = 'pending'))
       on conflict do nothing`,
    ).bind(x.agency, x.no, x.image, at, userId, p.agency, p.instructorNo),
  );
};

const dropCredentials = (c: C, userId: string) => c.env.DB.prepare("delete from credential_requests where user_id = ?").bind(userId);

/** 가입할 때 받는 역할과 이름, 선생님이면 강사 정보. 쓸 수 있는 초대가 있으면 확인을 거치지 않으므로 사진을 받지 않는다. */
async function newProfile(c: C, b: Body) {
  const role = b.role as Role;
  if (role !== "teacher" && role !== "student") throw new HttpError(400, "역할을 선택해 주세요.");
  const name = required(b, "name", 40);
  if (role === "student") return { role, name, phone: null, agency: null, instructorNo: null, credentials: [] };
  const invited = await inviteOpen(c, text(b, "invite", 64));
  return { role, name, phone: text(b, "phone", 40) || null, ...instructor(b, !invited) };
}

/** 이미 있으면 그대로 둔다. 강사는 관리자가 승인할 때까지 pending이다. 새로 저장했으면 true */
async function saveProfile(c: C, userId: string, p: Awaited<ReturnType<typeof newProfile>>): Promise<boolean> {
  const [saved] = await c.env.DB.batch([
    c.env.DB.prepare(
      `insert into profiles (id, role, name, phone, instructor_agency, instructor_no, instructor_verification_status)
       select id, ?, ?, ?, ?, ?, ? from "user" where id = ? on conflict (id) do nothing`,
    ).bind(p.role, p.name, p.phone, p.agency, p.instructorNo, p.role === "teacher" ? "pending" : null, userId),
    ...(p.role === "teacher" ? saveCredentials(c, userId, p) : []),
  ]);
  return saved.meta.changes > 0;
}

/** 아직 쓰지 않은 강사 초대인지 */
const inviteOpen = async (c: C, token: string) =>
  !!token &&
  !!(await c.env.DB.prepare(
    `select 1 from teacher_invites i join profiles a on a.id = i.created_by and a.is_admin = 1 where i.token = ? and i.used_at is null`,
  )
    .bind(token)
    .first());

/**
 * 관리자가 보낸 강사 초대를 쓴다. 방금 강사로 가입해 승인을 기다리는 사람만 쓸 수 있고, 초대 하나에 한 명뿐이다.
 * 한 묶음(트랜잭션)이라 두 사람이 동시에 가입해도 먼저 온 한 명만 승인된다. 썼으면 true.
 */
async function redeemInvite(c: C, userId: string, token: string): Promise<boolean> {
  if (!token) return false;
  const db = c.env.DB;
  const [, approved] = await db.batch([
    db
      .prepare(
        `update teacher_invites set used_by = ?1, used_at = ?2
         where token = ?3 and used_at is null
           and exists (select 1 from profiles a where a.id = created_by and a.is_admin = 1)
           and exists (select 1 from profiles p where p.id = ?1 and p.role = 'teacher' and p.instructor_verification_status = 'pending')`,
      )
      .bind(userId, now(), token),
    db
      .prepare(
        `update profiles set instructor_verification_status = 'approved', instructor_verified = 1
         where id = ?1 and role = 'teacher' and instructor_verification_status = 'pending'
           and exists (select 1 from teacher_invites where token = ?2 and used_by = ?1)`,
      )
      .bind(userId, token),
    db
      .prepare(
        `delete from credential_requests where user_id = ?1
           and exists (select 1 from teacher_invites where token = ?2 and used_by = ?1)`,
      )
      .bind(userId, token),
  ]);
  return approved.meta.changes > 0;
}

const notifyInvited = (c: C, p: { name: string }) =>
  notifyAdmins(c.env, "초대한 강사가 가입했어요 🎉", `${p.name}님이 초대 링크로 가입했어요. 그 링크는 이제 쓸 수 없어요.`);

app.post("/api/signup", async (c) => {
  if (!canEmail(c.env)) throw new HttpError(503, "인증 메일 발송이 아직 설정되지 않아 가입할 수 없어요.");

  const b = await body(c);
  const profile = await newProfile(c, b);
  const { name, role } = profile;
  const email = required(b, "email", 254).toLowerCase();
  // 카카오 가입자의 자리를 미리 차지하지 못하게 한다.
  if (email.endsWith(KAKAO_EMAIL)) throw new HttpError(400, "이메일 주소를 확인해 주세요.");
  const password = b.password;
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    throw new HttpError(400, "비밀번호는 8자 이상이어야 해요.");
  }

  // 시도 횟수 제한이 걸리도록 Better Auth의 주소를 그대로 거친다.
  const headers = new Headers(c.req.raw.headers);
  headers.delete("Content-Length");
  const res = await auth(c.env).handler(
    new Request(new URL("/api/auth/sign-up/email", c.req.url), {
      method: "POST",
      headers,
      body: JSON.stringify({ name, email, password, callbackURL: `/auth/login?role=${role}` }),
    }),
  );
  if (!res.ok) {
    if (res.status === 429) return c.json({ error: "잠시 후 다시 시도해 주세요." }, 429);
    const { code } = await res.json<{ code?: string }>().catch(() => ({ code: undefined }));
    throw new HttpError(400, code === "INVALID_EMAIL" ? "이메일 주소를 확인해 주세요." : "가입하지 못했어요.");
  }

  // 이미 가입된 이메일이면 Better Auth는 가짜 사용자를 돌려준다(가입 여부를 알려주지 않으려고).
  // 그때는 user 표에 그 id가 없으므로 아무것도 저장되지 않는다.
  const { user } = await res.json<{ user: { id: string } }>();
  const saved = await saveProfile(c, user.id, profile);
  if (saved && (await redeemInvite(c, user.id, text(b, "invite", 64)))) c.executionCtx.waitUntil(notifyInvited(c, profile));
  return c.json({ ok: true });
});

const signedIn = async (c: C, next: () => Promise<void>) => {
  const s = await auth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!s) throw new HttpError(401, "로그인이 필요해요.");
  c.set("userId", s.user.id);
  await next();
};

/** 승인된 선생님인 profiles p. 관리자는 언제나 선생님이면서 학생이다. */
const IS_TEACHER = "((p.role = 'teacher' and p.instructor_verification_status = 'approved') or p.is_admin = 1)";

const only = (role: Role) => async (c: C, next: () => Promise<void>) => {
  await signedIn(c, async () => {
    const p = await c.env.DB.prepare("select role, name, is_admin, instructor_verification_status as status from profiles where id = ?")
      .bind(c.get("userId"))
      .first<{ role: Role; name: string | null; is_admin: number; status: string | null }>();
    if (!p || (p.role !== role && !p.is_admin)) throw new HttpError(403, role === "teacher" ? "선생님만 볼 수 있어요." : "학생만 볼 수 있어요.");
    if (role === "teacher" && p.status !== "approved" && !p.is_admin) {
      throw new HttpError(403, "관리자가 강사로 승인하면 쓸 수 있어요.", "NOT_APPROVED");
    }
    c.set("name", p.name ?? (role === "teacher" ? "선생님" : "학생"));
    await next();
  });
};
const teacher = only("teacher");
const student = only("student");

const admin = async (c: C, next: () => Promise<void>) => {
  await signedIn(c, async () => {
    const p = await c.env.DB.prepare("select 1 from profiles where id = ? and is_admin = 1").bind(c.get("userId")).first();
    if (!p) throw new HttpError(403, "관리자만 볼 수 있어요.");
    await next();
  });
};

/** 내 정보를 고친다. 보내지 않은 항목은 그대로 둔다. 역할과 강사 정보는 관리자가 승인하는 것이라 여기서 바꾸지 않는다. */
app.put("/api/profile", signedIn, async (c) => {
  const b = await body(c);
  const email = text(b, "email", 254).toLowerCase();
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith(KAKAO_EMAIL))) throw new HttpError(400, "이메일 주소를 확인해 주세요.");
  const optional = (key: string, max: number) => (b[key] === undefined ? [0, null] : [1, text(b, key, max) || null]);
  const { meta } = await c.env.DB.prepare(
    `update profiles set name = ?,
       phone = case when ? then ? else phone end, foot_size = case when ? then ? else foot_size end,
       level = case when ? then ? else level end, memo = case when ? then ? else memo end,
       contact_email = case when ? then ? else contact_email end
     where id = ?`,
  )
    .bind(
      required(b, "name", 40),
      ...optional("phone", 40),
      ...optional("footSize", 20),
      ...optional("level", 60),
      ...optional("memo", 1000),
      ...(b.email === undefined ? [0, null] : [1, email || null]),
      c.get("userId"),
    )
    .run();
  if (!meta.changes) throw new HttpError(404, "가입을 아직 마치지 않았어요.", "NO_PROFILE");
  return c.json({ ok: true });
});

/** 카카오로 처음 로그인한 사람이 역할과 이름을 정한다. */
app.post("/api/profile", signedIn, async (c) => {
  const b = await body(c);
  const p = await newProfile(c, b);
  const invite = text(b, "invite", 64);
  const saved = await saveProfile(c, c.get("userId"), p);
  if (saved && p.role === "teacher") {
    const invited = await redeemInvite(c, c.get("userId"), invite);
    c.executionCtx.waitUntil(invited ? notifyInvited(c, p) : notifyNewTeacher(c.env, p));
  }
  return c.json({ ok: true });
});

/** 거절된 강사가 정보를 고쳐서 다시 신청한다. */
app.post("/api/teacher-application", signedIn, async (c) => {
  const me = c.get("userId");
  const sent = instructor(await body(c));
  const update = c.env.DB.prepare(
    `update profiles set instructor_agency = ?, instructor_no = ?, instructor_verification_status = 'pending'
     where id = ? and role = 'teacher' and instructor_verification_status = 'rejected' returning name`,
  ).bind(sent.agency, sent.instructorNo, me);
  const [updated] = await c.env.DB.batch<{ name: string | null }>([update, ...saveCredentials(c, me, sent)]);
  const p = updated.results[0];
  if (!p) throw new HttpError(409, "다시 신청할 수 있는 상태가 아니에요.");
  c.executionCtx.waitUntil(notifyNewTeacher(c.env, { name: p.name, agency: sent.agency }));
  return c.json({ ok: true });
});

/** 강사로 잘못 가입한 사람이 신청을 취소하고 학생이 된다. 승인된 뒤에는 아래의 역할 변경을 신청한다. */
app.delete("/api/teacher-application", signedIn, async (c) => {
  const { meta } = await c.env.DB.prepare(
    `update profiles set role = 'student', instructor_agency = null, instructor_no = null, instructor_verification_status = null
     where id = ? and role = 'teacher' and instructor_verification_status in ('pending', 'rejected')`,
  )
    .bind(c.get("userId"))
    .run();
  if (!meta.changes) throw new HttpError(409, "학생으로 바꿀 수 있는 상태가 아니에요.");
  await dropCredentials(c, c.get("userId")).run();
  return c.json({ ok: true });
});

/** 화면에 보여줄 이메일. 카카오 가입자의 대신 쓰는 주소는 숨긴다. */
const LOGIN_EMAIL = `case when u.email like '%${KAKAO_EMAIL}' then null else u.email end`;
/** 연락할 이메일. 본인이 적은 것이 먼저다. 확인하지 않은 주소라 사람을 가려내는 데는 쓰지 않는다. */
const EMAIL = `coalesce(p.contact_email, ${LOGIN_EMAIL})`;

/** 역할 변경을 신청한다. 관리자가 승인할 때까지는 지금 역할 그대로 쓴다. */
app.post("/api/role-request", signedIn, async (c) => {
  const b = await body(c);
  if (b.role !== "teacher" && b.role !== "student") throw new HttpError(400, "역할을 선택해 주세요.");
  const me = c.get("userId");
  const db = c.env.DB;
  let p: { name: string | null } | null | undefined;
  if (b.role === "teacher") {
    const sent = instructor(b);
    const update = db
      .prepare(
        `update profiles set role_request = 'teacher', instructor_agency = ?, instructor_no = ?
         where id = ? and role = 'student' and role_request is null returning name`,
      )
      .bind(sent.agency, sent.instructorNo, me);
    p = (await db.batch<{ name: string | null }>([update, ...saveCredentials(c, me, sent)]))[0].results[0];
  } else {
    p = await db
      .prepare(
        `update profiles set role_request = 'student'
         where id = ? and role = 'teacher' and instructor_verification_status = 'approved' and role_request is null returning name`,
      )
      .bind(me)
      .first();
  }
  if (!p) throw new HttpError(409, "이미 신청했거나 바꿀 수 없는 상태예요.");
  const change = b.role === "teacher" ? "학생에서 강사로" : "강사에서 학생으로";
  c.executionCtx.waitUntil(notifyAdmins(c.env, "역할 변경 요청이 왔어요 🔄", `${p.name ?? "이름 없음"}님이 ${change} 바꾸고 싶어 해요.`));
  return c.json({ ok: true });
});

app.delete("/api/role-request", signedIn, async (c) => {
  const drop = c.env.DB.prepare(
    "delete from credential_requests where user_id = ? and exists (select 1 from profiles where id = user_id and role_request = 'teacher')",
  ).bind(c.get("userId"));
  const cancel = c.env.DB.prepare(
    `update profiles set role_request = null,
       instructor_agency = case when role = 'teacher' then instructor_agency end,
       instructor_no = case when role = 'teacher' then instructor_no end
     where id = ? and role_request is not null`,
  ).bind(c.get("userId"));
  await c.env.DB.batch([drop, cancel]);
  return c.json({ ok: true });
});

/** 승인받은 강사가 다른 협회를 더 신청한다. 기다리는 동안에도 지금처럼 강사로 쓴다. */
app.post("/api/credentials", signedIn, async (c) => {
  const me = c.get("userId");
  const { credentials, agency } = instructor(await body(c));
  const p = await c.env.DB.prepare(
    "select name, instructor_agency as has from profiles where id = ? and role = 'teacher' and instructor_verification_status = 'approved' and role_request is null",
  )
    .bind(me)
    .first<{ name: string | null; has: string | null }>();
  if (!p) throw new HttpError(409, "지금은 협회를 추가할 수 없어요.");
  const has = p.has?.split(", ") ?? [];
  if (credentials.some((x) => has.includes(x.agency))) throw new HttpError(409, "이미 승인받은 협회예요.");
  const at = `${now()} ${id()}`;
  const [first] = await c.env.DB.batch(
    credentials.map((x) =>
      c.env.DB.prepare(
        `insert into credential_requests (user_id, agency, instructor_no, image, created_at) select ?1, ?2, ?3, ?4, ?5
         where not exists (select 1 from credential_requests where user_id = ?1 and created_at <> ?5)`,
      ).bind(me, x.agency, x.no, x.image, at),
    ),
  );
  if (!first.meta.changes) throw new HttpError(409, "이미 신청한 협회를 관리자가 확인하고 있어요.");
  c.executionCtx.waitUntil(notifyAdmins(c.env, "협회 추가 요청이 왔어요 🎓", `${p.name ?? "이름 없음"}님이 ${agency} 자격을 추가하고 싶어 해요.`));
  return c.json({ ok: true });
});

app.delete("/api/credentials", signedIn, async (c) => {
  await c.env.DB.prepare(
    `delete from credential_requests where user_id = ?
       and exists (select 1 from profiles where id = user_id and role = 'teacher' and instructor_verification_status = 'approved')`,
  )
    .bind(c.get("userId"))
    .run();
  return c.json({ ok: true });
});

/** 이메일을 인증했거나 카카오로 가입한 사람 */
const VERIFIED = `(u."emailVerified" = 1 or exists (select 1 from account a where a."userId" = u.id and a."providerId" = 'kakao'))`;

app.get("/api/me", signedIn, async (c) => {
  const me = await c.env.DB.prepare(
    `select p.id, p.role, p.name, p.phone, p.foot_size, p.level, p.memo, ${EMAIL} as email, ${LOGIN_EMAIL} as login_email,
            (select updated_at from certificates where user_id = p.id) as certificate,
            (select group_concat(agency, ', ') from credential_requests where user_id = p.id) as waiting_agencies,
            p.is_admin, p.role_request, p.instructor_agency, p.instructor_no, p.instructor_verification_status as teacher_status
     from profiles p join "user" u on u.id = p.id where p.id = ?`,
  )
    .bind(c.get("userId"))
    .first();
  if (!me) return c.json({ error: "가입을 아직 마치지 않았어요.", code: "NO_PROFILE" }, 404);
  // 학생은 선생님 단체의 이름과 아이콘을 본다. 아직 선생님이 없으면 brand를 보내지 않는다.
  const from = me.role === "teacher" ? String(me.id) : (await myTeacher(c))?.id;
  const brand = from ? await brandOf(c.env, "teacher_id", from) : undefined;
  return c.json({ ...me, brand, is_admin: !!me.is_admin, push_key: canPush(c.env) ? c.env.VAPID_PUBLIC_KEY : null });
});

// ---------- 내 자격증 ----------
// 개인정보가 적힌 사진이라 본인에게만 보낸다.

app.get("/api/certificate", signedIn, async (c) => {
  const row = await c.env.DB.prepare("select image from certificates where user_id = ?").bind(c.get("userId")).first<{ image: number[] }>();
  if (!row) throw new HttpError(404, "등록한 자격증이 없어요.");
  // 풀장에서 인터넷이 느려도 바로 보이도록 본인 브라우저에 간직한다. 사진을 바꾸면 주소(?v=)가 달라진다.
  return sendPhoto(c, row.image, "private, max-age=2592000");
});

/** image: JPEG의 base64 */
app.put("/api/certificate", signedIn, async (c) => {
  if (Number(c.req.header("Content-Length") ?? 0) > 1_500_000) throw new HttpError(400, "사진이 너무 커요.");
  const bytes = readPhoto((await body(c)).image, 1_400_000);
  const at = now();
  const { meta } = await c.env.DB.prepare(
    `insert into certificates (user_id, image, updated_at) select id, ?, ? from profiles where id = ?
     on conflict (user_id) do update set image = excluded.image, updated_at = excluded.updated_at`,
  )
    .bind(bytes, at, c.get("userId"))
    .run();
  if (!meta.changes) throw new HttpError(404, "가입을 아직 마치지 않았어요.", "NO_PROFILE");
  return c.json({ updated_at: at });
});

app.delete("/api/certificate", signedIn, async (c) => {
  await c.env.DB.prepare("delete from certificates where user_id = ?").bind(c.get("userId")).run();
  return c.json({ ok: true });
});

// ---------- 학생 ----------

/** 가장 최근에 연결된 선생님. 학생으로 바꾼 사람은 빠진다. */
const myTeacher = (c: C) =>
  c.env.DB.prepare(
    `select t.teacher_id as id, p.name, p.phone, ${EMAIL} as email from teacher_students t
     join profiles p on p.id = t.teacher_id join "user" u on u.id = t.teacher_id
     where t.student_id = ? and ${IS_TEACHER}
     order by t.created_at desc limit 1`,
  )
    .bind(c.get("userId"))
    .first<{ id: string; name: string | null; phone: string | null; email: string | null }>();

app.get("/api/student/home", student, async (c) => {
  const me = c.get("userId");
  const link = await myTeacher(c);
  const [request, tasks] = await Promise.all([
    c.env.DB.prepare(
      `select r.id, p.name as teacher_name, k.name as course_name from teacher_requests r
       join profiles p on p.id = r.teacher_id join courses k on k.id = r.course_id
       where r.student_id = ? and r.status = 'pending' order by r.created_at desc limit 1`,
    )
      .bind(me)
      .first(),
    c.env.DB.prepare(
      `select s.id, s.status, k.name as course_name, t.title, t.description, t.target_value
       from student_tasks s join courses k on k.id = s.course_id join course_tasks t on t.id = s.course_task_id
       where s.student_id = ?1 and (?2 is null or s.teacher_id = ?2) order by k.sort_order, t.sort_order`,
    )
      .bind(me, link?.id ?? null)
      .all(),
  ]);
  return c.json({ request, teacher: link, tasks: tasks.results });
});

app.get("/api/courses", signedIn, async (c) => {
  const { results } = await c.env.DB.prepare("select * from courses where is_active = 1 order by sort_order").all();
  return c.json(results);
});

app.get("/api/teachers", student, async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 60);
  if (!q) return c.json([]);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const { results } = await c.env.DB.prepare(
    `select p.id, p.name, ${EMAIL} as email from profiles p join "user" u on u.id = p.id
     where ${IS_TEACHER} and (p.name like ? escape '\\' or ${EMAIL} like ? escape '\\')
     and ${VERIFIED}
     order by p.name limit 30`,
  )
    .bind(like, like)
    .all();
  return c.json(results);
});

/**
 * 내 정보를 저장하고 선생님께 등록을 요청한다. 이미 선생님이 있으면 선생님 변경 요청이 된다.
 * 기다리는 요청은 하나뿐이다. 새로 보내면 다른 선생님께 보낸 요청은 거둔다.
 */
app.post("/api/student/requests", student, async (c) => {
  const b = await body(c);
  const me = c.get("userId");
  const teacherId = required(b, "teacherId", 64);
  const courseId = required(b, "courseId", 64);
  const name = required(b, "name", 40);
  const profile = [
    name,
    required(b, "phone", 40),
    required(b, "footSize", 20),
    text(b, "level", 60) || null,
    text(b, "memo", 1000) || null,
  ];
  const db = c.env.DB;
  const [to, course, link] = await Promise.all([
    db.prepare(`select 1 from profiles p where p.id = ? and ${IS_TEACHER}`).bind(teacherId).first(),
    db.prepare("select name from courses where id = ? and is_active = 1").bind(courseId).first<{ name: string }>(),
    // 이미 이 선생님과 이 과정을 하고 있으면 다시 요청할 필요가 없다.
    db
      .prepare(
        `select 1 from student_tasks s join teacher_students t on t.student_id = s.student_id and t.teacher_id = s.teacher_id
         where s.student_id = ? and s.teacher_id = ? and s.course_id = ? limit 1`,
      )
      .bind(me, teacherId, courseId)
      .first(),
  ]);
  if (!to) throw new HttpError(404, "선생님을 찾지 못했어요.");
  if (!course) throw new HttpError(404, "과정을 찾지 못했어요.");
  if (link) throw new HttpError(409, "이미 이 선생님과 진행 중인 과정이에요.");
  await db.batch([
    db.prepare("update profiles set name = ?, phone = ?, foot_size = ?, level = ?, memo = ? where id = ?").bind(...profile, me),
    db.prepare("delete from teacher_requests where student_id = ? and teacher_id <> ? and status = 'pending'").bind(me, teacherId),
    db
      .prepare(
        `insert into teacher_requests (id, student_id, teacher_id, course_id, created_at) values (?, ?, ?, ?, ?)
         on conflict (student_id, teacher_id)
         do update set course_id = excluded.course_id, status = 'pending', created_at = excluded.created_at`,
      )
      .bind(id(), me, teacherId, courseId, now()),
  ]);
  c.executionCtx.waitUntil(
    notify(c.env, teacherId, {
      title: "새로운 등록 요청이 왔어요 💌",
      body: `${name}님이 ${course.name} 과정 등록을 요청했어요.`,
      url: "/teacher",
    }),
  );
  return c.json({ ok: true });
});

/** 아직 수락하지 않은 등록 요청을 거둔다. */
app.delete("/api/student/requests", student, async (c) => {
  await c.env.DB.prepare("delete from teacher_requests where student_id = ? and status = 'pending'").bind(c.get("userId")).run();
  return c.json({ ok: true });
});

app.post("/api/student/tasks/:id/request", student, async (c) => {
  const task = await c.env.DB.prepare(
    `update student_tasks set status = 'pending_approval', approval_requested_at = ?
     where id = ? and student_id = ? and status = 'todo'
       and exists (select 1 from teacher_students t where t.student_id = student_tasks.student_id and t.teacher_id = student_tasks.teacher_id)
     returning teacher_id, (select title from course_tasks where id = course_task_id) as title`,
  )
    .bind(now(), c.req.param("id"), c.get("userId"))
    .first<{ teacher_id: string; title: string }>();
  if (!task) throw new HttpError(404, "요청할 수 있는 과제가 아니에요.");
  c.executionCtx.waitUntil(
    notify(c.env, task.teacher_id, {
      title: "과제 승인 요청이 왔어요 ✅",
      body: `${c.get("name")}님이 "${task.title}" 완료 승인을 요청했어요.`,
      url: "/teacher",
    }),
  );
  return c.json({ ok: true });
});

const TEACHER_POOLS = `select tp.id, tp.pool_id, tp.is_main, tp.can_freediving, tp.can_mermaid, tp.can_scuba,
  p.area, p.city, p.name, p.max_depth from teacher_pools tp join pools p on p.id = tp.pool_id
  where tp.teacher_id = ? order by tp.is_main desc, tp.created_at`;

type TeacherPoolRow = Record<"is_main" | "can_freediving" | "can_mermaid" | "can_scuba", number>;
const withBooleans = <T extends TeacherPoolRow>(r: T) => ({
  ...r,
  is_main: !!r.is_main,
  can_freediving: !!r.can_freediving,
  can_mermaid: !!r.can_mermaid,
  can_scuba: !!r.can_scuba,
});

/** 일정 요청 화면에 필요한 것: 내 선생님과 그 선생님의 풀장 */
app.get("/api/student/schedule", student, async (c) => {
  const t = await myTeacher(c);
  if (!t) return c.json({ teacher: null, pools: [] });
  const { results } = await c.env.DB.prepare(TEACHER_POOLS).bind(t.id).all<TeacherPoolRow>();
  return c.json({ teacher: { id: t.id, name: t.name }, pools: results.map(withBooleans) });
});

const LESSON_TYPES = ["freediving", "mermaid", "scuba"];
/** 한국 날짜로 오늘 (YYYY-MM-DD) */
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const realDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const hm = (t: string | null) => (t ?? "-").slice(0, 5);
const when = (r: { requested_session: string | null; requested_start_time: string | null; requested_end_time: string | null }) =>
  r.requested_session && r.requested_start_time && r.requested_end_time
    ? `${r.requested_session} ${hm(r.requested_start_time)}~${hm(r.requested_end_time)}`
    : (r.requested_session ?? "시간 협의");

app.post("/api/schedule-requests", student, async (c) => {
  const b = await body(c);
  const me = c.get("userId");
  const poolId = required(b, "poolId", 64);
  const type = required(b, "lessonType", 20);
  const date = required(b, "date", 10);
  const memo = text(b, "memo", 500) || null;
  if (!LESSON_TYPES.includes(type)) throw new HttpError(400, "수업 종류를 선택해 주세요.");
  if (!realDate(date) || date < today()) throw new HttpError(400, "오늘 이후의 날짜를 선택해 주세요.");

  const t = await myTeacher(c);
  if (!t) throw new HttpError(403, "등록된 선생님이 없어요.");
  const db = c.env.DB;
  // type은 위에서 정해진 세 값 중 하나로 확인했다.
  const pool = await db
    .prepare(`select p.name from teacher_pools tp join pools p on p.id = tp.pool_id where tp.teacher_id = ? and tp.pool_id = ? and tp.can_${type} = 1`)
    .bind(t.id, poolId)
    .first<{ name: string }>();
  if (!pool) throw new HttpError(400, "선생님이 이 풀장에서 하지 않는 수업이에요.");
  // 이용 시간은 선생님과 협의한다. 희망 시간은 학생이 memo에 적는다.
  await db
    .prepare(
      `insert into schedule_requests (id, student_id, teacher_id, pool_id, lesson_type, requested_date, requested_session, memo)
       values (?, ?, ?, ?, ?, ?, '시간 협의', ?)`,
    )
    .bind(id(), me, t.id, poolId, type, date, memo)
    .run();
  const pushed = await notify(c.env, t.id, {
    title: "새로운 일정 요청이 왔어요 📅",
    body: `${c.get("name")}님이 ${date} ${pool.name} 일정을 요청했어요.`,
    url: "/teacher",
  });
  return c.json({ ok: true, pushed });
});

// ---------- 선생님 ----------

/** 선생님 홈: 학생들이 보낸 모든 승인 요청(등록, 과제, 일정) */
app.get("/api/teacher/home", teacher, async (c) => {
  const me = c.get("userId");
  const all = (sql: string) => c.env.DB.prepare(sql).bind(me).all();
  const [counts, registrations, tasks, schedules] = await Promise.all([
    c.env.DB.prepare(
      `select (select count(*) from teacher_students where teacher_id = ?1) as students,
              (select count(*) from teacher_pools where teacher_id = ?1) as pools`,
    )
      .bind(me)
      .first(),
    all(
      `select r.id, r.student_id, p.name as student_name, p.phone as student_phone, p.level, p.memo, k.name as course_name
       from teacher_requests r join profiles p on p.id = r.student_id join courses k on k.id = r.course_id
       where r.teacher_id = ? and r.status = 'pending' order by r.created_at`,
    ),
    all(
      `select s.id, s.student_id, p.name as student_name, p.phone as student_phone, k.name as course_name, t.title, t.target_value
       from student_tasks s join profiles p on p.id = s.student_id join courses k on k.id = s.course_id
       join course_tasks t on t.id = s.course_task_id
       where s.teacher_id = ? and s.status = 'pending_approval' order by s.approval_requested_at`,
    ),
    all(
      `select r.id, r.student_id, s.name as student_name, s.phone as student_phone, r.lesson_type, r.requested_date,
              r.requested_start_time, r.requested_end_time, r.memo, p.name as pool_name
       from schedule_requests r join profiles s on s.id = r.student_id join pools p on p.id = r.pool_id
       where r.teacher_id = ? and r.status = 'pending' order by r.requested_date, r.created_at`,
    ),
  ]);
  return c.json({
    name: c.get("name"),
    counts,
    registrations: registrations.results,
    tasks: tasks.results,
    schedules: schedules.results,
  });
});

app.post("/api/teacher/schedule-requests/:id", teacher, async (c) => {
  const approve = decision(await body(c));
  const at = now();
  const r = await c.env.DB.prepare(
    `update schedule_requests set status = ?, ${approve ? "approved_at" : "rejected_at"} = ?
     where id = ? and teacher_id = ? and status = 'pending' returning *`,
  )
    .bind(approve ? "approved" : "rejected", at, c.req.param("id"), c.get("userId"))
    .first<Record<string, string | null> & { id: string; student_id: string } & Parameters<typeof when>[0]>();
  if (!r) throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  if (approve) {
    await c.env.DB.prepare(
      `insert or ignore into lessons (id, schedule_request_id, teacher_id, student_id, pool_id, lesson_type, lesson_date, start_time, end_time)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id(), r.id, r.teacher_id, r.student_id, r.pool_id, r.lesson_type, r.requested_date, r.requested_start_time, r.requested_end_time)
      .run();
  }
  const who = c.get("name");
  c.executionCtx.waitUntil(
    notify(c.env, r.student_id, {
      title: approve ? "일정 요청이 승인됐어요 ✅" : "일정 요청을 확인해 주세요",
      body: approve
        ? `${who} 선생님이 ${r.requested_date} ${when(r)} 일정을 승인했어요.`
        : `${who} 선생님이 ${r.requested_date} 일정 요청을 승인하지 못했어요.`,
      url: "/student",
    }),
  );
  return c.json({ ok: true });
});

app.get("/api/teacher/students", teacher, async (c) => {
  const { results } = await c.env.DB.prepare(
    `select t.id, p.name, p.phone, ${EMAIL} as email, p.foot_size, p.level, p.memo from teacher_students t
     join profiles p on p.id = t.student_id join "user" u on u.id = t.student_id
     where t.teacher_id = ? order by t.created_at desc`,
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});

/**
 * 등록 요청을 수락하면 내 학생이 되고, 과정의 과제가 학생에게 생긴다.
 * 다른 선생님이 있던 학생은 옮겨 온다. 예전 선생님께 보낸 미처리 요청은 거두고, 이미 잡힌 수업과 과제 기록은 남긴다.
 */
app.post("/api/teacher/student-requests/:id", teacher, async (c) => {
  const approve = decision(await body(c));
  const me = c.get("userId");
  const db = c.env.DB;
  const r = await db
    .prepare(
      `select r.id, r.student_id, r.course_id, k.name as course_name, (select name from profiles where id = r.student_id) as student_name
       from teacher_requests r join courses k on k.id = r.course_id
       where r.id = ? and r.teacher_id = ? and r.status = 'pending'`,
    )
    .bind(c.req.param("id"), me)
    .first<{ id: string; student_id: string; course_id: string; course_name: string; student_name: string | null }>();
  if (!r) throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  const done = db.prepare("update teacher_requests set status = ? where id = ?").bind(approve ? "accepted" : "rejected", r.id);
  let before: string[] = [];
  if (approve) {
    const [left] = await db.batch<{ teacher_id: string }>([
      db.prepare("delete from teacher_students where student_id = ? and teacher_id <> ? returning teacher_id").bind(r.student_id, me),
      db
        .prepare("update schedule_requests set status = 'rejected', rejected_at = ? where student_id = ? and teacher_id <> ? and status = 'pending'")
        .bind(now(), r.student_id, me),
      db
        .prepare(
          `update student_tasks set status = 'todo', approval_requested_at = null
           where student_id = ? and teacher_id <> ? and status = 'pending_approval'`,
        )
        .bind(r.student_id, me),
      done,
      db.prepare("insert or ignore into teacher_students (id, teacher_id, student_id, created_at) values (?, ?, ?, ?)").bind(id(), me, r.student_id, now()),
      db
        .prepare(
          `insert or ignore into student_tasks (id, student_id, teacher_id, course_id, course_task_id)
           select lower(hex(randomblob(16))), ?, ?, course_id, id from course_tasks where course_id = ?`,
        )
        .bind(r.student_id, me, r.course_id),
    ]);
    before = left.results.map((t) => t.teacher_id);
  } else {
    await done.run();
  }
  const who = c.get("name");
  c.executionCtx.waitUntil(
    notify(c.env, r.student_id, {
      title: approve ? "등록 요청이 수락됐어요 🎉" : "등록 요청을 확인해 주세요",
      body: approve ? `${who} 선생님과 ${r.course_name} 과정을 시작해요.` : `${who} 선생님이 등록 요청을 수락하지 못했어요.`,
      url: "/student",
    }),
  );
  for (const to of before) {
    c.executionCtx.waitUntil(
      notify(c.env, to, {
        title: "학생이 선생님을 바꿨어요",
        body: `${r.student_name ?? "학생"}님이 다른 선생님께 옮겼어요. 이미 잡힌 수업은 시간표에 남아 있어요.`,
        url: "/timetable?as=teacher",
      }),
    );
  }
  return c.json({ ok: true });
});

app.post("/api/teacher/task-requests", teacher, async (c) => {
  const b = await body(c);
  const approve = decision(b);
  const ids = b.ids;
  // D1은 한 번에 값을 100개까지 받는다.
  if (!Array.isArray(ids) || !ids.length || ids.length > 90 || ids.some((i) => typeof i !== "string")) {
    throw new HttpError(400, "잘못된 요청이에요.");
  }
  const at = approve ? now() : null;
  const { results } = await c.env.DB.prepare(
    `update student_tasks set status = ?, checked_at = ?, approved_at = ?,
       approval_requested_at = case when ? then approval_requested_at end
     where teacher_id = ? and status = 'pending_approval' and id in (${ids.map(() => "?").join(",")}) returning student_id`,
  )
    .bind(approve ? "done" : "todo", at, at, approve ? 1 : 0, c.get("userId"), ...ids)
    .all<{ student_id: string }>();
  if (!results.length) throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  const who = c.get("name");
  for (const to of new Set(results.map((r) => r.student_id))) {
    const n = results.filter((r) => r.student_id === to).length;
    c.executionCtx.waitUntil(
      notify(c.env, to, {
        title: approve ? "과제가 승인됐어요 ✅" : "과제를 다시 확인해 주세요",
        body: approve ? `${who} 선생님이 과제 ${n}개를 완료로 승인했어요.` : `${who} 선생님이 과제 ${n}개를 돌려보냈어요.`,
        url: "/student",
      }),
    );
  }
  return c.json({ ok: true });
});

app.get("/api/teacher/pools", teacher, async (c) => {
  const [pools, mine] = await Promise.all([
    c.env.DB.prepare("select id, area, city, name, max_depth from pools order by area, city, name").all(),
    c.env.DB.prepare(TEACHER_POOLS).bind(c.get("userId")).all<TeacherPoolRow>(),
  ]);
  return c.json({ pools: pools.results, mine: mine.results.map(withBooleans) });
});

app.post("/api/teacher/pools", teacher, async (c) => {
  const poolId = required(await body(c), "poolId", 64);
  // 첫 풀장이 대표 풀장이 된다.
  const row = await c.env.DB.prepare(
    `insert or ignore into teacher_pools (id, teacher_id, pool_id, is_main)
     select ?1, ?2, id, not exists (select 1 from teacher_pools where teacher_id = ?2) from pools where id = ?3
     returning id, pool_id, is_main, can_freediving, can_mermaid, can_scuba`,
  )
    .bind(id(), c.get("userId"), poolId)
    .first<TeacherPoolRow>();
  if (!row) throw new HttpError(409, "이미 등록했거나 없는 풀장이에요.");
  return c.json(withBooleans(row));
});

app.delete("/api/teacher/pools/:id", teacher, async (c) => {
  await c.env.DB.prepare("delete from teacher_pools where pool_id = ? and teacher_id = ?").bind(c.req.param("id"), c.get("userId")).run();
  return c.json({ ok: true });
});

app.post("/api/teacher/pools/:id/main", teacher, async (c) => {
  const me = c.get("userId");
  const poolId = c.req.param("id");
  const { meta } = await c.env.DB.prepare(
    `update teacher_pools set is_main = (pool_id = ?2) where teacher_id = ?1
     and exists (select 1 from teacher_pools where teacher_id = ?1 and pool_id = ?2)`,
  )
    .bind(me, poolId)
    .run();
  if (!meta.changes) throw new HttpError(404, "등록한 풀장이 아니에요.");
  return c.json({ ok: true });
});

// ---------- 시간표 ----------

/** 오늘부터의 수업. 학생은 자기를 수락한 선생님의 것만 보고, 다른 학생의 이름은 받지 않는다. */
app.get("/api/timetable", signedIn, async (c) => {
  const me = c.get("userId");
  const p = await c.env.DB.prepare("select role, name, is_admin, instructor_verification_status as status from profiles where id = ?")
    .bind(me)
    .first<{ role: Role; name: string | null; is_admin: number; status: string | null }>();
  // 관리자는 선생님이면서 학생이라 어느 쪽 시간표인지 as로 고른다.
  const as = c.req.query("as");
  const own = (p?.is_admin && (as === "teacher" || as === "student") ? as : p?.role) === "teacher";
  if (!p || (own && p.status !== "approved" && !p.is_admin)) throw new HttpError(403, "아직 볼 수 없어요.", "NOT_APPROVED");
  const of = own ? { id: me, name: p.name } : await myTeacher(c);
  const day = today();
  if (!of) return c.json({ teacher: null, today: day, note: null, editable: false, events: [], lessons: [] });
  // 달력에서 지난 수업도 볼 수 있게 지난달 1일부터 보낸다.
  const [y, m] = day.split("-").map(Number);
  const since = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const [events, note] = await Promise.all([
    c.env.DB.prepare(
      `select id, title, start_date, end_date, start_time, memo from teacher_events
       where teacher_id = ? and end_date >= ? order by start_date, start_time is null, start_time, created_at limit 500`,
    )
      .bind(of.id, since)
      .all(),
    c.env.DB.prepare("select timetable_note as note from profiles where id = ?").bind(of.id).first<{ note: string | null }>(),
  ]);
  const { results } = await c.env.DB.prepare(
    `select l.id, l.lesson_type, l.lesson_date, l.start_time, l.end_time, p.name as pool_name, l.student_id = ?2 as mine,
       case when ?1 = ?2 or l.student_id = ?2 then s.name end as student_name,
       case when l.teacher_id <> ?1 then t.name end as other_teacher
     from lessons l join pools p on p.id = l.pool_id join profiles s on s.id = l.student_id join profiles t on t.id = l.teacher_id
     where (l.teacher_id = ?1 or (?4 and l.student_id = ?2)) and l.status = 'scheduled' and l.lesson_date >= ?3
     order by l.lesson_date, l.start_time is null, l.start_time, l.created_at limit 1000`,
  )
    .bind(of.id, me, since, own ? 0 : 1)
    .all<{ mine: number }>();
  return c.json({
    teacher: { name: of.name },
    today: day,
    note: note?.note ?? null,
    /** 자기 시간표를 보는 선생님만 일정과 안내글을 고친다 */
    editable: own,
    events: events.results,
    lessons: results.map((r) => ({ ...r, mine: !!r.mine })),
  });
});

/** 일정에 적은 값을 확인해서 title, start_date, end_date, start_time, memo 순서로 돌려준다. */
function eventOf(b: Body) {
  const title = required(b, "title", 60);
  const date = required(b, "date", 10);
  const time = text(b, "time", 5);
  const memo = text(b, "memo", 300) || null;
  const days = b.days ?? 1;
  if (!realDate(date)) throw new HttpError(400, "날짜를 확인해 주세요.");
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, "시각은 19:30처럼 적어 주세요.");
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 60) throw new HttpError(400, "며칠 동안인지 1에서 60 사이로 적어 주세요.");
  const end = new Date(Date.parse(date) + (days - 1) * 86400_000).toISOString().slice(0, 10);
  return [title, date, end, time || null, memo] as const;
}

/** 선생님이 직접 적는 일정. 학생들의 시간표에도 보인다. */
app.post("/api/teacher/events", teacher, async (c) => {
  const event = eventOf(await body(c));
  await c.env.DB.prepare("insert into teacher_events (title, start_date, end_date, start_time, memo, id, teacher_id) values (?, ?, ?, ?, ?, ?, ?)")
    .bind(...event, id(), c.get("userId"))
    .run();
  return c.json({ ok: true });
});

app.put("/api/teacher/events/:id", teacher, async (c) => {
  const event = eventOf(await body(c));
  const { meta } = await c.env.DB.prepare(
    "update teacher_events set title = ?, start_date = ?, end_date = ?, start_time = ?, memo = ? where id = ? and teacher_id = ?",
  )
    .bind(...event, c.req.param("id"), c.get("userId"))
    .run();
  if (!meta.changes) throw new HttpError(404, "없는 일정이에요.");
  return c.json({ ok: true });
});

app.delete("/api/teacher/events/:id", teacher, async (c) => {
  await c.env.DB.prepare("delete from teacher_events where id = ? and teacher_id = ?").bind(c.req.param("id"), c.get("userId")).run();
  return c.json({ ok: true });
});

app.put("/api/teacher/timetable-note", teacher, async (c) => {
  const note = text(await body(c), "note", 1000) || null;
  await c.env.DB.prepare("update profiles set timetable_note = ? where id = ?").bind(note, c.get("userId")).run();
  return c.json({ ok: true });
});

// ---------- 단체 이름과 아이콘 ----------

app.get("/api/teacher/brand", teacher, async (c) => c.json({ brand: await brandOf(c.env, "teacher_id", c.get("userId")) }));

/** icon: 512x512 PNG의 base64. 보내지 않으면 그대로 두고, null이면 기본 아이콘으로 되돌린다. */
app.put("/api/teacher/brand", teacher, async (c) => {
  if (Number(c.req.header("Content-Length") ?? 0) > 1_500_000) throw new HttpError(400, "이미지가 너무 커요.");
  const b = await body(c);
  const name = required(b, "name", 30).replace(/\s+/g, " ");
  let icon: Uint8Array | null = null;
  if (typeof b.icon === "string") {
    icon = b.icon.length <= 1_400_000 ? readIcon(b.icon) : null;
    if (!icon) throw new HttpError(400, "아이콘으로 쓸 수 없는 이미지예요.");
  } else if (b.icon !== undefined && b.icon !== null) throw new HttpError(400, "잘못된 요청이에요.");
  await c.env.DB.prepare(
    `insert into brands (teacher_id, code, name, icon, updated_at) values (?1, ?2, ?3, ?4, ?5)
     on conflict (teacher_id) do update set name = excluded.name, updated_at = excluded.updated_at,
       icon = case when ?6 then excluded.icon else icon end`,
  )
    .bind(c.get("userId"), id().replaceAll("-", "").slice(0, 10), name, icon, now(), b.icon === undefined ? 0 : 1)
    .run();
  return c.json({ brand: await brandOf(c.env, "teacher_id", c.get("userId")) });
});

// 아래는 로그인하지 않아도 볼 수 있다. 설치할 때 브라우저가 직접 가져간다.
const publicBrand = async (c: C) => {
  const b = await brandOf(c.env, "code", c.req.param("code") ?? "");
  if (!b) throw new HttpError(404, "없는 단체 주소예요.");
  return b;
};
app.get("/api/brand/:code", async (c) => c.json(await publicBrand(c)));
app.get("/api/brand/:code/manifest.json", async (c) =>
  c.body(JSON.stringify(manifest(await publicBrand(c))), 200, { "Content-Type": "application/manifest+json; charset=utf-8" }),
);
app.get("/api/brand/:code/icon.png", async (c) => {
  const row = await c.env.DB.prepare("select icon from brands where code = ? and icon is not null")
    .bind(c.req.param("code"))
    .first<{ icon: number[] }>();
  if (!row) throw new HttpError(404, "아이콘이 없어요.");
  return c.body(new Uint8Array(row.icon), 200, {
    "Content-Type": "image/png",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=31536000, immutable",
  });
});
app.get("/o/:code", (c) => brandPage(c.env, c.req.raw, c.req.param("code")));

// ---------- 관리자 ----------

/**
 * 관리자가 승인할 일의 종류와, 아직 기다리는 중인지 확인하는 조건.
 * 승인하면 role을 바꾸되 수업과 학생 기록은 지우지 않는다. 강사가 아닌 동안에는 다른 조회에서 빠지고, 되돌아오면 다시 보인다.
 */
const REVIEWS = {
  signup: {
    waiting: "role = 'teacher' and instructor_verification_status = 'pending'",
    approve: "instructor_verification_status = 'approved', instructor_verified = 1",
    reject: "instructor_verification_status = 'rejected'",
  },
  to_teacher: {
    waiting: "role = 'student' and role_request = 'teacher'",
    approve: "role = 'teacher', role_request = null, instructor_verification_status = 'approved', instructor_verified = 1",
    reject: "role_request = null, instructor_agency = null, instructor_no = null",
  },
  to_student: {
    waiting: "role = 'teacher' and role_request = 'student'",
    approve:
      "role = 'student', role_request = null, instructor_verification_status = null, instructor_verified = 0, instructor_agency = null, instructor_no = null",
    reject: "role_request = null",
  },
  add_agency: {
    waiting: `role = 'teacher' and instructor_verification_status = 'approved' and role_request is null
      and exists (select 1 from credential_requests where user_id = profiles.id)`,
    approve: `instructor_agency = coalesce(instructor_agency || ', ', '')
        || (select group_concat(agency, ', ') from credential_requests where user_id = profiles.id),
      instructor_no = case when instructor_agency is null or instructor_no is null then ''
          when instr(instructor_agency, ',') = 0 then instructor_agency || ' ' || instructor_no || ' / '
          else instructor_no || ' / ' end
        || (select group_concat(agency || ' ' || instructor_no, ' / ') from credential_requests where user_id = profiles.id)`,
    reject: "role_request = null",
  },
} as const;
type Review = keyof typeof REVIEWS;

/** 승인을 기다리는 강사 가입, 역할 변경, 협회 추가 */
app.get("/api/admin/requests", admin, async (c) => {
  const { results } = await c.env.DB.prepare(
    `select p.id, p.name, ${LOGIN_EMAIL} as email, p.instructor_agency, p.instructor_no, p.created_at,
       case when p.role_request = 'teacher' then 'to_teacher' when p.role_request = 'student' then 'to_student'
         when p.instructor_verification_status = 'approved' then 'add_agency' else 'signup' end as kind,
       (select json_group_array(json_object('agency', agency, 'no', instructor_no, 'photo', image is not null)) from credential_requests where user_id = p.id) as credentials,
       (select count(*) from teacher_students t where t.teacher_id = p.id) as students
     from profiles p join "user" u on u.id = p.id
     where ((p.role = 'teacher' and p.instructor_verification_status = 'pending') or p.role_request is not null
       or (p.role = 'teacher' and p.instructor_verification_status = 'approved' and exists (select 1 from credential_requests where user_id = p.id)))
       and ${VERIFIED}
     order by p.created_at`,
  ).all<{ credentials: string }>();
  return c.json(results.map((r) => ({ ...r, credentials: JSON.parse(r.credentials) })));
});

/** 확인할 자격증 사진. 처리하면 지워지므로 브라우저에도 남기지 않는다. */
app.get("/api/admin/requests/:id/photos/:agency", admin, async (c) => {
  const row = await c.env.DB.prepare("select image from credential_requests where user_id = ? and agency = ? and image is not null")
    .bind(c.req.param("id"), c.req.param("agency"))
    .first<{ image: number[] }>();
  if (!row) throw new HttpError(404, "사진이 없어요.");
  return sendPhoto(c, row.image, "no-store");
});

app.post("/api/admin/requests/:id", admin, async (c) => {
  const b = await body(c);
  const approve = decision(b);
  const kind = b.kind as Review;
  if (!Object.hasOwn(REVIEWS, String(kind))) throw new HttpError(400, "잘못된 요청이에요.");
  const to = c.req.param("id")!;
  const { waiting, ...then } = REVIEWS[kind];
  const db = c.env.DB;
  if (!(await db.prepare(`select 1 from profiles where id = ? and ${waiting}`).bind(to).first())) {
    throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  }
  // 처리가 끝난 자격증 사진은 남기지 않는다. 학생으로 바꾸지 않기로 했으면 기다리던 협회 추가는 그대로 둔다.
  const [{ meta }] = await db.batch([
    db.prepare(`update profiles set ${approve ? then.approve : then.reject} where id = ? and ${waiting}`).bind(to),
    ...(kind === "to_student" && !approve ? [] : [dropCredentials(c, to)]),
  ]);
  if (!meta.changes) throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  const message = {
    signup: approve
      ? { title: "강사로 승인됐어요 🎉", body: "이제 학생을 받고 수업을 관리할 수 있어요.", url: "/teacher" }
      : { title: "강사 신청을 확인해 주세요", body: "강사 정보를 확인하고 다시 신청해 주세요.", url: "/auth/pending" },
    to_teacher: approve
      ? { title: "강사로 바뀌었어요 🎉", body: "이제 학생을 받고 수업을 관리할 수 있어요.", url: "/teacher" }
      : { title: "역할 변경이 승인되지 않았어요", body: "강사 정보를 확인하고 다시 신청해 주세요.", url: "/profile" },
    to_student: approve
      ? { title: "학생으로 바뀌었어요", body: "이제 선생님을 찾아 수업을 요청할 수 있어요.", url: "/student" }
      : { title: "역할 변경이 승인되지 않았어요", body: "지금처럼 강사로 쓸 수 있어요.", url: "/profile" },
    add_agency: approve
      ? { title: "협회가 추가됐어요 🎓", body: "개인정보 수정에서 확인할 수 있어요.", url: "/profile" }
      : { title: "협회 추가가 승인되지 않았어요", body: "강사번호와 사진을 확인하고 다시 신청해 주세요.", url: "/profile" },
  }[kind];
  c.executionCtx.waitUntil(notify(c.env, to, message));
  return c.json({ ok: true });
});

/**
 * 관리자만: 앱을 열 때 나올 화면을 바꾼다. 관리자는 이 값과 상관없이 양쪽 기능을 다 쓸 수 있고,
 * 자기 자신을 선생님으로 골라 요청과 승인을 혼자 시험할 수 있다.
 */
app.post("/api/admin/role", admin, async (c) => {
  const { role } = await body(c);
  if (role !== "teacher" && role !== "student") throw new HttpError(400, "역할을 선택해 주세요.");
  // 승인을 기다리던 신청은 여기서 끝난다.
  const drop = c.env.DB.prepare(
    `delete from credential_requests where user_id = ?
       and exists (select 1 from profiles where id = user_id and instructor_verification_status is not 'approved')`,
  ).bind(c.get("userId"));
  const change = c.env.DB.prepare(
    `update profiles set role = ?, role_request = null, instructor_verification_status = 'approved', instructor_verified = 1
     where id = ? and is_admin = 1`,
  ).bind(role, c.get("userId"));
  await c.env.DB.batch([drop, change]);
  return c.json({ ok: true });
});

/** 초기화할 기록의 주인. 내가 학생인 기록이거나 내가 선생님인 기록이다. */
const RESET = { student: "student_id", teacher: "teacher_id" } as const;

/** 관리자가 시험하느라 쌓은 자기 기록이 얼마나 되는지 */
app.get("/api/admin/reset", admin, async (c) => {
  const count = (mine: string) =>
    c.env.DB.prepare(
      `select (select count(*) from teacher_requests where ${mine} = ?1) as courses,
         (select count(*) from student_tasks where ${mine} = ?1) as tasks,
         (select count(*) from schedule_requests where ${mine} = ?1) as schedules,
         (select count(*) from (
            select student_id from teacher_requests where ${mine} = ?1 union select student_id from teacher_students where ${mine} = ?1
            union select student_id from student_tasks where ${mine} = ?1 union select student_id from schedule_requests where ${mine} = ?1
          ) where student_id <> ?1) as others`,
    ).bind(c.get("userId"));
  const [asStudent, asTeacher] = await c.env.DB.batch([count(RESET.student), count(RESET.teacher)]);
  return c.json({ student: asStudent.results[0], teacher: asTeacher.results[0] });
});

/** 관리자가 자기 기록을 지운다. 계정과 설정(풀장, 단체, 직접 등록한 일정, 자격증)은 남긴다. */
app.post("/api/admin/reset", admin, async (c) => {
  const { as } = await body(c);
  if (as !== "teacher" && as !== "student") throw new HttpError(400, "지울 기록을 선택해 주세요.");
  await c.env.DB.batch(
    ["lessons", "schedule_requests", "student_tasks", "teacher_students", "teacher_requests"].map((table) =>
      c.env.DB.prepare(`delete from ${table} where ${RESET[as]} = ?`).bind(c.get("userId")),
    ),
  );
  return c.json({ ok: true });
});

/** 강사 초대 링크를 만든다. 한 명만 쓸 수 있다. */
app.post("/api/admin/teacher-invites", admin, async (c) => {
  const token = id().replaceAll("-", "");
  await c.env.DB.prepare("insert into teacher_invites (token, created_by) values (?, ?)").bind(token, c.get("userId")).run();
  return c.json({ token });
});

/** 초대받은 사람은 아직 로그인하지 않았다. 쓸 수 있는지만 알려준다. */
app.get("/api/teacher-invites/:token", async (c) => {
  return c.json({ valid: await inviteOpen(c, c.req.param("token")!) });
});

// ---------- 알림 ----------

/** 이 브라우저(또는 설치한 웹앱)로 알림을 받는다. */
app.post("/api/push", signedIn, async (c) => {
  const b = await body(c);
  const keys = (b.keys ?? {}) as { p256dh?: unknown; auth?: unknown };
  const size = (s: unknown) => {
    try {
      return fromB64(String(s)).length;
    } catch {
      return 0;
    }
  };
  const endpoint = required(b, "endpoint", 2000);
  if (!isPushService(endpoint, c.env) || size(keys.p256dh) !== 65 || size(keys.auth) !== 16) {
    throw new HttpError(400, "알림을 받을 수 없는 브라우저예요.");
  }
  await c.env.DB.prepare(
    `insert into push_subs (endpoint, user_id, p256dh, auth) values (?, ?, ?, ?)
     on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
  )
    .bind(endpoint, c.get("userId"), String(keys.p256dh), String(keys.auth))
    .run();
  return c.json({ ok: true });
});

app.delete("/api/push", signedIn, async (c) => {
  const endpoint = required(await body(c), "endpoint", 2000);
  await c.env.DB.prepare("delete from push_subs where endpoint = ? and user_id = ?").bind(endpoint, c.get("userId")).run();
  return c.json({ ok: true });
});

/** iOS·Android 앱의 Expo 푸시 토큰. 비어 있으면 지운다(로그아웃). */
app.put("/api/push-token", signedIn, async (c) => {
  const token = text(await body(c), "token", 200) || null;
  if (token && !/^Expo(nent)?PushToken\[.+\]$/.test(token)) throw new HttpError(400, "잘못된 푸시 토큰이에요.");
  const me = c.get("userId");
  await c.env.DB.batch([
    // 한 기기에서 다른 사람이 로그인하면 앞사람의 알림이 그 기기로 가지 않게 한다.
    c.env.DB.prepare("update profiles set push_token = null where push_token = ? and id <> ?").bind(token, me),
    c.env.DB.prepare("update profiles set push_token = ? where id = ?").bind(token, me),
  ]);
  return c.json({ ok: true });
});

export default app satisfies ExportedHandler<Env>;
