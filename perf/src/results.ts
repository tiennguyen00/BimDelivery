/** What `measure.ts` writes and `report.ts` reads, one file per device. */

export const DEVICES = ['phone', 'desktop'] as const;
export type Device = (typeof DEVICES)[number];

export const isDevice = (value: unknown): value is Device =>
  DEVICES.some((device) => device === value);

export type Metrics = {
  /** Largest Contentful Paint, in ms: when the main content is visible. */
  readonly lcp: number;
  /** Cumulative Layout Shift: how much the page jumps while loading. */
  readonly cls: number;
  /** Total Blocking Time, in ms: how long the page ignores a tap. */
  readonly tbt: number;
  /** Lighthouse's own performance score, 0 to 100. */
  readonly score: number;
};

export type PageResult = {
  readonly name: string;
  readonly path: string;
} & (
  | { readonly ok: true; readonly metrics: Metrics }
  | { readonly ok: false; readonly problem: string }
);

export type DeviceResults = {
  readonly device: Device;
  readonly measuredAt: string;
  readonly lighthouse: string;
  readonly pages: readonly PageResult[];
};
