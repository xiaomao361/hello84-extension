import { execFileSync } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const outDir = fileURLToPath(new URL('../store-assets', import.meta.url))
await mkdir(outDir, { recursive: true })

function escXml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function renderScreenshotSvg({
  bg,
  fg,
  surface,
  muted,
  chassis1,
  chassis2,
  badgeTitle,
  headline,
  subline,
  bullets,
  windowTitle,
  windowBodyLines,
  modeTag,
  miniLabel,
}) {
  const bulletSvg = bullets
    .map((b, i) => `<text x="72" y="${378 + i * 44}" font-size="16" fill="${fg}" font-family="Courier">&gt; ${escXml(b)}</text>`)
    .join('\n')

  const winLinesSvg = windowBodyLines
    .map((line, i) => `<text x="646" y="${258 + i * 28}" font-size="14" fill="${fg}" font-family="Courier">${escXml(line)}</text>`)
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
  <rect width="1280" height="800" fill="${bg}"/>
  <rect x="24" y="24" width="1232" height="752" fill="none" stroke="${fg}" stroke-width="3"/>

  <!-- Left copy column -->
  <rect x="72" y="96" width="248" height="34" fill="${fg}"/>
  <text x="86" y="119" font-size="16" font-weight="700" fill="${bg}" font-family="Courier">${badgeTitle}</text>

  <text x="72" y="198" font-size="50" font-weight="700" fill="${fg}" font-family="Courier">Hello '84</text>
  <text x="72" y="248" font-size="20" fill="${fg}" font-family="Courier">${escXml(headline)}</text>
  <text x="72" y="284" font-size="14" fill="${muted}" font-family="Courier">${escXml(subline)}</text>

  <line x1="72" y1="328" x2="500" y2="328" stroke="${fg}" stroke-width="2" stroke-dasharray="6 4"/>
  ${bulletSvg}

  <!-- Mini standby computer badge -->
  <g transform="translate(72, 608)">
    <rect x="4" y="4" width="124" height="118" rx="10" fill="${fg}"/>
    <rect x="0" y="0" width="124" height="118" rx="10" fill="${chassis1}" stroke="#2b261d" stroke-width="3"/>
    <rect x="14" y="14" width="96" height="68" rx="5" fill="${bg}" stroke="#2b261d" stroke-width="2.5"/>
    <text x="62" y="50" text-anchor="middle" font-size="22" font-weight="700" fill="${fg}" font-family="Courier">^_^</text>
    <text x="62" y="72" text-anchor="middle" font-size="12" font-weight="700" fill="${fg}" font-family="Courier">${miniLabel}</text>
    <rect x="64" y="96" width="44" height="6" rx="2" fill="#2b261d"/>
    <rect x="16" y="95" width="16" height="8" fill="#59b848"/>
  </g>
  <text x="220" y="656" font-size="16" font-weight="700" fill="${fg}" font-family="Courier">Alt + 8  Toggle Desktop</text>
  <text x="220" y="684" font-size="14" fill="${muted}" font-family="Courier">ChatGPT · Claude · DeepSeek · Gemini</text>
  <text x="220" y="708" font-size="14" fill="${muted}" font-family="Courier">Shadow DOM Isolated · Manifest V3</text>

  <!-- Right 1984 Chassis Mockup -->
  <g>
    <rect x="572" y="84" width="648" height="642" rx="18" fill="${fg}" fill-opacity="0.28"/>
    <rect x="560" y="72" width="648" height="642" rx="18" fill="${chassis1}" stroke="#2b261d" stroke-width="4"/>
    <rect x="564" y="620" width="640" height="90" rx="12" fill="${chassis2}"/>

    <!-- Top chassis bar -->
    <text x="596" y="106" font-size="15" font-weight="700" fill="#2b261d" font-family="Courier">System '84 · Hello '84</text>
    <rect x="1088" y="88" width="90" height="24" rx="4" fill="${surface}" stroke="#2b261d" stroke-width="2"/>
    <text x="1133" y="105" text-anchor="middle" font-size="12" font-weight="700" fill="#2b261d" font-family="Courier">${modeTag}</text>

    <!-- CRT Screen -->
    <rect x="588" y="124" width="592" height="486" rx="8" fill="${bg}" stroke="#2b261d" stroke-width="4"/>
    <!-- Menu bar -->
    <rect x="590" y="126" width="588" height="30" fill="${surface}"/>
    <line x1="590" y1="156" x2="1178" y2="156" stroke="${fg}" stroke-width="2"/>
    <text x="608" y="146" font-size="14" font-weight="700" fill="${fg}" font-family="Courier">[84]  File  View  Special</text>
    <text x="1160" y="146" text-anchor="end" font-size="13" font-weight="700" fill="${fg}" font-family="Courier">IDLE   19:84</text>

    <!-- App window inside CRT -->
    <rect x="626" y="180" width="444" height="398" fill="${fg}"/>
    <rect x="620" y="174" width="444" height="398" fill="${surface}" stroke="${fg}" stroke-width="2.5"/>
    <line x1="620" y1="206" x2="1064" y2="206" stroke="${fg}" stroke-width="2"/>
    <line x1="654" y1="184" x2="1052" y2="184" stroke="${fg}" stroke-width="1.5"/>
    <line x1="654" y1="190" x2="1052" y2="190" stroke="${fg}" stroke-width="1.5"/>
    <line x1="654" y1="196" x2="1052" y2="196" stroke="${fg}" stroke-width="1.5"/>
    <rect x="630" y="182" width="16" height="16" fill="${surface}" stroke="${fg}" stroke-width="2"/>
    <rect x="752" y="178" width="180" height="24" fill="${surface}"/>
    <text x="842" y="195" text-anchor="middle" font-size="14" font-weight="700" fill="${fg}" font-family="Courier">${windowTitle}</text>

    ${winLinesSvg}

    <!-- Desktop icons column -->
    <g fill="${fg}" font-family="Courier" font-size="12" text-anchor="middle">
      <rect x="1104" y="182" width="42" height="34" fill="${surface}" stroke="${fg}" stroke-width="2"/>
      <text x="1125" y="232">Chat</text>
      <rect x="1104" y="254" width="42" height="34" fill="${surface}" stroke="${fg}" stroke-width="2"/>
      <text x="1125" y="304">InnerLife</text>
      <rect x="1104" y="326" width="42" height="34" fill="${surface}" stroke="${fg}" stroke-width="2"/>
      <text x="1125" y="376">Control</text>
      <rect x="1104" y="398" width="42" height="34" fill="${surface}" stroke="${fg}" stroke-width="2"/>
      <text x="1125" y="448">Note Pad</text>
      <rect x="1104" y="470" width="42" height="34" fill="${surface}" stroke="${fg}" stroke-width="2"/>
      <text x="1125" y="520">Floppy</text>
    </g>

    <!-- Chin -->
    <rect x="592" y="652" width="24" height="18" fill="#59b848" stroke="#2b261d" stroke-width="2"/>
    <text x="628" y="667" font-size="18" font-weight="700" fill="#2b261d" font-family="Courier">Hello '84</text>
    <rect x="990" y="654" width="180" height="14" rx="4" fill="#2b261d"/>
    <circle cx="972" cy="661" r="5" fill="#d9483b"/>
  </g>
</svg>`
}

function renderPromoSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="440" height="280" viewBox="0 0 440 280">
  <rect width="440" height="280" fill="#07160b"/>
  <rect x="10" y="10" width="420" height="260" fill="none" stroke="#39ff7a" stroke-width="2.5"/>
  <rect x="26" y="26" width="128" height="24" fill="#39ff7a"/>
  <text x="36" y="43" font-size="13" font-weight="700" fill="#07160b" font-family="Courier">CHROME MV3</text>
  <text x="26" y="104" font-size="38" font-weight="700" fill="#39ff7a" font-family="Courier">Hello '84</text>
  <text x="26" y="136" font-size="14" fill="#39ff7a" font-family="Courier">Cozy 1984 Retro AI Companion</text>
  <text x="26" y="164" font-size="12" fill="#1da84c" font-family="Courier">ChatGPT · Claude · DeepSeek · Gemini</text>
  <text x="26" y="190" font-size="12" fill="#1da84c" font-family="Courier">OpenAI + Anthropic · Lo-Fi Ambient</text>
  <text x="26" y="216" font-size="12" fill="#1da84c" font-family="Courier">Note Pad · Floppy · InnerLife</text>
  <g transform="translate(306, 98)">
    <rect x="3" y="3" width="104" height="106" rx="10" fill="#39ff7a" fill-opacity="0.35"/>
    <rect x="0" y="0" width="104" height="106" rx="10" fill="#eae3cf" stroke="#39ff7a" stroke-width="2.5"/>
    <rect x="12" y="12" width="80" height="58" rx="4" fill="#07160b" stroke="#2b261d" stroke-width="2"/>
    <text x="52" y="42" text-anchor="middle" font-size="18" font-weight="700" fill="#39ff7a" font-family="Courier">^_^</text>
    <text x="52" y="61" text-anchor="middle" font-size="11" font-weight="700" fill="#39ff7a" font-family="Courier">COFFEE</text>
    <rect x="52" y="84" width="38" height="5" rx="2" fill="#2b261d"/>
    <rect x="14" y="83" width="14" height="7" fill="#59b848"/>
  </g>
</svg>`
}

