// Sprocket and chain for the login screen, drawn from real roller-chain geometry:
// the pins sit one tooth apart on the pitch circle, then run off along both straight strands.
const N = 24, R = 300, CX = 520, CY = 480;
const STEP = (2 * Math.PI) / N;
const PITCH = 2 * R * Math.sin(Math.PI / N);
const at = (angle, radius) => [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];
const xy = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const circle = (x, y, r) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const teeth = Array.from({ length: N }, (_, i) => {
  const a = i * STEP;
  return `${i ? 'L' : 'M'}${xy(at(a - STEP * 0.3, R - 12))}Q${xy(at(a, R - 34))} ${xy(at(a + STEP * 0.3, R - 12))}L${xy(at(a + STEP * 0.43, R + 17))}L${xy(at(a + STEP * 0.57, R + 17))}`;
}).join('') + 'Z';
// Five curved windows, the hub hole and five bolt holes are cut out of the plate.
const windows = Array.from({ length: 5 }, (_, i) => {
  const a = (i * 2 * Math.PI) / 5 - 0.3, w = 0.46;
  return `M${xy(at(a - w, 234))}A234 234 0 0 1 ${xy(at(a + w, 234))}Q${xy(at(a + w + 0.04, 205))} ${xy(at(a + w * 0.8, 176))}L${xy(at(a + w * 0.45, 142))}A142 142 0 0 0 ${xy(at(a - w * 0.45, 142))}L${xy(at(a - w * 0.8, 176))}Q${xy(at(a - w - 0.04, 205))} ${xy(at(a - w, 234))}Z`;
}).join('');
const bolts = Array.from({ length: 5 }, (_, i) => circle(...at((i * 2 * Math.PI) / 5 + 0.33, 118), 11)).join('');
const plate = teeth + windows + bolts + circle(CX, CY, 74);

const run = 14;
const pins = [
  ...Array.from({ length: run }, (_, i) => [CX + (run - i) * PITCH, CY - R]),
  ...Array.from({ length: N / 2 + 1 }, (_, i) => at(-Math.PI / 2 - i * STEP, R)),
  ...Array.from({ length: run }, (_, i) => [CX + (i + 1) * PITCH, CY + R]),
];
const links = pins.slice(1).map((b, i) => {
  const a = pins[i];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, turn: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, outer: i % 2 === 0 };
});
const h = PITCH / 2;
const linkShape = (r) => `M${-h} ${-r}Q0 ${-r * 0.5} ${h} ${-r}A${r} ${r} 0 0 1 ${h} ${r}Q0 ${r * 0.5} ${-h} ${r}A${r} ${r} 0 0 1 ${-h} ${-r}Z`;

export default function LoginArt() {
  return <svg className="login-art" viewBox="180 120 700 720" preserveAspectRatio="xMinYMid slice" aria-hidden="true">
    <g transform="translate(16 20)" fill="#c94600">
      <path d={plate} fillRule="evenodd" />
      {links.map((l, i) => <path key={i} d={linkShape(19)} transform={`translate(${l.x} ${l.y}) rotate(${l.turn})`} />)}
    </g>
    <path d={plate} fillRule="evenodd" fill="#26282d" />
    <path d={plate} fillRule="evenodd" fill="none" stroke="#4a4d55" strokeWidth="2.500" />
    <circle cx={CX} cy={CY} r="255" fill="none" stroke="#3a3d44" strokeWidth="5" />
    <circle cx={CX} cy={CY} r="86" fill="none" stroke="#5c6069" strokeWidth="5" />
    {[false, true].map((outer) => links.filter((l) => l.outer === outer).map((l, i) => <g key={`${outer}${i}`} transform={`translate(${l.x} ${l.y}) rotate(${l.turn})`}>
      <path d={linkShape(outer ? 19 : 17)} fill={outer ? '#f4f1ec' : '#b9b5ae'} stroke="#16171a" strokeWidth="2.500" />
    </g>))}
    {pins.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="9" fill="#16171a" /><circle cx={x - 1.5} cy={y - 1.5} r="4.500" fill="#8f8b84" /></g>)}
  </svg>;
}
