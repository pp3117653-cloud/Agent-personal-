import type { AgentTask } from '../types/agent';

const POSTER_CANVAS_CODE = `// 1080x1350 Print-Ready Exhibition Poster
const grad = ctx.createLinearGradient(0, 0, width, height);
grad.addColorStop(0, '#0B132B');
grad.addColorStop(0.55, '#1C2541');
grad.addColorStop(1, '#0F172A');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, width, height);

// Subtle grid
ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
ctx.lineWidth = 1;
for (let x = 0; x <= width; x += 90) {
  ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
}
for (let y = 0; y <= height; y += 90) {
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
}

// Soft radial glow behind emblem
const glow = ctx.createRadialGradient(width * 0.5, 490, 20, width * 0.5, 490, 340);
glow.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
glow.addColorStop(0.5, 'rgba(37, 99, 235, 0.16)');
glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
ctx.fillStyle = glow;
ctx.fillRect(0, 120, width, 740);

// Orbital rings graphic
ctx.save();
ctx.translate(width / 2, 490);
const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
angles.forEach((ang, i) => {
  ctx.save();
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.ellipse(0, 0, 250, 92, 0, 0, Math.PI * 2);
  ctx.strokeStyle = i === 0 ? '#38BDF8' : i === 1 ? '#60A5FA' : '#A78BFA';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Electron nodes
  const ex = Math.cos(0.7 + i * 2.1) * 250;
  const ey = Math.sin(0.7 + i * 2.1) * 92;
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(ex, ey, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
});

// Core nucleus
const core = ctx.createRadialGradient(-10, -10, 6, 0, 0, 44);
core.addColorStop(0, '#E0F2FE');
core.addColorStop(0.45, '#38BDF8');
core.addColorStop(1, '#1D4ED8');
ctx.fillStyle = core;
ctx.beginPath();
ctx.arc(0, 0, 44, 0, Math.PI * 2);
ctx.fill();
ctx.restore();

// Accent bar
ctx.fillStyle = '#38BDF8';
ctx.fillRect(96, 108, 120, 8);

// Kicker
ctx.fillStyle = '#93C5FD';
ctx.font = '600 28px "DM Sans", sans-serif';
ctx.fillText('ANNUAL INNOVATION SHOWCASE  •  2026', 96, 162);

// Main Title
ctx.fillStyle = '#FFFFFF';
ctx.font = '700 104px "Bricolage Grotesque", sans-serif';
ctx.fillText('SCIENCE', 92, 910);
ctx.fillStyle = '#38BDF8';
ctx.fillText('EXHIBITION', 92, 1018);

// Subtitle
ctx.fillStyle = '#CBD5E1';
ctx.font = '400 32px "DM Sans", sans-serif';
ctx.fillText('Live robotics, clean energy prototypes, AI demos & open lab.', 96, 1090);

// Divider
ctx.strokeStyle = 'rgba(255,255,255,0.22)';
ctx.lineWidth = 2;
ctx.beginPath();
ctx.moveTo(96, 1152);
ctx.lineTo(width - 96, 1152);
ctx.stroke();

// Footer details
ctx.fillStyle = '#94A3B8';
ctx.font = '600 22px "DM Sans", sans-serif';
ctx.fillText('DATE', 96, 1208);
ctx.fillText('TIME', 430, 1208);
ctx.fillText('VENUE', 710, 1208);

ctx.fillStyle = '#F8FAFC';
ctx.font = '600 32px "DM Sans", sans-serif';
ctx.fillText('This Friday', 96, 1254);
ctx.fillText('9:00 AM', 430, 1254);
ctx.fillText('Main Hall', 710, 1254);
`;

