//Library Imports
const express = require("express");
//Local Imports
const indexController = require("../controllers/index_controller");

//Create Router
const router = express.Router();

//Define Routes
router.get("/", indexController.index);
//Unauthenticated by design: a probe cannot hold a token, and neither route
//discloses anything beyond whether the process and its database are up.
router.get("/health", indexController.health);
router.get("/ready", indexController.ready);

//Exports
module.exports = router;
