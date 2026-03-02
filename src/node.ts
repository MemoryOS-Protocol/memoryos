/**
 * Stable node identity for this running instance.
 * Generated once at startup — used in /v1/node/info and export snapshots.
 */

import { config } from "./config.js";

export const nodeId = crypto.randomUUID();
export const nodeName = config.node.name;
