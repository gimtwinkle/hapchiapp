/** Worker가 wrangler.jsonc(바인딩, vars)와 비밀값에서 받는 것 */
export interface Env {
  DB: D1Database;
  /** dist의 정적 파일 */
  ASSETS: Fetcher;

  /** 로그인할 수 있는 주소들, 쉼표로 구분 (예: "*.workers.dev,localhost:8787") */
  AUTH_HOSTS: string;
  /** 배포된 웹앱 주소. 푸시 서비스에 알려주는 연락처로 쓴다. */
  APP_URL: string;
  /** 세션을 서명하는 긴 임의 문자열. 비밀. */
  BETTER_AUTH_SECRET: string;

  /** 카카오 로그인 (developers.kakao.com): REST API 키와 Client Secret. 없으면 버튼이 나오지 않는다. */
  KAKAO_CLIENT_ID?: string;
  /** 비밀. */
  KAKAO_CLIENT_SECRET?: string;

  /** 인증 메일을 보내는 resend.com 키. 비밀. 없으면 배포된 앱에 이메일 가입이 나오지 않는다. */
  RESEND_API_KEY?: string;
  /** 보내는 주소, 예: "hapch <login@example.com>" */
  EMAIL_FROM?: string;
  /** 개발에서만 "1": 메일 대신 인증 주소를 터미널에 찍는다. */
  DEV_EMAIL_LOG?: string;

  /** 웹 알림(Web Push) 키 한 쌍, base64url (`npm run keys`). 없으면 웹 알림이 꺼진다. */
  VAPID_PUBLIC_KEY?: string;
  /** 비밀. */
  VAPID_PRIVATE_KEY?: string;
  /** 테스트에서만: 브라우저의 푸시 서비스를 대신하는 주소 */
  PUSH_TEST_HOST?: string;
}