const VIDEO_REEL_CODE = `// Smooth 5-second kinetic promo reel (1280x720)
const p = Math.max(0, Math.min(1, t / duration));
const ease = (x) => 1 - Math.pow(1 - x, 3);

// Background gradient shifting gently with time
const bg = ctx.createLinearGradient(0, 0, width, height);
bg.addColorStop(0, '#090D16');
bg.addColorStop(1, '#111E38');
ctx.fillStyle = bg;
ctx.fillRect(0, 0, width, height);

// Floating light orbs
for (let i = 0; i < 16; i++) {
  const angle = t * 0.45 + i * 0.85;
  const x = width * 0.5 + Math.cos(angle) * (240 + (i % 4) * 90);
  const y = height * 0.5 + Math.sin(angle * 0.7 + i) * (120 + (i % 3) * 65);
  const r = 18 + (i % 5) * 14;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
  g.addColorStop(0, i % 2 === 0 ? 'rgba(56,189,248,0.28)' : 'rgba(99,102,241,0.24)');
  g.addColorStop(1, 'rgba(9,13,22,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// Rotating thin geometric ring
ctx.save();
ctx.translate(width / 2, height / 2);
ctx.rotate(t * 0.45);
ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
ctx.lineWidth = 2;
ctx.beginPath();
ctx.arc(0, 0, 235, 0, Math.PI * 2);
ctx.stroke();
ctx.strokeStyle = '#38BDF8';
ctx.lineWidth = 4;
ctx.beginPath();
ctx.arc(0, 0, 235, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
ctx.stroke();
ctx.restore();

// Scene typography transitions
ctx.textAlign = 'center';
if (p < 0.36) {
  const local = ease(Math.min(1, p / 0.2));
  ctx.globalAlpha = local;
  ctx.fillStyle = '#93C5FD';
  ctx.font = '600 28px "DM Sans", sans-serif';
  ctx.fillText('NEXT FRIDAY  •  MAIN HALL', width / 2, height / 2 - 64 + (1 - local) * 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 84px "Bricolage Grotesque", sans-serif';
  ctx.fillText('SCIENCE EXHIBITION', width / 2, height / 2 + 28 + (1 - local) * 32);
} else if (p < 0.72) {
  const local = ease(Math.min(1, (p - 0.36) / 0.18));
  ctx.globalAlpha = local;
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 68px "Bricolage Grotesque", sans-serif';
  ctx.fillText('ROBOTICS • AI • ENERGY', width / 2, height / 2 + (1 - local) * 26);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 30px "DM Sans", sans-serif';
  ctx.fillText('42 student inventions demonstrated live', width / 2, height / 2 + 64 + (1 - local) * 20);
} else {
  const local = ease(Math.min(1, (p - 0.72) / 0.18));
  ctx.globalAlpha = local;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 72px "Bricolage Grotesque", sans-serif';
  ctx.fillText('DOORS OPEN 9:00 AM', width / 2, height / 2 + (1 - local) * 22);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '600 30px "DM Sans", sans-serif';
  ctx.fillText('Free Entry  •  All Grades Welcome', width / 2, height / 2 + 62 + (1 - local) * 18);
}
ctx.globalAlpha = 1;

// Bottom progress bar
ctx.fillStyle = 'rgba(255,255,255,0.12)';
ctx.fillRect(100, height - 48, width - 200, 4);
ctx.fillStyle = '#38BDF8';
ctx.fillRect(100, height - 48, (width - 200) * p, 4);
`;

const SCOOTER_3D_CODE = `// Procedural low-poly red scooter with hover preview
const scooter = new THREE.Group();

const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.25 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
const seatMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });

// Rear & Front wheels
const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.24, 18);
wheelGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.26, 12);
rimGeo.rotateZ(Math.PI / 2);

[-1.05, 1.05].forEach((z) => {
  const tire = new THREE.Mesh(wheelGeo, darkMat);
  tire.position.set(0, 0.45, z);
  const rim = new THREE.Mesh(rimGeo, chromeMat);
  rim.position.set(0, 0.45, z);
  scooter.add(tire, rim);
});

// Footboard deck
const deck = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 1.4), darkMat);
deck.position.set(0, 0.56, 0.05);
scooter.add(deck);

// Rear body shell
const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 1.25), redMat);
rearBody.position.set(0, 0.88, -0.85);
scooter.add(rearBody);

// Seat cushion
const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.95), seatMat);
seat.position.set(0, 1.27, -0.78);
scooter.add(seat);

// Front fairing & column
const column = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.25, 0.36), redMat);
column.position.set(0, 1.15, 0.82);
column.rotation.x = -0.22;
scooter.add(column);

// Handlebar crossbar
const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 12), chromeMat);
bar.rotation.z = Math.PI / 2;
bar.position.set(0, 1.82, 0.7);
scooter.add(bar);

// Headlight housing
const lightHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 16), chromeMat);
lightHousing.rotation.x = Math.PI / 2;
lightHousing.position.set(0, 1.62, 0.98);
scooter.add(lightHousing);

const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 });
const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), lampMat);
lamp.position.set(0, 1.62, 1.07);
scooter.add(lamp);

scene.add(scooter);

return (t) => {
  scooter.rotation.y = Math.sin(t * 0.5) * 0.35 + 0.25;
  scooter.position.y = Math.sin(t * 1.4) * 0.05;
};
`;

