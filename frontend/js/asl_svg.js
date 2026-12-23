/**
 * Parametric Inline SVG Generator for ASL Fingerspelling Hand Signs (A-Z, 0-9, ILY).
 * Renders clean, anatomically clear, theme-aware stylized hands with zero external assets.
 */

(function () {
  // Hand pose definitions:
  // fingers: [index, middle, ring, pinky]
  //   'up'     - straight extended upward
  //   'spread' - extended angled slightly outward
  //   'tight'  - straight up, tightly together
  //   'curl'   - folded into fist
  //   'hook'   - arched/bent like a claw (X, E)
  //   'cross'  - crossed index & middle (R)
  //   'touch'  - curved to meet thumb tip (D, F, 6, 7, 8, 9)
  // thumb:
  //   'side'    - upright on side of fist (A)
  //   'across'  - folded horizontally across palm/fist (B, S, 4, I, U, V, W, etc.)
  //   'out'     - straight out sideways (L, Y, 3, 5)
  //   'tuck1'   - tucked under 1 finger (T)
  //   'tuck2'   - tucked under 2 fingers (N)
  //   'tuck3'   - tucked under 3 fingers (M)
  //   'center'  - between index & middle (K, P)
  //   'touch-i' - meeting index tip (F, D, 9)
  //   'touch-m' - meeting middle tip (8)
  //   'touch-r' - meeting ring tip (7)
  //   'touch-p' - meeting pinky tip (6)
  //   'up'      - slightly angled open
  //   'e-base'  - tucked low under curled tips (E)
  // mode: optional special profile ('C', 'O', 'G', 'H', 'P', 'Q')
  // motion: optional motion overlay ('J', 'Z')

  const POSES = {
    A: { f: ['curl', 'curl', 'curl', 'curl'], t: 'side' },
    B: { f: ['tight', 'tight', 'tight', 'tight'], t: 'across' },
    C: { mode: 'C' },
    D: { f: ['up', 'touch', 'curl', 'curl'], t: 'touch-m' },
    E: { f: ['hook', 'hook', 'hook', 'hook'], t: 'e-base' },
    F: { f: ['touch', 'spread', 'spread', 'spread'], t: 'touch-i' },
    G: { mode: 'G' },
    H: { mode: 'H' },
    I: { f: ['curl', 'curl', 'curl', 'up'], t: 'across' },
    J: { f: ['curl', 'curl', 'curl', 'up'], t: 'across', motion: 'J' },
    K: { f: ['up', 'tilt', 'curl', 'curl'], t: 'center' },
    L: { f: ['up', 'curl', 'curl', 'curl'], t: 'out' },
    M: { f: ['curl', 'curl', 'curl', 'curl'], t: 'tuck3' },
    N: { f: ['curl', 'curl', 'curl', 'curl'], t: 'tuck2' },
    O: { mode: 'O' },
    P: { mode: 'P' },
    Q: { mode: 'Q' },
    R: { f: ['cross', 'cross', 'curl', 'curl'], t: 'across' },
    S: { f: ['curl', 'curl', 'curl', 'curl'], t: 'across' },
    T: { f: ['curl', 'curl', 'curl', 'curl'], t: 'tuck1' },
    U: { f: ['tight', 'tight', 'curl', 'curl'], t: 'across' },
    V: { f: ['spread', 'spread', 'curl', 'curl'], t: 'across' },
    W: { f: ['spread', 'up', 'spread', 'curl'], t: 'across' },
    X: { f: ['hook', 'curl', 'curl', 'curl'], t: 'across' },
    Y: { f: ['curl', 'curl', 'curl', 'spread'], t: 'out' },
    Z: { f: ['up', 'curl', 'curl', 'curl'], t: 'across', motion: 'Z' },
    '0': { mode: 'O' },
    '1': { f: ['up', 'curl', 'curl', 'curl'], t: 'across' },
    '2': { f: ['spread', 'spread', 'curl', 'curl'], t: 'across' },
    '3': { f: ['up', 'spread', 'curl', 'curl'], t: 'out' },
    '4': { f: ['spread', 'spread', 'spread', 'spread'], t: 'across' },
    '5': { f: ['spread', 'spread', 'spread', 'spread'], t: 'out' },
    '6': { f: ['spread', 'up', 'spread', 'touch'], t: 'touch-p' },
    '7': { f: ['spread', 'up', 'touch', 'spread'], t: 'touch-r' },
    '8': { f: ['spread', 'touch', 'up', 'spread'], t: 'touch-m' },
    '9': { f: ['touch', 'spread', 'spread', 'spread'], t: 'touch-i' },
    ILY: { f: ['up', 'curl', 'curl', 'spread'], t: 'out' },
  };

  // Finger base centers (index, middle, ring, pinky) in a 120x120 viewBox
  const FINGER_X = [42, 56, 70, 83];
  const FINGER_LEN = [46, 51, 47, 38];
  const FINGER_W = [11.5, 11.8, 11.2, 9.8];

  function fingerSvg(idx, state, poseKey) {
    const x = FINGER_X[idx];
    const w = FINGER_W[idx];
    const len = FINGER_LEN[idx];
    const baseY = 58;

    if (state === 'up' || state === 'tight') {
      const topY = baseY - len;
      const offset = state === 'tight' ? (idx === 0 ? 1.5 : idx === 1 ? -0.8 : idx === 2 ? -2.2 : -3.5) : 0;
      const cx = x + offset;
      return `
        <rect x="${(cx - w / 2).toFixed(1)}" y="${topY}" width="${w}" height="${len + 6}" rx="${(w / 2).toFixed(1)}" class="asl-fill asl-stroke"/>
        <line x1="${(cx - 2.5).toFixed(1)}" y1="${topY + 18}" x2="${(cx + 2.5).toFixed(1)}" y2="${topY + 18}" class="asl-crease"/>
        <line x1="${(cx - 2.5).toFixed(1)}" y1="${topY + 32}" x2="${(cx + 2.5).toFixed(1)}" y2="${topY + 32}" class="asl-crease"/>
      `;
    }

    if (state === 'spread') {
      const angles = [-14, -3, 8, 22];
      // For V / 2 / 3 tighten split cleanly
      let angle = angles[idx];
      if ((poseKey === 'V' || poseKey === '2') && idx === 1) angle = 12;
      if ((poseKey === 'V' || poseKey === '2') && idx === 0) angle = -13;
      if (poseKey === '3' && idx === 1) angle = 12;
      if (poseKey === 'W' && idx === 0) angle = -16;
      if (poseKey === 'W' && idx === 2) angle = 16;
      if (poseKey === 'F' || poseKey === '9') angle = idx === 1 ? -5 : idx === 2 ? 9 : 22;
      const topY = baseY - len;
      return `
        <g transform="rotate(${angle} ${x} ${baseY})">
          <rect x="${(x - w / 2).toFixed(1)}" y="${topY}" width="${w}" height="${len + 6}" rx="${(w / 2).toFixed(1)}" class="asl-fill asl-stroke"/>
          <line x1="${(x - 2.5).toFixed(1)}" y1="${topY + 18}" x2="${(x + 2.5).toFixed(1)}" y2="${topY + 18}" class="asl-crease"/>
          <line x1="${(x - 2.5).toFixed(1)}" y1="${topY + 32}" x2="${(x + 2.5).toFixed(1)}" y2="${topY + 32}" class="asl-crease"/>
        </g>
      `;
    }

    if (state === 'tilt') {
      // K middle finger angled slightly forward-right
      const topY = baseY - len + 4;
      return `
        <g transform="rotate(20 ${x} ${baseY})">
          <rect x="${(x - w / 2).toFixed(1)}" y="${topY}" width="${w}" height="${len + 2}" rx="${(w / 2).toFixed(1)}" class="asl-fill asl-stroke"/>
          <line x1="${(x - 2.5).toFixed(1)}" y1="${topY + 18}" x2="${(x + 2.5).toFixed(1)}" y2="${topY + 18}" class="asl-crease"/>
        </g>
      `;
    }

    if (state === 'cross') {
      // R: crossed index and middle
      if (idx === 0) {
        return `
          <g transform="rotate(14 ${x} ${baseY})">
            <rect x="${(x - w / 2).toFixed(1)}" y="${baseY - len + 2}" width="${w}" height="${len + 4}" rx="${(w / 2).toFixed(1)}" class="asl-fill asl-stroke"/>
          </g>
        `;
      }
      if (idx === 1) {
        return `
          <g transform="rotate(-12 ${x} ${baseY})">
            <rect x="${(x - w / 2).toFixed(1)}" y="${baseY - len + 4}" width="${w}" height="${len + 2}" rx="${(w / 2).toFixed(1)}" class="asl-fill asl-stroke"/>
          </g>
        `;
      }
    }

    if (state === 'hook') {
      const hTop = baseY - 26;
      return `
        <path d="M ${(x - w / 2).toFixed(1)} ${baseY + 2}
                 L ${(x - w / 2).toFixed(1)} ${hTop + 6}
                 Q ${x} ${hTop - 4} ${(x + w / 2 + 2).toFixed(1)} ${hTop + 10}
                 Q ${(x + w / 2 + 4).toFixed(1)} ${hTop + 20} ${(x + 1).toFixed(1)} ${hTop + 22}
                 L ${(x + w / 2).toFixed(1)} ${baseY + 2} Z"
              class="asl-fill asl-stroke"/>
        <circle cx="${x + 1}" cy="${hTop + 15}" r="3.2" class="asl-shadow"/>
      `;
    }

    if (state === 'touch') {
      // Curved forward finger meeting thumb tip
      const cy = 56;
      return `
        <path d="M ${(x - w / 2).toFixed(1)} ${baseY + 2}
                 Q ${(x - w / 2 - 2).toFixed(1)} 36 ${x} 38
                 Q ${(x + w / 2 + 2).toFixed(1)} 40 ${(x + w / 2).toFixed(1)} ${cy}
                 L ${(x - w / 2 + 1).toFixed(1)} ${cy + 2} Z"
              class="asl-fill asl-stroke"/>
        <circle cx="${x}" cy="${cy - 3}" r="4.5" class="asl-tip asl-stroke"/>
      `;
    }

    // Default: 'curl'
    const curlTop = baseY - 9;
    const curlH = 26;
    return `
      <rect x="${(x - w / 2).toFixed(1)}" y="${curlTop}" width="${w}" height="${curlH}" rx="${(w / 2).toFixed(1)}" class="asl-fill-shade asl-stroke"/>
      <line x1="${(x - 3).toFixed(1)}" y1="${curlTop + 13}" x2="${(x + 3).toFixed(1)}" y2="${curlTop + 13}" class="asl-crease"/>
    `;
  }

  function thumbSvg(t) {
    if (t === 'out') {
      return `
        <g transform="rotate(-50 38 78)">
          <rect x="28" y="42" width="13.5" height="40" rx="6.8" class="asl-fill asl-stroke"/>
          <line x1="31" y1="60" x2="38" y2="60" class="asl-crease"/>
        </g>
      `;
    }
    if (t === 'side') {
      return `
        <rect x="24" y="46" width="14" height="36" rx="7" class="asl-fill asl-stroke"/>
        <line x1="27" y1="63" x2="35" y2="63" class="asl-crease"/>
      `;
    }
    if (t === 'across') {
      return `
        <g transform="rotate(-12 38 78)">
          <rect x="33" y="61" width="42" height="13.5" rx="6.7" class="asl-fill asl-stroke"/>
        </g>
      `;
    }
    if (t === 'e-base') {
      return `
        <rect x="36" y="72" width="40" height="12" rx="6" class="asl-fill asl-stroke"/>
      `;
    }
    if (t === 'center') {
      // K: thumb resting upright between index & middle
      return `
        <g transform="rotate(-6 48 64)">
          <rect x="42" y="44" width="11.5" height="32" rx="5.7" class="asl-fill asl-stroke"/>
        </g>
      `;
    }
    if (t === 'tuck1') {
      // T: thumb peeking between index & middle
      return `
        <rect x="43.5" y="54" width="10.5" height="18" rx="5.2" class="asl-accent-tip asl-stroke"/>
      `;
    }
    if (t === 'tuck2') {
      // N: thumb peeking between middle & ring
      return `
        <rect x="57.5" y="54" width="10.5" height="18" rx="5.2" class="asl-accent-tip asl-stroke"/>
      `;
    }
    if (t === 'tuck3') {
      // M: thumb peeking between ring & pinky
      return `
        <rect x="70.5" y="54" width="10.5" height="18" rx="5.2" class="asl-accent-tip asl-stroke"/>
      `;
    }
    // touch-* variants: thumb arcs across palm to meet target fingertip
    const targetX = t === 'touch-i' ? 42 : t === 'touch-m' ? 56 : t === 'touch-r' ? 70 : 83;
    const ctrlX = (32 + targetX) / 2 - 4;
    return `
      <path d="M 34 86 Q ${ctrlX} 80 ${targetX} 58" fill="none" class="asl-stroke" stroke-width="11" stroke-linecap="round"/>
      <path d="M 34 86 Q ${ctrlX} 80 ${targetX} 58" fill="none" class="asl-fill-stroke" stroke-width="7.8" stroke-linecap="round"/>
      <circle cx="${targetX}" cy="56" r="4.5" class="asl-accent-tip asl-stroke"/>
    `;
  }

  function motionOverlay(motion) {
    if (motion === 'J') {
      return `
        <path d="M 93 26 L 93 64 Q 93 84 74 84 L 70 84" fill="none" class="asl-motion" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 3"/>
        <polygon points="64,84 73,79 73,89" class="asl-motion-fill"/>
      `;
    }
    if (motion === 'Z') {
      return `
        <path d="M 64 16 L 94 16 L 68 42 L 98 42" fill="none" class="asl-motion" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <polygon points="103,42 94,37 94,47" class="asl-motion-fill"/>
      `;
    }
    return '';
  }

  function specialModeSvg(mode) {
    if (mode === 'C') {
      return `
        <path d="M 78 30
                 Q 58 14 40 28
                 Q 24 44 26 66
                 Q 29 90 52 94
                 Q 72 96 84 82
                 Q 87 74 79 72
                 Q 70 79 56 78
                 Q 42 76 41 60
                 Q 41 44 54 36
                 Q 66 30 74 39
                 Q 83 41 78 30 Z"
              class="asl-fill asl-stroke"/>
        <rect x="44" y="92" width="28" height="18" rx="6" class="asl-fill asl-stroke"/>
      `;
    }
    if (mode === 'O') {
      return `
        <path d="M 76 44
                 Q 74 22 52 22
                 Q 30 22 30 50
                 Q 30 78 52 80
                 Q 74 82 78 60
                 Z"
              class="asl-fill asl-stroke"/>
        <ellipse cx="53" cy="51" rx="11" ry="15" class="asl-hole asl-stroke"/>
        <rect x="40" y="78" width="28" height="28" rx="8" class="asl-fill asl-stroke"/>
      `;
    }
    if (mode === 'G') {
      return `
        <rect x="22" y="54" width="38" height="36" rx="14" class="asl-fill asl-stroke"/>
        <rect x="44" y="39" width="52" height="12" rx="6" class="asl-fill asl-stroke"/>
        <rect x="46" y="55" width="44" height="12" rx="6" class="asl-fill-shade asl-stroke"/>
        <rect x="34" y="70" width="22" height="11" rx="5.5" class="asl-fill-shade asl-stroke"/>
        <rect x="34" y="81" width="20" height="10" rx="5" class="asl-fill-shade asl-stroke"/>
        <rect x="28" y="88" width="26" height="20" rx="7" class="asl-fill asl-stroke"/>
      `;
    }
    if (mode === 'H') {
      return `
        <rect x="20" y="54" width="38" height="36" rx="14" class="asl-fill asl-stroke"/>
        <rect x="42" y="37" width="56" height="12" rx="6" class="asl-fill asl-stroke"/>
        <rect x="42" y="50" width="54" height="12" rx="6" class="asl-fill asl-stroke"/>
        <rect x="34" y="65" width="22" height="11" rx="5.5" class="asl-fill-shade asl-stroke"/>
        <rect x="34" y="77" width="20" height="10" rx="5" class="asl-fill-shade asl-stroke"/>
        <rect x="26" y="88" width="26" height="20" rx="7" class="asl-fill asl-stroke"/>
      `;
    }
    if (mode === 'P' || mode === 'Q') {
      // Inverted K (P) or inverted G (Q) pointing downward
      const inner = mode === 'Q'
        ? specialModeSvg('G')
        : buildStandardHand('K');
      return `<g transform="rotate(140 60 60)">${inner}</g>`;
    }
    return '';
  }

  function buildStandardHand(key) {
    const pose = POSES[key] || POSES.A;
    // Render extended fingers first, then palm, then curled/thumb on top for natural layering
    const extendedBack = pose.f
      .map((state, idx) => (['up', 'tight', 'spread', 'tilt', 'cross'].includes(state) ? fingerSvg(idx, state, key) : ''))
      .join('');

    const frontFingers = pose.f
      .map((state, idx) => (['curl', 'hook', 'touch'].includes(state) ? fingerSvg(idx, state, key) : ''))
      .join('');

    const palm = `
      <rect x="45" y="92" width="34" height="22" rx="8" class="asl-fill asl-stroke"/>
      <path d="M 33 64
               Q 33 52 46 52
               L 78 52
               Q 90 52 90 66
               L 88 86
               Q 86 98 62 98
               Q 38 98 34 84 Z"
            class="asl-fill asl-stroke"/>
    `;

    // Crossed R renders slightly differently so crossed lines appear clearly on top
    const rLayers = pose.f[0] === 'cross'
      ? palm + frontFingers + extendedBack + thumbSvg(pose.t)
      : extendedBack + palm + frontFingers + thumbSvg(pose.t);

    return rLayers + (pose.motion ? motionOverlay(pose.motion) : '');
  }

  window.renderASLHandSVG = function (key, options = {}) {
    const normalized = String(key || '').toUpperCase();
    const pose = POSES[normalized] || POSES.A;
    const size = options.size || 120;
    const title = options.title || `ASL sign for ${normalized}`;

    const body = pose.mode ? specialModeSvg(pose.mode) : buildStandardHand(normalized);

    return `<svg class="asl-hand-svg" width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="${title}" xmlns="http://www.w3.org/2000/svg">
      ${body}
    </svg>`;
  };
})();
