import * as z from "zod";

// Zod probes for `eval` to compile schemas, which the Content-Security-Policy reports. This must
// run before any schema is created, hence the dynamic import of everything else.
z.config({ jitless: true });
const { mount } = await import("./app.ts");

const root = document.querySelector("#app");
if (root) mount(root);
