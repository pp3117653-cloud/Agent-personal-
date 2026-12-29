import type {
  AgentScopeBoundary,
  BuildFromZeroBlueprint,
  CatalogGroup,
  CatalogTaskCategory,
  CorePillar,
  ExecutionMethod,
} from '../types/agent';

export const CATALOG_GROUPS: ('All' | CatalogGroup)[] = [
  'All',
  'Strategy & Business',
  'Tech & AI',
  'Creative & Content',
  'Data, Docs & Research',
  'Learning & Life',
  'Apps & Advanced',
];

export const CATALOG_CATEGORIES: CatalogTaskCategory[] = [
  {
    code: 'A',
    title: 'Intelligence & Knowledge',
    group: 'Learning & Life',
    tasks: [
      { num: 1, text: 'Answer almost any general knowledge question.' },
      { num: 2, text: 'Explain complicated topics in simple language.' },
      { num: 3, text: 'Research topics deeply.' },
      { num: 4, text: 'Compare different ideas and concepts.' },
      { num: 5, text: 'Analyse information and identify patterns.' },
      { num: 6, text: 'Find solutions to complicated problems.' },
      { num: 7, text: 'Summarise books, articles and documents.' },
      { num: 8, text: 'Fact-check claims and information.' },
    ],
  },
  {
    code: 'B',
    title: 'Business & Entrepreneurship',
    group: 'Strategy & Business',
    tasks: [
      { num: 9, text: 'Generate startup ideas.' },
      { num: 10, text: 'Research market demand and competition.' },
      { num: 11, text: 'Develop complete business models.' },
      { num: 12, text: 'Create business plans.' },
      { num: 13, text: 'Calculate costs, revenue and profit.' },
      { num: 14, text: 'Develop marketing strategies.' },
      { num: 15, text: 'Create brand identities.' },
      { num: 16, text: 'Find potential customer segments.' },
      { num: 17, text: 'Develop sales strategies.' },
      { num: 18, text: 'Design business growth roadmaps.' },
      { num: 19, text: 'Analyse competitors.' },
      { num: 20, text: 'Develop SaaS product concepts.' },
    ],
  },
  {
    code: 'C',
    title: 'AI & Automation',
    group: 'Tech & AI',
    tasks: [
      { num: 21, text: 'Design AI-powered products.' },
      { num: 22, text: 'Develop chatbot concepts.' },
      { num: 23, text: 'Create automation workflows.' },
      { num: 24, text: 'Build AI agent instructions.' },
      { num: 25, text: 'Write prompts for AI tools.' },
      { num: 26, text: 'Design automated business processes.' },
      { num: 27, text: 'Help integrate different services.' },
      { num: 28, text: 'Create systems that reduce repetitive work.' },
    ],
  },
  {
    code: 'D',
    title: 'Technology & Programming',
    group: 'Tech & AI',
    tasks: [
      { num: 29, text: 'Write Python, JavaScript, HTML and CSS.' },
      { num: 30, text: 'Build websites.' },
      { num: 31, text: 'Develop application prototypes.' },
      { num: 32, text: 'Debug programming errors.' },
      { num: 33, text: 'Design database structures.' },
      { num: 34, text: 'Create APIs.' },
      { num: 35, text: 'Develop backend logic.' },
      { num: 36, text: 'Explain programming to beginners.' },
      { num: 37, text: 'Create interactive web applications.' },
      { num: 38, text: 'Help plan software architecture.' },
    ],
  },
  {
    code: 'E',
    title: 'Creativity & Design',
    group: 'Creative & Content',
    tasks: [
      { num: 39, text: 'Generate images using auto-rendered code.' },
      { num: 40, text: 'Design logos and brand concepts.' },
      { num: 41, text: 'Create posters and banners.' },
      { num: 42, text: 'Generate product photography concepts.' },
      { num: 43, text: 'Create thumbnails.' },
      { num: 44, text: 'Develop social media designs.' },
      { num: 45, text: 'Design characters.' },
      { num: 46, text: 'Develop animation concepts.' },
      { num: 47, text: 'Create visual storytelling concepts.' },
    ],
  },
  {
    code: 'F',
    title: 'Content Creation',
    group: 'Creative & Content',
    tasks: [
      { num: 48, text: 'Write YouTube scripts.' },
      { num: 49, text: 'Write Instagram Reels scripts.' },
      { num: 50, text: 'Generate video ideas.' },
      { num: 51, text: 'Create storytelling formats.' },
      { num: 52, text: 'Write video-generation prompts.' },
      { num: 53, text: 'Develop faceless content strategies.' },
      { num: 54, text: 'Create titles, descriptions and tags.' },
      { num: 55, text: 'Develop content calendars.' },
      { num: 56, text: 'Analyse content performance data.' },
      { num: 57, text: 'Create complete content strategies.' },
    ],
  },
  {
    code: 'G',
    title: 'Education & Learning',
    group: 'Learning & Life',
    tasks: [
      { num: 58, text: 'Teach school subjects.' },
      { num: 59, text: 'Explain mathematics.' },
      { num: 60, text: 'Teach science.' },
      { num: 61, text: 'Help with English.' },
      { num: 62, text: 'Prepare examination notes.' },
      { num: 63, text: 'Generate MCQs and quizzes.' },
      { num: 64, text: 'Create study schedules.' },
      { num: 65, text: 'Explain difficult chapters.' },
      { num: 66, text: 'Teach professional skills.' },
      { num: 67, text: 'Create structured learning roadmaps.' },
    ],
  },
  {
    code: 'H',
    title: 'Finance & Economics',
    group: 'Strategy & Business',
    note: 'Financial education and analysis only — not a financial advisor.',
    tasks: [
      { num: 68, text: 'Explain financial concepts.' },
      { num: 69, text: 'Calculate compound interest.' },
      { num: 70, text: 'Analyse budgets.' },
      { num: 71, text: 'Explain investing.' },
      { num: 72, text: 'Compare financial products.' },
      { num: 73, text: 'Explain stock market concepts.' },
      { num: 74, text: 'Create savings strategies.' },
      { num: 75, text: 'Analyse business financial statements.' },
    ],
  },
  {
    code: 'I',
    title: 'Fitness & Lifestyle',
    group: 'Learning & Life',
    tasks: [
      { num: 76, text: 'Create workout plans.' },
      { num: 77, text: 'Explain exercises.' },
      { num: 78, text: 'Develop nutrition plans.' },
      { num: 79, text: 'Help track fitness progress.' },
      { num: 80, text: 'Create habit-building systems.' },
      { num: 81, text: 'Explain sleep and recovery.' },
      { num: 82, text: 'Develop productivity routines.' },
      { num: 83, text: 'Help establish healthy daily habits.' },
    ],
  },
  {
    code: 'J',
    title: 'Writing & Communication',
    group: 'Creative & Content',
    tasks: [
      { num: 84, text: 'Write professional emails.' },
      { num: 85, text: 'Write business proposals.' },
      { num: 86, text: 'Create presentations.' },
      { num: 87, text: 'Write reports.' },
      { num: 88, text: 'Draft agreements and business documents.' },
      { num: 89, text: 'Write social media captions.' },
      { num: 90, text: 'Improve grammar.' },
      { num: 91, text: 'Translate languages.' },
      { num: 92, text: 'Write stories, poems and scripts.' },
    ],
  },
  {
    code: 'K',
    title: 'Research & Investigation',
    group: 'Data, Docs & Research',
    note: 'Live web findings require web search to be enabled in Model Connector.',
    tasks: [
      { num: 93, text: 'Search the internet for information.' },
      { num: 94, text: 'Find companies and products.' },
      { num: 95, text: 'Research competitors.' },
      { num: 96, text: 'Find educational resources.' },
      { num: 97, text: 'Investigate market trends.' },
      { num: 98, text: 'Compare technologies.' },
      { num: 99, text: 'Research current events.' },
      { num: 100, text: 'Organise research into reports.' },
    ],
  },
  {
    code: 'L',
    title: 'Data Analysis',
    group: 'Data, Docs & Research',
    tasks: [
      { num: 101, text: 'Analyse Excel files.' },
      { num: 102, text: 'Analyse CSV datasets.' },
      { num: 103, text: 'Create charts and graphs.' },
      { num: 104, text: 'Find patterns in data.' },
      { num: 105, text: 'Calculate statistics.' },
      { num: 106, text: 'Build financial models.' },
      { num: 107, text: 'Create spreadsheets.' },
      { num: 108, text: 'Interpret survey results.' },
    ],
  },
  {
    code: 'M',
    title: 'Documents & Files',
    group: 'Data, Docs & Research',
    tasks: [
      { num: 109, text: 'Create print-ready PDFs.' },
      { num: 110, text: 'Create Word documents (.doc).' },
      { num: 111, text: 'Create PowerPoint presentations (.pptx).' },
      { num: 112, text: 'Create Excel spreadsheets (.xlsx).' },
      { num: 113, text: 'Edit existing documents.' },
      { num: 114, text: 'Extract information from uploaded documents.' },
      { num: 115, text: 'Organise information into structured reports.' },
    ],
  },
  {
    code: 'N',
    title: 'Digital Marketing',
    group: 'Strategy & Business',
    tasks: [
      { num: 116, text: 'SEO strategies.' },
      { num: 117, text: 'Social media marketing.' },
      { num: 118, text: 'Email marketing.' },
      { num: 119, text: 'Brand positioning.' },
      { num: 120, text: 'Customer acquisition.' },
      { num: 121, text: 'Advertising strategies.' },
      { num: 122, text: 'Conversion optimisation.' },
      { num: 123, text: 'Marketing campaign planning.' },
    ],
  },
  {
    code: 'O',
    title: 'Personal Productivity',
    group: 'Learning & Life',
    tasks: [
      { num: 124, text: 'Build daily schedules.' },
      { num: 125, text: 'Create weekly plans.' },
      { num: 126, text: 'Develop long-term strategies.' },
      { num: 127, text: 'Break large goals into small tasks.' },
      { num: 128, text: 'Track progress using information you provide.' },
      { num: 129, text: 'Identify productivity problems.' },
      { num: 130, text: 'Develop accountability systems.' },
    ],
  },
  {
    code: 'P',
    title: 'Travel & Local Discovery',
    group: 'Learning & Life',
    tasks: [
      { num: 131, text: 'Research destinations.' },
      { num: 132, text: 'Plan travel itineraries.' },
      { num: 133, text: 'Find hotels.' },
      { num: 134, text: 'Discover restaurants.' },
      { num: 135, text: 'Find nearby businesses.' },
      { num: 136, text: 'Compare travel options.' },
      { num: 137, text: 'Research local services.' },
    ],
  },
  {
    code: 'Q',
    title: 'Communication & Relationships',
    group: 'Learning & Life',
    tasks: [
      { num: 138, text: 'Help express your thoughts.' },
      { num: 139, text: 'Improve communication skills.' },
      { num: 140, text: 'Draft difficult conversations.' },
      { num: 141, text: 'Help resolve misunderstandings.' },
      { num: 142, text: 'Develop confidence in communication.' },
      { num: 143, text: 'Practise interviews and conversations.' },
    ],
  },
  {
    code: 'R',
    title: 'Professional Work',
    group: 'Strategy & Business',
    tasks: [
      { num: 144, text: 'Create resumes.' },
      { num: 145, text: 'Prepare for interviews.' },
      { num: 146, text: 'Develop career roadmaps.' },
      { num: 147, text: 'Create portfolios.' },
      { num: 148, text: 'Research job opportunities.' },
      { num: 149, text: 'Draft professional proposals.' },
      { num: 150, text: 'Help manage projects.' },
    ],
  },
  {
    code: 'S',
    title: 'Cybersecurity & Digital Safety',
    group: 'Tech & AI',
    tasks: [
      { num: 151, text: 'Explain cybersecurity.' },
      { num: 152, text: 'Identify common online scams.' },
      { num: 153, text: 'Explain privacy protection.' },
      { num: 154, text: 'Help secure accounts.' },
      { num: 155, text: 'Review code for security weaknesses.' },
      { num: 156, text: 'Teach ethical hacking concepts.' },
    ],
  },
  {
    code: 'T',
    title: 'Entertainment & Gaming',
    group: 'Creative & Content',
    tasks: [
      { num: 157, text: 'Gaming strategies.' },
      { num: 158, text: 'Game development concepts.' },
      { num: 159, text: 'Gaming content ideas.' },
      { num: 160, text: 'Character development.' },
      { num: 161, text: 'Game mechanics.' },
      { num: 162, text: 'Interactive quizzes.' },
      { num: 163, text: 'Riddles and puzzles.' },
    ],
  },
  {
    code: 'U',
    title: 'Science & Innovation',
    group: 'Data, Docs & Research',
    tasks: [
      { num: 164, text: 'Explain scientific discoveries.' },
      { num: 165, text: 'Research emerging technologies.' },
      { num: 166, text: 'Develop invention concepts.' },
      { num: 167, text: 'Design science experiments.' },
      { num: 168, text: 'Explain engineering principles.' },
      { num: 169, text: 'Explore future technologies.' },
    ],
  },
  {
    code: 'V',
    title: 'Business Operations',
    group: 'Strategy & Business',
    tasks: [
      { num: 170, text: 'Develop SOPs.' },
      { num: 171, text: 'Create customer support systems.' },
      { num: 172, text: 'Design employee workflows.' },
      { num: 173, text: 'Create operational checklists.' },
      { num: 174, text: 'Build inventory tracking systems.' },
      { num: 175, text: 'Develop customer feedback systems.' },
    ],
  },
  {
    code: 'W',
    title: 'Working With Your Apps',
    group: 'Apps & Advanced',
    note: 'Requires connecting the relevant external tool or granting permissions.',
    tasks: [
      { num: 176, text: 'Search and organise emails.' },
      { num: 177, text: 'Prepare email drafts.' },
      { num: 178, text: 'Send emails with permission.' },
      { num: 179, text: 'Review calendar schedules.' },
      { num: 180, text: 'Create calendar events.' },
      { num: 181, text: 'Work with connected business applications.' },
      { num: 182, text: 'Retrieve information from supported services.' },
    ],
  },
  {
    code: 'X',
    title: 'Computer & Browser Tasks',
    group: 'Apps & Advanced',
    note: 'Requires an eligible external browser or computer-use runtime; Atelier Agent prepares workflows and runnable code directly.',
    tasks: [
      { num: 183, text: 'Navigate supported websites.' },
      { num: 184, text: 'Fill out online forms.' },
      { num: 185, text: 'Download relevant files.' },
      { num: 186, text: 'Interact with supported web applications.' },
      { num: 187, text: 'Perform multi-step browser workflows.' },
      { num: 188, text: 'Work across supported applications.' },
    ],
  },
  {
    code: 'Y',
    title: 'Strategic Thinking',
    group: 'Strategy & Business',
    tasks: [
      { num: 189, text: 'Develop long-term strategies.' },
      { num: 190, text: 'Evaluate opportunities.' },
      { num: 191, text: 'Identify risks.' },
      { num: 192, text: 'Create decision-making frameworks.' },
      { num: 193, text: 'Analyse business problems.' },
      { num: 194, text: 'Develop contingency plans.' },
      { num: 195, text: 'Find ways to improve existing systems.' },
    ],
  },
  {
    code: 'Z',
    title: 'Advanced AI Assistance',
    group: 'Apps & Advanced',
    tasks: [
      { num: 196, text: 'Design complex multi-agent systems.' },
      { num: 197, text: 'Create detailed AI workflows.' },
      { num: 198, text: 'Develop custom AI assistants.' },
      { num: 199, text: 'Build reusable prompt systems.' },
      { num: 200, text: 'Combine research, analysis, coding and content creation into one project.' },
    ],
  },
];

