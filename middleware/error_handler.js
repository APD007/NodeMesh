//Models reject with plain strings for conditions the caller is allowed to know
//about. Those strings are curated here together with the status they map to,
//so a message only reaches a client if it appears in this table. Anything else
//-- a mysql driver error, a TypeError, an undefined rejection -- is treated as
//an internal fault: logged in full on the server, reported generically to the
//caller.
const CLIENT_ERRORS = {
  "Username Already Taken": 400,
  "Users not found": 400,
  "Password Incorrect": 401,
  "Invalid Username or Password": 401,
  "Not Authorized": 403,
  "User Not Found": 404,
  "No Post with such id exists": 404,
  "Post with such id does not exist": 404,
};

//Unknown route. Express's default handler answers with an HTML page, which
//breaks the JSON contract every other route upholds.
function not_found(request, response) {
  return response.status(404).json({
    success: false,
    error: "Not Found",
    results: null,
  });
}

//Terminal error middleware. Express identifies it by its four-parameter
//signature, so `next` must stay even though it is unused.
// eslint-disable-next-line no-unused-vars
function error_handler(error, request, response, next) {
  if (typeof error === "string" && CLIENT_ERRORS[error] !== undefined) {
    return response.status(CLIENT_ERRORS[error]).json({
      success: false,
      error: error,
      results: null,
    });
  }

  //Express and its body parsers raise errors carrying an HTTP status and an
  //`expose` flag marking the message as safe to show. A body over the size
  //limit or a malformed JSON payload arrives this way, and both are the
  //caller's fault -- reporting them as 500 would wrongly blame the server.
  //Only expose === true is honoured, so a 5xx from a dependency still falls
  //through to the generic branch below.
  if (
    error &&
    error.expose === true &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return response.status(error.status).json({
      success: false,
      error: error.message,
      results: null,
    });
  }

  //Everything below is unexpected. Controllers previously serialised these
  //straight into the response body, so a failed query returned the mysql
  //error verbatim -- SQL text, table and column names, and the driver's
  //errno -- handing an attacker a free description of the schema. It is now
  //logged server-side only.
  console.error("[error]", request.method, request.originalUrl, error);

  return response.status(500).json({
    success: false,
    error: "Internal Server Error",
    results: null,
  });
}

module.exports = { not_found, error_handler, CLIENT_ERRORS };
