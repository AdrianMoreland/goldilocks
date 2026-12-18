import { handleRequest, type GateEnv } from "./gate";

export default {
  fetch: (request: Request, env: GateEnv) => handleRequest(request, env),
};