export const EXECUTION_METHODS: ExecutionMethod[] = [
  {
    num: 1,
    method: 'Conversation',
    description: 'Answer, explain, brainstorm, and advise.',
    availability: 'Built-in',
  },
  {
    num: 2,
    method: 'Deep research',
    description: 'Investigate topics and gather structured evidence.',
    availability: 'Web search',
  },
  {
    num: 3,
    method: 'Web search',
    description: 'Find current public information online with citations.',
    availability: 'Web search',
  },
  {
    num: 4,
    method: 'Image generation',
    description: 'Create original graphics and posters via auto-rendered SVG/Canvas code.',
    availability: 'Code-rendered',
  },
  {
    num: 5,
    method: 'Coding',
    description: 'Write, explain, preview, and debug software & scripts.',
    availability: 'Built-in',
  },
  {
    num: 6,
    method: 'Data analysis',
    description: 'Analyse datasets, calculate formulas, and render charts.',
    availability: 'Built-in',
  },
  {
    num: 7,
    method: 'File creation',
    description: 'Generate print-ready PDF, .doc, .xlsx, .pptx, .webm, .wav, and .html files.',
    availability: 'Code-rendered',
  },
  {
    num: 8,
    method: 'File analysis',
    description: 'Read uploaded text, CSV, Excel, JSON, Markdown, and images.',
    availability: 'Built-in',
  },
  {
    num: 9,
    method: 'Connected apps',
    description: 'Work with supported external services when connected & permitted.',
    availability: 'Connected tool',
  },
  {
    num: 10,
    method: 'Computer Use',
    description: 'Interact with external GUIs or browsers via an eligible runtime.',
    availability: 'Connected tool',
  },
  {
    num: 11,
    method: 'Automation',
    description: 'Save recurring checks & prompts locally with one-click Run now.',
    availability: 'Local tool',
  },
  {
    num: 12,
    method: 'Writing blocks',
    description: 'Create polished, reusable reports, scripts, and structured documents.',
    availability: 'Built-in',
  },
];

