import type { CapabilitySection } from '../types/agent';

export const AGENT_LIMITS = [
  'Current prices, deadlines, news, and schedules require live web search to be enabled in Model Connector.',
  'Reminders and recurring checks are saved in this browser and run when you open the workspace or click Run now (no hidden background server cron).',
  'Image inspection works automatically with multimodal engines such as the built-in engine or a vision-capable custom model.',
  'Saved context and preferences are stored only in your browser and included in prompts only when you enable them.',
];

export const CAPABILITY_SECTIONS: CapabilitySection[] = [
  {
    id: 'explain',
    number: '01',
    title: 'Answer and explain',
    category: 'Everyday & Automation',
    summary:
      'Break down concepts, step-by-step how-tos, troubleshooting causes, pros and cons, and clear definitions tailored to your level.',
    deliverables: ['Plain-language answers', 'Step-by-step walkthroughs', 'Pros & cons tables'],
    examples: [
      {
        label: 'Troubleshoot',
        prompt:
          'Explain why a Vite React app might show a blank white screen after build, with a quick step-by-step troubleshooting checklist.',
      },
      {
        label: 'Compare options',
        prompt:
          'Compare SQL vs NoSQL databases for a small student inventory app with a clear pros and cons table.',
      },
    ],
  },
  {
    id: 'writing',
    number: '02',
    title: 'Write and edit',
    category: 'Research & Writing',
    summary:
      'Draft emails, proposals, resumes, scripts, social posts, and contract-style drafts, or rewrite rough text for tone, clarity, and grammar.',
    deliverables: ['Markdown / Word (.doc)', 'Print-ready PDF', 'Tone & grammar rewrites'],
    examples: [
      {
        label: 'Resume',
        prompt:
          'Make a one-page resume for a graphic designer with two years of experience, aimed at agency jobs.',
      },
      {
        label: 'Rewrite',
        prompt:
          'Rewrite this email to sound polite but firm, and cut it to under 120 words: "Hi, I sent my invoice two weeks ago and nobody paid me yet. Please send it today."',
      },
    ],
  },
  {
    id: 'research',
    number: '03',
    title: 'Research and summarize',
    category: 'Research & Writing',
    summary:
      'Find current public info when web search is enabled, cross-check sources, summarize articles or documents, and provide inline citations.',
    deliverables: ['Cited answers', 'Comparison tables', 'Research reports (.doc / .md)'],
    examples: [
      {
        label: 'Comparison',
        prompt:
          'Compare the best budget laptops under Rs. 250,000 for video editing, with sources and a recommendation table.',
      },
      {
        label: 'Deep research',
        prompt:
          'Research fully-funded scholarships for Sri Lankan students for 2027 — deadlines, eligibility, and links, in a table.',
      },
    ],
  },
  {
    id: 'plan',
    number: '04',
    title: 'Plan and organize',
    category: 'Everyday & Automation',
    summary:
      'Build actionable project plans, schedules, checklists, SOPs, trip itineraries, study timetables, and 30-day launch roadmaps.',
    deliverables: ['Structured checklists', 'Day-by-day itineraries', 'Tracker spreadsheets'],
    examples: [
      {
        label: 'Trip plan',
        prompt:
          'Plan a 4-day Kandy to Ella trip under Rs. 80,000 with route, timings, estimated costs table, and booking notes.',
      },
      {
        label: 'SOP checklist',
        prompt:
          'Write a clean launch-day checklist and SOP document for publishing a small online bakery store.',
      },
    ],
  },
  {
    id: 'code',
    number: '05',
    title: 'Code and technical work',
    category: 'Code & Web',
    summary:
      'Write and debug code, explain errors, design APIs and database schemas, craft regex/SQL/shell commands, and clean messy data.',
    deliverables: ['Runnable JS scripts', 'Python / SQL / Regex', 'Bug fixes & docs'],
    examples: [
      {
        label: 'Photo renamer',
        prompt:
          'Write a Python script that renames all photos in a folder by EXIF date with dry-run preview and duplicate protection.',
      },
      {
        label: 'SQL & API design',
        prompt:
          'Design a PostgreSQL schema and REST API endpoint outline for a simple school library book-lending tracker.',
      },
    ],
  },
  {
    id: 'data',
    number: '06',
    title: 'Analyze data and files',
    category: 'Data & Slides',
    summary:
      'Upload CSV, Excel, JSON, or text files to clean records, build editable formulas, generate charts, extract insights, and convert formats.',
    deliverables: ['Editable Excel (.xlsx)', 'CSV export', 'Interactive charts'],
    examples: [
      {
        label: 'Savings tracker',
        prompt:
          'Build a 12-month savings tracker spreadsheet for a Rs. 600,000 goal, with monthly targets I can edit, running balance formulas, and a line chart.',
      },
      {
        label: 'Budget analysis',
        prompt:
          'Build a monthly personal budget spreadsheet with Housing, Food, Transport, Study, and Savings categories, planned vs actual formulas, and a bar chart.',
      },
    ],
  },
  {
    id: 'learning',
    number: '07',
    title: 'Learn and practice',
    category: 'Business & Learning',
    summary:
      'Explain difficult topics simply, build revision schedules, generate quizzes, flashcards, mock interview Q&A, and language drills.',
    deliverables: ['Study plans', 'Flashcards & diagrams', 'Interactive quizzes'],
    examples: [
      {
        label: 'Explain simply',
        prompt:
          'Explain photosynthesis to a 12-year-old with a crisp SVG diagram and a short Markdown quiz with answers.',
      },
      {
        label: 'Interview prep',
        prompt:
          'Create 10 mock interview questions for a junior frontend developer role with model answers and feedback tips.',
      },
    ],
  },
  {
    id: 'brainstorm',
    number: '08',
    title: 'Create and brainstorm',
    category: 'Everyday & Automation',
    summary:
      'Generate brand names, slogans, story concepts, 30-day content calendars, ad scripts, and structured creative variations.',
    deliverables: ['Name & tagline lists', 'Content calendars', 'Video & ad scripts'],
    examples: [
      {
        label: 'Brand naming',
        prompt:
          'Brainstorm 15 memorable brand names and taglines for a minimalist coffee roaster based in Kandy, grouped by tone.',
      },
      {
        label: 'Content calendar',
        prompt:
          'Create a 2-week social media content calendar spreadsheet for a student coding club with hooks, formats, and captions.',
      },
    ],
  },
  {
    id: 'translate',
    number: '09',
    title: 'Translate and localize',
    category: 'Everyday & Automation',
    summary:
      'Translate and rephrase messages across languages, adapt units and cultural tone, simplify complex prose, or make drafts formal.',
    deliverables: ['Bilingual drafts', 'Formal / casual rewrites', 'Localized copy'],
    examples: [
      {
        label: 'Simplify',
        prompt:
          'Simplify a technical privacy policy paragraph into friendly, plain English suitable for a school newsletter.',
      },
      {
        label: 'Formalize',
        prompt:
          'Translate and adapt a casual event invite into both a formal letter and a short WhatsApp announcement.',
      },
    ],
  },
  {
    id: 'memory',
    number: '10',
    title: 'Remember context when enabled',
    category: 'Everyday & Automation',
    summary:
      'Save preferences, audience notes, currency, tone, or ongoing project details in Memory & Reminders so the agent recalls them whenever enabled.',
    deliverables: ['Editable memory notes', 'Per-note on/off toggles', 'Automatic prompt recall'],
    examples: [
      {
        label: 'Project summary',
        prompt:
          'Using my saved context notes, draft a concise project update email highlighting what is ready and what comes next.',
      },
    ],
  },
  {
    id: 'reminders',
    number: '11',
    title: 'Reminders and recurring checks',
    category: 'Everyday & Automation',
    summary:
      'Track deadlines and recurring research prompts inside Memory & Reminders, with one-click Run now execution whenever a check is due.',
    deliverables: ['Local task reminders', 'Daily/weekly cadence', 'One-click Run now'],
    examples: [
      {
        label: 'Weekly check',
        prompt:
          'Create a crisp checklist for a weekly competitor pricing review covering product changes, promotions, and stock updates.',
      },
    ],
  },
  {
    id: 'files-images',
    number: '12',
    title: 'Work with provided files and images',
    category: 'Research & Writing',
    summary:
      'Attach CSV, Excel, JSON, Markdown, text files, or images (PNG, JPG, WebP) to summarize, extract tables, inspect visuals, and build finished downloads.',
    deliverables: ['File summaries', 'Visual inspection', 'Converted docs & sheets'],
    examples: [
      {
        label: 'Summarize file',
        prompt:
          'Summarize the key points, figures, and action items from the file I attach into a clean two-section brief.',
      },
      {
        label: 'Inspect image',
        prompt:
          'Inspect the uploaded image, list key elements or text visible, and suggest concrete layout or design improvements.',
      },
    ],
  },
  {
    id: 'slides',
    number: '13',
    title: 'Presentations and slides',
    category: 'Data & Slides',
    summary:
      'Turn any topic, class notes, or business idea into a structured slide deck with layouts, key metrics, speaker notes, and PowerPoint export.',
    deliverables: ['Interactive slide viewer', 'PowerPoint (.pptx)', 'Speaker notes'],
    examples: [
      {
        label: 'School deck',
        prompt:
          'Make an 8-slide presentation on renewable energy for Grade 10, with simple language, key stats, and speaker notes.',
      },
      {
        label: 'Pitch deck',
        prompt:
          'Turn my Colombo home-baking business idea into a 7-slide investor pitch deck with speaker notes.',
      },
    ],
  },
  {
    id: 'webapps',
    number: '14',
    title: 'Websites, web apps, and games',
    category: 'Code & Web',
    summary:
      'Build complete single-file websites, interactive tools, dashboards, and playable browser games — previewed live across desktop and mobile sizes.',
    deliverables: ['Live sandbox preview', 'Desktop & mobile check', 'Downloadable .html'],
    examples: [
      {
        label: 'Business site',
        prompt:
          'Build a responsive website for a small Colombo bakery with a menu, prices in Rs., opening hours, and an order summary button.',
      },
      {
        label: 'Quiz app',
        prompt:
          'Build a playable quiz web app for Grade 8 science with 8 multiple-choice questions, instant feedback, scoring, and a results screen.',
      },
    ],
  },
  {
    id: 'images',
    number: '15',
    title: 'Images via auto-rendered code',
    category: 'Media & 3D',
    summary:
      'The agent writes crisp SVG vector or HTML5 Canvas2D drawing code and this studio automatically executes and renders it to downloadable PNG & SVG assets.',
    deliverables: ['Auto-rendered PNG', 'Crisp SVG vector', 'Editable source code'],
    examples: [
      {
        label: 'Exhibition poster',
        prompt:
          'Design a vibrant print-ready poster for a school science exhibition next Friday at 9 AM using Canvas2D code, with bold typography and geometric atoms.',
      },
      {
        label: 'Infographic',
        prompt:
          'Create an SVG infographic showing the 4 stages of the water cycle with crisp labels, icons, and a clean light background.',
      },
    ],
  },
  {
    id: 'video',
    number: '16',
    title: 'Video & motion graphics via code',
    category: 'Media & 3D',
    summary:
      'The agent writes frame-accurate Canvas2D animation code. Preview it with timeline scrubbing and encode a real downloadable .webm video right in your browser.',
    deliverables: ['Live video timeline', 'Downloadable WebM video', 'Frame-accurate code'],
    examples: [
      {
        label: 'Sunset Reel',
        prompt:
          'Create a 5-second vertical 9:16 video of ocean waves at sunset with a slow floating camera feel and subtle title text for a travel Reel.',
      },
      {
        label: 'Product promo',
        prompt:
          'Create a 6-second 16:9 kinetic typography promo video introducing "Atelier Coffee — Freshly Roasted in Kandy" with smooth motion.',
      },
    ],
  },
  {
    id: 'audio',
    number: '17',
    title: 'Audio: music & sound effects via code',
    category: 'Media & 3D',
    summary:
      'Synthesize background loops, chimes, UI clicks, and ambient soundscapes using procedural Web Audio code rendered automatically to stereo WAV.',
    deliverables: ['Waveform player', 'Stereo 44.1 kHz WAV', 'Synth source code'],
    examples: [
      {
        label: 'Lo-fi loop',
        prompt:
          'Create a calm 8-second lo-fi study chord loop using Web Audio API code with warm electric piano tones and a soft beat.',
      },
      {
        label: 'Game SFX',
        prompt:
          'Create a 3-second upbeat level-up fanfare and button chime using Web Audio synthesis code.',
      },
    ],
  },
  {
    id: 'models-3d',
    number: '18',
    title: '3D models and animation via code',
    category: 'Media & 3D',
    summary:
      'Generate procedural Three.js models with materials, lighting, wireframe inspection, drag-to-orbit viewing, and PNG snapshot export.',
    deliverables: ['Interactive 3D viewport', 'Wireframe inspector', 'PNG snapshots'],
    examples: [
      {
        label: 'Low-poly rocket',
        prompt:
          'Create a low-poly 3D model of a white and red space rocket standing on a launch pad using Three.js, with a gentle hover animation.',
      },
      {
        label: 'Desk lamp',
        prompt:
          'Create a modern minimalist articulated desk lamp 3D model with brushed metal stand and warm glowing bulb shade in Three.js.',
      },
    ],
  },
];
