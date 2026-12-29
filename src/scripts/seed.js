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

function buildSampleListings(catMap, sellerId) {
  const now = Date.now();
  const hoursAgo = (hours) => new Date(now - hours * 60 * 60 * 1000);

  return [
    {
      title: "iPhone 13 128GB Midnight (Mint Condition)",
      description: "Battery health 91%, original box and cable included. No scratches or repairs.",
      images: ["https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=800&q=80"],
      price: 52000,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: true,
      views: 142,
      createdAt: hoursAgo(22),
      updatedAt: hoursAgo(22),
    },
    {
      title: "Ergonomic Mesh Office Chair",
      description: "Adjustable lumbar support and armrests. Used for 6 months in a home office.",
      images: ["https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=800&q=80"],
      price: 9500,
      categoryId: catMap["Furniture"],
      condition: "used",
      location: "Chattogram",
      sellerId,
      status: "approved",
      isFeatured: true,
      views: 88,
      createdAt: hoursAgo(21),
      updatedAt: hoursAgo(21),
    },
    {
      title: "Sony WH-1000XM4 Wireless Headphones",
      description: "Active noise cancelling headphones, comes with carrying case and USB-C cable.",
      images: ["https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=800&q=80"],
      price: 21500,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: true,
      views: 210,
      createdAt: hoursAgo(20),
      updatedAt: hoursAgo(20),
    },
    {
      title: "Clean Code & Pragmatic Programmer Bundle",
      description: "Hardcover editions in crisp condition, ideal for software engineers.",
      images: ["https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&q=80"],
      price: 1800,
      categoryId: catMap["Books"],
      condition: "like-new",
      location: "Sylhet",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 54,
      createdAt: hoursAgo(19),
      updatedAt: hoursAgo(19),
    },
    {
      title: "Apple MacBook Air M1 13-inch (2020) 8GB/256GB",
      description:
        "Space Grey MacBook Air with M1 chip, 8GB RAM and 256GB SSD. Only 46 battery cycles, comes with original 30W charger and box.",
      images: ["https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=800&q=80"],
      price: 78000,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: true,
      views: 96,
      createdAt: hoursAgo(2),
      updatedAt: hoursAgo(2),
    },
    {
      title: "Samsung Galaxy S21 5G 128GB Phantom Violet",
      description:
        "Snapdragon variant with 8GB RAM. Clean display, no dead pixels, includes a 25W fast charger and silicone case.",
      images: ["https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=800&q=80"],
      price: 42500,
      categoryId: catMap["Electronics"],
      condition: "used",
      location: "Chattogram",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 63,
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(5),
    },
    {
      title: "Canon EOS 200D DSLR Camera with 18-55mm Lens",
      description:
        "24MP APS-C DSLR with kit lens, two batteries, 32GB memory card and carrying bag. Shutter count under 6,000.",
      images: ["https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=800&q=80"],
      price: 38000,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 47,
      createdAt: hoursAgo(8),
      updatedAt: hoursAgo(8),
    },
    {
      title: "Sony Alpha Mirrorless Camera with Prime Lens Kit",
      description:
        "Compact mirrorless body with 35mm prime lens, extra battery and padded shoulder strap. Great for portraits and travel.",
      images: ["https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80"],
      price: 67000,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Sylhet",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 71,
      createdAt: hoursAgo(11),
      updatedAt: hoursAgo(11),
    },
    {
      title: "PlayStation 5 Disc Edition with One Controller",
      description:
        "Well-maintained PS5 with disc drive, one DualSense controller, HDMI cable and original packaging. Runs quietly.",
      images: ["https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=800&q=80"],
      price: 58000,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Khulna",
      sellerId,
      status: "approved",
      isFeatured: true,
      views: 118,
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(3),
    },
    {
      title: "Edifier Bookshelf Bluetooth Speaker (Studio Monitor)",
      description:
        "Powered 2.0 bookshelf speaker with Bluetooth 5.0, optical and RCA inputs. Full, clear sound with zero distortion.",
      images: ["https://images.unsplash.com/photo-1545454675-3531b543be5d?w=800&q=80"],
      price: 8500,
      categoryId: catMap["Electronics"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 39,
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(14),
    },
    {
      title: "Grey 3-Seater Tufted Fabric Sofa",
      description:
        "Comfortable tufted sofa with high-density foam cushions and solid wood legs. Minor wear on one armrest, no tears.",
      images: ["https://images.unsplash.com/photo-1493663284031-b7e3aefcae8e?w=800&q=80"],
      price: 26000,
      categoryId: catMap["Furniture"],
      condition: "used",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: true,
      views: 84,
      createdAt: hoursAgo(4),
      updatedAt: hoursAgo(4),
    },
    {
      title: "White Study Desk with Storage Shelf",
      description:
        "Sturdy 120cm study desk with lower shelf and cable management cutout. Easy to assemble, disassembled for pickup.",
      images: ["https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=800&q=80"],
      price: 7500,
      categoryId: catMap["Furniture"],
      condition: "used",
      location: "Sylhet",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 52,
      createdAt: hoursAgo(16),
      updatedAt: hoursAgo(16),
    },
    {
      title: "Gravel Road Bike 14-Speed Alloy Frame (54cm)",
      description:
        "Lightweight alloy gravel bike with disc brakes, drop handlebar and 14-speed drivetrain. Recently serviced, new bar tape.",
      images: ["https://images.unsplash.com/photo-1576435728678-68d0fbf94e91?w=800&q=80"],
      price: 18500,
      categoryId: catMap["Vehicles"],
      condition: "used",
      location: "Rajshahi",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 67,
      createdAt: hoursAgo(6),
      updatedAt: hoursAgo(6),
    },
    {
      title: "Cruiser Motorcycle 500cc (2019) – Single Owner",
      description:
        "Touring-ready cruiser with 500cc engine, fresh engine oil change and valid registration papers. Clean and well maintained.",
      images: ["https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=800&q=80"],
      price: 135000,
      categoryId: catMap["Vehicles"],
      condition: "used",
      location: "Chattogram",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 129,
      createdAt: hoursAgo(9),
      updatedAt: hoursAgo(9),
    },
    {
      title: "Milk and Honey by Rupi Kaur (Paperback)",
      description:
        "Bestselling poetry collection in excellent reading condition. No torn pages, no markings or highlights inside.",
      images: ["https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800&q=80"],
      price: 650,
      categoryId: catMap["Books"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 31,
      createdAt: hoursAgo(13),
      updatedAt: hoursAgo(13),
    },
    {
      title: "Nike Air Force 1 Tan Suede Sneakers (Size 42)",
      description:
        "Authentic Nike Air Force 1 in tan suede and brown leather. Worn twice indoors, comes with the original box.",
      images: ["https://images.unsplash.com/photo-1549298916-b41d501d3772?w=800&q=80"],
      price: 8900,
      categoryId: catMap["Fashion"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 58,
      createdAt: hoursAgo(7),
      updatedAt: hoursAgo(7),
    },
    {
      title: "Apple Watch Series 8 GPS 45mm Midnight Aluminium",
      description:
        "45mm Midnight aluminium case with black sport band. Battery health 97%, includes magnetic charger and box.",
      images: ["https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=800&q=80"],
      price: 34000,
      categoryId: catMap["Fashion"],
      condition: "like-new",
      location: "Dhaka",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 76,
      createdAt: hoursAgo(10),
      updatedAt: hoursAgo(10),
    },
    {
      title: "Portable Personal Blender 400W with Travel Lid",
      description:
        "Brand new 400W blender for smoothies and protein shakes. Includes two BPA-free cups and stainless steel blades.",
      images: ["https://images.unsplash.com/photo-1585515320310-259814833e62?w=800&q=80"],
      price: 3200,
      categoryId: catMap["Home Appliances"],
      condition: "new",
      location: "Khulna",
      sellerId,
      status: "approved",
      isFeatured: false,
      views: 24,
      createdAt: hoursAgo(12),
      updatedAt: hoursAgo(12),
    },
  ];
}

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

  const sampleListings = buildSampleListings(catMap, demoSeller._id);
  let inserted = 0;
  let existing = 0;

  // Upsert each listing by title + seller so re-running the seed adds only missing
  // products and never creates duplicates.
  for (const listing of sampleListings) {
    const result = await listings.updateOne(
      { title: listing.title, sellerId: listing.sellerId },
      { $setOnInsert: listing },
      { upsert: true }
    );
    if (result.upsertedCount > 0) inserted += 1;
    else existing += 1;
  }

  console.log(
    `Seed completed successfully. Listings inserted: ${inserted}, already present: ${existing}.`
  );
  await closeDatabase();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
