import { operations } from "./operations.ts";

// No .env loading, external channels, AI requests or persistent storage.
const app = operations({ file: ":memory:", exercise: true, localSetup: true });
const port = Number(process.env.PORT ?? 3100);
app.listen(port, "127.0.0.1", () => {
  console.log("Kavach exercise only · http://127.0.0.1:" + port + " · see docs/shared-api.md");
});
