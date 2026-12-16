import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function loadRootEnv(filePath: string) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    // Strip inline comments only if unquoted
    if (
      !(val.startsWith('"') && val.endsWith('"')) &&
      !(val.startsWith("'") && val.endsWith("'"))
    ) {
      const commentMatch = val.match(/(?:^|\s)#/);
      if (commentMatch && commentMatch.index !== undefined) {
        val = val.slice(0, commentMatch.index).trim();
      }
    } else {
      val = val.slice(1, -1);
    }
    if (val !== "") {
      process.env[key] = val;
    }
  }
}

// Load root `.env` first, then let non-empty values in `.env.local` override
loadRootEnv(path.resolve(process.cwd(), "../..", ".env"));
loadRootEnv(path.resolve(process.cwd(), "../..", ".env.local"));

const nextConfig: NextConfig = {
  transpilePackages: ["@mpp/crypto", "@mpp/db", "@mpp/meta"],
};

export default nextConfig;