const AUDIO_LOFI_CODE = `// 8-second warm lo-fi study loop (75 BPM, Fmaj7 -> Em7 -> Dm7 -> Cmaj7)
const master = ctx.createGain();
master.gain.value = 0.28;

const filter = ctx.createBiquadFilter();
filter.type = 'lowpass';
filter.frequency.value = 1850;
filter.connect(master);
master.connect(ctx.destination);

const chords = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [164.81, 196.0, 246.94, 293.66], // Em7
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
];

chords.forEach((notes, barIdx) => {
  const start = barIdx * 2.0;
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = i === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(i === 0 ? 0.22 : 0.14, start + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, start + 1.92);
    osc.connect(g);
    g.connect(filter);
    osc.start(start);
    osc.stop(start + 2.0);
  });
});

// Soft kick pulse on beats
for (let beat = 0; beat < 8; beat++) {
  const t0 = beat * 1.0;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.setValueAtTime(115, t0);
  osc.frequency.exponentialRampToValueAtTime(44, t0 + 0.14);
  g.gain.setValueAtTime(0.32, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.24);
}
`;

const SAVINGS_WORKBOOK_JSON = JSON.stringify(
  {
    title: '12-Month Rs. 600,000 Savings Tracker',
    currency: 'Rs.',
    summary:
      'Edit any Monthly Target or Actual Saved cell below — totals, variance, and the savings progress curve recalculate automatically. Export to .xlsx for Excel or Google Sheets.',
    sheets: [
      {
        name: 'Savings Plan',
        columns: ['Month', 'Target (Rs.)', 'Actual Saved (Rs.)', 'Variance (Rs.)', 'Status'],
        rows: [
          ['Jan', 50000, 52000, '=C1-B1', '=IF(C1>=B1,"On track","Behind")'],
          ['Feb', 50000, 48000, '=C2-B2', '=IF(C2>=B2,"On track","Behind")'],
          ['Mar', 50000, 55000, '=C3-B3', '=IF(C3>=B3,"On track","Behind")'],
          ['Apr', 50000, 50000, '=C4-B4', '=IF(C4>=B4,"On track","Behind")'],
          ['May', 50000, 51500, '=C5-B5', '=IF(C5>=B5,"On track","Behind")'],
          ['Jun', 50000, 54000, '=C6-B6', '=IF(C6>=B6,"On track","Behind")'],
          ['Jul', 50000, 49000, '=C7-B7', '=IF(C7>=B7,"On track","Behind")'],
          ['Aug', 50000, 50500, '=C8-B8', '=IF(C8>=B8,"On track","Behind")'],
          ['Sep', 50000, 52000, '=C9-B9', '=IF(C9>=B9,"On track","Behind")'],
          ['Oct', 50000, 48000, '=C10-B10', '=IF(C10>=B10,"On track","Behind")'],
          ['Nov', 50000, 51000, '=C11-B11', '=IF(C11>=B11,"On track","Behind")'],
          ['Dec', 50000, 53000, '=C12-B12', '=IF(C12>=B12,"On track","Behind")'],
          ['Total', '=SUM(B1:B12)', '=SUM(C1:C12)', '=SUM(D1:D12)', '=IF(C13>=600000,"Goal hit","Keep going")'],
        ],
        chart: {
          type: 'bar',
          title: 'Monthly Target vs Actual Saved (Rs.)',
          labelColumn: 0,
          valueColumns: [1, 2],
        },
      },
      {
        name: 'Expense Breakdown',
        columns: ['Category', 'Budget (Rs.)', 'Actual (Rs.)', 'Remaining (Rs.)'],
        rows: [
          ['Housing & Utilities', 35000, 33500, '=B1-C1'],
          ['Food & Groceries', 28000, 26800, '=B2-C2'],
          ['Transport', 12000, 10500, '=B3-C3'],
          ['Study & Books', 8000, 7200, '=B4-C4'],
          ['Total', '=SUM(B1:B4)', '=SUM(C1:C4)', '=SUM(D1:D4)'],
        ],
        chart: {
          type: 'pie',
          title: 'Actual Monthly Spend Share',
          labelColumn: 0,
          valueColumns: [2],
        },
      },
    ],
  },
  null,
  2
);

