/**
 * Lightweight, zero-dependency deterministic property-based testing &
 * finite-domain exhaustive verification harness.
 */

type Prng = () => number;

type Arbitrary<T> = {
  generate: (rng: Prng) => T;
  shrink?: (value: T) => Iterable<T>;
};

const MODULUS = 4_294_967_296;

const createRng = (seed: number): Prng => {
  let state = Math.abs(Math.trunc(seed)) % MODULUS;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % MODULUS;
    return state / MODULUS;
  };
};

const shrinkNumber = (value: number): number[] => {
  if (!Number.isFinite(value) || value === 0) {
    return [];
  }
  const out = [0];
  if (value < 0) {
    out.push(-value);
  }
  let current = Math.trunc(value / 2);
  while (current !== 0 && Math.abs(current) < Math.abs(value)) {
    out.push(current);
    current = Math.trunc(current / 2);
  }
  return out;
};

const shrinkString = (value: string): string[] => {
  if (value.length === 0) {
    return [];
  }
  const out = [""];
  if (value.length > 1) {
    const half = Math.floor(value.length / 2);
    out.push(value.slice(0, half), value.slice(half));
  }
  for (let i = 0; i < Math.min(value.length, 8); i += 1) {
    out.push(value.slice(0, i) + value.slice(i + 1));
  }
  return out;
};

const shrinkArray = <T>(
  value: readonly T[],
  shrinkItem?: (item: T) => Iterable<T>
): T[][] => {
  if (value.length === 0) {
    return [];
  }
  const out: T[][] = [[]];
  if (value.length > 1) {
    const half = Math.floor(value.length / 2);
    out.push(value.slice(0, half), value.slice(half));
  }
  for (let i = 0; i < Math.min(value.length, 8); i += 1) {
    out.push([...value.slice(0, i), ...value.slice(i + 1)]);
  }
  if (shrinkItem) {
    for (let i = 0; i < Math.min(value.length, 6); i += 1) {
      for (const smaller of shrinkItem(value[i] as T)) {
        const next = [...value];
        next[i] = smaller;
        out.push(next);
      }
    }
  }
  return out;
};

const shrinkBoolean = (value: boolean): boolean[] => (value ? [false] : []);

const arb = {
  array: <T>(
    item: Arbitrary<T>,
    options: { maxLength?: number; minLength?: number } = {}
  ): Arbitrary<T[]> => {
    const min = options.minLength ?? 0;
    const max = options.maxLength ?? 12;
    return {
      generate: (rng) => {
        const len = min + Math.floor(rng() * (max - min + 1));
        return Array.from({ length: len }, () => item.generate(rng));
      },
      shrink: (value) =>
        [...shrinkArray(value, item.shrink)].filter(
          (candidate) => candidate.length >= min
        ),
    };
  },

  boolean: (): Arbitrary<boolean> => ({
    generate: (rng) => rng() < 0.5,
    shrink: shrinkBoolean,
  }),

  constant: <T>(value: T): Arbitrary<T> => ({
    generate: () => value,
  }),

  constantFrom: <T>(...values: readonly T[]): Arbitrary<T> => ({
    generate: (rng) => values[Math.floor(rng() * values.length)] as T,
  }),

  double: (
    options: {
      max?: number;
      min?: number;
      noNaN?: boolean;
      noDefaultInfinity?: boolean;
    } = {}
  ): Arbitrary<number> => {
    const min = options.min ?? -100;
    const max = options.max ?? 100;
    return {
      generate: (rng) => {
        const roll = rng();
        if (!options.noNaN && roll < 0.04) {
          return Number.NaN;
        }
        if (!options.noDefaultInfinity && roll < 0.08) {
          return rng() < 0.5
            ? Number.POSITIVE_INFINITY
            : Number.NEGATIVE_INFINITY;
        }
        return min + rng() * (max - min);
      },
      shrink: shrinkNumber,
    };
  },

  integer: (min = -100, max = 100): Arbitrary<number> => ({
    generate: (rng) => min + Math.floor(rng() * (max - min + 1)),
    shrink: (value) =>
      [...shrinkNumber(value)].filter((n) => n >= min && n <= max),
  }),

  transform: <A, B>(
    source: Arbitrary<A>,
    fn: (value: A) => B
  ): Arbitrary<B> => ({
    generate: (rng) => fn(source.generate(rng)),
  }),

  nat: (max = 50): Arbitrary<number> => arb.integer(0, max),

  oneOf: <T extends readonly { generate: (rng: Prng) => unknown }[]>(
    ...arbitraries: T
  ): Arbitrary<ReturnType<T[number]["generate"]>> => ({
    generate: (rng) =>
      (
        arbitraries[Math.floor(rng() * arbitraries.length)] as T[number]
      ).generate(rng) as ReturnType<T[number]["generate"]>,
  }),

  record: <T extends Record<string, unknown>>(shape: {
    [K in keyof T]: Arbitrary<T[K]>;
  }): Arbitrary<T> => {
    const entries = Object.entries(shape) as [keyof T, Arbitrary<unknown>][];
    return {
      generate: (rng) => {
        const result = {} as T;
        for (const [key, item] of entries) {
          result[key] = item.generate(rng) as T[typeof key];
        }
        return result;
      },
    };
  },

  string: (
    options: { alphabet?: string; maxLength?: number; minLength?: number } = {}
  ): Arbitrary<string> => {
    const min = options.minLength ?? 0;
    const max = options.maxLength ?? 20;
    const alphabet =
      options.alphabet ??
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-./:?=&%#中文电影第季()'";
    return {
      generate: (rng) => {
        const len = min + Math.floor(rng() * (max - min + 1));
        let out = "";
        for (let i = 0; i < len; i += 1) {
          out += alphabet[Math.floor(rng() * alphabet.length)];
        }
        return out;
      },
      shrink: (value) =>
        [...shrinkString(value)].filter((candidate) => candidate.length >= min),
    };
  },

  tuple: <T extends readonly unknown[]>(
    ...items: { [K in keyof T]: Arbitrary<T[K]> }
  ): Arbitrary<T> => ({
    generate: (rng) => items.map((item) => item.generate(rng)) as unknown as T,
  }),
};

