import path from "node:path";
import { buildApp } from "./app";

const port = Number(process.env.RECIPE_SERVER_PORT ?? 8787);
const dataDir = path.resolve(process.env.RECIPE_DATA_DIR ?? "data");

const app = await buildApp({ dataDir });
// Local only: this server reaches out to other sites for you, so it is not offered to the network.
await app.listen({ port, host: "127.0.0.1" });
console.log(`Recipe server on http://127.0.0.1:${port}, saving to ${dataDir}`);
