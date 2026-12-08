// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  encodeQrMatrix,
  matrixToSvgPath,
} from "@/shared/components/login-modal/qr-matrix";

const FINDER = [
  [1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1],
];

const matchesFinderAt = (matrix: boolean[][], row: number, col: number) =>
  FINDER.every((expectedRow, r) =>
    expectedRow.every((val, c) => matrix[row + r]?.[col + c] === (val === 1))
  );

describe("qr-matrix", () => {
  it("produces a valid ISO-18004 Version 1 21x21 matrix with finder, timing, and dark module", () => {
    const matrix = encodeQrMatrix("HI");
    const timingMatches = [8, 9, 10, 11, 12].every((i) => {
      const dark = i % 2 === 0;
      return matrix[6]?.[i] === dark && matrix[i]?.[6] === dark;
    });

    expect({
      bottomLeftFinder: matchesFinderAt(matrix, 14, 0),
      colLengthsValid: matrix.every((row) => row.length === 21),
      darkModule: matrix[13]?.[8],
      rows: matrix.length,
      timingMatches,
      topLeftFinder: matchesFinderAt(matrix, 0, 0),
      topRightFinder: matchesFinderAt(matrix, 0, 14),
    }).toStrictEqual({
      bottomLeftFinder: true,
      colLengthsValid: true,
      darkModule: true,
      rows: 21,
      timingMatches: true,
      topLeftFinder: true,
      topRightFinder: true,
    });
  });

  it("scales cleanly to higher QR versions for full Douban QR login URLs and generates an SVG path", () => {
    const urlA =
      "https://accounts.douban.com/accounts/login_qrcode?code=1a2b3c4d5e6f7g8h9i0j";
    const urlB =
      "https://accounts.douban.com/accounts/login_qrcode?code=9z8y7x6w5v4u3t2s1r0q";

    const matrixA = encodeQrMatrix(urlA);
    const matrixB = encodeQrMatrix(urlB);
    const path = matrixToSvgPath(matrixA);

    expect(matrixA.length).toBeGreaterThanOrEqual(29);
    expect((matrixA.length - 17) % 4).toBe(0);
    expect(matrixA).not.toStrictEqual(matrixB);
    expect(path.startsWith("M") && path.includes("h1v1h-1z")).toBeTruthy();
  });

  it("encodes UTF-8 strings safely and throws on empty input", () => {
    const matrix = encodeQrMatrix("https://douban.com/豆瓣");
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(() => encodeQrMatrix("")).toThrow("QR payload cannot be empty");
  });
});
