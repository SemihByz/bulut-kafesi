/**
 * Bulut Kafesi — El Yapımı 2.5D İzometrik / Oblik SVG Ada & Yapı İllüstrasyonları
 * Tüm adalarda üst yüzey ve alt kaya çıkıntısı birebir eşleşen kesintisiz 2.5D geometriyle çizilir.
 */

export const ART = {
  /**
   * Level 1 Left: 2.5D Sunlit Cloud Cafe Cliff Terrace (Client / Phone)
   * Seamless diamond top (24,108 -> 105,76 -> 186,108 -> 105,140) + grass lip + faceted rock underside
   */
  cafeIsland: `
    <svg viewBox="0 0 210 190" class="art-svg island-svg" aria-hidden="true">
      <defs>
        <linearGradient id="cRockL" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#c68960"/>
          <stop offset="100%" stop-color="#7c4e3e"/>
        </linearGradient>
        <linearGradient id="cRockR" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#9e664d"/>
          <stop offset="100%" stop-color="#56342e"/>
        </linearGradient>
        <linearGradient id="cGrass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#b9e67e"/>
          <stop offset="55%" stop-color="#7cc766"/>
          <stop offset="100%" stop-color="#549d54"/>
        </linearGradient>
        <linearGradient id="cWall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff8ec"/>
          <stop offset="100%" stop-color="#edd8bf"/>
        </linearGradient>
      </defs>
      <!-- Soft floating shadow -->
      <ellipse cx="105" cy="177" rx="54" ry="9" fill="rgba(26,42,68,0.16)"/>
      <!-- 2.5D Faceted Cliff Underside (exact flush seam with top rim!) -->
      <polygon points="28,110 105,142 105,176 54,154" fill="url(#cRockL)"/>
      <polygon points="105,142 182,110 156,154 105,176" fill="url(#cRockR)"/>
      <!-- Extra rock bevel facets for sculpted 2.5D richness -->
      <polygon points="62,124 105,142 105,176 80,162" fill="rgba(255,228,196,0.16)"/>
      <polygon points="105,142 146,125 130,162 105,176" fill="rgba(28,14,10,0.14)"/>
      <!-- Overhanging grass rim edge (gives lush 3D thickness!) -->
      <polygon points="24,108 105,140 105,148 28,116" fill="#63ad56"/>
      <polygon points="105,140 186,108 182,116 105,148" fill="#468746"/>
      <!-- Hanging moss vines -->
      <path d="M52,126 Q49,140 53,149 M158,125 Q161,137 157,146" stroke="#5da852" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <!-- 2.5D Isometric Meadow Top Surface (exact diamond) -->
      <polygon points="24,108 105,76 186,108 105,140" fill="url(#cGrass)"/>
      <polygon points="38,108 105,82 172,108 105,134" fill="#cef096" opacity="0.38"/>
      <!-- Cobblestone terrace -->
      <ellipse cx="105" cy="108" rx="46" ry="17" fill="#ebdac2" opacity="0.92"/>
      <!-- 2.5D Cafe Cottage -->
      <polygon points="68,70 106,84 106,116 68,102" fill="url(#cWall)"/>
      <polygon points="106,84 142,70 142,102 106,116" fill="#dec3a6"/>
      <!-- Arched doorway + warm glowing window -->
      <path d="M80,106 L80,89 Q87,84 94,90 L94,111 Z" fill="#5e3d31"/>
      <rect x="115" y="86" width="16" height="14" rx="4" fill="#ffda85" transform="skewY(-18) translate(0,38)"/>
      <rect x="115" y="86" width="16" height="14" rx="4" fill="none" stroke="#8a5a44" stroke-width="1.6" transform="skewY(-18) translate(0,38)"/>
      <!-- Striped Coral-Cream Awning -->
      <polygon points="61,70 106,87 149,69 105,52" fill="#ff6b4a"/>
      <polygon points="73,65 118,82 128,78 83,61" fill="#fff5e6"/>
      <polygon points="94,57 139,74 146,71 101,54" fill="#fff5e6"/>
      <path d="M61,70 Q68,77 75,75 Q82,82 90,80 Q98,88 106,87 Q114,87 122,80 Q130,81 137,74 Q144,75 149,69" fill="none" stroke="#d9482b" stroke-width="3.5" stroke-linecap="round"/>
      <!-- Rooftop cup emblem & rising steam -->
      <path d="M97,51 L113,51 L111,60 Q105,63 99,60 Z" fill="#fffdf8" stroke="#c85334" stroke-width="1.6"/>
      <path class="svg-steam s1" d="M101,47 Q98,40 102,34" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" fill="none" opacity="0.85"/>
      <path class="svg-steam s2" d="M108,46 Q112,39 108,31" stroke="#ffffff" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.72"/>
      <!-- Fluttering café pennant flag -->
      <line x1="154" y1="96" x2="154" y2="64" stroke="#7c5244" stroke-width="2.2" stroke-linecap="round"/>
      <path class="svg-flag" d="M154,65 Q166,62 174,68 Q165,73 154,73 Z" fill="#ffb84d"/>
    </svg>
  `,

  /**
   * Level 1 Right: 2.5D Server Kitchen Spire with Rotating Windmill (REST API)
   * Seamless matching diamond top + stone lip + faceted slate cliff underside
   */
  serverIsland: `
    <svg viewBox="0 0 210 190" class="art-svg island-svg" aria-hidden="true">
      <defs>
        <linearGradient id="sRockL" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8b9db9"/>
          <stop offset="100%" stop-color="#485778"/>
        </linearGradient>
        <linearGradient id="sRockR" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#687a9c"/>
          <stop offset="100%" stop-color="#333f5c"/>
        </linearGradient>
        <linearGradient id="sGrass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#a2df85"/>
          <stop offset="100%" stop-color="#5ca964"/>
        </linearGradient>
        <linearGradient id="sDome" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#5cc8b2"/>
          <stop offset="100%" stop-color="#2a8c82"/>
        </linearGradient>
      </defs>
      <ellipse cx="105" cy="177" rx="54" ry="9" fill="rgba(26,42,68,0.16)"/>
      <!-- 2.5D Faceted Slate Cliff (flush seam!) -->
      <polygon points="28,110 105,142 105,176 54,154" fill="url(#sRockL)"/>
      <polygon points="105,142 182,110 156,154 105,176" fill="url(#sRockR)"/>
      <polygon points="62,124 105,142 105,176 80,162" fill="rgba(220,238,255,0.14)"/>
      <polygon points="105,142 146,125 130,162 105,176" fill="rgba(16,24,44,0.18)"/>
      <!-- Thick green/stone rim lip -->
      <polygon points="24,108 105,140 105,148 28,116" fill="#5da660"/>
      <polygon points="105,140 186,108 182,116 105,148" fill="#42804e"/>
      <!-- Seamless Isometric Top Surface -->
      <polygon points="24,108 105,76 186,108 105,140" fill="url(#sGrass)"/>
      <ellipse cx="105" cy="108" rx="48" ry="18" fill="#dde7f0"/>
      <!-- 2.5D Stone API Tower -->
      <polygon points="75,60 105,73 105,116 75,103" fill="#f5f8fc"/>
      <polygon points="105,73 135,60 135,103 105,116" fill="#cbd8e8"/>
      <!-- Server signal slits -->
      <rect x="83" y="78" width="14" height="4" rx="2" fill="#34d399" transform="skewY(22) translate(0,-36)"/>
      <rect x="83" y="88" width="14" height="4" rx="2" fill="#60a5fa" transform="skewY(22) translate(0,-36)"/>
      <rect x="83" y="98" width="14" height="4" rx="2" fill="#fbbf24" transform="skewY(22) translate(0,-36)"/>
      <!-- Copper Verdigris Dome -->
      <path d="M72,62 Q105,28 138,62 Q105,76 72,62 Z" fill="url(#sDome)"/>
      <!-- Spinning 2.5D Wind-Vane / Mill Sails -->
      <g class="svg-spin" style="transform-origin: 142px 58px;">
        <line x1="142" y1="34" x2="142" y2="82" stroke="#fff4e0" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="118" y1="58" x2="166" y2="58" stroke="#fff4e0" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="144" y="36" width="7" height="16" rx="2" fill="#ffdf9e" opacity="0.9"/>
        <rect x="133" y="64" width="7" height="16" rx="2" fill="#ffdf9e" opacity="0.9"/>
        <rect x="120" y="50" width="16" height="7" rx="2" fill="#ffdf9e" opacity="0.9"/>
        <rect x="148" y="59" width="16" height="7" rx="2" fill="#ffdf9e" opacity="0.9"/>
        <circle cx="142" cy="58" r="4.5" fill="#d96244"/>
      </g>
      <!-- Status Beacon Orb -->
      <circle class="server-beacon" cx="105" cy="34" r="7" fill="#6ef2c4"/>
      <circle cx="105" cy="34" r="13" fill="#6ef2c4" opacity="0.26"/>
    </svg>
  `,

  /**
   * NEW Level 2 (1.400m): Request Balloon & Response Tower (2.5D Breeze Valley Gates)
   */
  requestGate: `
    <svg viewBox="0 0 150 140" class="art-svg" aria-hidden="true">
      <ellipse cx="75" cy="128" rx="38" ry="7" fill="rgba(20,42,76,0.16)"/>
      <polygon points="22,86 75,110 75,130 38,114" fill="#3b74c4"/>
      <polygon points="75,110 128,86 112,114 75,130" fill="#254c8a"/>
      <polygon points="18,84 75,60 132,84 75,108" fill="#82c2ff"/>
      <polygon points="30,84 75,66 120,84 75,102" fill="#d8eeff" opacity="0.7"/>
      <!-- Outbound Launch Arch -->
      <path d="M52,82 L52,50 Q75,30 98,50 L98,82" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <path d="M52,82 L52,50 Q75,30 98,50 L98,82" fill="none" stroke="#3b82f6" stroke-width="3" stroke-linecap="round"/>
      <text x="75" y="68" text-anchor="middle" font-size="22">📤</text>
    </svg>
  `,

  responseGate: `
    <svg viewBox="0 0 150 140" class="art-svg" aria-hidden="true">
      <ellipse cx="75" cy="128" rx="38" ry="7" fill="rgba(20,42,76,0.16)"/>
      <polygon points="22,86 75,110 75,130 38,114" fill="#2e9975"/>
      <polygon points="75,110 128,86 112,114 75,130" fill="#1c6852"/>
      <polygon points="18,84 75,60 132,84 75,108" fill="#7cebc3"/>
      <polygon points="30,84 75,66 120,84 75,102" fill="#dcfff1" opacity="0.7"/>
      <!-- Inbound Receiver Arch -->
      <path d="M52,82 L52,50 Q75,30 98,50 L98,82" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <path d="M52,82 L52,50 Q75,30 98,50 L98,82" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
      <text x="75" y="68" text-anchor="middle" font-size="22">📥</text>
    </svg>
  `,

  /**
   * Level 3 (3.400m): 2.5D Sealed Timber & Brass JSON Cargo Crate
   */
  jsonCrate: `
    <svg viewBox="0 0 200 180" class="art-svg crate-svg" aria-hidden="true">
      <defs>
        <linearGradient id="crTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f7d294"/>
          <stop offset="100%" stop-color="#dfa75c"/>
        </linearGradient>
        <linearGradient id="crLeft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d89b52"/>
          <stop offset="100%" stop-color="#a56c32"/>
        </linearGradient>
        <linearGradient id="crRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#b87b3c"/>
          <stop offset="100%" stop-color="#7c4d24"/>
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="158" rx="58" ry="12" fill="rgba(42,24,14,0.2)"/>
      <polygon points="100,32 162,62 100,92 38,62" fill="url(#crTop)" stroke="#8c5828" stroke-width="2"/>
      <polygon points="38,62 100,92 100,150 38,120" fill="url(#crLeft)" stroke="#7a4a20" stroke-width="2"/>
      <polygon points="100,92 162,62 162,120 100,150" fill="url(#crRight)" stroke="#633a18" stroke-width="2"/>
      <line x1="69" y1="47" x2="131" y2="77" stroke="#b57a3a" stroke-width="1.8" opacity="0.6"/>
      <line x1="38" y1="91" x2="100" y2="121" stroke="#855122" stroke-width="1.8" opacity="0.55"/>
      <line x1="100" y1="121" x2="162" y2="91" stroke="#5e3614" stroke-width="1.8" opacity="0.55"/>
      <rect x="86" y="84" width="28" height="28" rx="7" fill="#ffd470" stroke="#99641b" stroke-width="2.2"/>
      <circle cx="100" cy="96" r="4.2" fill="#4f3112"/>
      <path d="M98,99 L102,99 L103,106 L97,106 Z" fill="#4f3112"/>
      <text x="58" y="114" fill="#fff5de" font-family="JetBrains Mono, monospace" font-weight="800" font-size="22" opacity="0.9" transform="skewY(25) translate(0,-30)">{ }</text>
    </svg>
  `,

  /**
   * Level 3 Reward: 2.5D Steaming Sky-Latte Cup
   */
  latteCup: `
    <svg viewBox="0 0 180 170" class="art-svg cup-svg" aria-hidden="true">
      <defs>
        <linearGradient id="cupBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="65%" stop-color="#f7ebe0"/>
          <stop offset="100%" stop-color="#dec7b4"/>
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="144" rx="54" ry="14" fill="rgba(45,25,18,0.18)"/>
      <ellipse cx="90" cy="136" rx="54" ry="15" fill="#e6d3c2"/>
      <ellipse cx="90" cy="132" rx="50" ry="13" fill="#fff9f2"/>
      <path d="M126,80 C150,80 150,114 123,115" fill="none" stroke="#f0dfd0" stroke-width="10" stroke-linecap="round"/>
      <path d="M126,80 C150,80 150,114 123,115" fill="none" stroke="#fffbf5" stroke-width="5" stroke-linecap="round"/>
      <path d="M48,70 L132,70 L124,124 Q120,137 90,137 Q60,137 56,124 Z" fill="url(#cupBody)"/>
      <ellipse cx="90" cy="70" rx="42" ry="13" fill="#fffdf9"/>
      <ellipse cx="90" cy="71" rx="36" ry="10" fill="#a8673e"/>
      <path d="M90,76 C82,72 80,66 86,65 C89,65 90,68 90,68 C90,68 91,65 94,65 C100,66 98,72 90,76 Z" fill="#fff6ea"/>
      <path class="svg-steam s1" d="M76,56 Q70,42 78,28" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" fill="none" opacity="0.88"/>
      <path class="svg-steam s2" d="M92,53 Q98,38 90,22" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" fill="none" opacity="0.92"/>
      <path class="svg-steam s3" d="M107,56 Q113,44 105,30" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" fill="none" opacity="0.78"/>
    </svg>
  `,

  /**
   * Level 4 Left: 2.5D Warm Future Lantern Pavilion (seamless flush diamond geometry!)
   */
  futurePavilion: `
    <svg viewBox="0 0 180 155" class="art-svg" aria-hidden="true">
      <ellipse cx="90" cy="144" rx="46" ry="8" fill="rgba(16,12,42,0.28)"/>
      <polygon points="30,96 90,122 90,146 48,128" fill="#a25f72"/>
      <polygon points="90,122 150,96 132,128 90,146" fill="#6b3d58"/>
      <polygon points="26,94 90,120 90,126 30,100" fill="#d98777"/>
      <polygon points="90,120 154,94 150,100 90,126" fill="#b36567"/>
      <polygon points="26,94 90,68 154,94 90,120" fill="#f7b296"/>
      <ellipse cx="90" cy="94" rx="38" ry="13" fill="#ffebd6"/>
      <g class="future-balloon">
        <ellipse cx="90" cy="48" rx="22" ry="25" fill="#ff845c"/>
        <ellipse cx="86" cy="46" rx="11" ry="23" fill="#ffb88c" opacity="0.55"/>
        <path d="M78,70 L84,82 M102,70 L96,82" stroke="#ffd8b5" stroke-width="1.6"/>
        <rect x="82" y="81" width="16" height="10" rx="3" fill="#7c4738"/>
      </g>
    </svg>
  `,

  /**
   * Level 4 Right: 2.5D Luminous Stream Observatory Pavilion (seamless flush diamond geometry!)
   */
  streamPavilion: `
    <svg viewBox="0 0 180 155" class="art-svg" aria-hidden="true">
      <ellipse cx="90" cy="144" rx="46" ry="8" fill="rgba(12,24,48,0.28)"/>
      <polygon points="30,96 90,122 90,146 48,128" fill="#3a7f90"/>
      <polygon points="90,122 150,96 132,128 90,146" fill="#214f64"/>
      <polygon points="26,94 90,120 90,126 30,100" fill="#4bc4b0"/>
      <polygon points="90,120 154,94 150,100 90,126" fill="#329992"/>
      <polygon points="26,94 90,68 154,94 90,120" fill="#78e8d3"/>
      <ellipse cx="90" cy="94" rx="38" ry="13" fill="#c7fff3"/>
      <path class="stream-wave-svg" d="M56,78 Q74,56 90,68 Q106,80 124,58" fill="none" stroke="#a6fff0" stroke-width="4.5" stroke-linecap="round"/>
      <path class="stream-wave-svg s2" d="M62,62 Q80,40 96,52 Q112,64 128,42" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.82"/>
      <circle cx="90" cy="52" r="8" fill="#6ef2d6"/>
      <circle cx="90" cy="52" r="15" fill="#6ef2d6" opacity="0.24"/>
    </svg>
  `,

  /**
   * Level 6 (17.500m): 2.5D Stratosphere Storm Bridge & Crystal Core (seamless flush geometry!)
   */
  stormFortress: `
    <svg viewBox="0 0 240 154" class="art-svg" aria-hidden="true">
      <defs>
        <linearGradient id="stTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#8eb0d8"/>
          <stop offset="100%" stop-color="#50709c"/>
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="144" rx="74" ry="10" fill="rgba(8,14,34,0.34)"/>
      <polygon points="22,94 120,126 120,150 44,122" fill="#3a4e76"/>
      <polygon points="120,126 218,94 196,122 120,150" fill="#243354"/>
      <polygon points="18,90 120,124 120,130 22,96" fill="#6c8bb8"/>
      <polygon points="120,124 222,90 218,96 120,130" fill="#47628c"/>
      <polygon points="18,90 120,56 222,90 120,124" fill="url(#stTop)"/>
      <polygon points="36,90 120,63 204,90 120,116" fill="#b4d2f2" opacity="0.42"/>
      <polygon points="54,82 68,76 68,46 54,52" fill="#cfe4fa"/>
      <polygon points="172,76 186,82 186,52 172,46" fill="#9fbce0"/>
      <g class="storm-crystal">
        <polygon points="120,18 138,46 120,74 102,46" fill="#80f0e0" opacity="0.92"/>
        <polygon points="120,18 138,46 120,52" fill="#ffffff" opacity="0.65"/>
      </g>
    </svg>
  `,

  /**
   * Level 7 (28.000m): 2.5D Stratosphere Stepping-Stone Pedestal (flush geometry!)
   */
  pedestalIsland: (num, accent = '#78f5d4') => `
    <svg viewBox="0 0 116 106" class="art-svg pedestal-svg" aria-hidden="true">
      <ellipse cx="58" cy="96" rx="30" ry="6" fill="rgba(4,10,30,0.34)"/>
      <polygon points="14,56 58,76 58,96 26,80" fill="#334c82"/>
      <polygon points="58,76 102,56 90,80 58,96" fill="#1e315c"/>
      <polygon points="12,54 58,74 58,79 14,59" fill="#5271ab"/>
      <polygon points="58,74 104,54 102,59 58,79" fill="#365087"/>
      <polygon points="12,54 58,34 104,54 58,74" fill="#6889c4"/>
      <polygon points="22,54 58,39 94,54 58,69" fill="${accent}" opacity="0.32"/>
      <circle cx="58" cy="54" r="13" fill="rgba(8,18,46,0.48)" stroke="${accent}" stroke-width="1.8"/>
      <text x="58" y="59" text-anchor="middle" fill="#ffffff" font-family="Space Grotesk, sans-serif" font-weight="800" font-size="13">${num}</text>
    </svg>
  `,
};
