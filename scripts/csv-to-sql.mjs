// Supabase에서 내려받은 CSV를 D1에 넣을 SQL로 바꾼다.
//   node scripts/csv-to-sql.mjs pools pools.csv > pools.sql
//   npx wrangler d1 execute hapchiapp --remote --file pools.sql
// 과정·과제·풀장 같은 기준 데이터만 된다. 회원과 회원에 딸린 데이터는 계정이 새로 만들어져서 옮길 수 없다.
import { readFileSync } from 'node:fs';

const COLUMNS = {
	courses:
		'id code name organization course_type required_sta required_dyn required_cwt required_rescue required_tow prerequisite is_active sort_order',
	course_tasks: 'id course_id title description target_value sort_order',
	pools: 'id area city name max_depth',
	pool_sessions:
		'id pool_id session_number session_name start_time end_time day_type is_active note',
};

const [table, file] = process.argv.slice(2);

if (!COLUMNS[table] || !file) {
	console.error(
		`사용법: node scripts/csv-to-sql.mjs <${Object.keys(COLUMNS).join('|')}> <파일.csv>`,
	);
	process.exit(1);
}

/** 따옴표 안의 쉼표와 줄바꿈까지 읽는다. */
function parse(text) {
	const rows = [];
	let row = [];
	let cell = '';
	let quoted = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];

		if (quoted) {
			if (ch !== '"') cell += ch;
			else if (text[i + 1] === '"') cell += text[i++];
			else quoted = false;
		} else if (ch === '"') quoted = true;
		else if (ch === ',') {
			row.push(cell);
			cell = '';
		} else if (ch === '\n') {
			rows.push([...row, cell]);
			row = [];
			cell = '';
		} else if (ch !== '\r') cell += ch;
	}

	if (cell || row.length) rows.push([...row, cell]);

	return rows.filter((r) => r.length > 1 || r[0]);
}

const [header, ...rows] = parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const columns = COLUMNS[table].split(' ').filter((c) => header.includes(c));

const value = (v) => {
	if (v === undefined || v === '' || v === 'null') return 'null';
	if (/^(true|t)$/i.test(v)) return '1';
	if (/^(false|f)$/i.test(v)) return '0';
	return `'${v.replace(/'/g, "''")}'`;
};

for (const row of rows) {
	const values = columns.map((c) => value(row[header.indexOf(c)]));
	const updates = columns.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
	console.log(
		`insert into ${table} (${columns.join(', ')}) values (${values.join(', ')}) on conflict (id) do update set ${updates.join(', ')};`,
	);
}