const formatValue = (value: unknown): string => {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const assertInvariant = (condition: unknown, message: string): void => {
  if (!condition) {
    throw new Error(message);
  }
};

const runCheck = <T>(
  predicate: (value: T) => boolean,
  value: T
): Error | null => {
  try {
    if (!predicate(value)) {
      return new Error("Property returned false");
    }
    return null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Property-based check with deterministic seeding and minimal counterexample shrinking.
 */
const forAll = <T>(
  arbitrary: Arbitrary<T>,
  predicate: (value: T) => boolean,
  options: { numRuns?: number; seed?: number } = {}
): number => {
  const numRuns = options.numRuns ?? 200;
  const seed = options.seed ?? 0x5f_37_59_df;
  const rng = createRng(seed);

  for (let run = 0; run < numRuns; run += 1) {
    const sample = arbitrary.generate(rng);
    let failure = runCheck(predicate, sample);
    if (!failure) {
      continue;
    }

    let smallest = sample;
    if (arbitrary.shrink) {
      for (let depth = 0; depth < 32; depth += 1) {
        let improved = false;
        for (const candidate of arbitrary.shrink(smallest)) {
          const candidateFailure = runCheck(predicate, candidate);
          if (candidateFailure) {
            smallest = candidate;
            failure = candidateFailure;
            improved = true;
            break;
          }
        }
        if (!improved) {
          break;
        }
      }
    }

    throw new Error(
      `Property falsified after ${run + 1} run(s) [seed=${seed}]\nCounterexample: ${formatValue(smallest)}\nReason: ${failure.message}`
    );
  }
  return numRuns;
};

/**
 * Exhaustive formal verification over a finite domain.
 * Proves the invariant holds for every single state in `domain` with zero sampling gaps.
 */
const forAllExhaustive = <T>(
  domain: Iterable<T>,
  predicate: (value: T) => boolean,
  label = "exhaustive invariant"
): number => {
  let checked = 0;
  for (const state of domain) {
    const failure = runCheck(predicate, state);
    if (failure) {
      throw new Error(
        `Exhaustive invariant "${label}" falsified at state #${checked + 1}\nCounterexample: ${formatValue(state)}\nReason: ${failure.message}`
      );
    }
    checked += 1;
  }
  return checked;
};

export { arb, assertInvariant, forAll, forAllExhaustive, type Arbitrary };
