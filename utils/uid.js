const crypto = require("crypto");

//Identifiers name posts, comments, friend requests and uploaded files, and on
//every endpoint that takes one they are the only thing between a caller and
//another user's rows.
//
//The previous implementation was performance.now() concatenated with
//Math.random(). Both halves are weak: the timestamp is monotonic, so ids
//issued near each other shared a long common prefix and leaked when they were
//created, and Math.random() is not a cryptographic generator, so its output is
//predictable from enough observed values. Together they made ids guessable by
//anyone who had seen a few.
//
//randomBytes draws from the platform CSPRNG. 16 bytes encoded base64url gives
//a 22-character URL-safe id with a collision probability that stays negligible
//far beyond any volume this application will see.
function uid() {
  return crypto.randomBytes(16).toString("base64url");
}

module.exports = { uid };
