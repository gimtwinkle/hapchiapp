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
function readPhoto(v: unknown, max: number, message = "자격증으로 쓸 수 없는 사진이에요."): Uint8Array {
  let bytes: Uint8Array | null = null;
  try {
    if (typeof v === "string" && v.length <= max) bytes = Uint8Array.from(atob(v), (x) => x.charCodeAt(0));
  } catch {}
  if (!bytes || bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new HttpError(400, message);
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
  const [request, tasks, schedules, tuitions, links, promotions, mine] = await Promise.all([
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
    c.env.DB.prepare(
      `select ${REQUEST_ROW}, t.name as other_name from schedule_requests r join pools p on p.id = r.pool_id
         join profiles t on t.id = r.teacher_id left join teacher_events e on e.id = r.event_id
       where r.student_id = ? and max(r.requested_date, coalesce(r.proposed_date, '')) >= ? order by r.requested_date, r.created_at limit 100`,
    )
      .bind(me, today())
      .all(),
    c.env.DB.prepare(
      `select u.id, u.fee, u.sent_at, k.name as course_name, t.name as teacher_name, t.pay_url
       from tuitions u join courses k on k.id = u.course_id join profiles t on t.id = u.teacher_id
       where u.student_id = ? and u.fee > 0 and u.paid_at is null order by u.created_at`,
    )
      .bind(me)
      .all(),
    c.env.DB.prepare("select chat_url from profiles where id = ?")
      .bind(link?.id ?? "")
      .first<{ chat_url: string | null }>(),
    // 특가는 노출 기간에만, 투어는 여행이 끝날 때까지 보인다. 선생님이 내린 것은 빠진다.
    c.env.DB.prepare(
      `select ${PROMOTION} from promotions
       where teacher_id = ?1 and hidden_at is null and end_date >= ?2 and (kind = 'tour' or start_date <= ?2)
       order by case kind when 'tour' then start_date else end_date end, created_at limit 100`,
    )
      .bind(link?.id ?? "", today())
      .all(),
    c.env.DB.prepare("select home_order from profiles where id = ?").bind(me).first<{ home_order: string | null }>(),
  ]);
  return c.json({
    request,
    teacher: link && { ...link, chat_url: links?.chat_url ?? null },
    tasks: tasks.results,
    schedules: schedules.results,
    tuitions: tuitions.results,
    promotions: promotions.results,
    order: mine?.home_order?.split(",") ?? [],
  });
});

