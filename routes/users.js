//Library Imports
const express = require("express");
//Local Imports
const usersController = require("../controllers/users_controller");
const { verify_token } = require("../utils/verify_token");
const validate_request = require("../middleware/validate_request");
const schemas = require("../validation/schemas");

//Create Router
const router = express.Router();

//Define Routes
router.post(
  "/signUp",
  validate_request(schemas.signUp),
  usersController.signUp
);
router.post("/login", validate_request(schemas.login), usersController.login);
router.get("/getAllUsers", verify_token, usersController.getAllUsers);
router.get(
  "/getUser/:username",
  [verify_token, validate_request(schemas.usernameParam, "params")],
  usersController.getUser
);

//Exports
module.exports = router;
