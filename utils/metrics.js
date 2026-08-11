//Prometheus instrumentation.
//
//Two things are worth measuring here. The RED signals (rate, errors, duration)
//describe what callers experience. The cache counters describe why: the graph
//endpoints were rebuilding state per request, and a hit ratio is the number
//that tells you whether the read-through caches are actually working.
const client = require("prom-client");

const register = new client.Registry();
register.setDefaultLabels({ service: "nodemesh" });

//Event-loop lag matters on a single-threaded server doing BFS on the hot path.
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request latency by route and status",
  labelNames: ["method", "route", "status"],
  //Bucketed for a range that spans a Redis hit (~1ms) to a cold graph
  //rebuild (seconds), so p99 stays meaningful at both ends.
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [register],
});

const cacheOperations = new client.Counter({
  name: "graph_cache_operations_total",
  help: "Graph cache lookups by key type and outcome",
  labelNames: ["key", "result"],
  registers: [register],
});

const graphRebuilds = new client.Counter({
  name: "graph_rebuilds_total",
  help: "Full graph rebuilds from MySQL (each is an O(V+E) miss)",
  registers: [register],
});

function recordCache(key, hit) {
  cacheOperations.inc({ key: key, result: hit ? "hit" : "miss" });
}

module.exports = {
  register,
  httpRequestDuration,
  cacheOperations,
  graphRebuilds,
  recordCache,
};
