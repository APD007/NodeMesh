const jwt = require("jsonwebtoken");

//Mints the token shape verify_token expects. The application sends it in a
//bespoke `access_token` header rather than Authorization: Bearer.
function token_for(username) {
  return jwt.sign({ username: username }, process.env.SIGN_SECRET, {
    expiresIn: "1h",
  });
}

module.exports = { token_for };
