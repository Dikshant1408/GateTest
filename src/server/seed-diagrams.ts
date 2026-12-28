function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
}

export const DFA_EVEN_A_SVG = svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 150" width="460" height="150">
  <rect width="460" height="150" fill="#FFFFFF" stroke="#E2E8F0" rx="6"/>
  <defs>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1E293B"/>
    </marker>
  </defs>
  <line x1="35" y1="82" x2="108" y2="82" stroke="#1E293B" stroke-width="1.6" marker-end="url(#arr)"/>
  <circle cx="140" cy="82" r="28" fill="#F8FAFC" stroke="#1A4F8B" stroke-width="2"/>
  <circle cx="140" cy="82" r="22" fill="none" stroke="#1A4F8B" stroke-width="1.4"/>
  <text x="140" y="87" text-anchor="middle" font-family="monospace" font-size="14" font-weight="600" fill="#0F172A">q0</text>
  <circle cx="320" cy="82" r="28" fill="#F8FAFC" stroke="#1E293B" stroke-width="2"/>
  <text x="320" y="87" text-anchor="middle" font-family="monospace" font-size="14" font-weight="600" fill="#0F172A">q1</text>
  <path d="M 128 56 C 110 18, 170 18, 152 56" fill="none" stroke="#1E293B" stroke-width="1.6" marker-end="url(#arr)"/>
  <text x="140" y="22" text-anchor="middle" font-family="monospace" font-size="13" fill="#0F172A">b</text>
  <path d="M 308 56 C 290 18, 350 18, 332 56" fill="none" stroke="#1E293B" stroke-width="1.6" marker-end="url(#arr)"/>
  <text x="320" y="22" text-anchor="middle" font-family="monospace" font-size="13" fill="#0F172A">b</text>
  <path d="M 167 72 Q 230 42 293 72" fill="none" stroke="#1E293B" stroke-width="1.6" marker-end="url(#arr)"/>
  <text x="230" y="49" text-anchor="middle" font-family="monospace" font-size="13" fill="#0F172A">a</text>
  <path d="M 293 94 Q 230 124 167 94" fill="none" stroke="#1E293B" stroke-width="1.6" marker-end="url(#arr)"/>
  <text x="230" y="128" text-anchor="middle" font-family="monospace" font-size="13" fill="#0F172A">a</text>
</svg>`);

export const WEIGHTED_GRAPH_MST_SVG = svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 190" width="460" height="190">
  <rect width="460" height="190" fill="#FFFFFF" stroke="#E2E8F0" rx="6"/>
  <g stroke="#334155" stroke-width="2">
    <line x1="80" y1="95" x2="180" y2="40"/>
    <line x1="80" y1="95" x2="180" y2="150"/>
    <line x1="180" y1="40" x2="180" y2="150"/>
    <line x1="180" y1="40" x2="310" y2="40"/>
    <line x1="180" y1="150" x2="310" y2="150"/>
    <line x1="180" y1="40" x2="310" y2="150"/>
    <line x1="310" y1="40" x2="310" y2="150"/>
    <line x1="310" y1="40" x2="390" y2="95"/>
    <line x1="310" y1="150" x2="390" y2="95"/>
  </g>
  <g font-family="monospace" font-size="12" font-weight="600" fill="#1A4F8B">
    <rect x="115" y="51" width="18" height="16" fill="#FFFFFF"/><text x="124" y="63" text-anchor="middle">4</text>
    <rect x="115" y="122" width="18" height="16" fill="#FFFFFF"/><text x="124" y="134" text-anchor="middle">8</text>
    <rect x="160" y="88" width="18" height="16" fill="#FFFFFF"/><text x="169" y="100" text-anchor="middle">2</text>
    <rect x="236" y="23" width="18" height="16" fill="#FFFFFF"/><text x="245" y="35" text-anchor="middle">6</text>
    <rect x="236" y="152" width="18" height="16" fill="#FFFFFF"/><text x="245" y="164" text-anchor="middle">3</text>
    <rect x="236" y="86" width="18" height="16" fill="#FFFFFF"/><text x="245" y="98" text-anchor="middle">5</text>
    <rect x="315" y="88" width="18" height="16" fill="#FFFFFF"/><text x="324" y="100" text-anchor="middle">1</text>
    <rect x="345" y="51" width="18" height="16" fill="#FFFFFF"/><text x="354" y="63" text-anchor="middle">7</text>
    <rect x="345" y="122" width="18" height="16" fill="#FFFFFF"/><text x="354" y="134" text-anchor="middle">9</text>
  </g>
  <g font-family="monospace" font-size="13" font-weight="700" fill="#0F172A">
    <circle cx="80" cy="95" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="80" y="100" text-anchor="middle">A</text>
    <circle cx="180" cy="40" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="180" y="45" text-anchor="middle">B</text>
    <circle cx="180" cy="150" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="180" y="155" text-anchor="middle">C</text>
    <circle cx="310" cy="40" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="310" y="45" text-anchor="middle">D</text>
    <circle cx="310" cy="150" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="310" y="155" text-anchor="middle">E</text>
    <circle cx="390" cy="95" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="390" y="100" text-anchor="middle">F</text>
  </g>
</svg>`);

