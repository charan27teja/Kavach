// How often one person may call, write or remind. For a demonstration these limits are off: PEHARA_LIMITS=off, which the server
// uses unless it is told PEHARA_LIMITS=on. Two things are never switched off: the wrong passwords that are counted at the door
// (src/front-door.ts), and the brakes below, which no person reaches and which stop two machines that answer each other for ever.
export const limited = (env: Record<string, string | undefined> = process.env) => env.PEHARA_LIMITS?.trim().toLowerCase() !== "off";
/** `usual` with limits, `brake` without. */
export const most = (usual: number, brake = Infinity) => (limited() ? usual : brake);
