/* oxlint-disable eslint/no-bitwise -- ISO-18004 QR Galois-field and bit-packing math genuinely requires bitwise operations. */
// Live Douban `login/qrlogin_code` returns `login_url` without a rendered `img` data URL,
// and `qrcode` is not a dependency in package.json, so we encode UTF-8 Byte-mode QR SVGs locally.
type VersionSpec = {
  version: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: readonly { count: number; data: number }[];
  align: readonly number[];
};

const VERSION_SPECS: readonly VersionSpec[] = [
  {
    version: 1,
    dataCodewords: 19,
    ecPerBlock: 7,
    blocks: [{ count: 1, data: 19 }],
    align: [],
  },
  {
    version: 2,
    dataCodewords: 34,
    ecPerBlock: 10,
    blocks: [{ count: 1, data: 34 }],
    align: [6, 18],
  },
  {
    version: 3,
    dataCodewords: 55,
    ecPerBlock: 15,
    blocks: [{ count: 1, data: 55 }],
    align: [6, 22],
  },
  {
    version: 4,
    dataCodewords: 80,
    ecPerBlock: 20,
    blocks: [{ count: 1, data: 80 }],
    align: [6, 26],
  },
  {
    version: 5,
    dataCodewords: 108,
    ecPerBlock: 26,
    blocks: [{ count: 1, data: 108 }],
    align: [6, 30],
  },
  {
    version: 6,
    dataCodewords: 136,
    ecPerBlock: 18,
    blocks: [{ count: 2, data: 68 }],
    align: [6, 34],
  },
  {
    version: 7,
    dataCodewords: 156,
    ecPerBlock: 20,
    blocks: [{ count: 2, data: 78 }],
    align: [6, 22, 38],
  },
  {
    version: 8,
    dataCodewords: 194,
    ecPerBlock: 24,
    blocks: [{ count: 2, data: 97 }],
    align: [6, 24, 42],
  },
  {
    version: 9,
    dataCodewords: 232,
    ecPerBlock: 30,
    blocks: [{ count: 2, data: 116 }],
    align: [6, 26, 46],
  },
  {
    version: 10,
    dataCodewords: 274,
    ecPerBlock: 18,
    blocks: [
      { count: 2, data: 68 },
      { count: 2, data: 69 },
    ],
    align: [6, 28, 50],
  },
];

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const gfMultiply = (a: number, b: number): number => {
  let x = a;
  let y = b;
  let result = 0;
  for (let bit = 0; bit < 8; bit += 1) {
    if ((y & 1) !== 0) {
      result ^= x;
    }
    const carry = (x & 0x80) !== 0;
    x = (x << 1) & 0xff;
    if (carry) {
      x ^= 0x1d;
    }
    y >>= 1;
  }
  return result;
};

const makeZeroArray = (length: number): number[] =>
  Array.from({ length }, () => 0);

const rsGenerator = (degree: number): number[] => {
  let poly = [1];
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    const next = makeZeroArray(poly.length + 1);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] = (next[j] ?? 0) ^ (poly[j] ?? 0);
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMultiply(poly[j] ?? 0, root);
    }
    poly = next;
    root = gfMultiply(root, 2);
  }
  return poly;
};

const rsRemainder = (data: readonly number[], ecLength: number): number[] => {
  const gen = rsGenerator(ecLength);
  const buffer = [...data, ...makeZeroArray(ecLength)];
  for (let i = 0; i < data.length; i += 1) {
    const factor = buffer[i] ?? 0;
    if (factor === 0) {
      continue;
    }
    for (let j = 1; j < gen.length; j += 1) {
      buffer[i + j] = (buffer[i + j] ?? 0) ^ gfMultiply(gen[j] ?? 0, factor);
    }
  }
  return buffer.slice(data.length);
};

