const { pool } = require("../config/db");

//Controller Actions
module.exports.index = async function (request, response, next) {
  return response.status(200).json({
    success: true,
    error: null,
    results: "Server is Up and Running",
  });
};

//Liveness: the process is running and can answer. Deliberately checks no
//dependency, so an orchestrator does not restart a healthy process because
//the database is briefly unreachable.
module.exports.health = async function (request, response, next) {
  return response.status(200).json({
    success: true,
    error: null,
    results: { status: "ok", uptime_seconds: Math.floor(process.uptime()) },
  });
};

//Readiness: the process can serve traffic, which here means it can reach
//MySQL. Answers 503 when it cannot, so a load balancer stops sending work
//rather than letting requests fail one at a time.
module.exports.ready = async function (request, response, next) {
  pool.query("SELECT 1", [], function (error) {
    if (error) {
      return response.status(503).json({
        success: false,
        error: "Dependencies unavailable",
        results: { database: "unavailable" },
      });
    }
    return response.status(200).json({
      success: true,
      error: null,
      results: { database: "ok" },
    });
  });
};
