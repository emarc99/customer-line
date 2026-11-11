/** Types for the one Node builtin this app imports. Keeps `tsc` working without @types/node. */
declare module "node:crypto" {
  interface Hash {
    update(data: string, encoding?: string): Hash;
    digest(encoding: "hex"): string;
  }

  export function createHash(algorithm: "sha256"): Hash;
}
