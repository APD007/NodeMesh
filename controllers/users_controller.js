//Import User Model
const User = require("../models/user");

//Controller Actions
//signup
module.exports.signUp = async function (request, response, next) {
  let form_data = {
    username: request.body.username,
    email: request.body.email,
    password: request.body.password,
  };
  User.signUp(form_data)
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results,
      });
    })
    .catch(next);
};

//login
module.exports.login = async function (request, response, next) {
  User.login(request.body)
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results,
      });
    })
    .catch(next);
};

//Get all Users
module.exports.getAllUsers = async function (request, response, next) {
  User.getAllUsers()
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
//Get One User (Authenticated Request)
module.exports.getUser = async function (request, response, next) {
  const username = request.params.username;
  if (!username) {
    return response.status(404).json({
      success: false,
      error: "Not Found",
      results: null,
    });
  }
  User.getUser(username)
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results,
      });
    })
    .catch(next);
};