const encodeCodewords = (bytes: Uint8Array, spec: VersionSpec): number[] => {
  const countBits = spec.version <= 9 ? 8 : 16;
  const bits: number[] = [];
  const pushBits = (value: number, width: number) => {
    for (let shift = width - 1; shift >= 0; shift -= 1) {
      bits.push((value >>> shift) & 1);
    }
  };

  // Byte mode indicator (0100) + character byte length + payload bytes
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (const byte of bytes) {
    pushBits(byte, 8);
  }

  const maxBits = spec.dataCodewords * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataWords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | (bits[i + b] ?? 0);
    }
    dataWords.push(byte);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataWords.length < spec.dataCodewords) {
    dataWords.push(padBytes[padIdx % 2] ?? 0xec);
    padIdx += 1;
  }

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (const group of spec.blocks) {
    for (let i = 0; i < group.count; i += 1) {
      const slice = dataWords.slice(offset, offset + group.data);
      offset += group.data;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        interleaved.push(block[i] ?? 0);
      }
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const block of ecBlocks) {
      interleaved.push(block[i] ?? 0);
    }
  }
  return interleaved;
};

const formatBits = (mask: number): number => {
  // Error Correction Level L = 01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  const poly = 0x5_37;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if (((rem >>> bit) & 1) !== 0) {
      rem ^= poly << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x54_12;
};

const versionBits = (version: number): number => {
  let rem = version << 12;
  const poly = 0x1f_25;
  for (let bit = 17; bit >= 12; bit -= 1) {
    if (((rem >>> bit) & 1) !== 0) {
      rem ^= poly << (bit - 12);
    }
  }
  return (version << 12) | rem;
};

const makeGrid = (size: number) =>
  Array.from({ length: size }, () => Array.from({ length: size }, () => false));

const reserveFormatAreas = (
  size: number,
  fixed: boolean[][],
  setFixed: (r: number, c: number, dark: boolean) => void
) => {
  setFixed(size - 8, 8, true);
  for (let i = 0; i <= 8; i += 1) {
    if (!fixed[8]?.[i]) {
      setFixed(8, i, false);
    }
    if (!fixed[i]?.[8]) {
      setFixed(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    if (!fixed[8]?.[i]) {
      setFixed(8, i, false);
    }
  }
  for (let i = size - 7; i < size; i += 1) {
    if (!fixed[i]?.[8]) {
      setFixed(i, 8, false);
    }
  }
};

const placeBasePatterns = (
  spec: VersionSpec
): { modules: boolean[][]; fixed: boolean[][] } => {
  const size = 17 + 4 * spec.version;
  const modules = makeGrid(size);
  const fixed = makeGrid(size);

  const setFixed = (r: number, c: number, dark: boolean) => {
    const rowMod = modules[r];
    const rowFix = fixed[r];
    if (rowMod && rowFix && c >= 0 && c < size) {
      rowMod[c] = dark;
      rowFix[c] = true;
    }
  };

  const placeFinderWithSeparator = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) {
          continue;
        }
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inside &&
          (r === 0 ||
            r === 6 ||
            c === 0 ||
            c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(rr, cc, dark);
      }
    }
  };

  placeFinderWithSeparator(0, 0);
  placeFinderWithSeparator(0, size - 7);
  placeFinderWithSeparator(size - 7, 0);

  for (const r of spec.align) {
    for (const c of spec.align) {
      if (fixed[r]?.[c]) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(r + dr, c + dc, dark);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i += 1) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  reserveFormatAreas(size, fixed, setFixed);

  if (spec.version >= 7) {
    const bits = versionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFixed(a, b, dark);
      setFixed(b, a, dark);
    }
  }

  return { fixed, modules };
};

const writeDataBits = (
  modules: boolean[][],
  fixed: boolean[][],
  codewords: readonly number[]
): void => {
  const size = modules.length;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5;
    }
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let colOffset = 0; colOffset < 2; colOffset += 1) {
        const c = right - colOffset;
        if (fixed[r]?.[c]) {
          continue;
        }
        let dark = false;
        if (bitIdx < totalBits) {
          const word = codewords[bitIdx >>> 3] ?? 0;
          dark = ((word >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        const row = modules[r];
        if (row) {
          row[c] = dark;
        }
      }
    }
    upward = !upward;
  }
};