const assets = [
  {
    name: 'screenshot-1-classic-1280x800.png',
    svg: renderScreenshotSvg({
      bg: '#f4f4ec',
      fg: '#111111',
      surface: '#ffffff',
      muted: '#555550',
      chassis1: '#eae3cf',
      chassis2: '#cfc5ab',
      badgeTitle: 'CLASSIC 1-BIT MODE',
      headline: 'Cozy 1984 Retro Desktop',
      subline: 'Floating Shadow DOM companion for AI chats & web pages',
      bullets: [
        'Dual-protocol Chat (OpenAI + Anthropic)',
        'Read Page, Selection & Right-Click Menu',
        'Control Panel for Language, CRT & API',
        'Cross-site Sync via chrome.storage.local',
      ],
      windowTitle: 'Chat · Sidecar',
      windowBodyLines: [
        '[Read Page] [Select] [Translate] [Cfg]',
        '--------------------------------------',
        'READY - claude-sonnet-4-5 (Anthropic)',
        '',
        '> /tldr',
        '1. Clean MV3 architecture, zero tracking.',
        '2. Streams SSE via background worker.',
        '3. Works on ChatGPT, Claude & DeepSeek.',
        '',
        '[Copy] [Fill Input] [Save Note]',
      ],
      modeTag: 'Classic',
      miniLabel: 'COFFEE',
    }),
  },
  {
    name: 'screenshot-2-crt-green-1280x800.png',
    svg: renderScreenshotSvg({
      bg: '#07160b',
      fg: '#39ff7a',
      surface: '#0b2212',
      muted: '#1da84c',
      chassis1: '#eae3cf',
      chassis2: '#cfc5ab',
      badgeTitle: 'CRT GREEN PHOSPHOR',
      headline: 'InnerLife & Lo-Fi Chill',
      subline: 'Unhurried companion with zero-dependency Web Audio rain',
      bullets: [
        'Cozy Buddy (chill) + Sharp / Calm / Geek',
        'DeepSeek, OpenAI, Anthropic & Gemini',
        'Pure Web Audio Rain / Tape / CRT Hum',
        'Background Tab Done Badge [OK]',
      ],
      windowTitle: 'Control Panel',
      windowBodyLines: [
        '[Look & Chill] [Model & API] [InnerLife]',
        '----------------------------------------',
        'Language : [ZH] [English]',
        'CRT Mode : [Classic] [*Green*] [Amber]',
        'Ambient  : [Off] [*Rain*] [Tape] [CRT]',
        '',
        'InnerLife Persona : Cozy Buddy (Chill)',
        'API Protocol      : Anthropic (/messages)',
        'Sync Status       : Cross-site active',
      ],
      modeTag: 'CRT Green',
      miniLabel: 'ZZZ…',
    }),
  },
  {
    name: 'screenshot-3-crt-amber-1280x800.png',
    svg: renderScreenshotSvg({
      bg: '#180f04',
      fg: '#ffb238',
      surface: '#241707',
      muted: '#b87a1c',
      chassis1: '#eae3cf',
      chassis2: '#cfc5ab',
      badgeTitle: 'CRT AMBER WARMTH',
      headline: 'Floppy Export & 9 Tools',
      subline: 'Clip chats or webpages into 2x Retina retro cards',
      bullets: [
        'Floppy Disk: Redacted Markdown + 2x PNG',
        'Note Pad: Roaming scratchpad across tabs',
        'Alarm Clock: Pomodoro + 60s Breathe Mode',
        'Terminal, PixelPaint & Minesweeper',
      ],
      windowTitle: 'Floppy · Export',
      windowBodyLines: [
        'Session: Current Page Clip (2 msgs)',
        '[x] Mask local paths & API keys',
        '--------------------------------------',
        '[Copy Markdown] [Save .md]',
        '[Render Retro Card] [Save PNG]',
        '',
        'Alarm Clock : INHALE 4s (Breathe 60s)',
        'Note Pad    : Synced across all tabs',
      ],
      modeTag: 'CRT Amber',
      miniLabel: 'IDLE',
    }),
  },
  {
    name: 'promo-small-440x280.png',
    svg: renderPromoSvg(),
  },
]

for (const item of assets) {
  const svgPath = `${outDir}/${item.name}.svg`
  const pngPath = `${outDir}/${item.name}`
  await writeFile(svgPath, item.svg, 'utf8')
  execFileSync('magick', ['-font', '/System/Library/Fonts/Supplemental/Courier New.ttf', svgPath, '-alpha', 'off', `PNG24:${pngPath}`], { stdio: 'inherit' })
  await rm(svgPath, { force: true })
  console.log(`store-assets/${item.name} built`)
}
