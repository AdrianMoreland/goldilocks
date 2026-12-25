import { handleRequest, type GateEnv } from "./gate";
import { withProductFallback } from "./pages";
import { withOldAddressRedirects } from "./redirects";

export default {
  fetch: (request: Request, env: GateEnv) => handleRequest(request, { ...env, ASSETS: withOldAddressRedirects(withProductFallback(env.ASSETS)) }),
};
