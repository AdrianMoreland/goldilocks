import { handleRequest, type GateEnv } from "./gate";
import { withProductFallback } from "./pages";

export default {
  fetch: (request: Request, env: GateEnv) => handleRequest(request, { ...env, ASSETS: withProductFallback(env.ASSETS) }),
};