const CLIMATE_DECK_JSON = JSON.stringify(
  {
    title: 'Climate Change Explained',
    audience: 'Grade 10 Science',
    theme: 'cobalt',
    slides: [
      {
        layout: 'title',
        title: 'Understanding Climate Change',
        subtitle: 'Causes, real-world effects, and practical solutions for our future.',
        notes: 'Welcome the class and ask students to share one weather change they noticed this year.',
      },
      {
        layout: 'bullets',
        title: 'Weather vs Climate',
        bullets: [
          'Weather is what happens outside today — rain, wind, or sunshine.',
          'Climate is the average weather pattern measured over 30 or more years.',
          'A single cold day does not disprove long-term global warming.',
        ],
        notes: 'Use the analogy: weather is your mood today, climate is your personality.',
      },
      {
        layout: 'metric',
        title: 'Global Temperature Rise',
        metric: {
          value: '+1.2 °C',
          label: 'Approximate warming since the late 1800s',
          context: 'Small global averages trigger larger shifts in heatwaves, monsoon rain patterns, and sea levels.',
        },
        notes: 'Explain why even one degree across an entire planet carries enormous energy.',
      },
      {
        layout: 'bullets',
        title: 'The Greenhouse Effect',
        bullets: [
          'Sunlight warms Earth’s surface during the day.',
          'Gases like CO₂ and methane trap part of that escaping heat.',
          'Burning coal, oil, and gas adds extra greenhouse gases faster than forests can absorb them.',
        ],
        notes: 'Compare Earth’s atmosphere to a warm blanket — needed, but too thick becomes uncomfortable.',
      },
      {
        layout: 'bullets',
        title: 'Practical Solutions We Can Build',
        bullets: [
          'Solar and wind power replace fossil-fuel electricity grids.',
          'Electric buses and rail cut transport emissions per passenger.',
          'Protecting mangroves, forests, and wetlands naturally absorbs carbon.',
        ],
        notes: 'Invite students to pick one local project they could prototype for the science fair.',
      },
    ],
  },
  null,
  2
);

