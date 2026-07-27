class PQNode {
  constructor(user, distance) {
    (this.user = user), (this.distance = distance);
  }
}

class PriorityQueue {
  constructor() {
    this.items = [];
  }

  isEmpty() {
    return this.items.length == 0;
  }
  enqueue(user, distance) {
    let pqNode = new PQNode(user, distance);
    let contain = false;

    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].distance > pqNode.distance) {
        this.items.splice(i, 0, pqNode);
        contain = true;
        break;
      }
    }

    if (!contain) {
      this.items.push(pqNode);
    }
  }

  dequeue() {
    if (this.isEmpty()) {
      return null;
    }
    return this.items.shift();
  }

  front() {
    if (this.isEmpty()) {
      return null;
    }
    return this.items[0];
  }

  rear() {
    if (this.isEmpty()) {
      return null;
    }
    return this.items[this.items.length - 1];
  }
}

class Graph {
  constructor(graph_string) {
    if (graph_string === undefined) {
      this.graph = new Map();
    } else {
      this.load_graph(graph_string);
    }
  }
  addVertex(user) {
    this.graph.set(user, new Set());
  }
  addEdge(user1, user2) {
    this.graph.get(user1).add(user2);
    this.graph.get(user2).add(user1);
  }
  printGraph() {
    for (let user of this.graph) {
      console.log(user);
    }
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
  dijkstra(start_user) {
    let distance = new Map();
    let parent = new Map();
    for (let user of this.graph.keys()) {
      distance.set(user, Infinity);
      parent.set(user, null);
    }
    distance.set(start_user, 0);
    let pq = new PriorityQueue();
    pq.enqueue(start_user, 0);
    while (!pq.isEmpty()) {
      let current = pq.dequeue();
      let neighbours = this.graph.get(current.user).values();
      for (let n of neighbours) {
        if (distance.get(current.user) + 1 < distance.get(n)) {
          distance.set(n, 1 + distance.get(current.user));
          parent.set(n, current.user);
          pq.enqueue(n, distance.get(n));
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
  recommendFriends(user1) {
    let ans = [];
    for (let user2 of this.graph.keys()) {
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
    return ans;
  }
}

module.exports = Graph;