/** 학생이 끌어서 정한 홈의 영역 순서. 어떤 영역이 있는지는 화면이 안다(src/lib/homeOrder.ts). */
app.put("/api/student/home-order", student, async (c) => {
  const { order } = await body(c);
  if (!Array.isArray(order) || order.length > 20 || order.some((name) => typeof name !== "string" || !/^[a-z]{1,20}$/.test(name))) {
    throw new HttpError(400, "잘못된 요청이에요.");
  }
  await c.env.DB.prepare("update profiles set home_order = ? where id = ?").bind(order.join(",") || null, c.get("userId")).run();
  return c.json({ ok: true });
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
/** 신청할 수 있는 수업과, 다른 날짜를 요청할 때 고를 수 없는 기간 */
app.get("/api/student/schedule", student, async (c) => {
  const t = await myTeacher(c);
  const day = today();
  if (!t) return c.json({ teacher: null, pools: [], classes: [], blocked: [], today: day });
  const [pools, classes, blocked] = await Promise.all([
    c.env.DB.prepare(TEACHER_POOLS).bind(t.id).all<TeacherPoolRow>(),
    c.env.DB.prepare(
      `select e.id, e.title, e.start_date, e.end_date, e.start_time, e.memo, e.lesson_type, e.capacity, p.name as pool_name,
         ${TAKEN} as taken, ${entryFee("e.start_date", "e")} as fee
       from teacher_events e join pools p on p.id = e.pool_id
       where e.teacher_id = ?2 and ${OPEN} and ${APPLIED} is null order by e.start_date, e.start_time is null, e.start_time limit 200`,
    )
      .bind(c.get("userId"), t.id, clock())
      .all<{ start_date: string; start_time: string | null }>(),
    c.env.DB.prepare("select start_date, end_date, is_off from teacher_events where teacher_id = ? and end_date >= ?").bind(t.id, day).all(),
  ]);
  return c.json({
    teacher: { id: t.id, name: t.name },
    pools: pools.results.map(withBooleans),
    // 지금 신청하면 언제까지 입금해야 하는지 함께 보여준다. 막 시작한 수업은 뺀다.
    classes: classes.results.flatMap((e) => {
      try {
        return { ...e, due_at: payDue(e.start_date, e.start_time).due };
      } catch {
        return [];
      }
    }),
    blocked: blocked.results,
    today: day,
  });
});

/** 수업을 신청하려면 선생님이 연락하고 장비를 준비할 정보가 있어야 한다. */
async function needInfo(c: C) {
  const p = await c.env.DB.prepare("select name, phone, foot_size from profiles where id = ?")
    .bind(c.get("userId"))
    .first<{ name: string | null; phone: string | null; foot_size: string | null }>();
  if (!p?.name || !p.phone || !p.foot_size) throw new HttpError(400, "이름, 전화번호, 발 사이즈를 먼저 입력해 주세요.", "NEED_INFO");
}

/** 목록에 보여줄 일정 신청 r 한 줄 (p: 풀장, e: 선생님이 열어 둔 수업) */
const REQUEST_ROW = `r.id, r.status, r.stage, r.requested_date, r.requested_start_time, r.requested_end_time, r.lesson_type, r.due_at, r.sent_at,
  r.cancelled_at, r.proposed_date, r.proposed_time, p.name as pool_name, e.title as event_title,
  (select count(*) from request_memos where request_id = r.id) as memos`;

const LESSON_TYPES = ["freediving", "mermaid", "scuba"];
/** 한국 날짜로 오늘 (YYYY-MM-DD) */
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const realDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const hm = (t: string | null) => (t ?? "-").slice(0, 5);
const when = (r: { requested_session: string | null; requested_start_time: string | null; requested_end_time: string | null }) =>
  r.requested_session && r.requested_start_time && r.requested_end_time
    ? `${r.requested_session} ${hm(r.requested_start_time)}~${hm(r.requested_end_time)}`
    : (r.requested_session ?? (r.requested_start_time ? hm(r.requested_start_time) : "시간 협의"));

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
  // 이용 시간은 선생님과 협의한다. 학생은 희망 시각만 적는다.
  const time = timeOf(b);
  await needInfo(c);
  const busy = await db
    .prepare("select max(is_off) as off from teacher_events where teacher_id = ?1 and ?2 between start_date and end_date having count(*) > 0")
    .bind(t.id, date)
    .first<{ off: number }>();
  if (busy) throw new HttpError(409, busy.off ? "선생님이 쉬는 날이에요. 다른 날짜를 골라 주세요." : "이날은 선생님 일정이 있어요. 올라온 수업을 신청하거나 다른 날짜를 골라 주세요.");
  await db
    .prepare(
      `insert into schedule_requests (id, student_id, teacher_id, pool_id, lesson_type, requested_date, requested_session, requested_start_time, memo)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id(), me, t.id, poolId, type, date, time ? null : "시간 협의", time, memo)
    .run();
  const pushed = await notify(c.env, t.id, {
    title: "새로운 일정 요청이 왔어요 📅",
    body: `${c.get("name")}님이 ${date} ${time ? `${time} ` : ""}${pool.name} 일정을 요청했어요.`,
    url: "/teacher",
  });
  return c.json({ ok: true, pushed });
});

/** 이 수업에 자리를 잡은 학생 수 */
const TAKEN = "(select count(*) from lessons where event_id = e.id and status = 'scheduled')";
/** 학생(?1)이 이 수업에 이미 한 신청 */
const APPLIED = `(select r.id from schedule_requests r join lessons l on l.schedule_request_id = r.id
  where r.event_id = e.id and r.student_id = ?1 and l.status = 'scheduled' limit 1)`;
/** 한국 시각으로 지금 (YYYY-MM-DD HH:MM) */
const clock = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
/** 지금(?3) 신청할 수 있는 수업 e: 자리가 있고, 마감하지 않았고, 시작하지 않았고, 휴무가 아니다. */
const OPEN = `(e.capacity is not null and e.closed_at is null and ${TAKEN} < e.capacity
  and e.start_date || ' ' || coalesce(e.start_time, '24:00') > ?3
  and not exists (select 1 from teacher_events o where o.teacher_id = e.teacher_id and o.is_off = 1 and e.start_date between o.start_date and o.end_date))`;

/** 선생님이 올린 수업을 신청한다. 자리가 있으면 승인 없이 바로 잡히고 입금 대기가 된다. */
app.post("/api/events/:id/request", student, async (c) => {
  const me = c.get("userId");
  const t = await myTeacher(c);
  if (!t) throw new HttpError(403, "등록된 선생님이 없어요.");
  await needInfo(c);
  const db = c.env.DB;
  const eventId = c.req.param("id");
  const requestId = id();
  const at = await db
    .prepare("select start_date, start_time from teacher_events where id = ? and teacher_id = ?")
    .bind(eventId, t.id)
    .first<{ start_date: string; start_time: string | null }>();
  if (!at) throw new HttpError(404, "없는 수업이에요.");
  let { due, remind } = payDue(at.start_date, at.start_time);
  // 신청 화면에서 보여준 기한을 그대로 지킨다. 화면을 오래 열어 두었으면 새 기한을 다시 보여준다.
  const { dueAt: shown } = await body(c);
  if (typeof shown === "string" && shown !== due) {
    const late = Date.parse(due) - Date.parse(shown);
    if (!(late > 0 && late <= 5 * 60_000)) throw new HttpError(409, "입금 기한이 바뀌었어요. 새 기한을 확인하고 다시 신청해 주세요.", "DUE_CHANGED");
    due = new Date(shown).toISOString();
  }
  // 한 묶음(트랜잭션)이라 동시에 신청해도 정원을 넘지 않는다.
  const [made] = await db.batch<{ requested_date: string; requested_start_time: string | null }>([
    db
      .prepare(
        `insert into schedule_requests (id, student_id, teacher_id, pool_id, lesson_type, requested_date, requested_start_time, event_id,
           status, approved_at, stage, due_at, remind_at, fee)
         select ?2, ?1, e.teacher_id, e.pool_id, e.lesson_type, e.start_date, e.start_time, e.id, 'approved', ?6, 'payment', ?7, ?8, ${entryFee("e.start_date", "e")}
         from teacher_events e where e.id = ?4 and e.teacher_id = ?5 and e.start_date = ?9 and e.start_time is ?10 and ${OPEN} and ${APPLIED} is null
         returning requested_date, requested_start_time`,
      )
      .bind(me, requestId, clock(), eventId, t.id, now(), due, remind, at.start_date, at.start_time),
    db
      .prepare(
        `insert into lessons (id, schedule_request_id, teacher_id, student_id, pool_id, lesson_type, lesson_date, start_time, event_id)
         select ?, id, teacher_id, student_id, pool_id, lesson_type, requested_date, requested_start_time, event_id from schedule_requests where id = ?`,
      )
      .bind(id(), requestId),
  ]);
  const e = await db
    .prepare(`select e.title, ${APPLIED} as applied from teacher_events e where e.id = ?2 and e.teacher_id = ?3`)
    .bind(me, eventId, t.id)
    .first<{ title: string; applied: string | null }>();
  const r = made.results[0];
  if (!r) {
    throw new HttpError(409, e?.applied ? "이미 신청한 수업이에요." : "마감된 수업이에요. 다른 수업을 골라 주세요.");
  }
  c.executionCtx.waitUntil(
    notify(c.env, t.id, {
      title: "수업 신청이 들어왔어요 📅",
      body: `${c.get("name")}님 · ${r.requested_date} ${r.requested_start_time ?? ""} ${e?.title}. 입금을 기다리고 있어요.`,
      url: requestUrl(requestId, "teacher"),
    }),
  );
  return c.json({ id: requestId });
});

// ---------- 선생님 ----------

const HOUR = 3600_000;
/** 한국 시각으로 쓴 날짜와 시각 */
const kst = (at: number) => new Date(at + 9 * HOUR).toISOString();
/** 수업 시작. 시각을 정하지 않은 수업은 그날이 끝날 때로 본다. */
const startOf = (date: string, time: string | null) => Date.parse(`${date}T${time ?? "23:59"}:00+09:00`);

/**
 * 지금부터의 입금 기한: 24시간, 수업이 오늘이나 내일이면 3시간. 수업 시작을 넘기지 않는다.
 * 화면에 분까지만 보여주므로 초는 버린다. 마감 알림은 3시간 전, 기한이 짧으면 남은 시간의 1/3 전에 보낸다.
 */
function payDue(date: string, time: string | null) {
  const at = Date.now();
  const hours = date <= kst(at + 24 * HOUR).slice(0, 10) ? 3 : 24;
  const due = Math.floor(Math.min(at + hours * HOUR, startOf(date, time)) / 60_000) * 60_000;
  if (due <= at) throw new HttpError(409, "수업 시작 시각이 이미 지났어요. 다른 날짜로 정해 주세요.");
  return { due: new Date(due).toISOString(), remind: new Date(due - Math.min(3 * HOUR, (due - at) / 3)).toISOString() };
}
/** 알림에 쓰는 기한: 12월 29일 14:35 */
const dueText = (due: string) => {
  const [, month, day, time] = kst(Date.parse(due)).match(/-(\d+)-(\d+)T(\d+:\d+)/)!;
  return `${Number(month)}월 ${Number(day)}일 ${time}`;
};
const requestUrl = (requestId: string | undefined, as: Role) => `/request?id=${requestId}&as=${as}`;

/** 신청(r)이나 수업(e)의 풀장에 저장해 둔 기본 입장료. 토·일요일은 주말 요금이다. */
const entryFee = (date = "r.requested_date", of = "r") =>
  `(select case when strftime('%w', ${date}) in ('0', '6') then coalesce(tp.weekend_fee, tp.entry_fee) else tp.entry_fee end
    from teacher_pools tp where tp.teacher_id = ${of}.teacher_id and tp.pool_id = ${of}.pool_id)`;

/** 선생님 홈: 학생들이 보낸 모든 승인 요청(등록, 과제, 일정) */
app.get("/api/teacher/home", teacher, async (c) => {
  const me = c.get("userId");
  const all = (sql: string) => c.env.DB.prepare(sql).bind(me).all();
  const [counts, registrations, tasks, schedules, left, progress, tuitions, links] = await Promise.all([
    c.env.DB.prepare(
      `select (select count(*) from teacher_students where teacher_id = ?1) as students,
              (select count(*) from teacher_pools where teacher_id = ?1) as pools`,
    )
      .bind(me)
      .first(),
    all(
      `select r.id, r.student_id, p.name as student_name, p.phone as student_phone, p.level, p.memo, k.name as course_name,
              exists (select 1 from tuitions u where u.student_id = r.student_id and u.teacher_id = r.teacher_id and u.course_id = r.course_id) as charged,
              (select fee from course_fees f where f.teacher_id = r.teacher_id and f.course_id = r.course_id) as default_fee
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
              r.requested_start_time, r.requested_end_time, r.memo, r.proposed_date, r.proposed_time, ${entryFee()} as default_fee,
              (select count(*) from request_memos where request_id = r.id) as memos, p.name as pool_name
       from schedule_requests r join profiles s on s.id = r.student_id join pools p on p.id = r.pool_id
       where r.teacher_id = ? and r.status = 'pending' order by r.requested_date, r.created_at`,
    ),
    // 수업을 신청한 학생의 수행과제. 무엇을 할 차례인지 보고 승인한다.
    all(
      `select s.id, s.student_id, s.status, k.name as course_name, t.title, t.target_value
       from student_tasks s join courses k on k.id = s.course_id join course_tasks t on t.id = s.course_task_id
       where s.teacher_id = ?1 and s.student_id in (select student_id from schedule_requests where teacher_id = ?1 and status = 'pending')
       order by k.sort_order, k.name, t.sort_order`,
    ),
    // 진행 중인 신청과 앞으로 있을 확정된 수업
    all(
      `select ${REQUEST_ROW}, r.fee, r.pool_id, s.name as other_name,
         (select count(*) from student_tasks where student_id = r.student_id and teacher_id = r.teacher_id and status <> 'done') as left_tasks from schedule_requests r join pools p on p.id = r.pool_id
         join profiles s on s.id = r.student_id left join teacher_events e on e.id = r.event_id
       where r.teacher_id = ? and r.status = 'approved' and (r.stage <> 'confirmed' or r.requested_date >= date('now', '+9 hours'))
       order by r.requested_date, r.created_at limit 200`,
    ),
    all(
      `select u.id, u.fee, u.sent_at, k.name as course_name, s.name as student_name
       from tuitions u join courses k on k.id = u.course_id join profiles s on s.id = u.student_id
       where u.teacher_id = ? and u.fee > 0 and u.paid_at is null order by u.created_at`,
    ),
    c.env.DB.prepare("select pay_url from profiles where id = ?").bind(me).first<{ pay_url: string | null }>(),
  ]);
  return c.json({
    name: c.get("name"),
    counts,
    registrations: registrations.results,
    tasks: tasks.results,
    schedules: schedules.results,
    student_tasks: left.results,
    progress: progress.results,
    tuitions: tuitions.results,
    has_pay_url: !!links?.pay_url,
  });
});

/** fee를 보내면 이 학생만 그 금액으로, 보내지 않으면 기본 금액으로 승인한다. 승인한 금액은 나중에 기본 금액을 바꿔도 그대로다. */
app.post("/api/teacher/schedule-requests/:id", teacher, async (c) => {
  const b = await body(c);
  const approve = decision(b);
  const fee = feeOf(b.fee);
  const at = now();
  const db = c.env.DB;
  const requestId = c.req.param("id");
  const me = c.get("userId");
  const asked = await db
    .prepare("select requested_date, requested_start_time from schedule_requests where id = ? and teacher_id = ? and status = 'pending'")
    .bind(requestId, me)
    .first<{ requested_date: string; requested_start_time: string | null }>();
  if (!asked) throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  // 입금 기한은 승인한 때부터 센다.
  const pay = approve ? payDue(asked.requested_date, asked.requested_start_time) : null;
  // 한 묶음(트랜잭션)이라 수업이 만들어졌을 때만 승인된다.
  const results = await db.batch([
    ...(approve
      ? [
          db
            .prepare(
              `insert or ignore into lessons (id, schedule_request_id, teacher_id, student_id, pool_id, lesson_type, lesson_date, start_time, end_time)
               select ?, id, teacher_id, student_id, pool_id, lesson_type, requested_date, requested_start_time, requested_end_time
               from schedule_requests where id = ? and teacher_id = ? and status = 'pending'`,
            )
            .bind(id(), requestId, me),
        ]
      : []),
    db
      .prepare(
        `update schedule_requests as r set status = ?, ${approve ? "approved_at" : "rejected_at"} = ?, proposed_date = null, proposed_time = null
           ${approve ? `, stage = 'payment', due_at = ?, remind_at = ?, fee = ${b.fee === undefined ? entryFee() : "?"}` : ""}
         where id = ? and teacher_id = ? and status = 'pending'
         ${approve ? "and exists (select 1 from lessons where schedule_request_id = r.id)" : ""} returning *`,
      )
      .bind(approve ? "approved" : "rejected", at, ...(pay ? [pay.due, pay.remind] : []), ...(approve && b.fee !== undefined ? [fee] : []), requestId, me),
  ]);
  const r = results[approve ? 1 : 0].results[0] as (Parameters<typeof when>[0] & { student_id: string; requested_date: string }) | undefined;
  if (!r) throw new HttpError(404, "이미 처리했거나 없는 요청이에요.");
  const who = c.get("name");
  c.executionCtx.waitUntil(
    notify(c.env, r.student_id, {
      title: approve ? "일정 요청이 승인됐어요 ✅" : "일정 요청을 확인해 주세요",
      body: pay
        ? `${who} 선생님이 ${r.requested_date} ${when(r)} 일정을 승인했어요. ${dueText(pay.due)}까지 입금해 주세요.`
        : `${who} 선생님이 ${r.requested_date} 일정 요청을 승인하지 못했어요.`,
      url: requestUrl(requestId, "student"),
    }),
  );
  return c.json({ ok: true });
});

const STAGES = ["payment", "paid", "confirmed"] as const;
/** 단계를 넘길 때 학생에게 보내는 말 */
const STAGE_MESSAGE = {
  paid: ["입금을 확인했어요 💰", "선생님이 풀장을 예약하면 수업이 확정돼요."],
  confirmed: ["수업이 확정됐어요 🎉", "풀장 예약을 마쳤어요. 수업 날 만나요!"],
} as const;

type Mine = { requested_date: string; student_id: string; teacher_id: string };
/** 학생에게 이 신청에 생긴 일을 알린다. */
const tellStudent = (c: C, r: Mine, title: string, text: string) =>
  c.executionCtx.waitUntil(
    notify(c.env, r.student_id, { title, body: `${r.requested_date} 수업 · ${text}`, url: requestUrl(c.req.param("id"), "student") }),
  );
const gone = () => new HttpError(409, "이미 바뀐 신청이에요. 화면을 새로 열어 주세요.");

/** 입금 확인(paid) → 풀장 예약 완료(confirmed)로 한 단계씩만 넘기고 학생들에게 알린다. 넘어간 수를 돌려준다. */
async function advance(c: C, ids: string[], to: unknown) {
  if (to !== "paid" && to !== "confirmed") throw new HttpError(400, "잘못된 요청이에요.");
  const { results } = await c.env.DB.prepare(
    `update schedule_requests set stage = ? where teacher_id = ? and status = 'approved' and stage = ?
       and id in (select value from json_each(?)) returning *`,
  )
    .bind(to, c.get("userId"), STAGES[STAGES.indexOf(to) - 1], JSON.stringify(ids))
    .all<Mine & { id: string }>();
  if (!results.length) throw gone();
  const [title, message] = STAGE_MESSAGE[to];
  c.executionCtx.waitUntil(
    Promise.allSettled(
      results.map((r) =>
        notify(c.env, r.student_id, { title, body: `${r.requested_date} 수업 · ${message}`, url: requestUrl(r.id, "student") }),
      ),
    ),
  );
  return results.length;
}

app.post("/api/teacher/schedule-requests/:id/stage", teacher, async (c) => {
  await advance(c, [c.req.param("id") ?? ""], (await body(c)).to);
  return c.json({ ok: true });
});

/** 선생님 홈에서 고른 여러 신청을 한 번에 넘긴다. 그 사이 바뀐 신청은 빼고 처리한다. */
app.post("/api/teacher/request-stages", teacher, async (c) => {
  const { ids, to } = await body(c);
  if (!Array.isArray(ids) || !ids.length || ids.length > 200 || ids.some((i) => typeof i !== "string")) {
    throw new HttpError(400, "처리할 신청을 골라 주세요.");
  }
  return c.json({ done: await advance(c, ids, to) });
});

/** 이 학생의 입장료만 고친다. 학생이 입금했다고 알린 뒤에는 바꾸지 않는다. */
app.put("/api/teacher/schedule-requests/:id/fee", teacher, async (c) => {
  const fee = feeOf((await body(c)).fee);
  const r = await c.env.DB.prepare(
    `update schedule_requests set fee = ? where id = ? and teacher_id = ? and status = 'approved' and stage = 'payment' and sent_at is null returning *`,
  )
    .bind(fee, c.req.param("id"), c.get("userId"))
    .first<Mine>();
  if (!r) throw gone();
  tellStudent(c, r, "풀장 입장료가 바뀌었어요 💳", fee === null ? "금액은 선생님께 확인해 주세요." : `${fee.toLocaleString("ko-KR")}원을 입금해 주세요.`);
  return c.json({ ok: true });
});

/** 승인한 신청을 취소한다. 잡아 둔 자리도 비운다. */
app.post("/api/teacher/schedule-requests/:id/cancel", teacher, async (c) => {
  const db = c.env.DB;
  const at = now();
  const [cancelled] = await db.batch<Mine>([
    db
      .prepare(
        `update schedule_requests set status = 'rejected', rejected_at = ?1, cancelled_at = ?1
         where id = ?2 and teacher_id = ?3 and status = 'approved' and (stage <> 'confirmed' or requested_date >= ?4) returning *`,
      )
      .bind(at, c.req.param("id"), c.get("userId"), today()),
    db
      .prepare(
        `update lessons set status = 'cancelled' where schedule_request_id = ?
         and exists (select 1 from schedule_requests where id = schedule_request_id and teacher_id = ? and cancelled_at is not null)`,
      )
      .bind(c.req.param("id"), c.get("userId")),
  ]);
  const r = cancelled.results[0];
  if (!r) throw gone();
  tellStudent(c, r, "수업이 취소됐어요", "환불은 선생님과 상의해 주세요.");
  return c.json({ ok: true });
});

/** 답하기 전인 신청에 다른 날짜를 제안한다. 다시 보내면 새 날짜로 바뀐다. */
app.post("/api/teacher/schedule-requests/:id/proposal", teacher, async (c) => {
  const b = await body(c);
  const date = required(b, "date", 10);
  const time = timeOf(b);
  if (!realDate(date) || date < today()) throw new HttpError(400, "오늘 이후의 날짜를 선택해 주세요.");
  const off = await c.env.DB.prepare("select 1 from teacher_events where teacher_id = ? and is_off = 1 and ? between start_date and end_date")
    .bind(c.get("userId"), date)
    .first();
  if (off) throw new HttpError(409, "휴무로 표시한 날이에요. 다른 날짜를 골라 주세요.");
  const r = await c.env.DB.prepare(
    `update schedule_requests as r set proposed_date = ?1, proposed_time = ?2, proposed_fee = case when ?3 then ?4 else ${entryFee("?1")} end
     where id = ?5 and teacher_id = ?6 and status = 'pending' returning *`,
  )
    .bind(date, time, b.fee === undefined ? 0 : 1, feeOf(b.fee), c.req.param("id"), c.get("userId"))
    .first<Mine>();
  if (!r) throw gone();
  tellStudent(c, r, "선생님이 다른 날짜를 제안했어요 📅", `${date} ${time ?? "시간 협의"} 어떠세요?`);
  return c.json({ ok: true });
});

/** 학생이 제안에 답한다. 받아들이면 선생님이 이미 좋다고 한 날짜이므로 바로 입금 대기가 된다. */
app.post("/api/schedule-requests/:id/proposal", student, async (c) => {
  const accept = decision(await body(c));
  const db = c.env.DB;
  const requestId = c.req.param("id");
  const me = c.get("userId");
  const offer = await db
    .prepare("select proposed_date, proposed_time from schedule_requests where id = ? and student_id = ? and status = 'pending' and proposed_date is not null")
    .bind(requestId, me)
    .first<{ proposed_date: string; proposed_time: string | null }>();
  if (!offer) throw gone();
  const pay = accept ? payDue(offer.proposed_date, offer.proposed_time) : null;
  const [answered] = await db.batch<Mine>([
    pay
      ? db
          .prepare(
            `update schedule_requests set requested_date = proposed_date, requested_start_time = proposed_time, requested_end_time = null,
               requested_session = case when proposed_time is null then '시간 협의' end, proposed_date = null, proposed_time = null, fee = proposed_fee,
               status = 'approved', approved_at = ?, stage = 'payment', due_at = ?, remind_at = ?
             where id = ? and student_id = ? and status = 'pending' and proposed_date = ? and proposed_time is ? returning *`,
          )
          .bind(now(), pay.due, pay.remind, requestId, me, offer.proposed_date, offer.proposed_time)
      : db
          .prepare(
            `update schedule_requests set proposed_date = null, proposed_time = null
             where id = ? and student_id = ? and status = 'pending' and proposed_date is not null returning *`,
          )
          .bind(requestId, me),
    ...(accept
      ? [
          db
            .prepare(
              `insert or ignore into lessons (id, schedule_request_id, teacher_id, student_id, pool_id, lesson_type, lesson_date, start_time)
               select ?, id, teacher_id, student_id, pool_id, lesson_type, requested_date, requested_start_time
               from schedule_requests where id = ? and student_id = ? and status = 'approved'`,
            )
            .bind(id(), requestId, me),
        ]
      : []),
  ]);
  const r = answered.results[0];
  if (!r) throw gone();
  c.executionCtx.waitUntil(
    notify(c.env, r.teacher_id, {
      title: accept ? "제안한 날짜를 받아들였어요 ✅" : "제안한 날짜가 어렵대요",
      body: accept ? `${c.get("name")}님 · ${r.requested_date} 수업이 입금 대기로 넘어갔어요.` : `${c.get("name")}님 · 다른 날짜를 제안하거나 메모를 남겨 주세요.`,
      url: requestUrl(requestId, "teacher"),
    }),
  );
  return c.json({ ok: true });
});

/** 학생이 입금했다고 알린다. 확인은 선생님이 한다. 알린 신청은 기한이 지나도 자동으로 취소하지 않는다. */
app.post("/api/schedule-requests/:id/sent", student, async (c) => {
  const r = await c.env.DB.prepare(
    `update schedule_requests set sent_at = ?1 where id = ?2 and student_id = ?3 and status = 'approved' and stage = 'payment' and sent_at is null
       and due_at > ?1 returning *`,
  )
    .bind(now(), c.req.param("id"), c.get("userId"))
    .first<Mine>();
  if (!r) throw new HttpError(409, "입금 기한이 지났거나 이미 바뀐 신청이에요. 이미 보냈다면 선생님께 알려 주세요.");
  c.executionCtx.waitUntil(
    notify(c.env, r.teacher_id, {
      title: "학생이 입금했대요 💰",
      body: `${c.get("name")}님 · ${r.requested_date} 수업. 입금을 확인해 주세요.`,
      url: requestUrl(c.req.param("id"), "teacher"),
    }),
  );
  return c.json({ ok: true });
});

/** 이 신청의 학생이나 선생님인지 확인한다. 둘 다인 관리자는 as로 고른다. */
async function partOf(c: C, as: unknown) {
  const r = await c.env.DB.prepare("select student_id, teacher_id, requested_date from schedule_requests where id = ?")
    .bind(c.req.param("id"))
    .first<Mine>();
  const me = c.get("userId");
  if (!r || (r.student_id !== me && r.teacher_id !== me)) throw new HttpError(404, "없는 신청이에요.");
  const role: Role = r.student_id === r.teacher_id ? (as === "teacher" ? "teacher" : "student") : r.teacher_id === me ? "teacher" : "student";
  return { ...r, role };
}

/** 신청 하나의 모든 것. 학생과 그 선생님만 본다. */
app.get("/api/schedule-requests/:id", signedIn, async (c) => {
  const part = await partOf(c, c.req.query("as"));
  const { role } = part;
  const other = role === "teacher" ? "s" : "t";
  const [r, memos, tasks] = await Promise.all([
    c.env.DB.prepare(
      `select ${REQUEST_ROW}, r.memo, r.fee, ${role === "teacher" ? `${entryFee()} as default_fee, ` : ""}
         (select entry_fee from teacher_pools where teacher_id = r.teacher_id and pool_id = r.pool_id) as entry_fee,
         (select weekend_fee from teacher_pools where teacher_id = r.teacher_id and pool_id = r.pool_id) as weekend_fee, e.capacity, ${TAKEN} as taken, ${other}.name as other_name, ${other}.phone as other_phone,
         t.pay_url, t.chat_url
       from schedule_requests r join pools p on p.id = r.pool_id join profiles s on s.id = r.student_id join profiles t on t.id = r.teacher_id
         left join teacher_events e on e.id = r.event_id
       where r.id = ?`,
    )
      .bind(c.req.param("id"))
      .first<{ status: string; proposed_date: string | null; proposed_time: string | null }>(),
    c.env.DB.prepare("select id, from_role, text, created_at from request_memos where request_id = ? order by created_at, rowid")
      .bind(c.req.param("id"))
      .all(),
    // 선생님은 이 학생이 무엇을 할 차례인지 함께 본다.
    role === "teacher"
      ? c.env.DB.prepare(
          `select s.id, s.student_id, s.status, k.name as course_name, t.title, t.target_value
           from student_tasks s join courses k on k.id = s.course_id join course_tasks t on t.id = s.course_task_id
           where s.student_id = ? and s.teacher_id = ? order by k.sort_order, k.name, t.sort_order`,
        )
          .bind(part.student_id, part.teacher_id)
          .all()
      : null,
  ]);
  // 제안을 지금 받아들이면 언제까지 입금해야 하는지
  let acceptDue = null;
  if (r?.status === "pending" && r.proposed_date) {
    try {
      acceptDue = payDue(r.proposed_date, r.proposed_time).due;
    } catch {
      // 제안한 시각이 이미 지났다.
    }
  }
  return c.json({ ...r, role, accept_due_at: acceptDue, today: today(), memo_list: memos.results, tasks: tasks?.results });
});

app.post("/api/schedule-requests/:id/memos", signedIn, async (c) => {
  const b = await body(c);
  const memo = required(b, "text", 200);
  const r = await partOf(c, b.as);
  const { meta } = await c.env.DB.prepare(
    `insert into request_memos (id, request_id, from_role, text, created_at)
     select ?1, ?2, ?3, ?4, ?5 where (select count(*) from request_memos where request_id = ?2) < 200`,
  )
    .bind(id(), c.req.param("id"), r.role, memo, now())
    .run();
  if (!meta.changes) throw new HttpError(409, "메모가 너무 많아요. 오픈채팅이나 전화로 이야기해 주세요.");
  const to: Role = r.role === "teacher" ? "student" : "teacher";
  const who = await c.env.DB.prepare("select name from profiles where id = ?").bind(c.get("userId")).first<{ name: string | null }>();
  c.executionCtx.waitUntil(
    notify(c.env, to === "teacher" ? r.teacher_id : r.student_id, {
      title: `${who?.name ?? "이름 없음"}${r.role === "teacher" ? " 선생" : ""}님의 메모 💬`,
      body: memo,
      url: requestUrl(c.req.param("id"), to),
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
  const b = await body(c);
  const approve = decision(b);
  const fee = feeOf(b.fee);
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
      // 이 과정을 처음 등록할 때만 한 줄이 생긴다.
      db
        .prepare(
          `insert or ignore into tuitions (id, teacher_id, student_id, course_id, fee, created_at)
           select ?1, ?2, ?3, ?4, coalesce(case when ?6 then ?7 else (select fee from course_fees where teacher_id = ?2 and course_id = ?4) end, 0), ?5`,
        )
        .bind(id(), me, r.student_id, r.course_id, now(), b.fee === undefined ? 0 : 1, fee),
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

// ---------- 입금과 오픈채팅 ----------

/** 붙여 넣은 글에서 정해진 카카오 주소만 꺼낸다. 학생이 다른 사이트로 가지 않게 한다. */
function kakaoLink(b: Body, key: string, hosts: string[], message: string): string | null {
  const value = text(b, key, 500);
  if (!value) return null;
  try {
    const url = new URL(value.match(/https:\/\/\S+/)?.[0] ?? "");
    if (hosts.includes(url.host) && url.pathname.length > 1 && !url.username) return url.href;
  } catch {}
  throw new HttpError(400, message);
}

function feeOf(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 10_000_000) throw new HttpError(400, "금액을 확인해 주세요.");
  return v;
}

/** {id: 금액, ...}의 목록 */
function feeList(v: unknown): Body[] {
  if (!Array.isArray(v) || v.length > 200 || v.some((x) => !x || typeof x !== "object" || typeof x.id !== "string")) {
    throw new HttpError(400, "잘못된 요청이에요.");
  }
  return v as Body[];
}

app.get("/api/teacher/payment", teacher, async (c) => {
  const me = c.get("userId");
  const [links, pools, courses] = await Promise.all([
    c.env.DB.prepare("select pay_url, chat_url from profiles where id = ?").bind(me).first(),
    c.env.DB.prepare(
      `select p.id, p.name, tp.entry_fee, tp.weekend_fee from teacher_pools tp join pools p on p.id = tp.pool_id
       where tp.teacher_id = ? order by tp.is_main desc, tp.created_at`,
    )
      .bind(me)
      .all(),
    c.env.DB.prepare(
      `select k.id, k.name, f.fee from courses k left join course_fees f on f.course_id = k.id and f.teacher_id = ?
       where k.is_active = 1 order by k.sort_order, k.name`,
    )
      .bind(me)
      .all(),
  ]);
  return c.json({ ...links, pools: pools.results, courses: courses.results });
});

/** 이미 안내한 금액은 바뀌지 않고, 다음 승인부터 쓴다. */
app.put("/api/teacher/payment", teacher, async (c) => {
  const b = await body(c);
  const me = c.get("userId");
  const db = c.env.DB;
  const pay = kakaoLink(b, "payUrl", ["qr.kakaopay.com", "link.kakaopay.com"], "카카오페이 송금 링크를 확인해 주세요. https://qr.kakaopay.com/ 으로 시작해요.");
  const chat = kakaoLink(b, "chatUrl", ["open.kakao.com"], "오픈채팅 링크를 확인해 주세요. https://open.kakao.com/ 으로 시작해요.");
  const pools = feeList(b.pools).map((p) => [feeOf(p.fee), feeOf(p.weekendFee), me, p.id] as const);
  const courses = feeList(b.courses).map((k) => [String(k.id), feeOf(k.fee)] as const);
  await db.batch([
    db.prepare("update profiles set pay_url = ?, chat_url = ? where id = ?").bind(pay, chat, me),
    ...pools.map((p) => db.prepare("update teacher_pools set entry_fee = ?, weekend_fee = ? where teacher_id = ? and pool_id = ?").bind(...p)),
    ...courses.map(([course, fee]) =>
      fee === null
        ? db.prepare("delete from course_fees where teacher_id = ? and course_id = ?").bind(me, course)
        : db
            .prepare(
              `insert into course_fees (teacher_id, course_id, fee) select ?, id, ? from courses where id = ?
               on conflict (teacher_id, course_id) do update set fee = excluded.fee`,
            )
            .bind(me, fee, course),
    ),
  ]);
  return c.json({ ok: true });
});

/** 학생이 과정 수업료를 보냈다고 알린다. */
app.post("/api/tuitions/:id/sent", student, async (c) => {
  const r = await c.env.DB.prepare(
    `update tuitions set sent_at = ? where id = ? and student_id = ? and sent_at is null and paid_at is null
     returning teacher_id, (select name from courses where id = course_id) as course_name`,
  )
    .bind(now(), c.req.param("id"), c.get("userId"))
    .first<{ teacher_id: string; course_name: string }>();
  if (!r) throw gone();
  c.executionCtx.waitUntil(
    notify(c.env, r.teacher_id, { title: "학생이 수업료를 보냈대요 💰", body: `${c.get("name")}님 · ${r.course_name} 수업료를 확인해 주세요.`, url: "/teacher" }),
  );
  return c.json({ ok: true });
});

app.post("/api/teacher/tuitions/:id/paid", teacher, async (c) => {
  const r = await c.env.DB.prepare(
    `update tuitions set paid_at = ? where id = ? and teacher_id = ? and paid_at is null
     returning student_id, (select name from courses where id = course_id) as course_name`,
  )
    .bind(now(), c.req.param("id"), c.get("userId"))
    .first<{ student_id: string; course_name: string }>();
  if (!r) throw gone();
  c.executionCtx.waitUntil(notify(c.env, r.student_id, { title: "수업료를 확인했어요 💰", body: `${r.course_name} 과정 수업료 입금을 확인했어요.`, url: "/student" }));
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
      `select e.id, e.title, e.start_date, e.end_date, e.start_time, e.memo, e.capacity, e.pool_id, e.lesson_type, p.name as pool_name,
         e.closed_at is not null as closed, e.is_off, ${TAKEN} as taken, ${OPEN} as open,
         case when ?4 then null else ${APPLIED} end as my_request
       from teacher_events e left join pools p on p.id = e.pool_id
       where e.teacher_id = ?2 and e.end_date >= ?5 order by e.start_date, e.start_time is null, e.start_time, e.created_at limit 500`,
    )
      .bind(me, of.id, clock(), own ? 1 : 0, since)
      .all<Record<"closed" | "is_off" | "open", number>>(),
    c.env.DB.prepare("select timetable_note as note from profiles where id = ?").bind(of.id).first<{ note: string | null }>(),
  ]);
  const { results } = await c.env.DB.prepare(
    `select l.id, l.event_id, case when ?4 = 0 or l.student_id = ?2 then l.schedule_request_id end as request_id,
       case when ?4 = 0 or l.student_id = ?2 then r.stage end as stage, case when ?4 = 0 or l.student_id = ?2 then r.sent_at end as sent_at, l.lesson_type, l.lesson_date, l.start_time, l.end_time, p.name as pool_name, l.student_id = ?2 as mine,
       case when ?1 = ?2 or l.student_id = ?2 then s.name end as student_name,
       case when ?4 = 0 then l.student_id end as student_id, case when ?4 = 0 then s.phone end as student_phone,
       case when l.teacher_id <> ?1 then t.name end as other_teacher
     from lessons l join schedule_requests r on r.id = l.schedule_request_id join pools p on p.id = l.pool_id join profiles s on s.id = l.student_id join profiles t on t.id = l.teacher_id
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
    events: events.results.map((e) => ({ ...e, closed: !!e.closed, is_off: !!e.is_off, open: !!e.open })),
    lessons: results.map((r) => ({ ...r, mine: !!r.mine })),
  });
});

