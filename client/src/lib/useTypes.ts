export type Runner = (job: () => Promise<void | string>) => Promise<void>;