const QUIZ_WEBAPP_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Grade 8 Science Quiz</title>
<style>
  * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
  body { margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
  .card { max-width: 560px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; }
  .meta { font-size: 12px; color: #64748b; margin-bottom: 10px; }
  h1 { font-size: 20px; margin: 0 0 18px; line-height: 1.35; }
  .opt { display: block; width: 100%; text-align: left; padding: 12px 14px; margin-bottom: 10px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; cursor: pointer; font-size: 14px; }
  .opt:hover:not(:disabled) { border-color: #2563eb; background: #eff6ff; }
  .opt.correct { border-color: #15803d; background: #dcfce7; color: #14532d; font-weight: 600; }
  .opt.wrong { border-color: #b91c1c; background: #fee2e2; color: #7f1d1d; }
  .btn { padding: 10px 18px; border-radius: 8px; border: none; background: #0f172a; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; margin-top: 8px; }
  .note { font-size: 13px; color: #475569; margin: 12px 0; padding: 10px 12px; background: #f1f5f9; border-radius: 8px; }
  .bar { height: 6px; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin-bottom: 16px; }
  .fill { height: 100%; background: #2563eb; transition: width 0.25s; }
</style>
</head>
<body>
<div class="card" id="app"></div>
<script>
const questions = [
  { q: "Which part of a plant cell performs photosynthesis?", opts: ["Nucleus", "Chloroplast", "Vacuole", "Cell wall"], a: 1, why: "Chloroplasts contain chlorophyll to capture sunlight." },
  { q: "What is the SI unit of electrical resistance?", opts: ["Volt", "Ampere", "Ohm", "Watt"], a: 2, why: "Resistance is measured in Ohms (Ω)." },
  { q: "Which gas makes up roughly 78% of Earth's atmosphere?", opts: ["Oxygen", "Carbon dioxide", "Argon", "Nitrogen"], a: 3, why: "Nitrogen accounts for about 78% of dry air." },
  { q: "Light travels fastest through which medium?", opts: ["Vacuum", "Water", "Glass", "Air"], a: 0, why: "In a vacuum, light reaches ~300,000 km/s." },
  { q: "Which organ pumps oxygenated blood around the body?", opts: ["Lungs", "Kidney", "Heart", "Liver"], a: 2, why: "The heart drives circulation through arteries." }
];
let idx = 0, score = 0, picked = null;
const app = document.getElementById('app');

function render() {
  if (idx >= questions.length) {
    app.innerHTML = '<div class="meta">Quiz complete</div><h1>You scored ' + score + ' out of ' + questions.length + '</h1>' +
      '<p class="note">' + (score >= 4 ? 'Excellent work! You have a strong grasp of Grade 8 science.' : 'Nice try! Review the missed explanations and run again.') + '</p>' +
      '<button class="btn" id="restart">Try Again</button>';
    document.getElementById('restart').onclick = () => { idx = 0; score = 0; picked = null; render(); };
    return;
  }
  const item = questions[idx];
  const pct = Math.round(((idx + 1) / questions.length) * 100);
  app.innerHTML = '<div class="bar"><div class="fill" style="width:' + pct + '%"></div></div>' +
    '<div class="meta">Question ' + (idx + 1) + ' of ' + questions.length + ' · Score: ' + score + '</div>' +
    '<h1>' + item.q + '</h1>' +
    item.opts.map((o, i) => {
      let cls = 'opt';
      if (picked !== null) {
        if (i === item.a) cls += ' correct';
        else if (i === picked) cls += ' wrong';
      }
      return '<button class="' + cls + '" data-i="' + i + '" ' + (picked !== null ? 'disabled' : '') + '>' + o + '</button>';
    }).join('') +
    (picked !== null ? '<div class="note">' + item.why + '</div><button class="btn" id="next">Next Question</button>' : '');

  app.querySelectorAll('.opt').forEach((btn) => {
    btn.onclick = () => {
      picked = Number(btn.dataset.i);
      if (picked === item.a) score++;
      render();
    };
  });
  const next = document.getElementById('next');
  if (next) next.onclick = () => { idx++; picked = null; render(); };
}
render();
</script>
</body>
</html>`;

const SCHOLARSHIPS_MD = `# Fully-Funded Scholarships — Planning Guide (2027)

This starter brief demonstrates how Atelier Agent structures comparative research into a clean, print-ready document with structured tables and verification checklists.

## Key Program Comparison

| Program | Region | Coverage | Typical Window | Primary Criteria |
| --- | --- | --- | --- | --- |
| Chevening | United Kingdom | Tuition, stipend, flights | Aug – Nov | Leadership & 2 yrs work experience |
| Commonwealth | United Kingdom | Full tuition & living | Sep – Oct | Development impact & strong GPA |
| MEXT | Japan | Tuition, monthly allowance, travel | Apr – Jun | Academic exam & research plan |
| Australia Awards | Australia | Full tuition & return flights | Feb – Apr | Public/community contribution |
| Fulbright | United States | Tuition, living, airfare | Feb – May | Graduate study & leadership |

## Verification Checklist Before Applying

- Confirm exact 2027 opening and closing dates on each official embassy or commission site.
- Check whether English proficiency results (IELTS/TOEFL) are required at application time or after shortlisting.
- Request academic transcripts and referee letters at least **6 weeks** before the earliest deadline.

> **Tip:** Click **New Task** with Web Search enabled to run a live search and pull up-to-date official links for any country or degree level.`;

export const SEED_TASKS: AgentTask[] = [
  {
    id: 'seed-exhibition',
    title: 'Science Exhibition Poster & Promo Reel',
    category: 'Media & 3D',
    createdAt: '2026-12-28T09:00:00.000Z',
    updatedAt: '2026-12-28T09:04:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-ex-1',
        role: 'user',
        content:
          'Design a print-ready poster for our school science exhibition this Friday at 9 AM and create a matching 5-second animated promo video reel.',
        createdAt: '2026-12-28T09:00:00.000Z',
      },
      {
        id: 'm-ex-2',
        role: 'assistant',
        content:
          'Both deliverables were written as executable graphics code and automatically rendered inside the preview panel on the right.\n\n- **Poster (`science-exhibition-poster.png`)**: Drawn procedurally on a 1080 × 1350 Canvas2D surface with orbital geometry, strong typographic hierarchy, and clean event metadata. Click **Download PNG** to print or share.\n- **Promo Reel (`exhibition-promo-reel.webm`)**: A 5-second 1280 × 720 animated sequence at 30 fps. Scrub the timeline or click **Render WebM** to encode a downloadable video file directly in your browser.',
        createdAt: '2026-12-28T09:04:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: 's1', label: 'Planned visual hierarchy and dark-navy exhibition palette', status: 'completed' },
          { id: 's2', label: 'Wrote 1080×1350 Canvas2D poster script and auto-rendered PNG', status: 'completed' },
          { id: 's3', label: 'Authored 5-second kinetic animation with WebM encoder support', status: 'completed' },
          { id: 's4', label: 'Prepared event announcement copy', status: 'completed' },
        ],
        artifactIds: ['art-poster', 'art-reel', 'art-copy'],
      },
    ],
    artifacts: [
      {
        id: 'art-poster',
        type: 'image-canvas',
        title: 'Science Exhibition Poster',
        filename: 'science-exhibition-poster.png',
        content: POSTER_CANVAS_CODE,
        meta: { width: 1080, height: 1350, autoRender: true },
        createdAt: '2026-12-28T09:02:00.000Z',
        taskId: 'seed-exhibition',
        taskTitle: 'Science Exhibition Poster & Promo Reel',
      },
      {
        id: 'art-reel',
        type: 'video-canvas',
        title: 'Exhibition Promo Reel (5s)',
        filename: 'exhibition-promo-reel.webm',
        content: VIDEO_REEL_CODE,
        meta: { width: 1280, height: 720, duration: 5, fps: 30, autoRender: true },
        createdAt: '2026-12-28T09:03:00.000Z',
        taskId: 'seed-exhibition',
        taskTitle: 'Science Exhibition Poster & Promo Reel',
      },
      {
        id: 'art-copy',
        type: 'document',
        title: 'Announcement Copy & Checklist',
        filename: 'exhibition-announcement.md',
        content: `# Science Exhibition — Event Kit\n\n## Social Caption\nJoin us this **Friday at 9:00 AM** in the **Main Hall** for 42 live student prototypes covering robotics, solar energy, and interactive AI demos. Free entry for students, parents, and guests.\n\n## Stage Setup Checklist\n- Test projector resolution against 1280×720 promo reel.\n- Print **15 A3 copies** of \`science-exhibition-poster.png\`.\n- Keep a backup laptop running offline deliverables.`,
        meta: {},
        createdAt: '2026-12-28T09:04:00.000Z',
        taskId: 'seed-exhibition',
        taskTitle: 'Science Exhibition Poster & Promo Reel',
      },
    ],
  },
  {
    id: 'seed-savings',
    title: '12-Month Rs. 600,000 Savings Tracker',
    category: 'Data & Slides',
    createdAt: '2026-12-27T16:00:00.000Z',
    updatedAt: '2026-12-27T16:02:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-sv-1',
        role: 'user',
        content: 'Build a 12-month savings tracker for a Rs. 600,000 goal, with monthly targets I can edit.',
        createdAt: '2026-12-27T16:00:00.000Z',
      },
      {
        id: 'm-sv-2',
        role: 'assistant',
        content:
          'I built a two-sheet workbook with live `=SUM(...)` and `=IF(...)` formulas. Click any cell in the right panel to update targets or actuals and watch totals and charts recalculate immediately. Use **Download Excel (.xlsx)** to keep working in Excel or Sheets.',
        createdAt: '2026-12-27T16:02:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: 'sv-s1', label: 'Structured 12-month Rs. 50,000 baseline target schedule', status: 'completed' },
          { id: 'sv-s2', label: 'Added live variance, status, and SUM formulas', status: 'completed' },
          { id: 'sv-s3', label: 'Connected interactive Recharts bar and pie charts', status: 'completed' },
        ],
        artifactIds: ['art-savings'],
      },
    ],
    artifacts: [
      {
        id: 'art-savings',
        type: 'spreadsheet',
        title: '12-Month Savings Workbook',
        filename: 'savings-tracker-600k.xlsx',
        content: SAVINGS_WORKBOOK_JSON,
        meta: {},
        createdAt: '2026-12-27T16:02:00.000Z',
        taskId: 'seed-savings',
        taskTitle: '12-Month Rs. 600,000 Savings Tracker',
      },
    ],
  },
  {
    id: 'seed-slides',
    title: 'Climate Change Deck (Grade 10)',
    category: 'Data & Slides',
    createdAt: '2026-12-26T14:20:00.000Z',
    updatedAt: '2026-12-26T14:22:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-cl-1',
        role: 'user',
        content: 'Make a clear Grade 10 presentation on climate change with speaker notes I can export as PowerPoint.',
        createdAt: '2026-12-26T14:20:00.000Z',
      },
      {
        id: 'm-cl-2',
        role: 'assistant',
        content:
          'Your 5-slide starter deck is ready to step through with speaker notes attached to every slide. Click **Download .pptx** to open it in PowerPoint, Keynote, or Google Slides.',
        createdAt: '2026-12-26T14:22:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: 'cl-s1', label: 'Outlined Grade 10 lesson flow and key metrics', status: 'completed' },
          { id: 'cl-s2', label: 'Wrote slide layouts and speaker notes', status: 'completed' },
          { id: 'cl-s3', label: 'Compiled PowerPoint (.pptx) exporter payload', status: 'completed' },
        ],
        artifactIds: ['art-climate-deck'],
      },
    ],
    artifacts: [
      {
        id: 'art-climate-deck',
        type: 'presentation',
        title: 'Climate Change Explained',
        filename: 'climate-change-grade10.pptx',
        content: CLIMATE_DECK_JSON,
        meta: {},
        createdAt: '2026-12-26T14:22:00.000Z',
        taskId: 'seed-slides',
        taskTitle: 'Climate Change Deck (Grade 10)',
      },
    ],
  },
  {
    id: 'seed-3d',
    title: 'Low-Poly Red Scooter 3D Model',
    category: 'Media & 3D',
    createdAt: '2026-12-25T11:10:00.000Z',
    updatedAt: '2026-12-25T11:12:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-3d-1',
        role: 'user',
        content: 'Create a low-poly 3D model of a red scooter I can rotate, inspect in wireframe, and snapshot as PNG.',
        createdAt: '2026-12-25T11:10:00.000Z',
      },
      {
        id: 'm-3d-2',
        role: 'assistant',
        content:
          'Generated procedural Three.js geometry for the body shell, footboard, seat, wheels, handlebars, and emissive headlamp. Drag to orbit, toggle **Wireframe**, or save a PNG snapshot.',
        createdAt: '2026-12-25T11:12:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: '3d-s1', label: 'Assembled low-poly wheel, chassis, and steering meshes', status: 'completed' },
          { id: '3d-s2', label: 'Applied PBR materials and 3-point studio lighting', status: 'completed' },
          { id: '3d-s3', label: 'Added smooth idle hover animation loop', status: 'completed' },
        ],
        artifactIds: ['art-scooter'],
      },
    ],
    artifacts: [
      {
        id: 'art-scooter',
        type: 'model-3d',
        title: 'Red Scooter 3D Model',
        filename: 'red-scooter.js',
        content: SCOOTER_3D_CODE,
        meta: {},
        createdAt: '2026-12-25T11:12:00.000Z',
        taskId: 'seed-3d',
        taskTitle: 'Low-Poly Red Scooter 3D Model',
      },
    ],
  },
  {
    id: 'seed-audio',
    title: 'Lo-Fi Study Loop (Audio Synth)',
    category: 'Media & 3D',
    createdAt: '2026-12-24T18:00:00.000Z',
    updatedAt: '2026-12-24T18:01:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-au-1',
        role: 'user',
        content: 'Create an upbeat calm lo-fi background loop (8 seconds) for study videos.',
        createdAt: '2026-12-24T18:00:00.000Z',
      },
      {
        id: 'm-au-2',
        role: 'assistant',
        content:
          'Synthesized a four-chord progression (`Fmaj7 → Em7 → Dm7 → Cmaj7`) through a warm low-pass filter with a gentle kick pulse. Press Play to preview or click **Download WAV**.',
        createdAt: '2026-12-24T18:01:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: 'au-s1', label: 'Composed 4-bar lo-fi chord progression', status: 'completed' },
          { id: 'au-s2', label: 'Rendered stereo 44.1 kHz WAV via Web Audio', status: 'completed' },
        ],
        artifactIds: ['art-lofi'],
      },
    ],
    artifacts: [
      {
        id: 'art-lofi',
        type: 'audio-webaudio',
        title: 'Lo-Fi Study Loop',
        filename: 'lofi-study-loop.wav',
        content: AUDIO_LOFI_CODE,
        meta: { duration: 8 },
        createdAt: '2026-12-24T18:01:00.000Z',
        taskId: 'seed-audio',
        taskTitle: 'Lo-Fi Study Loop (Audio Synth)',
      },
    ],
  },
  {
    id: 'seed-quiz',
    title: 'Grade 8 Science Quiz Web App',
    category: 'Code & Web',
    createdAt: '2026-12-23T15:00:00.000Z',
    updatedAt: '2026-12-23T15:03:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-qz-1',
        role: 'user',
        content: 'Build an interactive Grade 8 science quiz app with instant feedback, scoring, and a results screen.',
        createdAt: '2026-12-23T15:00:00.000Z',
      },
      {
        id: 'm-qz-2',
        role: 'assistant',
        content:
          'Your quiz app is live inside the sandbox preview! Try switching between **Desktop** and **Mobile** viewports, or download the standalone `.html` file to host anywhere.',
        createdAt: '2026-12-23T15:03:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: 'qz-s1', label: 'Wrote 5 curriculum-aligned questions with explanations', status: 'completed' },
          { id: 'qz-s2', label: 'Built responsive self-contained HTML/CSS/JS quiz app', status: 'completed' },
        ],
        artifactIds: ['art-quiz'],
      },
    ],
    artifacts: [
      {
        id: 'art-quiz',
        type: 'webapp',
        title: 'Grade 8 Science Quiz',
        filename: 'science-quiz-app.html',
        content: QUIZ_WEBAPP_HTML,
        meta: {},
        createdAt: '2026-12-23T15:03:00.000Z',
        taskId: 'seed-quiz',
        taskTitle: 'Grade 8 Science Quiz Web App',
      },
    ],
  },
  {
    id: 'seed-research',
    title: '2027 Scholarships Research Brief',
    category: 'Research & Writing',
    createdAt: '2026-12-22T10:30:00.000Z',
    updatedAt: '2026-12-22T10:32:00.000Z',
    status: 'completed',
    messages: [
      {
        id: 'm-rs-1',
        role: 'user',
        content: 'Prepare a structured guide comparing major fully-funded 2027 scholarships and a prep checklist.',
        createdAt: '2026-12-22T10:30:00.000Z',
      },
      {
        id: 'm-rs-2',
        role: 'assistant',
        content:
          'Formatted the overview table and preparation checklist into a clean report you can export as **Word (.doc)**, **Markdown (.md)**, or **PDF / Print**.',
        createdAt: '2026-12-22T10:32:00.000Z',
        modelLabel: 'Built-in engine · showcase',
        steps: [
          { id: 'rs-s1', label: 'Compiled major international fellowship programs', status: 'completed' },
          { id: 'rs-s2', label: 'Formatted comparison table and prep checklist', status: 'completed' },
        ],
        artifactIds: ['art-scholarships'],
      },
    ],
    artifacts: [
      {
        id: 'art-scholarships',
        type: 'document',
        title: '2027 Scholarships Guide',
        filename: 'scholarships-2027-guide.md',
        content: SCHOLARSHIPS_MD,
        meta: {},
        createdAt: '2026-12-22T10:32:00.000Z',
        taskId: 'seed-research',
        taskTitle: '2027 Scholarships Research Brief',
      },
    ],
  },
];