const maskBit = (mask: number, r: number, c: number): boolean => {
  switch (mask) {
    case 0: {
      return (r + c) % 2 === 0;
    }
    case 1: {
      return r % 2 === 0;
    }
    case 2: {
      return c % 3 === 0;
    }
    case 3: {
      return (r + c) % 3 === 0;
    }
    case 4: {
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    }
    case 5: {
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    }
    case 6: {
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
    default: {
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }
};

const applyFormatAndMask = (
  base: boolean[][],
  fixed: boolean[][],
  mask: number
): boolean[][] => {
  const size = base.length;
  const grid = base.map((row, r) =>
    row.map((cell, c) => (fixed[r]?.[c] ? cell : cell !== maskBit(mask, r, c)))
  );
  const fmt = formatBits(mask);
  const bitAt = (idx: number) => ((fmt >>> idx) & 1) === 1;
  const setCell = (r: number, c: number, dark: boolean) => {
    const row = grid[r];
    if (row) {
      row[c] = dark;
    }
  };
  for (let i = 0; i <= 5; i += 1) {
    setCell(8, i, bitAt(14 - i));
    setCell(size - 1 - i, 8, bitAt(i));
  }
  setCell(8, 7, bitAt(8));
  setCell(8, 8, bitAt(7));
  setCell(7, 8, bitAt(6));
  for (let i = 9; i <= 14; i += 1) {
    setCell(14 - i, 8, bitAt(14 - i));
  }
  setCell(size - 7, 8, bitAt(6));
  for (let i = 0; i <= 7; i += 1) {
    setCell(8, size - 8 + i, bitAt(7 - i));
  }
  return grid;
};

const measureLinePenalty = (
  size: number,
  readCell: (primary: number, secondary: number) => boolean
): number => {
  let score = 0;
  for (let i = 0; i < size; i += 1) {
    let runColor = readCell(i, 0);
    let runLen = 0;
    for (let j = 0; j < size; j += 1) {
      const dark = readCell(i, j);
      if (dark === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) {
          score += 3 + (runLen - 5);
        }
        runColor = dark;
        runLen = 1;
      }
    }
    if (runLen >= 5) {
      score += 3 + (runLen - 5);
    }
  }
  return score;
};

const penaltyScore = (grid: boolean[][]): number => {
  const size = grid.length;
  let score =
    measureLinePenalty(size, (r, c) => grid[r]?.[c] ?? false) +
    measureLinePenalty(size, (c, r) => grid[r]?.[c] ?? false);

  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const v = grid[r]?.[c] ?? false;
      if (v) {
        darkCount += 1;
      }
      if (
        r < size - 1 &&
        c < size - 1 &&
        grid[r]?.[c + 1] === v &&
        grid[r + 1]?.[c] === v &&
        grid[r + 1]?.[c + 1] === v
      ) {
        score += 3;
      }
    }
  }

  const percent = (darkCount * 100) / (size * size);
  const prev5 = Math.floor(percent / 5) * 5;
  const next5 = prev5 + 5;
  score += Math.min(Math.abs(prev5 - 50), Math.abs(next5 - 50)) * 2;
  return score;
};

const selectVersion = (byteLength: number): VersionSpec => {
  for (const spec of VERSION_SPECS) {
    const headerBits = 4 + (spec.version <= 9 ? 8 : 16);
    const capacity = Math.floor((spec.dataCodewords * 8 - headerBits) / 8);
    if (byteLength <= capacity) {
      return spec;
    }
  }
  throw new Error("QR payload exceeds maximum capacity");
};

const encodeQrMatrix = (text: string): boolean[][] => {
  if (!text) {
    throw new Error("QR payload cannot be empty");
  }
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const codewords = encodeCodewords(bytes, spec);
  const { fixed, modules } = placeBasePatterns(spec);
  writeDataBits(modules, fixed, codewords);

  let bestGrid: boolean[][] | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = applyFormatAndMask(modules, fixed, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }
  return bestGrid ?? modules;
};

const matrixToSvgPath = (matrix: readonly (readonly boolean[])[]): string => {
  const parts: string[] = [];
  for (let r = 0; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (!row) {
      continue;
    }
    for (let c = 0; c < row.length; c += 1) {
      if (row[c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return parts.join("");
};

export { encodeQrMatrix, matrixToSvgPath };
