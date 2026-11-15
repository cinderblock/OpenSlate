import { createLocalStore } from "./localStore";
import { isReportedAs, type OrgKeys, orgKeysFrom } from "./orgKeys";
import type { Catalog } from "./query";

/** The organizations' keys the default catalog vouches for, kept in this browser (orgKeys.ts). */
export const orgKeysStore = createLocalStore<OrgKeys>("openslate.orgKeys.v1", {}, (raw) =>
  typeof raw === "object" &&
  raw !== null &&
  !Array.isArray(raw) &&
  Object.values(raw).every(isReportedAs)
    ? (raw as OrgKeys)
    : undefined,
);

/** Record what the default catalog says about organizations' keys. */
export function rememberOrgKeys(catalog: Pick<Catalog, "entries">): void {
  orgKeysStore.set((known) => orgKeysFrom(catalog, known));
}
