/**
 * Geometric + Two-Hand + Motion 21-Landmark ASL Hand-Sign Classifier,
 * Temporal Smoother & Skeleton Renderer.
 * Runs 100% client-side on MediaPipe HandLandmarker landmarks (0..20)
 * for both live webcam feeds and uploaded sign language videos.
 */

(function () {
  // MediaPipe 21-landmark connections for crisp skeleton rendering
  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
    [0, 5], [5, 6], [6, 7], [7, 8],       // Index
    [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
    [9, 13], [13, 14], [14, 15], [15, 16], // Ring
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20], // Pinky
  ];

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function dist3D(a, b) {
    const dz = (a.z || 0) - (b.z || 0);
    return Math.hypot(a.x - b.x, a.y - b.y, dz);
  }

  function midpoint(a, b) {
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      z: ((a.z || 0) + (b.z || 0)) / 2,
    };
  }

  function isFingerExtended(lm, tip, pip, mcp) {
    const wrist = lm[0];
    const dTipW = dist2D(lm[tip], wrist);
    const dPipW = dist2D(lm[pip], wrist);
    const dTipM = dist2D(lm[tip], lm[mcp]);
    const dPipM = dist2D(lm[pip], lm[mcp]);
    return dTipW > dPipW * 1.1 && dTipM > dPipM * 1.04;
  }

  function isFingerCurled(lm, tip, pip, mcp) {
    const wrist = lm[0];
    const dTipW = dist2D(lm[tip], wrist);
    const dPipW = dist2D(lm[pip], wrist);
    const dTipM = dist2D(lm[tip], lm[mcp]);
    return dTipW < dPipW * 1.04 || dTipM < dist2D(lm[pip], lm[mcp]) * 0.92;
  }

  function isThumbExtended(lm, palmSize) {
    const dTipPinky = dist2D(lm[4], lm[17]);
    const dIpPinky = dist2D(lm[3], lm[17]);
    const dTipIndexMcp = dist2D(lm[4], lm[5]);
    return dTipPinky > dIpPinky * 1.1 && dTipIndexMcp > palmSize * 0.5;
  }

  function extractFeatures(lm) {
    if (!lm || lm.length < 21) return null;
    const palmSize = Math.max(dist2D(lm[0], lm[9]), 0.001);
    const palmCenter = midpoint(lm[0], lm[9]);

    const index = isFingerExtended(lm, 8, 6, 5);
    const middle = isFingerExtended(lm, 12, 10, 9);
    const ring = isFingerExtended(lm, 16, 14, 13);
    const pinky = isFingerExtended(lm, 20, 18, 17);
    const thumb = isThumbExtended(lm, palmSize);

    const indexCurled = isFingerCurled(lm, 8, 6, 5);
    const middleCurled = isFingerCurled(lm, 12, 10, 9);
    const ringCurled = isFingerCurled(lm, 16, 14, 13);
    const pinkyCurled = isFingerCurled(lm, 20, 18, 17);

    const dThumbIndex = dist2D(lm[4], lm[8]) / palmSize;
    const dThumbMiddle = dist2D(lm[4], lm[12]) / palmSize;
    const dThumbRing = dist2D(lm[4], lm[16]) / palmSize;
    const dThumbPinky = dist2D(lm[4], lm[20]) / palmSize;
    const dIndexMiddle = dist2D(lm[8], lm[12]) / palmSize;
    const dMiddleRing = dist2D(lm[12], lm[16]) / palmSize;
    const dRingPinky = dist2D(lm[16], lm[20]) / palmSize;
    const dThumbIndexMcp = dist2D(lm[4], lm[5]) / palmSize;
    const dThumbMiddleMcp = dist2D(lm[4], lm[9]) / palmSize;
    const dThumbRingMcp = dist2D(lm[4], lm[13]) / palmSize;
    const dThumbPinkyMcp = dist2D(lm[4], lm[17]) / palmSize;
    const dThumbIndexPip = dist2D(lm[4], lm[6]) / palmSize;

    // Direction vectors normalized by palm size
    const thumbDy = (lm[4].y - lm[2].y) / palmSize;
    const thumbDx = Math.abs(lm[4].x - lm[2].x) / palmSize;
    const indexDy = (lm[8].y - lm[5].y) / palmSize;
    const indexDx = Math.abs(lm[8].x - lm[5].x) / palmSize;
    const middleDy = (lm[12].y - lm[9].y) / palmSize;
    const middleDx = Math.abs(lm[12].x - lm[9].x) / palmSize;

    // Hand orientation: vertical vs horizontal
    const handDx = Math.abs(lm[9].x - lm[0].x) / palmSize;
    const handDy = Math.abs(lm[9].y - lm[0].y) / palmSize;
    const isHorizontal = handDx > handDy * 1.25;
    const isInverted = (lm[9].y - lm[0].y) / palmSize > 0.45;

    // Index-middle tip crossing check (for R): tip x-order reversed relative to mcp x-order
    const mcpOrder = lm[5].x - lm[9].x;
    const tipOrder = lm[8].x - lm[12].x;
    const indexMiddleCrossed = mcpOrder * tipOrder < 0 && dIndexMiddle < 0.28;

    // Hooked index check (for X)
    const dIndexTipW = dist2D(lm[8], lm[0]);
    const dIndexPipW = dist2D(lm[6], lm[0]);
    const dIndexDipW = dist2D(lm[7], lm[0]);
    const isIndexHooked = dIndexPipW > dist2D(lm[5], lm[0]) * 1.15 && dIndexTipW < dIndexPipW * 1.05 && dIndexTipW > dIndexDipW * 0.65;

    // Average fingertips distance to thumb (for C / O)
    const tipsToThumb = (dThumbIndex + dThumbMiddle + dThumbRing + dThumbPinky) / 4;
    const allOpen = thumb && index && middle && ring && pinky;
    const fourOpen = !thumb && index && middle && ring && pinky;
    const allFist = !index && !middle && !ring && !pinky;

    return {
      palmSize,
      palmCenter,
      thumb,
      index,
      middle,
      ring,
      pinky,
      indexCurled,
      middleCurled,
      ringCurled,
      pinkyCurled,
      allOpen,
      fourOpen,
      allFist,
      dThumbIndex,
      dThumbMiddle,
      dThumbRing,
      dThumbPinky,
      dIndexMiddle,
      dMiddleRing,
      dRingPinky,
      dThumbIndexMcp,
      dThumbMiddleMcp,
      dThumbRingMcp,
      dThumbPinkyMcp,
      dThumbIndexPip,
      thumbDy,
      thumbDx,
      indexDy,
      indexDx,
      middleDy,
      middleDx,
      isHorizontal,
      isInverted,
      indexMiddleCrossed,
      isIndexHooked,
      tipsToThumb,
    };
  }

  function buildPrediction(key, word, letter, mode, conf = 0.85, extra = {}) {
    const isSpell = mode === 'spell';
    return {
      key,
      word,
      letter,
      label: isSpell ? letter : word,
      svgKey: extra.svgKey !== undefined ? extra.svgKey : (key.length === 1 || key === 'ILY' ? key : null),
      emoji: extra.emoji || null,
      confidence: conf,
      source: extra.source || 'static',
      instant: Boolean(extra.instant),
    };
  }

  /**
   * Classify a single hand's 21 landmarks into an ASL word or fingerspelling symbol.
   * @param {Array<{x:number,y:number,z?:number}>} lm - 21 normalized landmarks
   * @param {'words'|'spell'} mode - output vocabulary preference
   */
  function classifyHandLandmarks(lm, mode = 'words') {
    const f = extractFeatures(lm);
    if (!f) return null;

    const make = (key, word, letter, conf = 0.85, extra = {}) =>
      buildPrediction(key, word, letter, mode, conf, extra);

    // 1. ILY (I Love You): thumb + index + pinky up, middle + ring curled
    if (f.thumb && f.index && !f.middle && !f.ring && f.pinky) {
      return make('ILY', 'I love you', 'ILY', 0.95, { emoji: '🤟', svgKey: 'ILY' });
    }

    // 2. Five / Hello: all 5 fingers open and extended
    if (f.allOpen) {
      return make('5', 'Hello', '5', 0.92, { emoji: '👋', svgKey: '5' });
    }

    // 3. Four / B: 4 fingers extended, thumb tucked across palm
    if (f.fourOpen) {
      const avgSpread = (f.dIndexMiddle + f.dMiddleRing + f.dRingPinky) / 3;
      if (mode === 'spell') {
        return avgSpread > 0.32
          ? make('4', '4', '4', 0.89, { svgKey: '4' })
          : make('B', 'B', 'B', 0.9, { svgKey: 'B' });
      }
      if (avgSpread > 0.38) {
        return make('4', '4', '4', 0.87, { svgKey: '4' });
      }
      return make('B', 'B', 'B', 0.88, { svgKey: 'B' });
    }

    // 4. F / Okay / 9: thumb touches index tip, middle/ring/pinky extended
    if (f.dThumbIndex < 0.38 && f.middle && f.ring && f.pinky) {
      return make('F', 'Okay', 'F', 0.92, { emoji: '👌', svgKey: 'F' });
    }

    // 5. Numbers 6, 7, 8 (thumb touching pinky / ring / middle tip)
    if (f.index && f.middle && f.ring && !f.pinky && f.dThumbPinky < 0.44) {
      return make('6', '6', '6', 0.86, { svgKey: '6' });
    }
    if (f.index && f.middle && !f.ring && f.pinky && f.dThumbRing < 0.44) {
      return make('7', '7', '7', 0.86, { svgKey: '7' });
    }
    if (f.index && !f.middle && f.ring && f.pinky && f.dThumbMiddle < 0.44) {
      return make('8', '8', '8', 0.86, { svgKey: '8' });
    }

    // 6. W: index + middle + ring extended, pinky curled
    if (!f.thumb && f.index && f.middle && f.ring && !f.pinky) {
      return make('W', 'Water', 'W', 0.89, { emoji: '💧', svgKey: 'W' });
    }

    // 7. Three: thumb + index + middle extended, ring + pinky curled
    if (f.thumb && f.index && f.middle && !f.ring && !f.pinky) {
      if (f.isInverted) {
        return make('P', 'P', 'P', 0.78, { svgKey: 'P' });
      }
      if (mode === 'spell' && f.dThumbMiddle < 0.5 && f.thumbDy < -0.15) {
        return make('K', 'K', 'K', 0.82, { svgKey: 'K' });
      }
      return make('3', '3', '3', 0.87, { svgKey: '3' });
    }

    // 8. H / R / V / U: index + middle extended, ring + pinky curled
    if (!f.thumb && f.index && f.middle && !f.ring && !f.pinky) {
      if (f.indexDx > Math.abs(f.indexDy) * 1.4 && f.middleDx > Math.abs(f.middleDy) * 1.4) {
        return make('H', 'H', 'H', 0.84, { svgKey: 'H' });
      }
      if (f.indexMiddleCrossed) {
        return make('R', 'R', 'R', 0.86, { svgKey: 'R' });
      }
      if (f.dIndexMiddle > 0.34) {
        return make('V', 'Peace', 'V', 0.91, { emoji: '✌️', svgKey: 'V' });
      }
      return make('U', 'U', 'U', 0.86, { svgKey: 'U' });
    }

    // 9. L / G / Q: thumb + index extended, middle/ring/pinky curled
    if (f.thumb && f.index && !f.middle && !f.ring && !f.pinky) {
      if (f.isInverted) {
        return make('Q', 'Q', 'Q', 0.8, { svgKey: 'Q' });
      }
      if (f.indexDx > Math.abs(f.indexDy) * 1.35) {
        return make('G', 'G', 'G', 0.83, { svgKey: 'G' });
      }
      return make('L', 'L', 'L', 0.91, { svgKey: 'L' });
    }

    // 10. Y: thumb + pinky extended, middle 3 curled
    if (f.thumb && !f.index && !f.middle && !f.ring && f.pinky) {
      return make('Y', 'Call me', 'Y', 0.92, { emoji: '🤙', svgKey: 'Y' });
    }

    // 11. I: only pinky extended
    if (!f.thumb && !f.index && !f.middle && !f.ring && f.pinky) {
      return make('I', 'Me', 'I', 0.87, { emoji: '👈', svgKey: 'I' });
    }

    // 12. D / 1 / You / G: only index extended
    if (!f.thumb && f.index && !f.middle && !f.ring && !f.pinky) {
      if (f.indexDx > Math.abs(f.indexDy) * 1.4) {
        return make('G', 'G', 'G', 0.8, { svgKey: 'G' });
      }
      if (mode === 'spell' && f.dThumbMiddle < 0.42) {
        return make('D', 'D', 'D', 0.86, { svgKey: 'D' });
      }
      return make('1', 'You', '1', 0.87, { emoji: '☝️', svgKey: '1' });
    }

    // 13. Thumbs Up / Thumbs Down (only thumb extended clearly vertical)
    if (f.thumb && !f.index && !f.middle && !f.ring && !f.pinky) {
      if (f.thumbDy < -0.4 && f.thumbDy < -f.thumbDx * 0.75) {
        return make('UP', 'Yes', 'YES', 0.93, { emoji: '👍', svgKey: null });
      }
      if (f.thumbDy > 0.4 && f.thumbDy > f.thumbDx * 0.75) {
        return make('DOWN', 'No', 'NO', 0.92, { emoji: '👎', svgKey: null });
      }
      return make('A', 'A', 'A', 0.82, { svgKey: 'A' });
    }

    // 14. Fist & curved signs (all 4 fingers not fully extended)
    if (f.allFist) {
      // X: hooked index finger raised above curled others
      if (f.isIndexHooked && f.middleCurled && f.ringCurled && f.pinkyCurled && lm[8].y < lm[12].y - 0.04) {
        return make('X', 'X', 'X', 0.8, { svgKey: 'X' });
      }
      // O / 0: fingertips pinched cleanly near thumb
      if (f.dThumbIndex < 0.36 && f.dThumbMiddle < 0.48 && f.tipsToThumb < 0.56) {
        return make('O', 'O', 'O', 0.84, { svgKey: 'O' });
      }
      // C: curved open shape between thumb and fingers
      if (f.dThumbIndex > 0.44 && f.dThumbIndex < 1.2 && f.tipsToThumb > 0.56 && f.tipsToThumb < 1.18) {
        return make('C', 'C', 'C', 0.79, { svgKey: 'C' });
      }
      // E: curled fingertips resting above tucked thumb
      if (f.dThumbIndexMcp < 0.65 && f.dThumbIndex < 0.55 && f.dThumbRing < 0.55 && lm[4].y > lm[8].y) {
        if (mode === 'spell') {
          return make('E', 'E', 'E', 0.78, { svgKey: 'E' });
        }
      }
      // T / N / M thumb tuck positions (useful in Spell mode)
      if (mode === 'spell') {
        if (f.dThumbRingMcp < 0.36 && lm[4].y < lm[13].y) {
          return make('M', 'M', 'M', 0.76, { svgKey: 'M' });
        }
        if (f.dThumbMiddleMcp < 0.34 && lm[4].y < lm[9].y) {
          return make('N', 'N', 'N', 0.76, { svgKey: 'N' });
        }
        if (f.dThumbIndexPip < 0.32 && lm[4].y < lm[6].y) {
          return make('T', 'T', 'T', 0.76, { svgKey: 'T' });
        }
      }
      // S (fist with thumb across front) vs A (thumb alongside index)
      if (f.dThumbMiddleMcp < 0.48 || f.dThumbRingMcp < 0.52) {
        return make('S', 'Wait', 'S', 0.84, { emoji: '✊', svgKey: 'S' });
      }
      if (f.dThumbIndexMcp < 0.65) {
        return make('A', 'A', 'A', 0.82, { svgKey: 'A' });
      }
      return make('C', 'C', 'C', 0.74, { svgKey: 'C' });
    }

    return null;
  }

  /**
   * Classify two-hand ASL word signs when both hands are visible.
   * @param {Array<Array<{x:number,y:number,z?:number}>>} hands
   * @param {'words'|'spell'} mode
   */
  function classifyTwoHands(hands, mode = 'words') {
    if (!hands || hands.length < 2 || mode !== 'words') return null;

    const lmA = hands[0];
    const lmB = hands[1];
    const fA = extractFeatures(lmA);
    const fB = extractFeatures(lmB);
    if (!fA || !fB) return null;

    const avgPalm = (fA.palmSize + fB.palmSize) / 2;
    const centerDist = dist2D(fA.palmCenter, fB.palmCenter) / avgPalm;

    const aOpen = (fA.allOpen || fA.fourOpen);
    const bOpen = (fB.allOpen || fB.fourOpen);
    const aFist = fA.allFist;
    const bFist = fB.allFist;

    // 1. STOP: one flat vertical hand edge resting on top of the other horizontal flat hand
    if (aOpen && bOpen && centerDist < 1.65) {
      const aVert = !fA.isHorizontal;
      const bVert = !fB.isHorizontal;
      if ((aVert && fB.isHorizontal) || (bVert && fA.isHorizontal)) {
        return buildPrediction('STOP', 'Stop', 'STOP', mode, 0.9, {
          emoji: '🛑',
          svgKey: null,
          source: 'two-hand',
        });
      }
      // WAIT: both hands held open horizontally facing up/forward
      if (fA.allOpen && fB.allOpen && centerDist > 1.2 && centerDist < 3.8) {
        const yDiff = Math.abs(fA.palmCenter.y - fB.palmCenter.y) / avgPalm;
        if (yDiff < 0.7) {
          return buildPrediction('WAIT_2H', 'Wait', 'WAIT', mode, 0.84, {
            emoji: '🖐️',
            svgKey: '5',
            source: 'two-hand',
          });
        }
      }
    }

    // 2. HELP: one fist (thumb up or closed) resting directly above an open flat palm
    if (((aFist && bOpen) || (bFist && aOpen)) && centerDist < 1.55) {
      const fistCenter = aFist ? fA.palmCenter : fB.palmCenter;
      const palmCenter = aFist ? fB.palmCenter : fA.palmCenter;
      if (fistCenter.y < palmCenter.y + avgPalm * 0.45) {
        return buildPrediction('HELP', 'Help', 'HELP', mode, 0.9, {
          emoji: '🤝',
          svgKey: null,
          source: 'two-hand',
        });
      }
    }

    // 3. LOVE: both fists crossed/held tightly together
    if (aFist && bFist && centerDist < 1.15) {
      return buildPrediction('LOVE_2H', 'Love', 'LOVE', mode, 0.86, {
        emoji: '🤗',
        svgKey: null,
        source: 'two-hand',
      });
    }

    // 4. MORE: two clustered/pinched hands with fingertips meeting
    const aPinched = aFist || (fA.tipsToThumb < 0.75);
    const bPinched = bFist || (fB.tipsToThumb < 0.75);
    const tipsDist = dist2D(lmA[8], lmB[8]) / avgPalm;
    if (aPinched && bPinched && tipsDist < 0.65 && centerDist > 0.85 && centerDist < 2.2) {
      return buildPrediction('MORE', 'More', 'MORE', mode, 0.86, {
        emoji: '🤌',
        svgKey: null,
        source: 'two-hand',
      });
    }

    // 5. NAME: both H/U/V hands tapping near index/middle tips
    const aTwo = fA.index && fA.middle && !fA.ring && !fA.pinky;
    const bTwo = fB.index && fB.middle && !fB.ring && !fB.pinky;
    if (aTwo && bTwo && tipsDist < 0.75) {
      return buildPrediction('NAME', 'Name', 'NAME', mode, 0.85, {
        emoji: '📛',
        svgKey: null,
        source: 'two-hand',
      });
    }

    // 6. FRIEND: two hooked/extended index fingers close together
    const aOne = fA.index && !fA.middle && !fA.ring && !fA.pinky;
    const bOne = fB.index && !fB.middle && !fB.ring && !fB.pinky;
    if (aOne && bOne && tipsDist < 0.62) {
      return buildPrediction('FRIEND', 'Friend', 'FRIEND', mode, 0.84, {
        emoji: '🤝',
        svgKey: null,
        source: 'two-hand',
      });
    }

    return null;
  }

  /**
   * MotionTracker tracks recent hand trajectory to detect dynamic ASL signs
   * like Goodbye (wave), Thank you (forward/down sweep), Please / Sorry (circle),
   * Yes (fist nod), J (pinky hook), and Z (index zigzag).
   */
  class MotionTracker {
    constructor(windowMs = 1350) {
      this.windowMs = windowMs;
      this.history = [];
    }

    reset() {
      this.history = [];
    }

    push(lm, nowMs, singlePred) {
      if (!lm || lm.length < 21) return;
      const palmSize = Math.max(dist2D(lm[0], lm[9]), 0.001);
      const palm = midpoint(lm[0], lm[9]);
      this.history.push({
        t: nowMs,
        x: palm.x,
        y: palm.y,
        z: palm.z,
        wristX: lm[0].x,
        wristY: lm[0].y,
        tipX: lm[8].x,
        tipY: lm[8].y,
        pinkyX: lm[20].x,
        pinkyY: lm[20].y,
        palmSize,
        key: singlePred ? singlePred.key : null,
      });

      const cutoff = nowMs - this.windowMs;
      while (this.history.length > 0 && this.history[0].t < cutoff) {
        this.history.shift();
      }
    }

    getTrail(maxPoints = 18) {
      return this.history.slice(-maxPoints);
    }

    detect(mode = 'words') {
      const n = this.history.length;
      if (n < 10) return null;

      const latest = this.history[n - 1];
      const recent = this.history.filter((p) => latest.t - p.t <= 1150);
      if (recent.length < 10) return null;

      const avgPalm = recent.reduce((sum, p) => sum + p.palmSize, 0) / recent.length;
      const minX = Math.min(...recent.map((p) => p.x));
      const maxX = Math.max(...recent.map((p) => p.x));
      const minY = Math.min(...recent.map((p) => p.y));
      const maxY = Math.max(...recent.map((p) => p.y));
      const spanX = (maxX - minX) / avgPalm;
      const spanY = (maxY - minY) / avgPalm;

      // Dominant handshape ratio in recent buffer
      const openCount = recent.filter((p) => p.key === '5' || p.key === 'B').length;
      const fistCount = recent.filter((p) => p.key === 'S' || p.key === 'A' || p.key === 'C').length;
      const pinkyCount = recent.filter((p) => p.key === 'I').length;
      const indexCount = recent.filter((p) => p.key === '1').length;

      const openRatio = openCount / recent.length;
      const fistRatio = fistCount / recent.length;

      // Count horizontal & vertical direction reversals for wave / nod
      const xReversals = this._countReversals(recent.map((p) => p.x), avgPalm * 0.12);
      const yReversals = this._countReversals(recent.map((p) => p.y), avgPalm * 0.11);

      // Compute signed loop area (shoelace formula) to detect smooth circular motion
      const circScore = this._circularityScore(recent, avgPalm);

      if (mode === 'words') {
        // 1. GOODBYE: open hand waving horizontally (>= 2 reversals)
        if (openRatio >= 0.55 && spanX > 0.72 && xReversals >= 2 && spanX > spanY * 1.15) {
          return buildPrediction('BYE', 'Goodbye', 'BYE', mode, 0.9, {
            emoji: '👋',
            svgKey: null,
            source: 'motion',
            instant: true,
          });
        }

        // 2. PLEASE: open flat hand moving in a clear circle
        if (openRatio >= 0.55 && spanX > 0.52 && spanY > 0.45 && circScore > 0.32) {
          return buildPrediction('PLEASE', 'Please', 'PLEASE', mode, 0.87, {
            emoji: '🤲',
            svgKey: null,
            source: 'motion',
            instant: true,
          });
        }

        // 3. SORRY: closed fist moving in a clear circle
        if (fistRatio >= 0.55 && spanX > 0.48 && spanY > 0.42 && circScore > 0.3) {
          return buildPrediction('SORRY', 'Sorry', 'SORRY', mode, 0.86, {
            emoji: '✊',
            svgKey: null,
            source: 'motion',
            instant: true,
          });
        }

        // 4. YES (nod): closed fist nodding up and down >= 2 reversals
        if (fistRatio >= 0.55 && spanY > 0.52 && yReversals >= 2 && spanY > spanX * 1.15) {
          return buildPrediction('YES_NOD', 'Yes', 'YES', mode, 0.87, {
            emoji: '👍',
            svgKey: null,
            source: 'motion',
            instant: true,
          });
        }

        // 5. THANK YOU: flat open hand sweeping smoothly downward/forward from upper frame
        const start = recent[0];
        const dy = (latest.y - start.y) / avgPalm;
        const sizeGrow = (latest.palmSize - start.palmSize) / avgPalm;
        if (openRatio >= 0.55 && dy > 0.65 && start.y < 0.58 && (latest.t - start.t) >= 350 && xReversals <= 1 && (sizeGrow > 0.08 || dy > 0.95)) {
          return buildPrediction('THANK_YOU', 'Thank you', 'THANKS', mode, 0.85, {
            emoji: '🙏',
            svgKey: null,
            source: 'motion',
            instant: true,
          });
        }
      } else {
        // Spell mode dynamic letters: J and Z
        if (pinkyCount / recent.length >= 0.55) {
          const pSpanY = (Math.max(...recent.map((p) => p.pinkyY)) - Math.min(...recent.map((p) => p.pinkyY))) / avgPalm;
          const pSpanX = (Math.max(...recent.map((p) => p.pinkyX)) - Math.min(...recent.map((p) => p.pinkyX))) / avgPalm;
          const pDy = (latest.pinkyY - recent[0].pinkyY) / avgPalm;
          if (pSpanY > 0.65 && pSpanX > 0.4 && pDy > 0.35) {
            return buildPrediction('J', 'J', 'J', mode, 0.83, {
              svgKey: 'J',
              source: 'motion',
              instant: true,
            });
          }
        }
        if (indexCount / recent.length >= 0.55) {
          const iReversals = this._countReversals(recent.map((p) => p.tipX), avgPalm * 0.14);
          const iSpanX = (Math.max(...recent.map((p) => p.tipX)) - Math.min(...recent.map((p) => p.tipX))) / avgPalm;
          const iSpanY = (Math.max(...recent.map((p) => p.tipY)) - Math.min(...recent.map((p) => p.tipY))) / avgPalm;
          if (iReversals >= 2 && iSpanX > 0.65 && iSpanY > 0.35) {
            return buildPrediction('Z', 'Z', 'Z', mode, 0.83, {
              svgKey: 'Z',
              source: 'motion',
              instant: true,
            });
          }
        }
      }

      return null;
    }

    _countReversals(values, minDelta) {
      let dir = 0;
      let reversals = 0;
      let anchor = values[0];
      for (let i = 1; i < values.length; i++) {
        const diff = values[i] - anchor;
        if (Math.abs(diff) < minDelta) continue;
        const nextDir = diff > 0 ? 1 : -1;
        if (dir !== 0 && nextDir !== dir) {
          reversals += 1;
        }
        dir = nextDir;
        anchor = values[i];
      }
      return reversals;
    }

    _circularityScore(points, avgPalm) {
      if (points.length < 8) return 0;
      const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
      const cy = points.reduce((s, p) => s + p.y, 0) / points.length;

      let totalAngle = 0;
      let prevAngle = Math.atan2(points[0].y - cy, points[0].x - cx);
      let meanRadius = 0;

      for (let i = 1; i < points.length; i++) {
        const r = Math.hypot(points[i].x - cx, points[i].y - cy) / avgPalm;
        meanRadius += r;
        const angle = Math.atan2(points[i].y - cy, points[i].x - cx);
        let dA = angle - prevAngle;
        while (dA > Math.PI) dA -= Math.PI * 2;
        while (dA < -Math.PI) dA += Math.PI * 2;
        totalAngle += dA;
        prevAngle = angle;
      }

      meanRadius /= points.length - 1;
      if (meanRadius < 0.18) return 0;
      // Full circle ~ 2*PI rad (6.28). Score scales smoothly toward 1.0 around 270°+
      return Math.min(1, Math.abs(totalAngle) / (Math.PI * 1.8));
    }
  }

  /**
   * Majority-vote temporal smoother prevents single noisy frames from wiping out
   * hold-to-confirm progress while keeping responsiveness crisp.
   */
  class SignSmoother {
    constructor(windowSize = 8, minVotes = 4) {
      this.windowSize = windowSize;
      this.minVotes = minVotes;
      this.buffer = [];
    }

    reset() {
      this.buffer = [];
    }

    update(pred) {
      this.buffer.push(pred || null);
      if (this.buffer.length > this.windowSize) {
        this.buffer.shift();
      }

      const counts = new Map();
      const latestMap = new Map();
      for (const item of this.buffer) {
        if (!item) continue;
        counts.set(item.key, (counts.get(item.key) || 0) + 1);
        latestMap.set(item.key, item);
      }

      let bestKey = null;
      let bestCount = 0;
      for (const [k, count] of counts.entries()) {
        if (count > bestCount) {
          bestCount = count;
          bestKey = k;
        }
      }

      if (!bestKey || bestCount < this.minVotes) return null;
      const chosen = latestMap.get(bestKey);
      return {
        ...chosen,
        voteRatio: bestCount / this.buffer.length,
        confidence: Math.min(0.99, (chosen.confidence || 0.8) * (0.85 + 0.15 * (bestCount / this.buffer.length))),
      };
    }
  }

  /**
   * Draw clean neon-accented 21-point hand skeleton onto overlay canvas.
   */
  function drawHandSkeleton(ctx, lm, width, height, options = {}) {
    if (!ctx || !lm || lm.length < 21) return;
    const lineColor = options.lineColor || '#38bdf8';
    const tipColor = options.tipColor || '#10b981';
    const pointColor = options.pointColor || '#f8fafc';
    const mirror = Boolean(options.mirror);

    const mapX = (x) => (mirror ? (1 - x) * width : x * width);
    const mapY = (y) => y * height;

    ctx.save();
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = lineColor;

    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(mapX(lm[a].x), mapY(lm[a].y));
      ctx.lineTo(mapX(lm[b].x), mapY(lm[b].y));
      ctx.stroke();
    }

    for (let i = 0; i < lm.length; i++) {
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(mapX(lm[i].x), mapY(lm[i].y), isTip ? 5.2 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? tipColor : pointColor;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw subtle motion trajectory ribbon behind the active hand.
   */
  function drawMotionTrail(ctx, trail, width, height, mirror = false) {
    if (!ctx || !trail || trail.length < 3) return;
    const mapX = (x) => (mirror ? (1 - x) * width : x * width);
    const mapY = (y) => y * height;

    ctx.save();
    for (let i = 1; i < trail.length; i++) {
      const alpha = (i / trail.length) * 0.65;
      ctx.strokeStyle = `rgba(244, 63, 94, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2 + (i / trail.length) * 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mapX(trail[i - 1].x), mapY(trail[i - 1].y));
      ctx.lineTo(mapX(trail[i].x), mapY(trail[i].y));
      ctx.stroke();
    }
    ctx.restore();
  }

  window.ASLClassifier = {
    HAND_CONNECTIONS,
    classifyHandLandmarks,
    classifyTwoHands,
    MotionTracker,
    SignSmoother,
    drawHandSkeleton,
    drawMotionTrail,
    extractFeatures,
  };
})();