/** 24시간 표기 시각. 대충 적은 것은 화면에서 바꿔 보낸다(src/lib/time.ts). */
function timeOf(b: Body): string | null {
  const time = text(b, "time", 5);
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, "시각은 19:30처럼 적어 주세요.");
  return time || null;
}

/** 일정에 적은 값을 확인해서 title, start_date, end_date, start_time, memo 순서로 돌려준다. */
function eventOf(b: Body) {
  const title = required(b, "title", 60);
  const date = required(b, "date", 10);
  const time = timeOf(b);
  const memo = text(b, "memo", 300) || null;
  const days = b.days ?? 1;
  if (!realDate(date)) throw new HttpError(400, "날짜를 확인해 주세요.");
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 60) throw new HttpError(400, "며칠 동안인지 1에서 60 사이로 적어 주세요.");
  const end = new Date(Date.parse(date) + (days - 1) * 86400_000).toISOString().slice(0, 10);
  return [title, date, end, time, memo] as const;
}

/** 학생 신청을 받는 수업이면 capacity, pool_id, lesson_type. 받지 않으면 모두 null */
async function classOf(c: C, b: Body) {
  if (b.isOff === true || b.capacity === null || b.capacity === undefined) return [null, null, null] as const;
  const { capacity } = b;
  if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
    throw new HttpError(400, "최대 인원은 1에서 100 사이로 적어 주세요.");
  }
  const poolId = required(b, "poolId", 64);
  const type = required(b, "lessonType", 20);
  if (!LESSON_TYPES.includes(type)) throw new HttpError(400, "수업 종류를 선택해 주세요.");
  // type은 위에서 정해진 세 값 중 하나로 확인했다.
  const pool = await c.env.DB.prepare(`select 1 from teacher_pools where teacher_id = ? and pool_id = ? and can_${type} = 1`)
    .bind(c.get("userId"), poolId)
    .first();
  if (!pool) throw new HttpError(400, "활동 풀장에 등록한 풀장과 수업 종류만 고를 수 있어요.");
  return [capacity, poolId, type] as const;
}

