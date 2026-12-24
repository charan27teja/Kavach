import { mkdirSync } from "node:fs";
import { operations } from "./operations.ts";

mkdirSync("var", { recursive:true });
const port = Number(process.env.PORT ?? 3220);
const app = operations({ file:":memory:", exercise:true, localSetup:true, commandFile:"var/command-exercise.sqlite" });
app.listen(port,"127.0.0.1", () => console.log("Kavach · local exercise · http://127.0.0.1:" + port + "/admin"));
