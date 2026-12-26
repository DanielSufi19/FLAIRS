import { mkdir, writeFile } from "node:fs/promises";

function backendOrigin(value) {
  const address = new URL(value?.trim());
  if (address.protocol !== "https:" || address.username || address.password ||
      address.pathname !== "/" || address.search || address.hash) {
    throw new Error("Use an HTTPS origin without a path, query, credentials, or fragment.");
  }
  return address.origin;
}

let origin;
try {
  origin = backendOrigin(process.env.FLAIRS_BACKEND_URL);
} catch {
  console.error("Set FLAIRS_BACKEND_URL to the Render HTTPS URL, such as https://flairs-demo.onrender.com.");
  process.exitCode = 1;
}

if (origin) {
  const output = new URL("../../netlify-public/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL("_redirects", output), "/* " + origin + "/:splat 200!\n");
}