/** 선생님이 직접 적는 일정. 학생들의 시간표에도 보인다. */
app.post("/api/teacher/events", teacher, async (c) => {
  const b = await body(c);
  const event = eventOf(b);
  const lesson = await classOf(c, b);
  await c.env.DB.prepare(
    `insert into teacher_events (title, start_date, end_date, start_time, memo, capacity, pool_id, lesson_type, is_off, id, teacher_id)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...event, ...lesson, b.isOff === true ? 1 : 0, id(), c.get("userId"))
    .run();
  return c.json({ ok: true });
});

type EventRow = { title: string; start_date: string; start_time: string | null; capacity: number | null; pool_id: string | null; lesson_type: string | null; is_off: number };
const myEvent = async (c: C) => {
  const e = await c.env.DB.prepare("select * from teacher_events where id = ? and teacher_id = ?")
    .bind(c.req.param("id"), c.get("userId"))
    .first<EventRow>();
  if (!e) throw new HttpError(404, "없는 일정이에요.");
  return e;
};
/** 이 수업에 자리를 잡은 학생들 */
const attendees = async (c: C) => {
  const { results } = await c.env.DB.prepare(
    "select distinct student_id as id from lessons where event_id = ? and status = 'scheduled'",
  )
    .bind(c.req.param("id"))
    .all<{ id: string }>();
  return results.map((r) => r.id);
};

/** 신청한 학생이 있으면 그 학생의 수업도 함께 옮기고 알린다. */
app.put("/api/teacher/events/:id", teacher, async (c) => {
  const b = await body(c);
  const event = eventOf(b);
  const before = await myEvent(c);
  // capacity를 보내지 않는 예전 화면에서 고쳐도 신청 설정이 사라지지 않게 한다.
  const off = b.isOff === undefined ? before.is_off : b.isOff === true ? 1 : 0;
  const lesson = b.capacity === undefined && !off ? ([before.capacity, before.pool_id, before.lesson_type] as const) : await classOf(c, b);
  const eventId = c.req.param("id");
  const db = c.env.DB;
  const [, date, , time] = event;
  const [capacity, poolId, type] = lesson;
  const start = startOf(date, time);
  const moved = `where event_id = ? and exists (select 1 from teacher_events where id = event_id and capacity is ?)`;
  const [{ meta }] = await db.batch([
    db
      .prepare(
        `update teacher_events as e set title = ?, start_date = ?, end_date = ?, start_time = ?, memo = ?, capacity = ?, pool_id = ?, lesson_type = ?, is_off = ?
         where id = ? and teacher_id = ? and ${TAKEN} <= ?`,
      )
      .bind(...event, ...lesson, off, eventId, c.get("userId"), capacity ?? 0),
    ...(capacity
      ? [
          db
            .prepare(`update lessons set lesson_date = ?, start_time = ?, pool_id = ?, lesson_type = ? ${moved}`)
            .bind(date, time, poolId, type, eventId, capacity),
          db
            .prepare(`update schedule_requests set requested_date = ?, requested_start_time = ?, pool_id = ?, lesson_type = ?,
                 due_at = min(due_at, ?), remind_at = min(remind_at, ?) ${moved}`)
            // 수업을 앞당기면 입금 기한도 새 시작 시각을 넘지 않게 한다.
            .bind(date, time, poolId, type, new Date(start).toISOString(), new Date(start - HOUR).toISOString(), eventId, capacity),
        ]
      : []),
  ]);
  if (!meta.changes) {
    throw new HttpError(409, capacity ? "이미 신청한 학생보다 적은 인원으로는 바꿀 수 없어요." : "신청한 학생이 있어서 최대 인원을 비울 수 없어요.");
  }
  if (before.start_date !== date || before.start_time !== time) {
    const to = await attendees(c);
    c.executionCtx.waitUntil(
      Promise.all(
        to.map((student) =>
          notify(c.env, student, { title: "수업 시간이 바뀌었어요 🗓️", body: `${event[0]} 수업의 새 시간: ${date} ${time ?? "시간 협의"}`, url: "/timetable" }),
        ),
      ),
    );
  }
  return c.json({ ok: true });
});

/** 정원이 차지 않아도 신청을 그만 받거나, 다시 받는다. */
app.put("/api/teacher/events/:id/closed", teacher, async (c) => {
  const { closed } = await body(c);
  if (typeof closed !== "boolean") throw new HttpError(400, "잘못된 요청이에요.");
  const { meta } = await c.env.DB.prepare("update teacher_events set closed_at = ? where id = ? and teacher_id = ? and capacity is not null")
    .bind(closed ? now() : null, c.req.param("id"), c.get("userId"))
    .run();
  if (!meta.changes) throw new HttpError(404, "없는 수업이에요.");
  return c.json({ ok: true });
});

/** 신청한 학생이 있으면 그 수업도 취소하고 알린다. */
app.delete("/api/teacher/events/:id", teacher, async (c) => {
  const e = await myEvent(c);
  const to = await attendees(c);
  const eventId = c.req.param("id");
  const db = c.env.DB;
  await db.batch([
    db.prepare("update lessons set status = 'cancelled' where event_id = ?").bind(eventId),
    db
      .prepare(
        "update schedule_requests set status = 'rejected', rejected_at = ?1, cancelled_at = ?1 where event_id = ?2 and status = 'approved'",
      )
      .bind(now(), eventId),
    db.prepare("delete from teacher_events where id = ? and teacher_id = ?").bind(eventId, c.get("userId")),
  ]);
  c.executionCtx.waitUntil(
    Promise.all(
      to.map((student) =>
        notify(c.env, student, { title: "수업이 취소됐어요", body: `${e.start_date} ${e.start_time ?? ""} ${e.title} 수업이 취소됐어요.`, url: "/timetable" }),
      ),
    ),
  );
  return c.json({ ok: true });
});

app.put("/api/teacher/timetable-note", teacher, async (c) => {
  const note = text(await body(c), "note", 1000) || null;
  await c.env.DB.prepare("update profiles set timetable_note = ? where id = ?").bind(note, c.get("userId")).run();
  return c.json({ ok: true });
});

// ---------- 특가 상품과 투어 공지 ----------

const PROMOTION = "id, kind, title, detail, list_price, price, start_date, end_date, photo_id";

/** title, detail, list_price, price, start_date, end_date 순서로 돌려준다. */
function promotionOf(b: Body, kind: string) {
  const title = required(b, "title", 60);
  const detail = text(b, "detail", 2000) || null;
  const price = feeOf(b.price);
  const list = kind === "deal" ? feeOf(b.listPrice) : null;
  if (!price) throw new HttpError(400, kind === "deal" ? "할인가를 적어 주세요." : "가격을 적어 주세요.");
  if (kind === "deal" && (!list || list <= price)) throw new HttpError(400, "정가는 할인가보다 커야 해요.");
  const start = required(b, "startDate", 10);
  const end = required(b, "endDate", 10);
  if (!realDate(start) || !realDate(end)) throw new HttpError(400, "날짜를 확인해 주세요.");
  if (end < start) throw new HttpError(400, "끝나는 날이 시작하는 날보다 빨라요.");
  return [title, detail, list, price, start, end] as const;
}

/** 상품이나 투어의 사진(JPEG의 base64). undefined: 그대로 둔다, null: 지운다 */
function promotionPhoto(c: C, b: Body) {
  if (b.photo === undefined) return undefined;
  if (Number(c.req.header("Content-Length") ?? 0) > 1_500_000) throw new HttpError(400, "사진이 너무 커요.");
  return b.photo === null ? null : readPhoto(b.photo, 1_400_000, "사진으로 쓸 수 없는 이미지예요.");
}

/** 지난 것과 내린 것도 모두 보낸다. 선생님이 다시 올리거나 지운다. */
app.get("/api/teacher/promotions", teacher, async (c) => {
  const { results } = await c.env.DB.prepare(
    `select ${PROMOTION}, hidden_at is not null as hidden from promotions where teacher_id = ? order by created_at desc limit 200`,
  )
    .bind(c.get("userId"))
    .all<{ hidden: number }>();
  return c.json({ today: today(), promotions: results.map((r) => ({ ...r, hidden: !!r.hidden })) });
});

app.post("/api/teacher/promotions", teacher, async (c) => {
  const b = await body(c);
  if (b.kind !== "deal" && b.kind !== "tour") throw new HttpError(400, "잘못된 요청이에요.");
  const photo = promotionPhoto(c, b);
  await c.env.DB.prepare(
    `insert into promotions (title, detail, list_price, price, start_date, end_date, kind, photo_id, photo, id, teacher_id)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...promotionOf(b, b.kind), b.kind, photo ? id() : null, photo ?? null, id(), c.get("userId"))
    .run();
  return c.json({ ok: true });
});

