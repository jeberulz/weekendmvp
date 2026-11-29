import { httpRouter } from "convex/server";
import { scorecardEndpoint } from "./catalogueScorecardWorker";
import { auth } from "./auth";

const http = httpRouter();

auth.addHttpRoutes(http);
for (const operation of ["inventory", "apply", "model"] as const) {
  http.route({ path: `/catalogue-scorecards/${operation}`, method: "POST", handler: scorecardEndpoint(operation) });
}

export default http;
