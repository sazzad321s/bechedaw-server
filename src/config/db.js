import { MongoClient } from "mongodb";
import { env } from "./env.js";

let client = null;
let dbInstance = null;
let indexesEnsured = false;

export async function connectToDatabase() {
  if (dbInstance) return dbInstance;

  if (!env.mongodbUri) {
    throw new Error("MONGODB_URI is not configured in environment variables.");
  }

  client = new MongoClient(env.mongodbUri);
  await client.connect();
  dbInstance = client.db(env.dbName);
  console.log(`Connected to MongoDB database: ${env.dbName}`);

  if (!indexesEnsured) {
    await ensureIndexes(dbInstance);
    indexesEnsured = true;
  }

  return dbInstance;
}

export function getDb() {
  if (!dbInstance) {
    throw new Error("Database not connected yet. Call connectToDatabase() first.");
  }
  return dbInstance;
}

export function getCollections() {
  const db = getDb();
  return {
    users: db.collection("user"),
    categories: db.collection("categories"),
    listings: db.collection("listings"),
    orders: db.collection("orders"),
    payments: db.collection("payments"),
    reviews: db.collection("reviews"),
    sellerApplications: db.collection("sellerApplications"),
    notifications: db.collection("notifications"),
  };
}

async function ensureIndexes(db) {
  try {
    await Promise.all([
      db.collection("categories").createIndex({ name: 1 }, { unique: true }),
      db.collection("listings").createIndex({ status: 1, categoryId: 1, price: 1 }),
      db.collection("listings").createIndex({ sellerId: 1, createdAt: -1 }),
      db.collection("listings").createIndex({ title: "text", description: "text", location: "text" }),
      db.collection("orders").createIndex({ buyerId: 1, createdAt: -1 }),
      db.collection("orders").createIndex({ sellerId: 1, createdAt: -1 }),
      db.collection("payments").createIndex({ stripeSessionId: 1 }, { unique: true, sparse: true }),
      db.collection("payments").createIndex({ transactionId: 1 }, { unique: true, sparse: true }),
      db.collection("reviews").createIndex({ orderId: 1 }, { unique: true }),
      db.collection("reviews").createIndex({ listingId: 1, createdAt: -1 }),
      db.collection("sellerApplications").createIndex({ userId: 1, createdAt: -1 }),
      db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
    ]);
  } catch (err) {
    console.warn("Index creation warning:", err.message);
  }
}

export async function closeDatabase() {
  if (client) {
    await client.close();
    client = null;
    dbInstance = null;
    indexesEnsured = false;
  }
}