app.put("/api/teacher/promotions/:id", teacher, async (c) => {
  const b = await body(c);
  const before = await c.env.DB.prepare("select kind from promotions where id = ? and teacher_id = ?")
    .bind(c.req.param("id"), c.get("userId"))
    .first<{ kind: string }>();
  if (!before) throw new HttpError(404, "이미 지운 글이에요.");
  const photo = promotionPhoto(c, b);
  await c.env.DB.prepare(
    `update promotions set title = ?, detail = ?, list_price = ?, price = ?, start_date = ?, end_date = ?${photo === undefined ? "" : ", photo_id = ?, photo = ?"}
     where id = ? and teacher_id = ?`,
  )
    .bind(...promotionOf(b, before.kind), ...(photo === undefined ? [] : [photo && id(), photo]), c.req.param("id"), c.get("userId"))
    .run();
  return c.json({ ok: true });
});

/** 기간이 남아 있어도 학생 홈에서 내리거나, 다시 올린다. */
app.put("/api/teacher/promotions/:id/hidden", teacher, async (c) => {
  const { hidden } = await body(c);
  if (typeof hidden !== "boolean") throw new HttpError(400, "잘못된 요청이에요.");
  const { meta } = await c.env.DB.prepare("update promotions set hidden_at = ? where id = ? and teacher_id = ?")
    .bind(hidden ? now() : null, c.req.param("id"), c.get("userId"))
    .run();
  if (!meta.changes) throw new HttpError(404, "이미 지운 글이에요.");
  return c.json({ ok: true });
});

