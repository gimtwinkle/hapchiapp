import { APP_NAME, useBrand } from '@/lib/brand';
import {
	appleBrowser,
	installOn,
	outOfKakao,
	promptInstall,
	useCanPrompt,
	type AppleBrowser,
	type InstallOn,
} from '@/lib/install';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import css from './install-sheet.module.css';
import {
	AddButton,
	AddRow,
	BottomShare,
	LeftShare,
	LINES,
	PageMenuButton,
	SHARE,
	ShareRow,
	TopShare,
	ViewMore,
} from './install-shots.web';

const Icon = ({ d }: { d: string }) => (
  <svg
    className={css.icon}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d={d} />
  </svg>
);
const ShareIcon = () => <Icon d={SHARE} />;
const LinesIcon = () => <Icon d={LINES} />;

type App = { name: string; icon: string };
type Step = { shot?: ReactNode; text: ReactNode };

/** opened: "더 보기"를 이미 눌러서 목록이 다 보인다 */
const add = ({ name, icon }: App, opened = false): Step[] => [
  {
    shot: <AddRow />,
    text: (
      <>
        목록을 위로 밀어 <b>홈 화면에 추가</b>를 눌러요.
        {!opened && <small>안 보이면 ‘더 보기’를 먼저 눌러요.</small>}
      </>
    ),
  },
  {
    shot: <AddButton name={name} icon={icon} />,
    text: (
      <>
        오른쪽 위 <b>추가</b>를 누르면 끝!
        <small>‘웹 앱으로 열기’가 보이면 켜 두세요.</small>
      </>
    ),
  },
];
const share = (where: string) => (
  <>
    {where} <b>공유</b> <ShareIcon /> 버튼을 눌러요.
    <small>안 보이면 ⋯ 버튼 안에 있어요.</small>
  </>
);

/** 아이폰과 아이패드: 단계마다 그림으로. at: 처음 누를 버튼이 있는 곳(화살표가 가리킨다) */
const apples = (app: App): Record<AppleBrowser, { at?: "bottomLeft" | "bottom" | "topLeft" | "topRight"; steps: Step[] }> => ({
  safari26: {
    at: "bottomLeft",
    steps: [
      {
        shot: <PageMenuButton />,
        text: (
          <>
            화면 아래 주소 왼쪽의 <b>세 줄</b> <LinesIcon /> 버튼을 눌러요.
            <small>안 보이면 오른쪽 ⋯ 버튼을 눌러요.</small>
          </>
        ),
      },
      {
        shot: <ShareRow />,
        text: (
          <>
            <b>공유</b> <ShareIcon /> 버튼을 눌러요.
          </>
        ),
      },
      {
        shot: <ViewMore />,
        text: (
          <>
            <b>더 보기</b>를 눌러요.
          </>
        ),
      },
      ...add(app, true),
    ],
  },
  safari: {
    at: "bottom",
    steps: [{ shot: <BottomShare />, text: share("화면 아래 가운데") }, ...add(app)],
  },
  chrome: {
    at: "topLeft",
    steps: [{ shot: <LeftShare />, text: share("주소 왼쪽의") }, ...add(app)],
  },
  top: { at: "topRight", steps: [{ shot: <TopShare />, text: share("오른쪽 위") }, ...add(app)] },
  other: { steps: [{ text: share("브라우저의") }, ...add(app)] },
});

const byMenu = (): Record<Exclude<InstallOn, "iphone" | "ipad">, ReactNode[]> => ({
  inapp: [
    "지금은 다른 앱 안에서 열려 있어서 설치할 수 없어요.",
    <>
      메뉴에서 <b>다른 브라우저로 열기</b>를 골라 Safari나 Chrome으로 열어 주세요.
    </>,
    <>
      거기서 <b>설치하기</b>를 다시 눌러요.
    </>,
  ],
  android: [
    <>
      브라우저의 <b>⋮</b> 메뉴를 열어요.
    </>,
    <>
      <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 눌러요.
    </>,
  ],
  "mac-safari": [
    <>
      화면 맨 위 메뉴에서 <b>파일</b>을 열어요.
    </>,
    <>
      <b>Dock에 추가</b>를 눌러요.
    </>,
  ],
  desktop: [
    "Chrome이나 Edge로 이 페이지를 열어요.",
    <>
      주소창 오른쪽의 <b>설치</b> 아이콘을 눌러요.
    </>,
  ],
});

