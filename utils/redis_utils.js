//Library Imports
const redis = require("redis");

//Seconds. setEx requires a number; reading the raw env value passed a string
//through, and an unset EXPIRY passed undefined.
const expirationTime = parseInt(process.env.EXPIRY, 10) || 3600;

//One client for the process, opened once and kept open.
//
//Every helper here previously called connect() before its operation and
//disconnect() after it, against a single shared client. That is not safe under
//any concurrency: two overlapping requests race to open and close the same
//socket, and whichever finishes first disconnects the connection the other is
//still using. It also paid a full connection handshake per cache read, which
//costs more than the lookup it was meant to accelerate.
//
//The host is configurable so the process can reach Redis somewhere other than
//localhost; createClient() with no arguments only ever resolved to 127.0.0.1.
const client = redis.createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
});

client.on("error", function (error) {
  //Do not rethrow: node-redis reconnects on its own, and an unhandled error
  //event would terminate the process over a transient blip.
  console.error("[redis]", error.message);
});

//connect() is called once and the promise reused, so concurrent callers await
//the same handshake instead of each starting their own.
let connecting = null;
function ready() {
  if (client.isOpen) {
    return Promise.resolve();
  }
  if (!connecting) {
    connecting = client.connect().catch(function (error) {
      //Allow a later call to retry rather than latching the failure forever.
      connecting = null;
      throw error;
    });
  }
  return connecting;
}

//REDIS SET
async function set(key, data) {
  await ready();
  await client.setEx(key, expirationTime, data);
}

//REDIS GET
async function get(key) {
  await ready();
  return client.get(key);
}

//REDIS EXISTS
//Presence test that transfers and parses nothing. buildGraph only needs to know
//whether the graph key is populated; GETting the whole serialised graph to
//answer that question costs an O(V+E) transfer and parse on every request.
async function exists(key) {
  await ready();
  return (await client.exists(key)) === 1;
}

//REDIS CLEAR
async function clear(key) {
  await ready();
  await client.del(key);
}

//Closes the connection so a test run or a shutdown can exit cleanly.
async function disconnect() {
  if (client.isOpen) {
    await client.quit();
  }
  connecting = null;
}

//Build Graph Utils
async function redisSetGraph(data) {
  return await set("graph", JSON.stringify(data));
}

async function redisGetGraph() {
  const value = await get("graph");
  return value === null ? null : JSON.parse(value);
}

async function redisGraphExists() {
  return await exists("graph");
}

async function redisClearGraph() {
  return await clear("graph");
}

//Shortest Path Utils
async function redisSetShortestPaths(username, map) {
  return await set(`${username}_shortest_paths`, JSON.stringify(map));
}

async function redisGetShortestPaths(username) {
  const value = await get(`${username}_shortest_paths`);
  return value === null ? null : JSON.parse(value);
}

async function redisClearShortestPaths(username) {
  return await clear(`${username}_shortest_paths`);
}

//Store Friends Utils
async function redisSetFriends(username, friends) {
  return await set(`${username}_friends`, JSON.stringify(friends));
}

async function redisGetFriends(username) {
  const value = await get(`${username}_friends`);
  return value === null ? null : JSON.parse(value);
}

async function redisClearFriends(username) {
  return await clear(`${username}_friends`);
}

//Store Extended Friends Utils
async function redisSetExtendedFriends(username, extended_friends) {
  return await set(
    `${username}_extended_friends`,
    JSON.stringify(extended_friends)
  );
}

async function redisGetExtendedFriends(username) {
  const value = await get(`${username}_extended_friends`);
  return value === null ? null : JSON.parse(value);
}

async function redisClearExtendedFriends(username) {
  return await clear(`${username}_extended_friends`);
}

//Recommend Friends Utils
async function redisSetFriendRecommendations(username, recommendations) {
  return await set(
    `${username}_friend_recommendations`,
    JSON.stringify(recommendations)
  );
}

async function redisGetFriendRecommendations(username) {
  const value = await get(`${username}_friend_recommendations`);
  return value === null ? null : JSON.parse(value);
}

async function redisClearFriendRecommendations(username) {
  return await clear(`${username}_friend_recommendations`);
}

module.exports = {
  disconnect,
  redisSetGraph,
  redisGetGraph,
  redisGraphExists,
  redisClearGraph,
  redisSetShortestPaths,
  redisGetShortestPaths,
  redisClearShortestPaths,
  redisSetFriends,
  redisGetFriends,
  redisClearFriends,
  redisSetExtendedFriends,
  redisGetExtendedFriends,
  redisClearExtendedFriends,
  redisSetFriendRecommendations,
  redisGetFriendRecommendations,
  redisClearFriendRecommendations,
};