app.delete("/api/teacher/promotions/:id", teacher, async (c) => {
  await c.env.DB.prepare("delete from promotions where id = ? and teacher_id = ?").bind(c.req.param("id"), c.get("userId")).run();
  return c.json({ ok: true });
});

/** 상품과 투어 사진은 개인정보가 아니라서, 쿠키를 보내지 않는 앱에서도 보이도록 로그인을 확인하지 않는다. */
app.get("/api/promotion-photos/:id", async (c) => {
  const row = await c.env.DB.prepare("select photo from promotions where photo_id = ?").bind(c.req.param("id")).first<{ photo: number[] }>();
  if (!row) throw new HttpError(404, "없는 사진이에요.");
  return sendPhoto(c, row.photo, "public, max-age=31536000, immutable");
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
    ["lessons", "schedule_requests", "student_tasks", "teacher_students", "teacher_requests", "tuitions"].map((table) =>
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

type Waiting = Mine & { id: string; due_at: string; student_name: string | null };

/** 1분마다: 입금했다는 말 없이 기한이 지난 신청을 취소해 자리를 비우고, 마감이 가까운 학생에게 한 번 알린다. */
async function checkDue(env: Env) {
  const at = now();
  const db = env.DB;
  // 한 묶음(트랜잭션)이라 취소와 자리 비우기가 함께 된다. 알릴 시각은 먼저 비워서 두 번 알리지 않는다.
  const [cancelled, , soon] = await db.batch<Waiting>([
    db
      .prepare(
        `update schedule_requests set status = 'rejected', rejected_at = ?1, cancelled_at = ?1
         where status = 'approved' and stage = 'payment' and sent_at is null and due_at <= ?1
         returning *, (select name from profiles where id = student_id) as student_name`,
      )
      .bind(at),
    db
      .prepare(
        `update lessons set status = 'cancelled' where status = 'scheduled' and schedule_request_id in
           (select id from schedule_requests where status = 'rejected' and stage = 'payment' and sent_at is null and cancelled_at = ?)`,
      )
      .bind(at),
    db
      .prepare(
        `update schedule_requests set remind_at = null
         where status = 'approved' and stage = 'payment' and sent_at is null and due_at > ?1 and remind_at <= ?1 returning *`,
      )
      .bind(at),
  ]);
  await Promise.allSettled([
    ...cancelled.results.flatMap((r) => [
      notify(env, r.student_id, {
        title: "입금 기한이 지나 취소됐어요",
        body: `${r.requested_date} 수업 · 다시 신청할 수 있어요. 이미 입금했다면 선생님께 알려 주세요.`,
        url: requestUrl(r.id, "student"),
      }),
      notify(env, r.teacher_id, {
        title: "입금 기한이 지나 자동 취소됐어요",
        body: `${r.student_name ?? "이름 없음"}님 · ${r.requested_date} 수업의 자리가 비었어요.`,
        url: requestUrl(r.id, "teacher"),
      }),
    ]),
    ...soon.results.map((r) =>
      notify(env, r.student_id, {
        title: "입금 마감이 다가와요 ⏰",
        body: `${r.requested_date} 수업 · ${dueText(r.due_at)}까지 입금하고 '입금했어요'를 눌러 주세요. 지나면 자동으로 취소돼요.`,
        url: requestUrl(r.id, "student"),
      }),
    ),
  ]);
}

export default {
  fetch: app.fetch,
  scheduled: (_event, env) => checkDue(env),
} satisfies ExportedHandler<Env>;
