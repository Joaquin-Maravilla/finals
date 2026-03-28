import dotenv from "dotenv";
import connectDB from "./config/db.js";
import Product from "./models/Product.js";
import fs from "fs";
import path from "path";

dotenv.config();

// Usage: node seedProducts.js [--force] [--local-images]
const args = process.argv.slice(2);
const FORCE = args.includes("--force") || process.env.SEED_FORCE === "true";
const USE_LOCAL_IMAGES = args.includes("--local-images") || process.env.SEED_LOCAL === "true";

const uploadsDir = path.join(path.dirname(import.meta.url.replace('file://', '')), "../uploads");

// helper to create a simple SVG placeholder and save to uploads
const writeSvgPlaceholder = (title, filename) =>
  new Promise((resolve, reject) => {
    try {
      if (!fs.existsSync(path.dirname(filename))) fs.mkdirSync(path.dirname(filename), { recursive: true });
      const svg = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600">\n` +
        `<rect width="100%" height="100%" fill="#f3f3f3"/>\n` +
        `<text x="50%" y="50%" font-family="Arial, Helvetica, sans-serif" font-size="24" fill="#333" dominant-baseline="middle" text-anchor="middle">${title}</text>\n` +
        `</svg>`;
      fs.writeFileSync(filename, svg, "utf8");
      resolve();
    } catch (err) {
      reject(err);
    }
  });

const sampleProducts = [
  {
    name: "Citizen Kane",
    description: "A probing drama chronicling the life and legacy of a publishing tycoon.",
    price: 3.99,
    remoteImage: "",
    filename: "citizen-kane.png",
    countInStock: 999,
  },
  {
    name: "Casablanca",
    description: "A romantic drama set during World War II about love, sacrifice, and duty.",
    price: 3.99,
    remoteImage: "",
    filename: "casablanca.png",
    countInStock: 999,
  },
  {
    name: "The Godfather",
    description: "An epic crime saga following the Corleone family and the cost of power.",
    price: 4.99,
    remoteImage: "",
    filename: "the-godfather.png",
    countInStock: 999,
  },
  {
    name: "Pulp Fiction",
    description: "A nonlinear crime film weaving together darkly comic stories of Los Angeles life.",
    price: 4.49,
    remoteImage: "",
    filename: "pulp-fiction.png",
    countInStock: 999,
  },
  {
    name: "Inception",
    description: "A mind-bending sci-fi thriller about dream heists and subconscious architecture.",
    price: 3.99,
    remoteImage: "",
    filename: "inception.png",
    countInStock: 999,
  },
  {
    name: "The Matrix",
    description: "A sci-fi action film exploring reality, simulation, and human resistance.",
    price: 3.99,
    remoteImage: "",
    filename: "the-matrix.png",
    countInStock: 999,
  },
  {
    name: "Parasite",
    description: "A darkly comic thriller about class, deception, and social divides.",
    price: 4.49,
    remoteImage: "",
    filename: "parasite.png",
    countInStock: 999,
  },
  {
    name: "Spirited Away",
    description: "An imaginative animated fantasy about a girl navigating a spirit world to save her parents.",
    price: 3.99,
    remoteImage: "",
    filename: "spirited-away.png",
    countInStock: 999,
  },
  {
    name: "Back to the Future",
    description: "A time-travel adventure where a teenager inadvertently alters the past and must set things right.",
    price: 3.99,
    remoteImage: "",
    filename: "back-to-the-future.png",
    countInStock: 999,
  },
  {
    name: "La La Land",
    description: "A modern musical about love and ambition in Los Angeles.",
    price: 3.99,
    remoteImage: "",
    filename: "la-la-land.png",
    countInStock: 999,
  },
  {
    name: "Moonlight",
    description: "A tender drama exploring identity, masculinity, and human connection across three life stages.",
    price: 3.49,
    remoteImage: "",
    filename: "moonlight.png",
    countInStock: 999,
  },
  {
    name: "Blade Runner 2049",
    description: "A visually stunning sci-fi sequel exploring memory, humanity, and artificial life.",
    price: 4.99,
    remoteImage: "",
    filename: "blade-runner-2049.png",
    countInStock: 999,
  },
];

async function seed() {
  try {
    await connectDB();
    console.log("Connected to DB, seeding products...");

    if (FORCE) {
      console.log("--force flag provided: deleting existing products...");
      await Product.deleteMany({});
    }

    // Prepare images if requested
    if (USE_LOCAL_IMAGES) {
      const uploadPath = path.join(process.cwd(), "uploads");
      if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });

      for (const p of sampleProducts) {
        // prefer svg placeholders locally to avoid network dependency
        const localFilename = p.filename.replace(/\.[^/.]+$/, "") + ".svg";
        const dest = path.join(uploadPath, localFilename);
        try {
          if (!fs.existsSync(dest)) {
            console.log(`Creating local placeholder for ${p.name} -> ${localFilename}`);
            await writeSvgPlaceholder(p.name, dest);
          }
          p.image = `/uploads/${localFilename}`;
        } catch (err) {
          console.warn(`Failed to create local image for ${p.name}:`, err.message);
          p.image = p.remoteImage; // fallback to remote
        }
      }
    } else {
      for (const p of sampleProducts) {
        p.image = p.remoteImage;
      }
    }

    // Insert products but avoid duplicates by name
    const created = [];
    for (const p of sampleProducts) {
      const exists = await Product.findOne({ name: p.name });
      if (exists) {
        console.log(`Product already exists: ${p.name} — skipping`);
        continue;
      }
      const doc = await Product.create({
        name: p.name,
        slug: p.name.toLowerCase().replace(/\s+/g, "-"),
        description: p.description,
        price: p.price,
        image: p.image,
        countInStock: p.countInStock,
      });
      created.push(doc);
    }

    console.log(`Inserted ${created.length} new products.`);
    process.exit(0);
  } catch (err) {
    console.error("Seeding error:", err);
    process.exit(1);
  }
}

seed();
