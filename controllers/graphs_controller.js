const Graph = require("../models/graph");

//Get Friends
module.exports.getFriends = async function (request, response, next) {
  let username = request.auth.username;
  Graph.getFriends({ username })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
//Get Extended Friends
module.exports.getExtendedFriends = async function (request, response, next) {
  let username = request.auth.username;
  Graph.getExtendedFriends({ username })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
//Get Recommendations
module.exports.getRecommendations = async function (request, response, next) {
  let username = request.auth.username;
  Graph.getRecommendations({ username })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