export const BUILD_FROM_ZERO_BLUEPRINTS: BuildFromZeroBlueprint[] = [
  {
    goal: 'Start a business',
    produces: 'Business model, research, branding and sales strategy',
    category: 'Strategy & Business',
    prompt:
      'I want to build a business that solves a real problem. Research the opportunity, develop the product concept, create a complete business model spreadsheet, draft a brand identity brief, and give me a step-by-step launch and sales plan.',
  },
  {
    goal: 'Build an AI startup',
    produces: 'Product concept, architecture, code and launch plan',
    category: 'Tech & AI',
    prompt:
      'Help me design an AI startup from zero: define the customer pain point, propose a sharp SaaS concept, outline the software architecture, generate a working interactive web app prototype, and create a 30-day launch plan.',
  },
  {
    goal: 'Earn online',
    produces: 'Skill roadmap, service ideas and customer acquisition strategy',
    category: 'Strategy & Business',
    prompt:
      'Build a practical roadmap to earn online starting from beginner skills: compare 5 realistic service ideas, outline a 60-day skill-building schedule, and write a client outreach and acquisition plan.',
  },
  {
    goal: 'Start YouTube',
    produces: 'Channel strategy, scripts, visuals and publishing plan',
    category: 'Creative & Content',
    prompt:
      'Design a complete YouTube channel launch kit: positioning and niche strategy, 10 high-retention video ideas with titles, one full script, an SVG thumbnail concept, and a 4-week publishing calendar spreadsheet.',
  },
  {
    goal: 'Build a website',
    produces: 'Design, frontend, backend plan and deployment guidance',
    category: 'Code & Web',
    prompt:
      'Build a modern responsive website prototype as a live runnable web app, paired with a clean backend & deployment architecture guide in Markdown.',
  },
  {
    goal: 'Learn a skill',
    produces: 'Complete beginner-to-advanced curriculum',
    category: 'Learning & Life',
    prompt:
      'Create a structured 8-week beginner-to-advanced learning roadmap with weekly topics, practice projects, recommended resources, and a self-test quiz with answers.',
  },
  {
    goal: 'Improve fitness',
    produces: 'Training programme and progress tracking',
    category: 'Learning & Life',
    prompt:
      'Create a balanced 4-week beginner workout and habit-building plan (with rest/recovery guidance) plus an editable weekly progress tracker spreadsheet.',
  },
  {
    goal: 'Build an application',
    produces: 'Requirements, interface, code and debugging guide',
    category: 'Code & Web',
    prompt:
      'Turn my app idea into a clear product spec, interactive HTML/JS UI prototype, database schema outline, and debugging checklist so I can ship quickly.',
  },
  {
    goal: 'Create a brand',
    produces: 'Name, logo concepts, positioning and marketing',
    category: 'Creative & Content',
    prompt:
      'Create a complete brand starter kit: 10 brand name and tagline options, positioning statement, crisp SVG logo concept, color palette poster, and a first-month marketing checklist.',
  },
  {
    goal: 'Become productive',
    produces: 'Daily systems, schedules and goal tracking',
    category: 'Learning & Life',
    prompt:
      'Design a practical daily and weekly productivity system that breaks my biggest 90-day goal into small tasks, with an editable habit and milestone tracker spreadsheet.',
  },
];

