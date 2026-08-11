const Graph = require("../utils/DataStructures");
const { recordCache, graphRebuilds } = require("../utils/metrics");

//How many recommendations the API returns. Unbounded, this endpoint returned
//one entry per user in the graph -- 174KB for 5,000 users -- which dominated
//response time once the cache stopped being the bottleneck.
const RECOMMENDATION_LIMIT =
  parseInt(process.env.RECOMMENDATION_LIMIT, 10) || 20;
const { getAllVertices, getAllEdges } = require("../utils/graph_utils");
const {
  redisSetGraph,
  redisGetGraph,
  redisGraphExists,
  redisSetShortestPaths,
  redisGetShortestPaths,
  redisSetFriends,
  redisGetFriends,
  redisSetExtendedFriends,
  redisGetExtendedFriends,
  redisSetFriendRecommendations,
  redisGetFriendRecommendations,
} = require("../utils/redis_utils");

//These caches used to be write-only. Each middleware recomputed its result from
//the full graph on every request and then overwrote the key the controller was
//about to read, so Redis acted as a hand-off channel rather than a cache and
//per-request cost stayed O(V+E) no matter how warm it was. Measured on a
//5,000-node / 50,000-edge graph that capped /getFriends at 23 rps (p99 2.3s).
//Each step below now returns early when its own key is already populated.
//
//Staleness is bounded by EXPIRY, as before. The graph key and the per-user keys
//expire independently, so a friendship change can take up to ~2x EXPIRY to be
//reflected everywhere; the mutation paths should clear the affected user keys
//to make that immediate.

module.exports.buildGraph = function () {
  return new Promise(async function (resolve, reject) {
    let present;
    try {
      //EXISTS, not GET: presence is all this step needs.
      present = await redisGraphExists();
    } catch (error) {
      return reject(error);
    }
    recordCache("graph", present);
    if (!present) {
      graphRebuilds.inc();
      let graph = new Graph();
      let vertices, edges;
      try {
        vertices = JSON.parse(await getAllVertices());
      } catch (error) {
        return reject(error);
      }
      try {
        edges = JSON.parse(await getAllEdges());
      } catch (error) {
        return reject(error);
      }
      for (let vertex of vertices) {
        graph.addVertex(vertex.username);
      }
      for (let edge of edges) {
        graph.addEdge(edge.friend_one, edge.friend_two);
      }
      try {
        await redisSetGraph(graph.stringify());
      } catch (error) {
        return reject(error);
      }
      return resolve();
    } else {
      return resolve();
    }
  });
};

module.exports.shortestPaths = function ({ username: username }) {
  return new Promise(async function (resolve, reject) {
    try {
      const cached = await redisGetShortestPaths(username);
      recordCache("shortest_paths", cached !== null && cached !== undefined);
      if (cached !== null && cached !== undefined) {
        return resolve();
      }
    } catch (error) {
      return reject(error);
    }
    let graph;
    try {
      graph = await redisGetGraph();
    } catch (error) {
      return reject(error);
    }
    if (graph === null || graph === undefined) {
      return reject();
    }
    graph = new Graph(graph);
    let results = graph.shortestPaths(username);
    try {
      await redisSetShortestPaths(username, results);
    } catch (error) {
      return reject(error);
    }
    return resolve();
  });
};

module.exports.loadFriends = function ({ username: username }) {
  return new Promise(async function (resolve, reject) {
    try {
      const [friends, extended] = await Promise.all([
        redisGetFriends(username),
        redisGetExtendedFriends(username),
      ]);
      recordCache("friends", friends !== null && extended !== null);
      if (friends !== null && extended !== null) {
        return resolve();
      }
    } catch (error) {
      return reject(error);
    }
    let shortest_paths;
    try {
      shortest_paths = await redisGetShortestPaths(username);
    } catch (error) {
      return reject(error);
    }
    if (shortest_paths === null || shortest_paths === undefined) {
      return reject();
    }
    let distances = new Map(Object.entries(shortest_paths));
    let friends = [];
    let extended_friends = [];
    for (let [user, distance] of distances.entries()) {
      if (distance === 1) {
        friends.push(user);
      } else if (distance >= 2 && distance < 5) {
        extended_friends.push(user);
      }
    }
    try {
      await redisSetFriends(username, friends);
    } catch (error) {
      return reject(error);
    }
    try {
      await redisSetExtendedFriends(username, extended_friends);
    } catch (error) {
      return reject(error);
    }
    return resolve();
  });
};
//Jaccard Coefficient (N(intersection) / N(union))
//load the graph
//loop through the
module.exports.loadRecommendations = function ({ username: username }) {
  return new Promise(async function (resolve, reject) {
    try {
      const cached = await redisGetFriendRecommendations(username);
      recordCache("recommendations", cached !== null && cached !== undefined);
      if (cached !== null && cached !== undefined) {
        return resolve();
      }
    } catch (error) {
      return reject(error);
    }
    let graph;
    try {
      graph = await redisGetGraph();
    } catch (error) {
      return reject(error);
    }
    if (graph === null || graph === undefined) {
      return reject();
    }
    graph = new Graph(graph);
    let friend_recommendations = graph.recommendFriends(
      username,
      RECOMMENDATION_LIMIT
    );
    try {
      await redisSetFriendRecommendations(username, friend_recommendations);
    } catch (error) {
      return reject(error);
    }
    return resolve();
  });
};