/** 이 글자가 아니라 브라우저의 버튼을 누르라는 뜻이 되도록 */
const arrows = () => ({
  bottomLeft: "이 아래 세 줄 버튼",
  bottom: "이 아래 공유 버튼",
  topLeft: "이 위 공유 버튼",
  topRight: "이 위 공유 버튼",
});

/**
 * 앱 설치 안내. 브라우저가 설치 창을 띄울 수 있으면 그 버튼을, 아니면 직접 설치하는 방법을 기기에 맞게 보여준다.
 * branded: 지금 페이지가 단체 이름으로 설치되는 화면(/o/<code>)
 */
export function InstallSheet({ branded, onClose }: { branded: boolean; onClose: () => void }) {
	const saved = useBrand();
	const brand = branded ? saved : null;
	const name = brand?.name ?? APP_NAME;
	const icon = brand?.icon ?? '/icon-192.png';

	const canPrompt = useCanPrompt();
	const box = useRef<HTMLDivElement>(null);
	const [on] = useState(installOn);
	const [kakaoOut] = useState(() => outOfKakao(window.location.href));
	const byHand = on === 'iphone' || on === 'ipad' ? apples({ name, icon })[appleBrowser()] : null;
	const steps: Step[] = byHand
		? byHand.steps
		: on === 'iphone' || on === 'ipad'
			? []
			: byMenu()[on].map((text) => ({ text }));
	const apple = on === 'ipad' || on === 'iphone' || on === 'mac-safari';

	useEffect(() => {
		const before = document.activeElement;
		box.current?.focus();
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
		window.addEventListener('keydown', onKey);
		return () => {
			window.removeEventListener('keydown', onKey);
			if (before instanceof HTMLElement) before.focus();
		};
	}, [onClose]);

	return createPortal(
		<div className={`${css.backdrop} ${byHand?.at ? css[byHand.at] : ''}`} onClick={onClose}>
			{/* 페이지 바로 바깥에 있는 브라우저의 버튼을 가리킨다 */}
			{byHand?.at && (
				<div className={css.arrow} onClick={(e) => e.stopPropagation()} aria-hidden>
					<span>{arrows()[byHand.at]}</span>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="3"
						strokeLinecap="round"
						strokeLinejoin="round">
						<path d="M12 3v17M5 13.5l7 7 7-7" />
					</svg>
				</div>
			)}
			<div
				ref={box}
				tabIndex={-1}
				className={css.sheet}
				role="dialog"
				aria-modal="true"
				aria-label="앱으로 설치"
				onClick={(e) => e.stopPropagation()}>
				<div className={css.intro}>
					<img src={icon} alt="" width={56} height={56} />
					<div>
						<strong>{name}</strong>
						<p>주소창 없이 넓게, 아이콘을 눌러 바로 열어요.</p>
					</div>
				</div>

				{!canPrompt && (
					<ol className={`${css.steps} ${byHand ? css.pictured : ''}`}>
						{steps.map((step, i) => (
							<li key={i}>
								{step.shot}
								<span>{step.text}</span>
							</li>
						))}
					</ol>
				)}

				{/* 애플 기기에서 설치한 앱은 Safari와 저장 공간이 따로다. */}
				{apple && (
					<p className={css.note}>
						설치한 앱에서 처음 한 번 다시 로그인해야 할 수 있어요. 알림도 설치한 앱에서 켜 주세요.
					</p>
				)}

				{canPrompt ? (
					<button
						type="button"
						className={css.done}
						onClick={() => void promptInstall().then((ok) => ok && onClose())}>
						설치
					</button>
				) : on === 'inapp' && kakaoOut ? (
					<a className={css.done} href={kakaoOut}>
						다른 브라우저로 열기
					</a>
				) : (
					<button type="button" className={css.done} onClick={onClose}>
						알겠어요
					</button>
				)}
			</div>
		</div>,
		document.body,
	);
}