export const COMBINED_STARTUP_WORKFLOW_STEPS = [
  'Research the market',
  'Identify an actual customer problem',
  'Find competitors',
  'Develop a unique product idea',
  'Design the product',
  'Write the code',
  'Develop its website',
  'Create its branding',
  'Develop its marketing strategy',
  'Write customer outreach messages',
  'Create sales materials',
  'Analyse customer feedback',
  'Improve the product',
  'Develop a scaling strategy',
];

export const COMBINED_STARTUP_WORKFLOW_PROMPT =
  'Run a complete end-to-end AI startup launch workflow for a real everyday problem: (1) market opportunity & competitor snapshot, (2) unique product concept & business model, (3) branding summary with SVG logo concept, (4) working landing-page web app prototype, (5) marketing, outreach messages, and sales deck outline, and (6) feedback loop & scaling checklist.';

export const AGENT_SCOPE_BOUNDARIES: AgentScopeBoundary[] = [
  {
    heading: 'Can explain',
    detail: 'Almost any concept, system, skill, or troubleshooting question within safety limits.',
  },
  {
    heading: 'Can create',
    detail: 'Documents, spreadsheets, slide decks, code, SVG/Canvas images, WebM videos, WAV audio, 3D scenes, and web apps.',
  },
  {
    heading: 'Can analyse',
    detail: 'Uploaded datasets, documents, ideas, screenshots/images, financial statements, and complex problems.',
  },
  {
    heading: 'Can research',
    detail: 'Current public information and sources when live web search is enabled in Model Connector.',
  },
  {
    heading: 'Can execute',
    detail: 'Code-rendered deliverables inside this studio, local reminders, and external actions only through connected tools you authorize.',
  },
  {
    heading: 'Cannot guarantee',
    detail: 'Every third-party website, external app action, physical-world task, or regulated financial/legal/medical advice.',
  },
];

