import { connectToDatabase, getCollections, closeDatabase } from "../config/db.js";

const DEFAULT_CATEGORIES = [
  {
    name: "Electronics",
    description: "Phones, laptops, cameras, audio gear, and smart accessories.",
    image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80",
    isActive: true,
  },
  {
    name: "Furniture",
    description: "Sofas, desks, chairs, shelves, and home office essentials.",
    image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80",
    isActive: true,
  },
  {
    name: "Vehicles",
    description: "Bicycles, motorbikes, scooters, and automotive accessories.",
    image: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=800&q=80",
    isActive: true,
  },
  {
    name: "Books",
    description: "Textbooks, fiction, tech manuals, and study materials.",
    image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80",
    isActive: true,
  },
  {
    name: "Fashion",
    description: "Watches, sneakers, jackets, bags, and everyday apparel.",
    image: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80",
    isActive: true,
  },
  {
    name: "Home Appliances",
    description: "Kitchen appliances, air coolers, monitors, and lighting.",
    image: "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80",
    isActive: true,
  },
];

async function seed() {
  await connectToDatabase();
  const { categories, users, listings } = getCollections();

  for (const cat of DEFAULT_CATEGORIES) {
    await categories.updateOne(
      { name: cat.name },
      { $setOnInsert: { ...cat, createdAt: new Date() } },
      { upsert: true }
    );
  }

  const allCategories = await categories.find({}).toArray();
  const catMap = Object.fromEntries(allCategories.map((c) => [c.name, c._id]));

  // Ensure a demo seller exists if none exist yet
  let demoSeller = await users.findOne({ email: "seller@bechedaw.com" });
  if (!demoSeller) {
    const res = await users.insertOne({
      name: "Dhaka Tech & Goods",
      email: "seller@bechedaw.com",
      role: "seller",
      sellerStatus: "approved",
      businessName: "Dhaka Tech & Goods",
      businessDescription: "Verified pre-owned electronics and lifestyle store in Dhaka.",
      phone: "+8801700000002",
      address: "Banani, Dhaka",
      isBanned: false,
      wishlist: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    demoSeller = { _id: res.insertedId };
  }

  const existingListings = await listings.countDocuments();
  if (existingListings === 0) {
    const sampleListings = [
      {
        title: "iPhone 13 128GB Midnight (Mint Condition)",
        description: "Battery health 91%, original box and cable included. No scratches or repairs.",
        images: ["https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=800&q=80"],
        price: 52000,
        categoryId: catMap["Electronics"],
        condition: "like-new",
        location: "Dhaka",
        sellerId: demoSeller._id,
        status: "approved",
        isFeatured: true,
        views: 142,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: "Ergonomic Mesh Office Chair",
        description: "Adjustable lumbar support and armrests. Used for 6 months in a home office.",
        images: ["https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=800&q=80"],
        price: 9500,
        categoryId: catMap["Furniture"],
        condition: "used",
        location: "Chattogram",
        sellerId: demoSeller._id,
        status: "approved",
        isFeatured: true,
        views: 88,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: "Sony WH-1000XM4 Wireless Headphones",
        description: "Active noise cancelling headphones, comes with carrying case and USB-C cable.",
        images: ["https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=800&q=80"],
        price: 21500,
        categoryId: catMap["Electronics"],
        condition: "like-new",
        location: "Dhaka",
        sellerId: demoSeller._id,
        status: "approved",
        isFeatured: true,
        views: 210,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: "Clean Code & Pragmatic Programmer Bundle",
        description: "Hardcover editions in crisp condition, ideal for software engineers.",
        images: ["https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&q=80"],
        price: 1800,
        categoryId: catMap["Books"],
        condition: "like-new",
        location: "Sylhet",
        sellerId: demoSeller._id,
        status: "approved",
        isFeatured: false,
        views: 54,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    await listings.insertMany(sampleListings);
  }

  console.log("Seed completed successfully.");
  await closeDatabase();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
