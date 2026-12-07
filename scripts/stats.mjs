// Genera stats.svg, langs.svg y activity.svg en la carpeta dist/ usando la API de GitHub.
// Lo ejecuta el workflow .github/workflows/perfil.yml (no necesita dependencias).
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";

const USER = process.env.GH_USER || "alejandro-v02";
const TOKEN = process.env.GITHUB_TOKEN;
const OUT = process.env.OUT_DIR || "dist";
const SANS = "'Segoe UI', Ubuntu, 'Helvetica Neue', Arial, sans-serif";
const C = { bg: "#0a0a0a", text: "#d4d4d4", dim: "#8a8a8a", line: "#262626",
  green: "#30D158", blue: "#0A84FF", purple: "#BF5AF2", orange: "#FF9F0A", pink: "#FF375F", cyan: "#64D2FF" };

const query = `query($login:String!){ user(login:$login){
  followers{ totalCount }
  contributionsCollection{
    totalCommitContributions restrictedContributionsCount
    totalPullRequestContributions totalIssueContributions
    contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
  repositories(first:100, ownerAffiliations:OWNER, isFork:false, orderBy:{field:PUSHED_AT,direction:DESC}){
    totalCount nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name color } } } } } } }`;

async function getData() {
  if (process.env.MOCK) return JSON.parse(readFileSync(process.env.MOCK, "utf8"));
  const r = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": USER },
    body: JSON.stringify({ query, variables: { login: USER } }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data.user;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const frame = (w, h, accentA, accentB, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accentA}"/><stop offset=".5" stop-color="#2a2a2a"/><stop offset="1" stop-color="${accentB}"/></linearGradient></defs>
<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="20" fill="${C.bg}" stroke="url(#b)" stroke-width="2"/>
${body}</svg>`;

function statsCard(u) {
  const cc = u.contributionsCollection;
  const stars = u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0);
  const rows = [
    ["Contribuciones (último año)", cc.contributionCalendar.totalContributions, C.green],
    ["Commits", cc.totalCommitContributions + cc.restrictedContributionsCount, C.blue],
    ["Pull requests", cc.totalPullRequestContributions, C.purple],
    ["Issues", cc.totalIssueContributions, C.orange],
    ["Repositorios públicos", u.repositories.totalCount, C.cyan],
    ["Estrellas", stars, C.pink],
  ];
  const body = `<text x="28" y="40" font-family="${SANS}" font-size="18" font-weight="700" fill="#fff">Estadísticas de GitHub</text>` +
    rows.map(([k, v, c], i) => { const y = 74 + i * 26;
      return `<g><circle cx="34" cy="${y - 5}" r="5" fill="${c}"/>
<text x="50" y="${y}" font-family="${SANS}" font-size="14" fill="${C.text}">${k}</text>
<text x="372" y="${y}" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="700" fill="${c}">${v}</text></g>`; }).join("");
  return frame(400, 230, C.green, C.blue, body);
}

function langsCard(u) {
  const map = {};
  for (const r of u.repositories.nodes) for (const e of r.languages.edges) {
    const n = e.node.name; map[n] = map[n] || { size: 0, color: e.node.color || "#888" }; map[n].size += e.size; }
  const list = Object.entries(map).sort((a, b) => b[1].size - a[1].size).slice(0, 6);
  const total = list.reduce((a, [, v]) => a + v.size, 0) || 1;
  let x = 28; const W = 344;
  const bar = list.map(([, v]) => { const w = (v.size / total) * W; const s = `<rect x="${x.toFixed(1)}" y="56" width="${Math.max(w, 2).toFixed(1)}" height="10" fill="${v.color}"/>`; x += w; return s; }).join("");
  const items = list.map(([n, v], i) => { const col = i % 2, row = Math.floor(i / 2);
    const lx = 28 + col * 175, ly = 100 + row * 30;
    return `<g><circle cx="${lx + 5}" cy="${ly - 5}" r="5" fill="${v.color}"/>
<text x="${lx + 18}" y="${ly}" font-family="${SANS}" font-size="13" fill="${C.text}">${esc(n)} <tspan fill="${C.dim}">${((v.size / total) * 100).toFixed(1)}%</tspan></text></g>`; }).join("");
  const body = `<text x="28" y="40" font-family="${SANS}" font-size="18" font-weight="700" fill="#fff">Lenguajes más usados</text>
<clipPath id="bar"><rect x="28" y="56" width="${W}" height="10" rx="5"/></clipPath><g clip-path="url(#bar)">${bar}</g>${items}`;
  return frame(400, 230, C.purple, C.orange, body);
}

function activityCard(u) {
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays).slice(-31);
  const W = 860, H = 300, L = 56, R = 28, T = 70, B = 50;
  const max = Math.max(4, ...days.map((d) => d.contributionCount));
  const px = (i) => L + (i * (W - L - R)) / (days.length - 1);
  const py = (v) => H - B - (v / max) * (H - T - B);
  const pts = days.map((d, i) => [px(i), py(d.contributionCount)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${px(days.length - 1).toFixed(1)} ${H - B} L${L} ${H - B} Z`;
  let grid = "";
  for (let k = 0; k <= 4; k++) { const v = Math.round((max * k) / 4), y = py(v);
    grid += `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" stroke="${C.line}"/><text x="${L - 10}" y="${y + 4}" text-anchor="end" font-family="${SANS}" font-size="11" fill="${C.dim}">${v}</text>`; }
  const labels = days.map((d, i) => i % 5 === 0 || i === days.length - 1 ?
    `<text x="${px(i)}" y="${H - B + 22}" text-anchor="middle" font-family="${SANS}" font-size="11" fill="${C.dim}">${d.date.slice(8)}/${d.date.slice(5, 7)}</text>` : "").join("");
  const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="#fff" stroke="${C.blue}" stroke-width="2"><title>${days[i].date}: ${days[i].contributionCount}</title></circle>`).join("");
  const total = days.reduce((a, d) => a + d.contributionCount, 0);
  const body = `<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.blue}" stop-opacity=".45"/><stop offset="1" stop-color="${C.purple}" stop-opacity="0"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.cyan}"/><stop offset=".5" stop-color="${C.blue}"/><stop offset="1" stop-color="${C.purple}"/></linearGradient>
</defs>
<text x="28" y="40" font-family="${SANS}" font-size="18" font-weight="700" fill="#fff">Actividad de contribuciones</text>
<text x="${W - R}" y="40" text-anchor="end" font-family="${SANS}" font-size="13" fill="${C.dim}">últimos 31 días · <tspan fill="${C.green}" font-weight="700">${total}</tspan> contribuciones</text>
${grid}${labels}<path d="${area}" fill="url(#a)"/><path d="${line}" fill="none" stroke="url(#l)" stroke-width="2.5" stroke-linejoin="round"/>${dots}`;
  return frame(W, H, C.cyan, C.purple, body);
}

const u = await getData();
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/stats.svg`, statsCard(u));
writeFileSync(`${OUT}/langs.svg`, langsCard(u));
writeFileSync(`${OUT}/activity.svg`, activityCard(u));
console.log("Tarjetas generadas en", OUT);
