//Process entry point. Loads configuration, then binds the application built
//in app.js to a port.
require("dotenv").config();

const app = require("./app");

const port = process.env.PORT;

const server = app.listen(port, function () {
  console.log(`Server is running on port ${port}`);
});

//app.listen does not pass startup failures to its callback -- it emits them on
//the server. The previous callback took an `err` argument that was never
//populated, so a failure to bind (a port already in use, for example) surfaced
//as an uncaught exception instead of the intended message. It then called
//console.err, which does not exist, and would have thrown a second time.
server.on("error", function (error) {
  console.error(`Error in starting the server: ${error.message}`);
  process.exit(1);
});

module.exports = server;
