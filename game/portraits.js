/**
 * Roster art, drawn as SVG from the same `look` data that builds the 3D model.
 *
 * Two views: a head-and-shoulders portrait for the selection grid, and a full
 * figure for the info panel. Both read their skin and hair straight out of the
 * tone tables in models.js, so a character in the grid, in the panel and on the
 * court is recognisably one person -- which is the whole point of a roster.
 *
 * SVG rather than canvas because these sit in a scrolling grid of 48: the browser
 * scales and repaints them for free, and there is nothing to lose on a resize.
 */

/* Hair, eye and mouth marks are all drawn from these so the set stays coherent. */
const TB_ART_INK = "#20262e";
const TB_ART_LINE = 2.4;

function tbSkinHex(index) {
  return tbHex(TB_SKIN_TONES[index % TB_SKIN_TONES.length]);
}

function tbHairHex(index) {
  return tbHex(TB_HAIR_TONES[index % TB_HAIR_TONES.length]);
}

/** A slightly darker partner to a fill, for hair shadow and kit trim shading. */
function tbShade(hex, amount = .78) {
  const value = parseInt(hex.slice(1), 16);
  const r = Math.round(((value >> 16) & 255) * amount);
  const g = Math.round(((value >> 8) & 255) * amount);
  const b = Math.round((value & 255) * amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/**
 * Hair drawn in two passes: what sits behind the head (long shapes) and what sits
 * in front of it (fringe, volume). The head is drawn between them.
 */
function tbHairBack(style, hair, shade) {
  switch (style) {
    case "flow":
      return `<path d="M18 44 Q14 74 24 84 L76 84 Q86 74 82 44 Z" fill="${shade}" />`;
    case "ponytail":
      return `<path d="M74 40 Q92 46 88 64 Q86 78 76 74 Q84 60 72 50 Z" fill="${shade}" />`;
    case "braids":
      return `<path d="M22 46 Q12 66 18 84 Q26 86 28 70 Z" fill="${shade}" />
              <path d="M78 46 Q88 66 82 84 Q74 86 72 70 Z" fill="${shade}" />
              <circle cx="19" cy="85" r="4" fill="${hair}" />
              <circle cx="81" cy="85" r="4" fill="${hair}" />`;
    case "bun":
      return `<circle cx="50" cy="20" r="11" fill="${shade}" />`;
    case "curls":
      return `<circle cx="24" cy="52" r="10" fill="${shade}" />
              <circle cx="76" cy="52" r="10" fill="${shade}" />`;
    case "afro":
      return `<circle cx="50" cy="46" r="30" fill="${shade}" />`;
    default:
      return "";
  }
}

function tbHairFront(style, hair) {
  switch (style) {
    case "buzz":
      return `<path d="M26 42 Q50 22 74 42 Q74 34 66 28 Q50 20 34 28 Q26 34 26 42 Z" fill="${hair}" />`;
    case "short":
      return `<path d="M25 44 Q28 22 50 21 Q72 22 75 44 Q70 32 50 31 Q34 31 25 44 Z" fill="${hair}" />`;
    case "flow":
      return `<path d="M24 46 Q26 20 50 19 Q74 20 76 46 Q68 30 52 33 Q36 36 24 46 Z" fill="${hair}" />`;
    case "curls":
      return `<circle cx="34" cy="28" r="10" fill="${hair}" />
              <circle cx="50" cy="23" r="11" fill="${hair}" />
              <circle cx="66" cy="28" r="10" fill="${hair}" />`;
    case "bun":
      return `<path d="M26 44 Q28 22 50 22 Q72 22 74 44 Q66 30 50 30 Q34 30 26 44 Z" fill="${hair}" />`;
    case "ponytail":
      return `<path d="M26 44 Q28 21 50 21 Q72 21 74 44 Q64 29 46 31 Q32 33 26 44 Z" fill="${hair}" />`;
    case "braids":
      return `<path d="M26 44 Q28 21 50 21 Q72 21 74 44 Q66 29 50 29 Q34 29 26 44 Z" fill="${hair}" />`;
    case "afro":
      return `<circle cx="50" cy="30" r="24" fill="${hair}" />`;
    default:
      return "";
  }
}

/** Caps, beanies, visors and headbands, drawn over the hair. */
function tbAccessory(accessory, kit, trim) {
  switch (accessory) {
    case "cap":
      return `<path d="M22 40 Q24 16 50 16 Q76 16 78 40 Z" fill="${kit}" />
              <path d="M22 40 Q50 34 78 40 L78 44 Q50 38 22 44 Z" fill="${tbShade(kit)}" />
              <path d="M20 40 Q6 41 8 47 Q26 49 34 43 Z" fill="${tbShade(kit, .68)}" />
              <circle cx="50" cy="17" r="3" fill="${trim}" />`;
    case "beanie":
      return `<path d="M22 42 Q22 15 50 15 Q78 15 78 42 Z" fill="${kit}" />
              <rect x="20" y="40" width="60" height="9" rx="4" fill="${tbShade(kit, .7)}" />`;
    case "visor":
      return `<path d="M24 38 Q50 28 76 38 L76 44 Q50 36 24 44 Z" fill="${kit}" />
              <path d="M22 42 Q4 44 8 51 Q28 52 36 45 Z" fill="${tbShade(kit, .72)}" />`;
    case "headband":
      return `<rect x="23" y="36" width="54" height="8" rx="4" fill="${kit}" />
              <rect x="23" y="36" width="54" height="3" rx="1.5" fill="${trim}" />`;
    default:
      return "";
  }
}

function tbFace(look, expression = "smile") {
  const glasses = look.accessory === "glasses";
  const mouth = expression === "cheer"
    ? `<path d="M42 66 Q50 76 58 66 Q50 70 42 66 Z" fill="${TB_ART_INK}" />`
    : `<path d="M42 66 Q50 73 58 66" fill="none" stroke="${TB_ART_INK}" stroke-width="${TB_ART_LINE}" stroke-linecap="round" />`;
  const eyes = expression === "cheer"
    ? `<path d="M38 54 Q42 50 46 54" fill="none" stroke="${TB_ART_INK}" stroke-width="${TB_ART_LINE}" stroke-linecap="round" />
       <path d="M54 54 Q58 50 62 54" fill="none" stroke="${TB_ART_INK}" stroke-width="${TB_ART_LINE}" stroke-linecap="round" />`
    : `<circle cx="42" cy="54" r="3.1" fill="${TB_ART_INK}" />
       <circle cx="58" cy="54" r="3.1" fill="${TB_ART_INK}" />`;
  return `
    ${eyes}
    <path d="M36 46 Q42 43 47 46" fill="none" stroke="${TB_ART_INK}" stroke-width="1.8" stroke-linecap="round" opacity=".75" />
    <path d="M53 46 Q58 43 64 46" fill="none" stroke="${TB_ART_INK}" stroke-width="1.8" stroke-linecap="round" opacity=".75" />
    <path d="M50 56 Q52 62 48 62" fill="none" stroke="${TB_ART_INK}" stroke-width="1.7" stroke-linecap="round" opacity=".55" />
    ${mouth}
    ${glasses ? `
      <circle cx="42" cy="54" r="8" fill="#dff0ff" fill-opacity=".28" stroke="${TB_ART_INK}" stroke-width="2" />
      <circle cx="58" cy="54" r="8" fill="#dff0ff" fill-opacity=".28" stroke="${TB_ART_INK}" stroke-width="2" />
      <path d="M50 54 h0" stroke="${TB_ART_INK}" stroke-width="2" />
      <path d="M50 53 L50 55" stroke="${TB_ART_INK}" stroke-width="2" />` : ""}`;
}

/**
 * Grid portrait: head, shoulders and a slice of shirt, on a flat tile. Sized in a
 * 100x100 box so the CSS can scale it to whatever the grid cell turns out to be.
 */
function tbPortraitSvg(player, expression = "smile") {
  const look = player.look;
  const skin = tbSkinHex(look.skin);
  const hair = tbHairHex(look.hair);
  const shade = tbShade(hair, .84);
  const kit = tbHex(look.primary);
  const trim = tbHex(look.secondary);

  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${player.name}">
    <path d="M50 78 Q26 80 18 100 L82 100 Q74 80 50 78 Z" fill="${kit}" />
    <path d="M50 78 Q42 92 50 100 Q58 92 50 78 Z" fill="${trim}" />
    ${tbHairBack(look.style, hair, shade)}
    <path d="M30 84 Q30 92 34 96 L66 96 Q70 92 70 84 Z" fill="${tbShade(skin, .93)}" />
    <ellipse cx="26" cy="55" rx="4.4" ry="6" fill="${skin}" />
    <ellipse cx="74" cy="55" rx="4.4" ry="6" fill="${skin}" />
    <path d="M28 48 Q28 22 50 22 Q72 22 72 48 Q72 74 50 76 Q28 74 28 48 Z" fill="${skin}" />
    ${tbHairFront(look.style, hair)}
    ${tbFace(look, expression)}
    ${tbAccessory(look.accessory, kit, trim)}
  </svg>`;
}

/**
 * Info-panel figure: the whole player against a fence and a strip of grass, which
 * is the view the reference art uses to sell "this is a person you can pick".
 */
function tbFigureSvg(player) {
  const look = player.look;
  const skin = tbSkinHex(look.skin);
  const hair = tbHairHex(look.hair);
  const shade = tbShade(hair, .84);
  const kit = tbHex(look.primary);
  const trim = tbHex(look.secondary);
  const shorts = "#333c45";
  const number = (TB_ROSTER.indexOf(player) % 99) + 1;

  return `<svg viewBox="0 0 120 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${player.name}">
    <defs>
      <linearGradient id="tbSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9fd8f6" /><stop offset="1" stop-color="#dff1fb" />
      </linearGradient>
      <pattern id="tbFence" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 0 H9" stroke="#b9c4cc" stroke-width="1.6" />
      </pattern>
    </defs>
    <rect width="120" height="200" fill="url(#tbSky)" />
    <rect y="40" width="120" height="128" fill="url(#tbFence)" opacity=".85" />
    <ellipse cx="26" cy="34" rx="17" ry="9" fill="#fff" opacity=".85" />
    <ellipse cx="92" cy="24" rx="13" ry="7" fill="#fff" opacity=".7" />
    <rect y="164" width="120" height="36" fill="#4e9b3f" />
    <rect y="164" width="120" height="5" fill="#67b552" />
    <ellipse cx="60" cy="182" rx="30" ry="6" fill="#000" opacity=".16" />

    <!-- legs and shoes -->
    <rect x="49" y="120" width="9" height="46" rx="4" fill="${skin}" />
    <rect x="62" y="120" width="9" height="46" rx="4" fill="${skin}" />
    <rect x="46" y="160" width="16" height="9" rx="4" fill="#1d232b" />
    <rect x="59" y="160" width="16" height="9" rx="4" fill="#1d232b" />
    <rect x="47" y="112" width="26" height="20" rx="5" fill="${shorts}" />

    <!-- torso, arms, kit -->
    <path d="M44 74 Q60 68 76 74 L79 116 Q60 122 41 116 Z" fill="${kit}" />
    <path d="M44 92 Q60 88 76 92 L76 97 Q60 93 44 97 Z" fill="${trim}" />
    <text x="60" y="92" font-family="Verdana,DejaVu Sans,sans-serif" font-size="15" font-weight="700"
          text-anchor="middle" fill="${trim}">${number}</text>
    <rect x="33" y="76" width="9" height="38" rx="4.5" fill="${skin}" transform="rotate(9 37 76)" />
    <rect x="78" y="76" width="9" height="38" rx="4.5" fill="${skin}" transform="rotate(-9 83 76)" />
    <circle cx="34" cy="116" r="6" fill="${skin}" />
    <circle cx="88" cy="116" r="6" fill="${skin}" />

    <!-- head, scaled down from the portrait box and dropped on the shoulders -->
    <g transform="translate(24 8) scale(.72)">
      ${tbHairBack(look.style, hair, shade)}
      <ellipse cx="26" cy="55" rx="4.4" ry="6" fill="${skin}" />
      <ellipse cx="74" cy="55" rx="4.4" ry="6" fill="${skin}" />
      <path d="M28 48 Q28 22 50 22 Q72 22 72 48 Q72 74 50 76 Q28 74 28 48 Z" fill="${skin}" />
      <path d="M42 74 Q50 82 58 74 L58 80 Q50 84 42 80 Z" fill="${tbShade(skin, .95)}" />
      ${tbHairFront(look.style, hair)}
      ${tbFace(look, "smile")}
      ${tbAccessory(look.accessory, kit, trim)}
    </g>
  </svg>`;
}
