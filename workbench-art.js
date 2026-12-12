// All positions refer to the same 1100 x 360 tabletop, including the hit tests.
export const HOOK={x:603,y:149};
export const SEAT={x:244,y:197};
export const LINE_START={x:300,y:196};
export const GUIDES=[
  {x:435,y:179,r:15},{x:594,y:170,r:12},{x:734,y:164,r:10},
  {x:852,y:159,r:8},{x:949,y:155,r:7},{x:1032,y:152,r:6}
];

const finishes=`
  <defs>
    <linearGradient id="wb-silver" x2="0" y2="1">
      <stop stop-color="#2b211a"/><stop offset=".17" stop-color="#a19d8e"/>
      <stop offset=".32" stop-color="#fffdf2"/><stop offset=".52" stop-color="#8c9391"/>
      <stop offset=".8" stop-color="#26211b"/><stop offset="1" stop-color="#bfa581"/>
    </linearGradient>
    <linearGradient id="wb-brass" x2="0" y2="1">
      <stop stop-color="#74400d"/><stop offset=".28" stop-color="#ffedba"/>
      <stop offset=".55" stop-color="#c99249"/><stop offset=".85" stop-color="#60350d"/><stop offset="1" stop-color="#e2b46d"/>
    </linearGradient>
    <linearGradient id="wb-blank" x2="0" y2="1">
      <stop stop-color="#131910"/><stop offset=".25" stop-color="#68837b"/>
      <stop offset=".39" stop-color="#214c42"/><stop offset=".75" stop-color="#071b18"/><stop offset="1" stop-color="#020908"/>
    </linearGradient>
    <linearGradient id="wb-cork" x2="0" y2="1">
      <stop stop-color="#9c693d"/><stop offset=".24" stop-color="#f8d497"/>
      <stop offset=".53" stop-color="#ca9258"/><stop offset=".84" stop-color="#855027"/><stop offset="1" stop-color="#482e19"/>
    </linearGradient>
    <pattern id="wb-grain" patternUnits="userSpaceOnUse" width="26" height="37">
      <path stroke="#402608" opacity=".5" d="M0 0v37M5 7h4m4 20h7m-12-8h3m11-6h2M3 31h3"/>
      <path stroke="#ffebc1" opacity=".55" d="M1 0v37m5-29h3m5 20h7"/>
    </pattern>
    <pattern id="wb-wire" patternUnits="userSpaceOnUse" width="4" height="40">
      <path stroke="#000" opacity=".54" d="M1 0v40"/>
    </pattern>
  </defs>`;

function hook(){
  const curve='M493 84 V224 C493 314 607 310 607 220 L606 183';
  return `
    <path d="M-1600 12 H-60 C180 130 284 -35 472 47 Q490 55 493 64" fill="none" stroke="#f9f5d3" stroke-opacity=".69" stroke-width="2"/>
    <g class="wb-tool" fill="none">
      <circle cx="493" cy="68" r="17" stroke="url(#wb-silver)" stroke-width="10"/>
      <circle cx="492" cy="67" r="17" stroke="#fffbe2" stroke-width="1.6"/>
      <path d="${curve}" stroke="#161311" stroke-width="17"/>
      <path d="${curve}" stroke="url(#wb-silver)" stroke-width="14"/>
      <path d="${curve}" transform="translate(-3 -3)" stroke="#faf4d9" stroke-width="3"/>
      <path d="${curve}" transform="translate(3 2)" stroke="#241e16" stroke-opacity=".7" stroke-width="4"/>
      <path d="M599 186 L603 149 L616 213 L608 203 L599 219Z" fill="url(#wb-silver)" stroke="#312616"/>
      <path d="M599 211 L603 149 L606 204Z" fill="#fffbe4"/>
      <path d="M602 185 L581 203 L600 196Z" fill="#bda77e"/>
      <rect x="472" y="75" width="42" height="22" rx="5" fill="url(#wb-brass)" transform="rotate(90 493 86)"/>
      <path stroke="#371e10" stroke-width="2" d="M482 78h22m-22 6h22m-22 6h22m-22 6h22m-22 6h22"/>
    </g>`;
}

function rod(){
  const grip='M62 119 Q79 118 105 123 L174 124 Q190 126 190 137 Q190 149 174 151 L105 152 Q79 157 62 156 Q51 137 62 119Z';
  return `<g class="wb-tool">
    <path d="M130 125 L1035 135 V139 L130 149Z" fill="url(#wb-blank)" stroke="#100e0b" stroke-width="1.5"/>
    <path d="M310 130 L1032 136" stroke="#c0cabc" stroke-width="1.5" opacity=".7"/>
    <path d="${grip}" fill="url(#wb-cork)"/><path d="${grip}" fill="url(#wb-grain)"/>
    <rect x="48" y="117" width="20" height="41" rx="8" fill="url(#wb-blank)"/>
    <rect x="65" y="118" width="5" height="39" fill="url(#wb-brass)"/>
    <rect x="174" y="121" width="126" height="33" rx="8" fill="url(#wb-silver)"/>
    <rect x="182" y="120" width="37" height="35" rx="4" fill="url(#wb-blank)"/>
    <rect x="183" y="121" width="34" height="33" fill="url(#wb-wire)"/>
    <rect x="220" y="125" width="50" height="25" fill="url(#wb-blank)"/>
    <rect x="272" y="119" width="69" height="36" rx="11" fill="url(#wb-cork)"/>
    <rect x="272" y="119" width="69" height="36" rx="11" fill="url(#wb-grain)"/>
    ${[177,215,268,333].map(x=>`<rect x="${x}" y="120" width="5" height="35" rx="2" fill="url(#wb-brass)"/>`).join('')}
    ${GUIDES.map(({x,y,r},i)=>`<g>
      <path d="M${x-24} 138 L${x-2} ${y-r} L${x+6} 138" fill="none" stroke="#171610" stroke-width="5"/>
      <path d="M${x-24} 137 L${x-2} ${y-r} L${x+6} 137" fill="none" stroke="#e8c88c" stroke-width="1.6"/>
      <rect x="${x-37}" y="${126+i}" width="23" height="${22-i*2}" rx="3" fill="url(#wb-blank)"/>
      <rect x="${x-37}" y="${126+i}" width="23" height="${22-i*2}" fill="url(#wb-wire)"/>
      <rect x="${x-20}" y="${126+i}" width="4" height="${22-i*2}" fill="url(#wb-brass)"/>
      <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="url(#wb-silver)" stroke-width="5"/>
      <circle cx="${x}" cy="${y}" r="${r-2}" fill="none" stroke="#24231b" stroke-width="2"/>
    </g>`).join('')}
  </g>`;
}

export function drawTool(mode){
  return `<svg class="wb-art" viewBox="0 0 1100 360" aria-hidden="true">
    ${finishes}${mode==='lure'?hook():rod()}
    <path class="wb-thread" fill="none" stroke="#ffefc9" stroke-width="2.4"/>
  </svg>`;
}