export const CORE_PILLARS: CorePillar[] = [
  {
    number: '01',
    title: 'Answering & Research',
    category: 'Research & Writing',
    bullets: [
      'Answer questions on almost any topic (science, tech, business, everyday life).',
      'Web search for current information, news, prices, and facts — with cited sources.',
      'Read and summarize web pages, articles, or documents you share.',
      'Compare products, options, or viewpoints and give recommendations.',
    ],
    note: 'Live web search requires the toggle in Model Connector.',
    starterLabel: 'Compare & cite',
    starterPrompt:
      'Compare three top study laptops for coding and light video editing with key pros, cons, and cited sources in a clean comparison table.',
  },
  {
    number: '02',
    title: 'Writing & Documents',
    category: 'Research & Writing',
    bullets: [
      'Write, edit, and proofread essays, emails, reports, resumes, cover letters, scripts, and social posts.',
      'Translate and rewrite drafts in different tones or styles.',
      'Create downloadable files: Word (.doc), print-ready PDF, Excel (.xlsx), PowerPoint (.pptx), and Markdown.',
      'Brainstorm ideas, outlines, names, slogans, and action plans.',
    ],
    starterLabel: 'Draft report',
    starterPrompt:
      'Draft a crisp one-page executive proposal with headings, timeline table, and deliverables checklist ready to export as a document or PDF.',
  },
  {
    number: '03',
    title: 'Coding & Development',
    category: 'Code & Web',
    bullets: [
      'Write, debug, explain, and refactor code in Python, JavaScript, SQL, and more.',
      'Run JavaScript directly in the built-in browser sandbox and view actual output.',
      'Build self-contained web pages and dashboards (HTML/CSS/JS) you can download and open.',
      'Work with Git workflows, APIs, scripts, and small automation tools.',
    ],
    note: 'Full Linux shell execution requires connecting an external sandbox runtime.',
    starterLabel: 'Build dashboard',
    starterPrompt:
      'Build a self-contained HTML/CSS/JS personal finance dashboard with interactive category filters, summary KPIs, and clean responsive styling.',
  },
  {
    number: '04',
    title: 'Data Analysis',
    category: 'Data & Slides',
    bullets: [
      'Analyze uploaded spreadsheets, CSVs, and datasets — cleaning, statistics, and pivots.',
      'Compute with real spreadsheet formulas and code for accurate math rather than guesswork.',
      'Create interactive charts and visualizations (bar, line, pie, and summaries).',
      'Review and summarize uploaded documents, images, and code notebooks.',
    ],
    starterLabel: 'Analyze & chart',
    starterPrompt:
      'Build an interactive sales analysis spreadsheet with editable units and prices, live SUM/AVERAGE/IF formulas, margin calculation, and a bar chart.',
  },
  {
    number: '05',
    title: 'Files & Workspace',
    category: 'Research & Writing',
    bullets: [
      'Read files you upload (documents, images, CSV/Excel data, and code).',
      'Organize, convert, merge, or generate structured deliverables.',
      'Deliver finished work as downloadable artifacts directly in chat and the Deliverables Library.',
    ],
    starterLabel: 'Convert to brief',
    starterPrompt:
      'Organize my attached notes or data into a clean structured report document with a summary table and key action items.',
  },
  {
    number: '06',
    title: 'Automation & Parallel Work',
    category: 'Everyday & Automation',
    bullets: [
      'Save recurring tasks and prompts (e.g., morning news or weekly competitor checks) inside Memory & Reminders.',
      'Break complex goals into independent parallel workstreams and checklists.',
      'Prepare repeatable automation scripts, SOPs, and prompt templates.',
    ],
    note: 'Reminders run locally via Run now. Background server cron jobs and live parallel sub-agents require an external backend runner.',
    starterLabel: 'Plan parallel tasks',
    starterPrompt:
      'Break a product launch into 4 independent parallel workstreams (Research, Product/Code, Brand/Media, Marketing) with checklists and a morning review prompt I can save as a reminder.',
  },
];

export function filterCatalogCategories(
  categories: CatalogTaskCategory[],
  query: string,
  group: 'All' | CatalogGroup
): CatalogTaskCategory[] {
  const q = query.trim().toLowerCase();
  return categories
    .filter((cat) => group === 'All' || cat.group === group)
    .map((cat) => {
      if (!q) return cat;
      const catMatches =
        cat.title.toLowerCase().includes(q) ||
        cat.code.toLowerCase() === q ||
        cat.group.toLowerCase().includes(q);
      if (catMatches) return cat;
      const matchingTasks = cat.tasks.filter(
        (t) => t.text.toLowerCase().includes(q) || String(t.num) === q
      );
      return { ...cat, tasks: matchingTasks };
    })
    .filter((cat) => cat.tasks.length > 0);
}

export function buildCatalogTaskPrompt(categoryTitle: string, taskText: string): string {
  const clean = taskText.replace(/\.$/, '');
  return `Help me ${clean.charAt(0).toLowerCase()}${clean.slice(1)} (${categoryTitle}). Ask no unnecessary questions — deliver a crisp, ready-to-use result and generate an appropriate document, spreadsheet, code, or visual artifact if helpful.`;
}
