class Graph {
  constructor(graph_string) {
    if (graph_string === undefined) {
      this.graph = new Map();
    } else {
      this.load_graph(graph_string);
    }
  }
  //Adding a vertex that already exists would discard its neighbours.
  addVertex(user) {
    if (!this.graph.has(user)) {
      this.graph.set(user, new Set());
    }
  }
  //Friendships are undirected, so the edge is recorded on both endpoints.
  //Vertices are created on demand: buildGraph inserts every user before any
  //edge, but a friendship row naming a user who is no longer in the users
  //table would otherwise throw on the missing Set.
  addEdge(user1, user2) {
    this.addVertex(user1);
    this.addVertex(user2);
    this.graph.get(user1).add(user2);
    this.graph.get(user2).add(user1);
  }
  stringify() {
    let graph_string = {};
    for (let user of this.graph) {
      graph_string[user[0]] = [];
      for (let key of user[1]) {
        graph_string[user[0]].push(key);
      }
    }
    return JSON.stringify(graph_string);
  }
  load_graph(graph_string) {
    graph_string = JSON.parse(graph_string);
    let users = Object.keys(graph_string);
    let temp_graph = new Map();
    users.forEach(function (user) {
      temp_graph.set(user, new Set());
      for (let friend of graph_string[user]) {
        temp_graph.get(user).add(friend);
      }
    });
    this.graph = temp_graph;
  }
  getGraph() {
    return this.graph;
  }
  //Single-source shortest paths over the friendship graph.
  //
  //Every edge here represents one friendship and so has weight 1. On an
  //unweighted graph a breadth-first traversal reaches each vertex by a
  //shortest path the first time it is seen, which makes the priority queue
  //this previously used unnecessary: that queue inserted by linear scan, so
  //the traversal cost O(V^2) where BFS costs O(V + E). It runs on every
  //request to a friends-scoped route.
  //
  //Unreachable users keep a distance of Infinity. That survives the trip
  //through Redis as null, which compares false against every distance test in
  //middleware_utils.loadFriends, so they are correctly excluded.
  shortestPaths(start_user) {
    let distance = new Map();
    for (let user of this.graph.keys()) {
      distance.set(user, Infinity);
    }
    //A username absent from the graph has no neighbours to expand. Reading
    //them would have thrown on the first lookup.
    if (!this.graph.has(start_user)) {
      return Object.fromEntries(distance);
    }
    distance.set(start_user, 0);

    let queue = [start_user];
    //Advance a cursor rather than calling shift(), which is O(n) on a JS array
    //and would reintroduce quadratic cost on a large frontier.
    let head = 0;
    while (head < queue.length) {
      let current = queue[head];
      head++;
      let current_distance = distance.get(current);
      for (let neighbour of this.graph.get(current)) {
        //Still Infinity means unvisited, and because BFS expands in
        //non-decreasing distance order the value assigned here is final.
        if (distance.get(neighbour) === Infinity) {
          distance.set(neighbour, current_distance + 1);
          queue.push(neighbour);
        }
      }
    }
    return Object.fromEntries(distance);
  }

  getJaccardCoefficient(node1, node2) {
    if (node1 === node2) {
      return 0;
    }
    let set1 = this.graph.get(node1);
    let set2 = this.graph.get(node2);
    //A username absent from the graph has no neighbours. Spreading undefined
    //would throw, and two users who both have no friends would otherwise
    //divide 0 by 0 and yield NaN, which corrupts the recommendation sort.
    if (!set1 || !set2) {
      return 0;
    }
    let intersect = new Set(
      [...set1].filter(function (elem) {
        return set2.has(elem);
      })
    );
    let union = new Set([...set1, ...set2]);
    if (union.size === 0) {
      return 0;
    }
    return parseFloat((intersect.size / union.size).toFixed(2));
  }
  //Scoring every vertex costs O(V * degree) and, on a 5,000-user graph,
  //produced a 174KB response listing all 5,000 users. Only someone sharing at
  //least one neighbour with user1 can score above zero, so the candidate set is
  //the two-hop neighbourhood; everyone else is a guaranteed zero.
  //
  //`limit` caps the result for API callers. Omitting it preserves the original
  //contract of one entry per vertex -- the zero-scoring remainder is appended
  //after the ranked candidates, which keeps the list in descending order.
  recommendFriends(user1, limit = Infinity) {
    let candidates = new Set();
    let neighbours = this.graph.get(user1);
    if (neighbours) {
      for (let neighbour of neighbours) {
        let second_hop = this.graph.get(neighbour);
        if (!second_hop) {
          continue;
        }
        for (let candidate of second_hop) {
          candidates.add(candidate);
        }
      }
    }
    candidates.delete(user1);

    let ans = [];
    for (let user2 of candidates) {
      ans.push({
        friend: user2,
        probability: this.getJaccardCoefficient(user1, user2),
      });
    }
    //Returning 1 for equal probabilities made this comparator inconsistent,
    //which leaves the ordering of tied candidates undefined. Subtracting gives
    //a well-formed descending comparator that reports ties as 0.
    ans.sort(function (elem1, elem2) {
      return elem2.probability - elem1.probability;
    });

    if (limit !== Infinity) {
      return ans.slice(0, limit);
    }
    for (let user2 of this.graph.keys()) {
      if (!candidates.has(user2)) {
        ans.push({ friend: user2, probability: 0 });
      }
    }
    return ans;
  }
}

module.exports = Graph;
