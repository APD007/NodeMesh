//Builds a middleware that checks one part of the request against a schema.
//
//The parsed result is written back over the source, so downstream code sees
//coerced and trimmed values rather than whatever arrived on the wire. Zod
//object schemas strip unknown keys by default, which also means a caller
//cannot smuggle extra fields through to a model.
function validate_request(schema, source) {
  const part = source || "body";
  return function (request, response, next) {
    const result = schema.safeParse(request[part]);
    if (!result.success) {
      //Report every failing field at once rather than one per round trip.
      const details = result.error.issues.map(function (issue) {
        const path = issue.path.join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      });
      return response.status(400).json({
        success: false,
        error: details.join("; "),
        results: null,
      });
    }
    request[part] = result.data;
    return next();
  };
}

module.exports = validate_request;