export const PIPELINE_DIAGRAM_SVG = svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 110" width="520" height="110">
  <rect width="520" height="110" fill="#FFFFFF" stroke="#E2E8F0" rx="6"/>
  <defs>
    <marker id="pArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1A4F8B"/>
    </marker>
  </defs>
  <g font-family="sans-serif" text-anchor="middle">
    <rect x="20" y="25" width="76" height="58" rx="4" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="1.5"/>
    <text x="58" y="48" font-size="12" font-weight="700" fill="#0F172A">IF</text>
    <text x="58" y="68" font-family="monospace" font-size="11" fill="#334155">1.2 ns</text>
    <line x1="96" y1="54" x2="118" y2="54" stroke="#1A4F8B" stroke-width="1.6" marker-end="url(#pArr)"/>
    <rect x="120" y="25" width="76" height="58" rx="4" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="1.5"/>
    <text x="158" y="48" font-size="12" font-weight="700" fill="#0F172A">ID</text>
    <text x="158" y="68" font-family="monospace" font-size="11" fill="#334155">0.9 ns</text>
    <line x1="196" y1="54" x2="218" y2="54" stroke="#1A4F8B" stroke-width="1.6" marker-end="url(#pArr)"/>
    <rect x="220" y="25" width="76" height="58" rx="4" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
    <text x="258" y="48" font-size="12" font-weight="700" fill="#0F172A">EX</text>
    <text x="258" y="68" font-family="monospace" font-size="11" fill="#92400E">1.8 ns</text>
    <line x1="296" y1="54" x2="318" y2="54" stroke="#1A4F8B" stroke-width="1.6" marker-end="url(#pArr)"/>
    <rect x="320" y="25" width="76" height="58" rx="4" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="1.5"/>
    <text x="358" y="48" font-size="12" font-weight="700" fill="#0F172A">MEM</text>
    <text x="358" y="68" font-family="monospace" font-size="11" fill="#334155">1.5 ns</text>
    <line x1="396" y1="54" x2="418" y2="54" stroke="#1A4F8B" stroke-width="1.6" marker-end="url(#pArr)"/>
    <rect x="420" y="25" width="76" height="58" rx="4" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="1.5"/>
    <text x="458" y="48" font-size="12" font-weight="700" fill="#0F172A">WB</text>
    <text x="458" y="68" font-family="monospace" font-size="11" fill="#334155">0.7 ns</text>
  </g>
</svg>`);

export const BST_DIAGRAM_SVG = svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 190" width="420" height="190">
  <rect width="420" height="190" fill="#FFFFFF" stroke="#E2E8F0" rx="6"/>
  <g stroke="#475569" stroke-width="1.8">
    <line x1="210" y1="36" x2="120" y2="92"/>
    <line x1="210" y1="36" x2="300" y2="92"/>
    <line x1="120" y1="92" x2="70" y2="152"/>
    <line x1="120" y1="92" x2="170" y2="152"/>
    <line x1="300" y1="92" x2="250" y2="152"/>
    <line x1="300" y1="92" x2="350" y2="152"/>
  </g>
  <g font-family="monospace" font-size="13" font-weight="700" fill="#0F172A" text-anchor="middle">
    <circle cx="210" cy="36" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="210" y="41">50</text>
    <circle cx="120" cy="92" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="120" y="97">30</text>
    <circle cx="300" cy="92" r="18" fill="#EBF3FA" stroke="#1A4F8B" stroke-width="2"/><text x="300" y="97">70</text>
    <circle cx="70" cy="152" r="18" fill="#F8FAFC" stroke="#334155" stroke-width="1.8"/><text x="70" y="157">20</text>
    <circle cx="170" cy="152" r="18" fill="#F8FAFC" stroke="#334155" stroke-width="1.8"/><text x="170" y="157">40</text>
    <circle cx="250" cy="152" r="18" fill="#F8FAFC" stroke="#334155" stroke-width="1.8"/><text x="250" y="157">60</text>
    <circle cx="350" cy="152" r="18" fill="#F8FAFC" stroke="#334155" stroke-width="1.8"/><text x="350" y="157">80</text>
  </g>
</svg>`);
